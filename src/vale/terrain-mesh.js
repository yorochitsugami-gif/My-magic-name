import * as THREE from 'three';
import { height } from './terrain.js';
import { RIVER } from './layout.js';
import { MAP } from '../air.js';
import { distantTerrain } from './distant-terrain.js';
import { performanceDetail } from './environment-quality.js';

// A single height texture covers the entire world, including a 32m apron
// beyond the north and south limits. Four shared patch meshes provide LOD.
// All transitions use identical half-metre samples. In Performance mode
// adjacent distant patches can also agree on a sparser shared edge.
const TILE = 64, HALF = TILE / 2, CELL = 0.5, OFFSET = CELL / 2;
// The playable square is the MAP square. Its centre and half-width drive the rings and the carving.
const SQUARE_HALF = MAP.size / 2, SQUARE_X = MAP.x0 + SQUARE_HALF, SQUARE_Z = MAP.z0 + SQUARE_HALF;
const STEPS = [CELL, 1, 2, 4];
const CUTS = { high: [36, 112, 240], medium: [27, 88, 185], low: performanceDetail ? [17, 44, 104] : [16, 62, 132] };
// ?finegrid=0 keeps the full 64m draw for isolated A/B captures.
const FINE_GRID = new URLSearchParams(globalThis.location?.search).get('finegrid') === '0' ? 1 : 4;
const FINE_SIZE = TILE / FINE_GRID;

// A large patch can straddle two sides of the view cone yet miss the
// corner between them. Additional planes through those edges let us reject
// it. Each is a positive sum of two inward-facing frustum planes, so it can
// never cut into the view. Cancel one axis to make it parallel to a box edge.
export function terrainCuller() {
  const edges = Array.from({ length: 18 }, () => new THREE.Plane());
  let count = 0, view, fold;
  function set(frustum, axis) {
    view = frustum;
    fold = axis;
    count = 0;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 4; j++) {
      const a = view.planes[i], b = view.planes[j];
      for (let k = 0; k < 3; k++) {
        const x = a.normal.getComponent(k), y = b.normal.getComponent(k);
        if (x * y >= 0) continue;
        const edge = edges[count++];
        edge.normal.copy(a.normal).multiplyScalar(Math.abs(y)).addScaledVector(b.normal, Math.abs(x));
        edge.constant = a.constant * Math.abs(y) + b.constant * Math.abs(x);
      }
    }
  }
  function visible(box) {
    // During the short Rift fold the shader lifts and swings entire banks
    // into view. Keep only its forward footprint exempt from normal culling.
    if (fold) {
      const { min: lo, max: hi } = box;
      const dx = Math.max(0, lo.x-fold.x, fold.x-hi.x);
      const dz = Math.max(0, lo.z-fold.y, fold.y-hi.z);
      if (dx*dx+dz*dz <= 150*150 && ((fold.z > 0 ? hi.x : lo.x)-fold.x) * fold.z
        + ((fold.w > 0 ? hi.z : lo.z)-fold.y) * fold.w > 6) return true;
    }
    if (!view.intersectsBox(box)) return false;
    const lo = box.min, hi = box.max;
    for (let i = 0; i < count; i++) {
      const plane = edges[i], n = plane.normal;
      if (n.x * (n.x > 0 ? hi.x : lo.x) + n.y * (n.y > 0 ? hi.y : lo.y)
        + n.z * (n.z > 0 ? hi.z : lo.z) + plane.constant < 0) return false;
    }
    return true;
  }
  return { set, visible };
}

