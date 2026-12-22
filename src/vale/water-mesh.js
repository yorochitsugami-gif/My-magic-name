// One static, shared-height sheet for rivers and sea. Motion, frost, shorelines and
// damage live in the shaders, so a crater does not need an expensive surface rebuild.
import * as T from 'three';
import { MAP } from '../air.js';
import { RIVER, BROOK } from './layout.js';
import { waterAt } from './terrain.js';
import { performanceDetail } from './environment-quality.js';

const clamp = (a, l, h) => Math.max(l, Math.min(h, a));

// Only rasterise a narrow band around each centreline. River flow is interpolated
// from segment tangents along the bends; the sea has its own wind-driven current.
function flowField(divisions) {
  const pitch = divisions + 1,
    cells = pitch * pitch,
    step = MAP.size / divisions;
  const vx = new Float32Array(cells),
    vz = new Float32Array(cells);
  const best = new Float32Array(cells).fill(Infinity);
  for (const path of [RIVER, BROOK]) {
    const tangents = path.map((p, i) => {
      const [ax, az] = path[i - 1] ?? p,
        [bx, bz] = path[i + 1] ?? p;
      const k = (path === RIVER ? 0.78 : 0.55) / Math.hypot(bx - ax, bz - az);
      return [(bx - ax) * k, (bz - az) * k];
    });
    for (let s = 1; s < path.length; s++) {
      const [a, b] = path[s - 1],
        [c, d] = path[s];
      const ex = c - a,
        ez = d - b,
        lengthSq = ex * ex + ez * ez;
      const [vx0, vz0] = tangents[s - 1],
        [vx1, vz1] = tangents[s];
      const i0 = Math.max(0, Math.floor((Math.min(a, c) - MAP.x0 - 21) / step));
      const i1 = Math.min(divisions, Math.ceil((Math.max(a, c) - MAP.x0 + 21) / step));
      const j0 = Math.max(0, Math.floor((Math.min(b, d) - MAP.z0 - 21) / step));
      const j1 = Math.min(divisions, Math.ceil((Math.max(b, d) - MAP.z0 + 21) / step));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = MAP.x0 + i * step - a,
            z = MAP.z0 + j * step - b,
            k = j * pitch + i;
          const t = clamp((x * ex + z * ez) / lengthSq, 0, 1);
          const r = (x - t * ex) ** 2 + (z - t * ez) ** 2;
          if (best[k] <= r) continue;
          best[k] = r;
          vx[k] = T.MathUtils.lerp(vx0, vx1, t);
          vz[k] = T.MathUtils.lerp(vz0, vz1, t);
        }
    }
  }
  return { vx, vz, best };
}

function waterGeo(positions, flow, indices) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aWater', new T.Float32BufferAttribute(flow, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// The pool flattens within metres of the lip. A single broad triangle there
// can protrude half a metre above the water. Split only edges touching a
// rapid vertex and share one real height sample across both adjoining faces.
function refineFalls(pos, flow, index) {
  const added = new Map(),
    stride = pos.length / 3;
  const edge = (a, b) => {
    const key = Math.min(a, b) * stride + Math.max(a, b);
    const prior = added.get(key);
    if (prior !== undefined) return prior;
    const x = (pos[a * 3] + pos[b * 3]) * 0.5;
    const z = (pos[a * 3 + 2] + pos[b * 3 + 2]) * 0.5;
    const id = pos.length / 3;
    pos.push(x, waterAt(x, z), z);
    for (let k = 0; k < 4; k++) flow.push((flow[a * 4 + k] + flow[b * 4 + k]) * 0.5);
    added.set(key, id);
    return id;
  };
  const fast = (i) => flow[i * 4 + 3] > 0.59;
  const initial = index.length;
  for (let j = 0; j < initial; j += 3) {
    let a = index[j],
      b = index[j + 1],
      c = index[j + 2];
    if (!fast(a) && !fast(b) && !fast(c)) continue;
    // Rotate to put a marked corner first, keeping the winding unchanged.
    if (!fast(a)) {
      if (fast(b)) [a, b, c] = [b, c, a];
      else [a, b, c] = [c, a, b];
    }
    const ab = edge(a, b),
      ac = edge(a, c);
    index[j] = a;
    index[j + 1] = ab;
    index[j + 2] = ac;
    if (fast(b) || fast(c)) {
      const bc = edge(b, c);
      index.push(ab, b, bc, ac, bc, c, ab, bc, ac);
    } else index.push(ab, b, c, ab, c, ac);
  }
}