function patch(step, size) {
  const positions = [], indices = [], n = size / step, stride = n + 1;
  function vertex(x, z) {
    positions.push(x - size / 2, 0, z - size / 2);
    return positions.length / 3 - 1;
  }
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) vertex(i * step, j * step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * stride + i, b = a + stride, c = b + 1, d = a + 1;
    if (step === CELL || (i > 0 && i < n - 1 && j > 0 && j < n - 1)) {
      indices.push(a, b, d, b, c, d);
      continue;
    }
    // Fan from the middle of a boundary cell to its fine outer edge(s).
    const x = i * step, z = j * step, centre = vertex(x + step / 2, z + step / 2);
    let last = a;
    function to(next) { indices.push(centre, last, next); last = next; }
    if (!i) for (let t = CELL; t < step; t += CELL) to(vertex(x, z + t));
    to(b);
    if (j === n - 1) for (let t = CELL; t < step; t += CELL) to(vertex(x + t, z + step));
    to(c);
    if (i === n - 1) for (let t = CELL; t < step; t += CELL) to(vertex(x + step, z + step - t));
    to(d);
    if (!j) for (let t = CELL; t < step; t += CELL) to(vertex(x + step - t, z));
    to(a);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// The last reach is narrower than one distant terrain cell. Bisect long
// edges near the banks, with exactly one midpoint shared by both faces.
// Only the north horizon changes. The editable terrain grid stays intact.
function headwaterDetail(p, indices) {
  const [[x, z], [tx, tz]] = RIVER, slope = (tx - x) / (tz - z);
  const points = new Map(), out = [];
  function lengthToSplit(a, b) {
    const ax = p[a * 3], az = p[a * 3 + 2], bx = p[b * 3], bz = p[b * 3 + 2];
    const dx = (ax + bx) * 0.5 - x, dz = (az + bz) * 0.5 - z;
    if (Math.abs(dx) > 40 || dz < -40) return 0;
    const radius = Math.hypot(dx - slope * Math.max(0, dz), Math.min(0, dz));
    const limit = 2.2 + 0.8 * Math.abs(radius - 6.5);
    const d = (ax - bx) ** 2 + (az - bz) ** 2;
    return d > limit * limit ? d : 0;
  }
  function face(a, b, c) {
    const ab = lengthToSplit(a, b), bc = lengthToSplit(b, c), ca = lengthToSplit(c, a);
    if (!ab && !bc && !ca) { out.push(a, b, c); return; }
    if (bc > ab && bc >= ca) [a, b, c] = [b, c, a];
    else if (ca > ab && ca > bc) [a, b, c] = [c, a, b];
    const k = Math.min(a, b) * 65536 + Math.max(a, b);
    let m = points.get(k);
    if (m === undefined) {
      const u = (p[a * 3] + p[b * 3]) * 0.5, v = (p[a * 3 + 2] + p[b * 3 + 2]) * 0.5;
      m = p.length / 3;
      p.push(u, height(u, v), v);
      points.set(k, m);
    }
    face(a, m, c);
    face(m, b, c);
  }
  for (let i = 0; i < indices.length; i += 3) face(indices[i], indices[i + 1], indices[i + 2]);
  return out;
}

// Connect the exact outermost samples to a sparse ring of non-playable hills.
// No hidden full-size plane or overlapping coplanar faces under the valley.
function horizon(side) {
  const positions = [], indices = [];
  let prev = 0, pn = 0;
  const edge = SQUARE_HALF;
  // Each ring lies a further (r - edge) outside the square. The first ring is the MAP edge.
  for (let r = edge; r < edge + 560; r += r === edge ? 4 : r < edge + 32 ? 8 : 16) {
    const start = positions.length / 3, n = r === edge ? MAP.size * 2 : r === edge + 4 ? 320 : r < edge + 33 ? 160 : 96;
    const off = r - edge;
    for (let i = 0; i <= n; i++) {
      const t = (2 * i) / n - 1;
      const x = OFFSET + SQUARE_X + [t * (edge + off), edge + off, -t * (edge + off), -(edge + off)][side];
      const z = OFFSET + SQUARE_Z + [-(edge + off), t * (edge + off), edge + off, -t * (edge + off)][side];
      const y = r === edge
        ? height(Math.min(MAP.x0 + MAP.size - 0.25, x), Math.min(MAP.z0 + MAP.size - 0.25, z)) : height(x, z);
      positions.push(x, y, z);
    }
    if (pn) {
      let i = 0, j = 0;
      while (i < pn || j < n) {
        if (i < pn && (j === n || (i + 1) * n <= (j + 1) * pn)) {
          indices.push(prev + i, prev + i + 1, start + j); i++;
        } else {
          indices.push(prev + i, start + j + 1, start + j); j++;
        }
      }
    }
    prev = start; pn = n;
  }
  const faces = side === 0 ? headwaterDetail(positions, indices) : indices;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Arrange each side of the distant hills in angular slices. A view of the
// corner used to submit the whole 550m-deep strip. Keep each triangle
// intact and trim only the ends, so each side remains a single draw.
function horizonSlices(mesh, side) {
  const g = mesh.geometry, pos = g.attributes.position, ix = g.index;
  const count = 16;
  const sectors = Array.from({ length: count }, () => ({
    box: new THREE.Box3(), start: 0, end: 0,
  }));
  const bucket = new Uint8Array(ix.count / 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < ix.count; i += 3) {
    v.fromBufferAttribute(pos, ix.array[i]);
    const slope = side % 2 ? v.z / v.x : v.x / v.z;
    const k = Math.min(count - 1, Math.max(0, Math.floor((slope + 1) * count / 2)));
    bucket[i / 3] = k;
    const s = sectors[k];
    s.end += 3;
    for (let j = i; j < i + 3; j++) s.box.expandByPoint(v.fromBufferAttribute(pos, ix.array[j]));
  }
  let total = 0;
  for (const s of sectors) {
    s.start = total;
    total += s.end;
    s.end = s.start;
    // Preserve the full fault and deposit envelope of the original strip.
    s.box.min.y = g.boundingBox.min.y;
    s.box.max.y = g.boundingBox.max.y;
    s.box.expandByScalar(.125);
  }
  const ordered = new ix.array.constructor(ix.count);
  for (let i = 0; i < ix.count; i += 3) {
    const s = sectors[bucket[i / 3]];
    for (let j = i; j < i + 3; j++) ordered[s.end++] = ix.array[j];
  }
  ix.array.set(ordered);
  g.userData.horizonSlices = true;
  return function trim(cull) {
    let start = ix.count, end = 0;
    for (const s of sectors) if (cull.visible(s.box)) {
      start = Math.min(start, s.start);
      end = s.end;
    }
    mesh.visible = end > start;
    g.setDrawRange(start, Math.max(0, end - start));
  };
}

// Beyond the atlas Purple can still bite into the four sparse skirts.
// Its innermost row shares live height samples with the editable ground.
// Keep the deepest bite rather than adding overlapping samples of a wave.
function distantHills(rim) {
  const strips = rim.map(mesh => {
    const g = mesh.geometry, p = g.attributes.position;
    const depth = new THREE.BufferAttribute(new Float32Array(p.count), 1);
    g.setAttribute('fault', depth);
    return { p, depth, original: new Map(), box: g.boundingBox };
  });
  function dirty({p, depth}, a, b) {
    for (const attr of [p, depth]) {
      attr.addUpdateRange(a * attr.itemSize, (b-a+1) * attr.itemSize);
      attr.needsUpdate = true;
    }
  }
  return {
    carve(x, z, radius, drop) {
      if (Math.max(Math.abs(x-OFFSET-SQUARE_X), Math.abs(z-OFFSET-SQUARE_Z)) + radius <= SQUARE_HALF) return;
      for (const strip of strips) {
        const { p, depth, original, box } = strip;
        if (x+radius < box.min.x || z+radius < box.min.z || x-radius > box.max.x || z-radius > box.max.z) continue;
        let a = Infinity, b = -1;
        for (let i = 0; i < p.count; i++) {
          const X = p.getX(i), Z = p.getZ(i);
          const d2 = ((X-x)**2 + (Z-z)**2) / (radius*radius);
          if (d2 >= 1 || Math.max(Math.abs(X-OFFSET-SQUARE_X),Math.abs(Z-OFFSET-SQUARE_Z)) < SQUARE_HALF + 0.5) continue;
          const d = drop * (1-d2)**2 * (.93 + .07*Math.sin(3*X+1.7*Z));
          if (d <= depth.getX(i)) continue;
          if (!original.has(i)) original.set(i, p.getY(i));
          p.setY(i, original.get(i)-d);
          depth.setX(i, d);
          a = Math.min(a, i);
          b = i;
        }
        if (a <= b) dirty(strip, a, b);
      }
    },
    reset() {
      for (const strip of strips) {
        const { p, depth, original } = strip;
        if (!original.size) continue;
        for (const [i, y] of original) { p.setY(i, y); depth.setX(i, 0); }
        original.clear();
        dirty(strip, 0, p.count-1);
      }
    },
  };
}

export function createValeLand(group, landMaterial, quality, farMagic = false) {
  const tiles = [], rim = [], cull = terrainCuller();
  const material = landMaterial(true), distant = landMaterial(false);
  // Let opaque buildings and foliage write depth before shading the
  // ground they hide. Both terrain passes still precede the sky (90).
  const groundOrder = performanceDetail && quality === 'low' ? 8 : 0;
  let cut = CUTS[quality] ?? CUTS.medium;
  for (let z = MAP.z0 + HALF; z < MAP.z0 + MAP.size; z += TILE) for (let x = MAP.x0 + HALF; x < MAP.x0 + MAP.size; x += TILE) {
    // The shader displaces the flat template vertically. Bound each patch
    // using its local relief plus room for craters and raised foundations.
    let lo = Infinity, hi = -Infinity;
    for (let v = -HALF; v <= HALF; v += 4) for (let u = -HALF; u <= HALF; u += 4) {
      const y = height(x + u, z + v);
      lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const centre = new THREE.Vector3(x + OFFSET, (lo + hi) * 0.5, z + OFFSET);
    const lodArea = new THREE.Sphere(centre, Math.hypot(HALF, HALF, (hi - lo) * 0.5 + 12));
    // Ordinary digging stops at the local water table. Rift has larger
    // signed offsets. Enlarge just the tiles it reaches.
    const bounds = new THREE.Box3(
      new THREE.Vector3(centre.x - HALF, -4, centre.z - HALF),
      new THREE.Vector3(centre.x + HALF, hi + 12, centre.z + HALF),
    ).expandByScalar(0.125);
    tiles.push({ centre, bounds, lodArea, initialTop: bounds.max.y, lod: -1 });
  }
  // Compact the visible offsets for each detail level into one draw. No
  // position or index buffers need to be rebuilt when the player travels.
  // An entire 64m tile used to go to half-metre detail when only its
  // nearest corner was close. On handhelds choose that level per 16m
  // square, and the next band per 32m square. All templates sample the
  // same half-metre perimeter, including at transitions.
  const split = performanceDetail && FINE_GRID > 1;
  const templates = STEPS.map(step => [step, step === CELL ? FINE_GRID : 1]);
  const fineOuter = templates.length, middleInner = fineOuter + 1, middleOuter = fineOuter + 2;
  if (split) templates.push([1, FINE_GRID], [1, 2], [2, 2]);
  const farLevel = STEPS.length - 1;
  let atlas;
  const batches = templates.map(([step, grid]) => {
    let geometry = patch(step, TILE / grid);
    const offsets = new THREE.InstancedBufferAttribute(new Float32Array(2 * tiles.length * grid * grid), 2);
    offsets.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aTile', offsets);
    geometry.instanceCount = 0;
    if (split && quality === 'low' && step === STEPS[farLevel]) {
      atlas = distantTerrain(tiles, geometry, TILE);
      if (atlas) geometry = atlas.geometry;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Bellwater turf';
    mesh.renderOrder = groundOrder;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { geometry, offsets, grid, count: 0, dirty: false };
  });
  function submit(batch, x, z) {
    const k = batch.count++ * 2, data = batch.offsets.array;
    if (data[k] === x && data[k + 1] === z) return;
    data[k] = x;
    data[k + 1] = z;
    batch.dirty = true;
  }
  // The finest grid is regular, so each 16m square keeps exactly the
  // original vertices and diagonals. Retain the full vertical allowance
  // (including Cleave) and the parent's rounding margin on every side.
  const child = new THREE.Box3();
  function subdivide(tile, p, band) {
    const size = band === 1 ? TILE / 2 : FINE_SIZE;
    const inner = band === 1 ? middleInner : 0;
    const outer = band === 1 ? middleOuter : fineOuter;
    const mixed = split && cut === CUTS.low;
    const history = mixed && (tile.history ??= new Uint8Array(FINE_GRID * FINE_GRID + 4));
    let i = band === 1 ? FINE_GRID * FINE_GRID : 0;
    const { min, max } = tile.bounds;
    child.min.y = min.y;
    child.max.y = max.y;
    for (let z = 0; z < TILE; z += size) {
      child.min.z = min.z + z;
      child.max.z = max.z + z - TILE + size;
      for (let x = 0; x < TILE; x += size) {
        child.min.x = min.x + x;
        child.max.x = max.x + x - TILE + size;
        let level = 0;
        if (mixed) {
          const dx = Math.max(0, child.min.x - p.x, p.x - child.max.x);
          const dz = Math.max(0, child.min.z - p.z, p.z - child.max.z);
          const reach = cut[band] + (history[i] ? 4 : 0);
          history[i] = dx * dx + dz * dz < reach * reach ? 1 : 0;
          level = history[i] ? inner : outer;
          i++;
        }
        if (cull.visible(child)) submit(batches[level],
          tile.centre.x - HALF + x + size / 2,
          tile.centre.z - HALF + z + size / 2);
      }
    }
  }
  const trims = [];
  let tilesVisible = 0;
  for (let k = 0; k < 4; k++) {
    const far = new THREE.Mesh(horizon(k), distant);
    far.name = 'Bellwater horizon';
    far.renderOrder = groundOrder;
    far.geometry.computeBoundingBox();
    // Only the innermost row reads the editable height map.
    const box = far.geometry.boundingBox;
    box.min.y = Math.min(box.min.y - 8, -21);
    box.max.y += 29;
    box.expandByScalar(0.125);
    far.frustumCulled = false;
    if (split) trims.push(horizonSlices(far, k));
    rim.push(far);
    group.add(far);
  }
  return {
    hills: farMagic ? distantHills(rim) : null,
    faultBounds(box) {
      for (const { bounds, initialTop } of tiles) {
        if (box && (bounds.max.x < box[0]-CELL || bounds.max.z < box[1]-CELL
          || bounds.min.x > box[2]+CELL || bounds.min.z > box[3]+CELL)) continue;
        bounds.min.y = box ? -21 : -4.125;
        bounds.max.y = initialTop + (box ? 17 : 0);
      }
    },
    quality(name) { cut = CUTS[name] ?? CUTS.low; },
    stats() {
      let tileTriangles = 0, tileDraws = 0;
      for (const b of batches) if (b.count) {
        tileTriangles += b.count * Math.min(b.geometry.index.count, b.geometry.drawRange.count) / 3;
        tileDraws++;
      }
      return { tilesVisible, tileTriangles, tileDraws };
    },
    update(p, frustum, fold = null) {
      cull.set(frustum, fold);
      if (split) for (const trim of trims) trim(cull);
      else for (const far of rim) far.visible = cull.visible(far.geometry.boundingBox);
      tilesVisible = 0;
      for (const b of batches) b.count = 0;
      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        // Retain the original hysteresis history, including patches that
        // used to be submitted just outside the view. Never use the old
        // sphere to reject a deep pit that extends below it.
        const visible = cull.visible(tile.bounds), track = frustum.intersectsSphere(tile.lodArea);
        if (!visible && !track && !atlas) continue;
        const x = Math.max(0, Math.abs(p.x - tile.centre.x) - HALF);
        const z = Math.max(0, Math.abs(p.z - tile.centre.z) - HALF);
        const d2 = x * x + z * z;
        const lod = d2 < cut[0] ** 2 ? 0 : d2 < cut[1] ** 2 ? 1 : d2 < cut[2] ** 2 ? 2 : 3;
        // On the way out, use a few metres of hysteresis to avoid toggling
        // the tessellation of a distant hill due to small camera motions.
        if (track && (tile.lod < 0 || lod <= tile.lod || d2 >= (cut[tile.lod] + 4) ** 2)) tile.lod = lod;
        const level = track ? tile.lod : lod;
        // Track neighbours even off screen so looking around never
        // changes the density of a visible tile's shared edge.
        if (atlas) {
          const far = level === farLevel;
          atlas.mark(i, visible && far, far && !fold && cut === CUTS.low && tile.bounds.min.y > -21);
        }
        if (!visible) continue;
        tilesVisible++;
        if (atlas && level === farLevel) continue;
        // Retain the original middle band while a fault may lift the bed.
        if (level === 0 && FINE_GRID > 1) subdivide(tile, p, 0);
        else if (level === 1 && split && cut === CUTS.low && !fold && tile.bounds.min.y > -21) subdivide(tile, p, 1);
        else submit(batches[level], tile.centre.x, tile.centre.z);
      }
      if (atlas) {
        atlas.flush();
        batches[farLevel].count = atlas.geometry.drawRange.count ? 1 : 0;
      }
      for (const b of batches) {
        b.geometry.instanceCount = b.count;
        if (!b.dirty) continue;
        if (b.grid > 1) {
          // Only a small prefix of the larger buffer is in view. Preserve
          // pending writes if another camera update precedes the upload.
          const pending = b.offsets.updateRanges[0];
          if (pending) pending.count = Math.max(pending.count, b.count * 2);
          else b.offsets.addUpdateRange(0, b.count * 2);
        }
        b.offsets.needsUpdate = true;
        b.dirty = false;
      }
    },
  };
}