// A series of explosions can expose groundwater even under a high bank.
// Cover the full map, using the same coarse cells on dry hills as at sea.
export function waterTiles(ctx, falls) {
  const { world } = ctx;
  // Split on existing block boundaries so the frustum can reject more of
  // the sheet, preserving the full mesh under excavated hills and banks.
  const tiles = performanceDetail && ctx.quality === 'low' ? 4 : 2;
  // Scaled from the old 400 and 320 for the 640 m map. Both are multiples of 16 at 896 m.
  const n = ctx.quality === 'high' ? 560 : 448;
  const pitch = n + 1,
    cells = pitch * pitch,
    step = MAP.size / n;
  const levels = new Float32Array(cells),
    depths = new Float32Array(cells);
  const { vx, vz, best } = flowField(n);
  const field = ctx.air.uniforms.tHeight.value?.image;
  const d = field?.width;
  const ground = (i, j, x, z) =>
    d && field.data instanceof Uint16Array
      ? T.DataUtils.fromHalfFloat(
          field.data[(clamp(Math.floor((j * d) / n), 0, d - 1) * d + clamp(Math.floor((i * d) / n), 0, d - 1)) * 4],
        )
      : world.ground(x, z);
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = MAP.x0 + i * step,
        z = MAP.z0 + j * step,
        k = j * pitch + i;
      // Use natural grade throughout the immutable sheet. The live play
      // query can temporarily report dry ground during a fault or a boil.
      levels[k] = waterAt(x, z);
      depths[k] = levels[k] - ground(i, j, x, z);
    }

  // An 8 m cell is enough for offshore swell. Along a bank or on an incline
  // keep all samples so that gameplay and visible water follow the same bed.
  // 1 = fine, 2 = coarse. Keep the tighter spacing near steep drops.
  const block = 4,
    blocks = n / block;
  const kind = new Uint8Array(blocks * blocks);
  for (let j = 0; j < n; j += block)
    for (let i = 0; i < n; i += block) {
      let min = Infinity,
        max = -Infinity,
        span = 0,
        flat = true;
      for (let y = 0; y <= block; y++)
        for (let x = 0; x <= block; x++) {
          const k = (j + y) * pitch + i + x;
          span = Math.max(span, Math.abs(levels[k] - levels[j * pitch + i]));
          if (Math.abs(levels[k] - world.water) > 0.0005) flat = false;
          min = Math.min(min, depths[k]);
          max = Math.max(max, depths[k]);
        }
      kind[(j * blocks + i) / block] = (max < -7 && span < 1.5) || (flat && (min > 1.25 || max < -0.45)) ? 2 : 1;
    }
  const output = [];
  const lookup = new Uint32Array(cells);
  for (let tj = 0; tj < n; tj += n / tiles)
    for (let ti = 0; ti < n; ti += n / tiles) {
      const pos = [],
        flow = [],
        index = [];
      lookup.fill(0);
      let hasRapids = false;
      function vertex(i, j, k) {
        let id = lookup[k];
        if (id) return id - 1;
        const x = MAP.x0 + i * step,
          z = MAP.z0 + j * step;
        let surge = 0;
        for (const f of falls) {
          const dx = x - f.x,
            dz = z - f.z;
          const front = dx * f.dx + dz * f.dz,
            side = dx * f.dz - dz * f.dx;
          const tail = Math.max(0, front - f.run - 1, -front - 0.5);
          const edge = Math.max(0, Math.abs(side) - 0.47 * f.width);
          surge = Math.max(surge, Math.max(0, 1 - (edge * edge + tail * tail) / 20));
        }
        if (surge > 0) hasRapids = true;
        const channel = clamp(1.4 - best[k] / 220, 0, 1) * (1 - clamp((depths[k] - 1) / 1.8, 0, 1));
        // Fade in open-sea swells as a river enters the harbour.
        const sea = clamp((world.water + 0.25 - levels[k]) * 4.0, 0, 1) * (1 - channel * 0.55);
        const speed = channel * (1 + surge);
        pos.push(x, levels[k], z);
        flow.push(vx[k] * speed - 0.16 * sea, vz[k] * speed - 0.3 * sea, sea, surge);
        lookup[k] = pos.length / 3;
        return lookup[k] - 1;
      }
      function quad(i, j, w) {
        const k = j * pitch + i,
          l = k + w * pitch;
        const a = vertex(i, j, k),
          b = vertex(i, j + w, l),
          c = vertex(i + w, j, k + w),
          d = vertex(i + w, j + w, l + w);
        index.push(a, b, c, c, b, d);
      }
      function edge(i, j, di, dj, fine, center) {
        // Match the fine neighbour's edge exactly, including the vertex waves.
        const increment = fine ? 1 : block;
        let prev = vertex(i, j, j * pitch + i);
        for (let step = 0; step < block; step += increment) {
          i += di * increment;
          j += dj * increment;
          const next = vertex(i, j, j * pitch + i);
          index.push(center, prev, next);
          prev = next;
        }
      }
      for (let j = tj; j < tj + n / tiles; j += block)
        for (let i = ti; i < ti + n / tiles; i += block) {
          const id = (j * blocks + i) / block;
          if (kind[id] === 1) {
            for (let y = j; y < j + block; y++) for (let x = i; x < i + block; x++) quad(x, y, 1);
            continue;
          }
          const left = i > 0 && kind[id - 1] === 1,
            right = i < n - block && kind[id + 1] === 1;
          const top = kind[id - blocks] === 1,
            bottom = kind[id + blocks] === 1;
          if (!left && !right && !top && !bottom) {
            quad(i, j, block);
            continue;
          }
          const x = i + block / 2,
            y = j + block / 2,
            k = vertex(x, y, y * pitch + x);
          edge(i, j, 0, 1, left, k);
          edge(i, j + block, 1, 0, bottom, k);
          edge(i + block, j + block, 0, -1, right, k);
          edge(i + block, j, -1, 0, top, k);
        }
      if (hasRapids) refineFalls(pos, flow, index);
      if (index.length) {
        const geometry = waterGeo(pos, flow, index);
        // A split tile's sphere must still enclose a Rift crest (6.1 m)
        // and the smaller wind waves added in the vertex shader.
        if (tiles > 2) geometry.boundingSphere.radius += 6.2;
        output.push(geometry);
      }
    }

  output.push(horizonWater(ctx));
  return output;
}

// The landscape extends beyond the editable height texture. Reuse its actual
// triangles around the two beaches and the headwater, so even a coarse distant
// bank intersects its foam at exactly the same depth. No extra render pass or
// height atlas. The open water stays a few flat triangles all the way out.
function horizonWater({ scene, world }) {
  const pos = [],
    flow = [],
    index = [];
  const x0 = MAP.x0,
    z0 = MAP.z0,
    x1 = x0 + MAP.size,
    z1 = z0 + MAP.size;
  // Past the last ridge, leave room for a level fade to the sky even
  // from the edge of the atlas. Only the deep triangles extend this far.
  const far = 4400;
  let left = x0,
    right = x1;
  const [[sx, sz], [tx, tz]] = RIVER;
  const speed = 0.78 / Math.hypot(tx - sx, tz - sz);
  for (const rim of scene?.getObjectsByProperty?.('name', 'Bellwater horizon') ?? []) {
    const p = rim.geometry.attributes.position,
      triangles = rim.geometry.index.array;
    const north = p.getZ(0) === p.getZ(1);
    if (north && p.getZ(0) > 0) continue; // South is entirely deep sea.
    const east = p.getX(0) > 0;
    // Shorelines cross the east horizon around z=0…34 and the west
    // around z=209…212. Allow for a full coarse cell of submerged bed.
    const nearLimit = east ? -10 : 195,
      deepLimit = east ? 54 : 242;
    const ids = new Uint32Array(p.count);
    const outer = new Map();
    function paint(i) {
      if (ids[i]) return ids[i] - 1;
      let x = p.getX(i),
        z = p.getZ(i);
      // Terrain vertices are centred on height texels. At the join, match
      // the exact boundary of the water grid instead of the half-texel offset.
      if (north) {
        if (Math.abs(z - z0) < 0.5) z = z0;
      } else {
        if (Math.abs(x - (east ? x1 : x0)) < 0.5) x = east ? x1 : x0;
        left = Math.min(left, x);
        right = Math.max(right, x);
        // All points past the beach share one level and flow. Collapse
        // the rest of each row to a single vertex at the ocean horizon.
        if (z > deepLimit) {
          if (outer.has(x)) return outer.get(x);
          outer.set(x, pos.length / 3);
          z = far;
        }
      }
      const y = north ? waterAt(x, z) : world.water;
      const depth = y - p.getY(i);
      pos.push(x, y, z);
      // There are no cataracts on the perimeter. The unused fourth
      // component carries signed bed depth, offset below zero.
      if (north) flow.push((tx - sx) * speed, (tz - sz) * speed, 0, depth - 8);
      else flow.push(-0.16, -0.3, 1, depth - 8);
      ids[i] = pos.length / 3;
      return ids[i] - 1;
    }
    for (let j = 0; j < triangles.length; j += 3) {
      const a = triangles[j],
        b = triangles[j + 1],
        c = triangles[j + 2];
      if (north) {
        if (p.getZ(a) < sz - 32 || Math.abs(p.getX(a) - sx) > 32) continue;
      } else {
        if (Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) < nearLimit || Math.min(p.getZ(a), p.getZ(b), p.getZ(c)) > deepLimit)
          continue;
      }
      const u = paint(a),
        v = paint(b),
        w = paint(c);
      if (u !== v && v !== w && u !== w) index.push(u, v, w);
    }
  }
  // Flat sections have no overlapping transparent faces at the joins.
  for (const [a, b, c, d] of [
    [x0, z1, x1, far],
    [x0, -far, x1, z0],
    [-far, -far, left, far],
    [right, -far, far, far],
  ]) {
    const k = pos.length / 3;
    for (const [x, z] of [
      [a, b],
      [a, d],
      [c, b],
      [c, d],
    ]) {
      pos.push(x, world.water, z);
      flow.push(-0.16, -0.3, 1, 3.4 - 8);
    }
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  return waterGeo(pos, flow, index);
}
