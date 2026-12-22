import * as THREE from 'three';
import { sstep } from '../shape.js';
import { noise, rng } from '../noise.js';
import { ROADS } from './layout.js';
import { MAP as VALE_MAP } from '../air.js';
import { SETTS } from './roads-surface.js';

// One texel per 1.25 m, for pigment whose smallest noise cell spans 11 m.
// Bake on the player's GPU so the sine hashes match its grass shader.
// The height, paving, scorch, seasonal tint and lighting all stay live.
export function meadowPigment(renderer, uniforms, source) {
  if (!renderer?.isWebGLRenderer) return null;
  const target = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false });
  target.texture.name = 'Bellwater meadow pigment';
  const paint = new THREE.ShaderMaterial({
    uniforms: { uMap: uniforms.uMap, uG1: uniforms.uG1, uG2: uniforms.uG2,
      uG3: uniforms.uG3, uG4: uniforms.uG4 },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: source + `
      void main() {
        vec3 root, tip;
        meadow(uMap.xy + gl_FragCoord.xy * (uMap.w / 512.), root, tip);
        gl_FragColor = vec4(tip, 1.);
      }`,
    depthTest: false, depthWrite: false,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint);
  plane.frustumCulled = false;
  const previous = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(target);
    renderer.render(plane, new THREE.Camera());
  } finally {
    renderer.setRenderTarget(previous);
    plane.geometry.dispose();
    paint.dispose();
  }
  return target;
}

// Dust collects around little flakes of flint. Reserve the upper quarter
// of B for these larger chips and use A for their lit face. Keep one mask
// across all facets so opposing normals cannot cancel under mip filtering.
// RG is also used by the meadow and stays untouched.
function looseFlint(ink, n) {
  const random = rng(271343), mask = n - 1;
  for (let cluster = 0; cluster < 24; cluster++) {
    const x = random() * n, z = random() * n;
    const size = 2.32 + random() * 2.67;
    for (let p = 0; p < 4; p++) {
      const a = random() * 6.28, c = Math.cos(a), s = Math.sin(a);
      const reach = p ? size * (1.64 + random() * 1.9) : 0;
      const ox = x + reach * c, oz = z + reach * s;
      const r = p ? size * (0.21 + random() * 0.38) : size;
      const ratio = 1 + random() * 0.64, tilt = random() * 0.5;
      for (let j = Math.floor(oz - r * 1.3); j < oz + r; j++) {
        for (let i = Math.floor(ox - r); i < ox + r * 1.3; i++) {
          const u = (i - ox) / r, v = (j - oz) / r;
          const dx = c * u - s * v, dz = (s * u + c * v) * ratio;
          const edge = Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx + tilt * dz) + Math.abs(dz)) * 0.715);
          if (edge > 1.28 || (edge > 1.15 && u - v < -0.2)) continue;
          const k = ((j & mask) * n + (i & mask)) * 4;
          // Broad top, two chipped faces, a narrow occluded rim.
          const plane = edge > 1 ? 3 : edge + v * 0.21 < 0.63 ? 0 : u - v < 0 ? 1 : 2;
          ink[k + 2] = 255;
          ink[k + 3] = plane === 0 ? 168 + tilt * 83 : plane === 1 ? 254 : plane === 2 ? 72 : 23;
        }
      }
    }
  }
}

// Tiny overlapping marks on the soil. Store the strokes and their relief
// together so the colour and lighting soften at the same distance.
function brushwork() {
  const n = 256, random = rng(21404), ink = new Uint8ClampedArray(n * n * 4);
  for (let k = 0; k < ink.length; k += 4) {
    ink[k] = 128;
    ink[k + 1] = 95 + 65 * random();
    ink[k + 2] = ink[k + 3] = 128;
  }
  for (let i = 0; i < 4400; i++) {
    const x = random() * n, z = random() * n;
    const pebble = i % 5 === 0;
    const width = 0.48 + random() * (pebble ? 1.9 : 1.3);
    const height = width * (pebble ? 0.83 : 1.45 + 2.35 * random());
    const lean = 0.24 + 0.52 * random(), shade = (random() - 0.5) * 240;
    for (let j = Math.floor(z - height); j <= z + height; j++) {
      const dz = (j - z) / height, cx = x + (j - z) * lean;
      for (let q = Math.floor(cx - width); q <= cx + width; q++) {
        const dx = (q - cx) / width, t = 1 - dx * dx - dz * dz;
        if (t <= 0) continue;
        const k = (((j & 255) * n) + (q & 255)) * 4;
        if (pebble) {
          ink[k + 1] = 128 + shade * Math.min(1, 2.4 * t);
          ink[k + 2] = 128 + 63 * dx;
          ink[k + 3] = 128 + 63 * dz;
        } else ink[k] = 128 + shade * Math.min(1, 1.7 * t);
      }
    }
  }
  looseFlint(ink, n);
  const tex = new THREE.DataTexture(new Uint8Array(ink.buffer), n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Longer marks than the little brush strokes at our feet. R holds broad
// blocks of colour, G broken brush tips, BA the two kinds of wildflowers.
// Wrap the strokes while painting so all four channels tile at every mip.
function pasture() {
  const n = 256, random = rng(24097), ink = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < ink.length; i += 4) ink[i] = ink[i + 1] = 128;
  function dab(channel, x, y, w, h, lean, pigment, edge) {
    for (let j = Math.ceil(y - h); j <= y + h; j++) {
      const v = (j - y) / h, u = x + (j - y) * lean;
      const half = w * (1 - 0.69 * v * v);
      for (let i = Math.ceil(u - half); i <= u + half; i++) {
        const k = (((j & 255) * n + (i & 255)) << 2) + channel;
        const t = Math.min(1, (1 - Math.max(Math.abs(v), Math.abs(i - u) / half)) * edge);
        ink[k] += (pigment - ink[k]) * t;
      }
    }
  }
  for (let i = 0; i < 3400; i++) {
    const broad = i < 240, ch = broad ? 0 : 1;
    const x = random() * n, y = random() * n, lean = random() * 1.04 - 0.27;
    const h = broad ? 7 + 16 * random() : 1.5 + 4.6 * random(), w = h * (0.24 + random() * 0.47);
    const pigment = 8 + 240 * random();
    dab(ch, x, y, w, h, lean, pigment, broad ? 1.8 : 4.6);
    dab(ch, x - w, y + h * 0.22, w * 0.39, h * 0.73, lean, pigment, 3.5);
  }
  // Scatter by bunch, with different sizes in each bunch. Individual
  // flower heads merge into a drift at grazing angles.
  for (let i = 0; i < 360; i++) {
    const x = random() * n, y = random() * n, radius = 2.34 + 6.35 * random();
    for (let p = 0; p < 9; p++) {
      const w = 0.56 + 0.73 * random();
      dab(2 + (i & 1), x + (random() - 0.5) * radius * 2, y + (random() - 0.5) * radius,
        w, w * 1.24, 0.27, 200 + 55 * random(), 3.9);
    }
  }
  const tex = new THREE.DataTexture(new Uint8Array(ink.buffer), n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

// A repeatable eight-metre patch of rounded fieldstone. Precompute the joints
// and bevel normals once. The shader gets one filtered, mipmapped sample
// instead of a nearest-stone search for every pixel of every courtyard.
function cobbles() {
  const n = 384, cols = 16, rows = 20, rand = rng(83021);
  const stones = Array.from({ length: cols * rows }, (_, i) => ({
    x: 0.35 + (Math.floor(i / cols) % 2) * 0.3 + (rand() - 0.5) * 0.64,
    z: 0.5 + (rand() - 0.5) * 0.55,
    tone: 0.58 + rand() * 0.36, warmth: rand(),
  }));
  const relief = new Float32Array(n * n), data = new Uint8Array(n * n * 4);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const x = i * cols / n, z = j * rows / n;
    const u = Math.floor(x), v = Math.floor(z);
    let a = 10, b = 10, stone;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const q = u + dx, r = v + dz;
      const s = stones[((r + rows) % rows) * cols + (q + cols) % cols];
      const dd = (q + s.x - x) ** 2 + (r + s.z - z) ** 2;
      if (dd < a) { b = a; a = dd; stone = s; }
      else if (dd < b) b = dd;
    }
    const fleck = rand() - 0.5;
    const gap = Math.sqrt(b) - Math.sqrt(a) - 0.13 * Math.max(0, a - 0.12) + 0.018 * fleck;
    const top = sstep(0.01, 0.18, gap);
    relief[k] = top * (1 - 0.5 * a);
    data[k * 4] = 255 * (0.13 + top * (stone.tone - 0.13) + 0.06 * fleck);
    data[k * 4 + 3] = 255 * stone.warmth;
  }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const x = relief[k + (i ? -1 : n - 1)] - relief[k + (i === n - 1 ? 1 - n : 1)];
    const z = relief[k + (j ? -n : n * (n - 1))] - relief[k + (j === n - 1 ? n * (1 - n) : n)];
    data[k * 4 + 1] = 128 + 105 * x;
    data[k * 4 + 2] = 128 + 105 * z;
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// The cobbles above are also the crags. Keep the dressed blocks of the
// market on a separate sheet, with a bent course line and staggered joints.
// R stores stone value and the depth of the joint, GB the beveled normal,
// A the warmth of the stone. A single filtered read carries all four.
function streetSetts() {
  const n = 512, mask = n - 1, rows = 22, rand = rng(61429);
  const out = new Uint8ClampedArray(n * n * 4), height = new Float32Array(n * n);
  const bend = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * 2 * Math.PI / n;
    bend[i] = 1.53 * Math.sin(t * 3) + 0.76 * Math.cos(t * 8) + 0.31 * Math.sin(t * 17) + 0.13 * Math.sin(t * 50);
  }
  let top = 0;
  for (let row = 0; row < rows; row++) {
    const base = (row + 1) * n / rows + (row === rows - 1 ? 0 : (rand() - 0.5) * 6.4);
    const cols = 15 + Math.floor(rand() * 5), pitch = n / cols;
    const start = rand() * pitch;
    let left = start;
    for (let col = 0; col < cols; col++) {
      const right = start + pitch * (col + 1 + (col === cols - 1 ? 0 : (rand() - 0.5) * 0.44));
      const x = (left + right) / 2, z = (top + base) / 2;
      const w = (right - left) / 2, h = (base - top) / 2;
      const tilt = (rand() - 0.5) * 0.09, lip = 0.35 + rand() * 0.69;
      const cut = 1.35 + rand() * 3.2, nick = rand() - 0.5, bite = rand() * 3.23;
      const tone = 0.645 + rand() * 0.248, tint = 0.12 + 0.72 * rand();
      const lean = (rand() - 0.5) * 0.1, rise = 0.76 + rand() * 0.21;
      for (let j = Math.floor(top - 3); j < base + 3; j++) {
        const v = j & mask;
        for (let i = Math.floor(left - 3); i < right + 3; i++) {
          const u = i & mask, k = v * n + u;
          const dx = i + 0.5 - x + 0.72 * bend[v] + tilt * (j - z);
          const dz = j + 0.5 - z + bend[u] - tilt * (i - x);
          const ex = w - Math.abs(dx), ez = h - Math.abs(dz);
          if (ex < -0.6 || ez < -0.6) continue;
          // Clip corners by different amounts. A single deeper chip per
          // block breaks up the silhouette where the courses meet.
          const chip = Math.max(0, bite - Math.abs(dx - w * nick * 1.61) * 0.72);
          const corner = cut * (dx * dz > 0 ? 1.12 : 0.74);
          const grit = rand() - 0.5;
          const edge = Math.min(ex, ez - (dz < 0 ? chip : 0), (ex + ez - corner) * 0.72) - lip + grit * 0.69;
          const crown = sstep(-0.46, 2.19, edge);
          const relief = crown * (rise - 0.086 * ((dx / w) ** 2 + (dz / h) ** 2));
          if (relief < height[k]) continue;
          height[k] = relief;
          const surface = tone + lean * dx / w + 0.015 * bend[(v + u) & mask] + 0.052 * grit;
          out[k * 4] = 255 * (0.092 + (surface - 0.092) * sstep(-0.65, 1.37, edge));
          out[k * 4 + 3] = 255 * (tint + 0.017 * bend[u] + 0.064 * grit);
        }
      }
      left = right;
    }
    top = base;
  }
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const dx = height[j * n + ((i - 1) & mask)] - height[j * n + ((i + 1) & mask)];
    const dz = height[((j - 1) & mask) * n + i] - height[((j + 1) & mask) * n + i];
    out[k * 4 + 1] = 128 + 132 * dx;
    out[k * 4 + 2] = 128 + 132 * dz;
  }
  const tex = new THREE.DataTexture(new Uint8Array(out.buffer), n, n, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// R is distance to the cart route. A squared distance interpolates smoothly
// even across the centreline, so one byte per metre is enough for two
// separate wheel marks. G is filled once we know which doors face grass.
// Neither channel alters the terrain or fire maps.
function wheelWear(map) {
  const n = map.size, field = new Uint8Array(n * n * 2);
  for (const lane of ROADS) for (let i = 1; i < lane.length; i++) {
    const [x, z] = lane[i - 1], [bx, bz] = lane[i];
    const dx = bx - x, dz = bz - z;
    const inv = 1 / Math.max(1e-6, dx * dx + dz * dz);
    const i0 = Math.max(0, Math.floor(Math.min(x, bx) - map.x0 - 3));
    const i1 = Math.min(n - 1, Math.ceil(Math.max(x, bx) - map.x0 + 3));
    const j0 = Math.max(0, Math.floor(Math.min(z, bz) - map.z0 - 3));
    const j1 = Math.min(n - 1, Math.ceil(Math.max(z, bz) - map.z0 + 3));
    for (let j = j0; j <= j1; j++) for (let q = i0; q <= i1; q++) {
      const u = map.x0 + q + 0.5 - x, v = map.z0 + j + 0.5 - z;
      const t = Math.min(1, Math.max(0, (u * dx + v * dz) * inv));
      const d2 = (u - t * dx) ** 2 + (v - t * dz) ** 2;
      const k = (j * n + q) * 2;
      field[k] = Math.max(field[k], 255 - 34 * d2);
    }
  }
  const tex = new THREE.DataTexture(field, n, n, THREE.RGFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Leave a short, worn step beyond a house door if the yard is overgrown.
// Sample the finished lot, not its plan: an adjacent path, a quay or a
// second building can already have cleared the way. Once worn, a path
// remains even if its door comes down.
function doorstepWear(world, tex, map) {
  const n = map.size, bytes = tex.image.data, grid = Math.ceil(n / 4);
  const touched = new Uint8Array(grid * grid);
  function wear(i, j, strength) {
    const k = 2 * (j * n + i) + 1;
    bytes[k] = Math.max(bytes[k], Math.min(255, strength));
    // Flag 4m cells for grass patch centres. Allow a metre for
    // bilinear filtering plus up to 3m for the widest half patch.
    // The dense near layer only needs a 1m half patch.
    for (let v = Math.max(0, j - 4) >> 2; v <= (Math.min(n - 1, j + 4) >> 2); v++) {
      for (let u = Math.max(0, i - 4) >> 2; u <= (Math.min(n - 1, i + 4) >> 2); u++) {
        const near = Math.max(Math.abs(4 * u + 1.5 - i), Math.abs(4 * v + 1.5 - j)) < 4;
        touched[v * grid + u] |= near ? 3 : 1;
      }
    }
  }
  // A few landings and lowest steps extend beyond their lot's cleared
  // foundation. Bake worn soil at those contacts once, leaving fire and
  // terrain data untouched. Include the bilinear footprint of each texel.
  for (const p of world.vale.destruction?.parts?.values() ?? []) {
    if (!p.flat || (p.role !== 'stair' && p.role !== 'floor')) continue;
    const { x, z, w, d, ax } = p;
    if (world.grassAt(x, z) <= 0.01 || Math.abs(p.top - world.ground(x, z)) > 0.54) continue;
    const cx = Math.floor(x - map.x0), cz = Math.floor(z - map.z0);
    const rx = Math.ceil(p.px) + 1, rz = Math.ceil(p.pz) + 1;
    for (let j = Math.max(0, cz - rz); j <= Math.min(n - 1, cz + rz); j++) {
      for (let i = Math.max(0, cx - rx); i <= Math.min(n - 1, cx + rx); i++) {
        const a = i + map.x0 + 0.5 - x, b = j + map.z0 + 0.5 - z;
        if (Math.abs(ax[0] * a + ax[2] * b) <= w / 2 + 0.7 &&
            Math.abs(ax[8] * a + ax[10] * b) <= d / 2 + 0.7) wear(i, j, 255);
      }
    }
  }
  for (const lot of world.vale.buildings.lots) {
    if (!lot.trade) continue;
    for (const { x, z, dx, dz } of lot.doors) {
      let overgrown = false;
      for (let t = 0.75; t <= 2; t += 0.25) {
        if (world.grassAt(x + dx * t, z + dz * t) > 0.42) overgrown = true;
      }
      if (!overgrown) continue;
      const seed = Math.sin(x * 1.73 - z * 0.79);
      const length = (lot.style === 'farm' || lot.style === 'cabin' ? 4.8 : 4.1) + 0.36 * seed;
      // Bend towards a nearby walk. In open grass, leave a gentler,
      // asymmetric taper where people start to go their separate ways.
      let turn = 0.83 * seed, best = 0.48;
      for (const side of [0, -1.25, 1.25]) {
        const a = x + dx * length + dz * side, b = z + dz * length - dx * side;
        const weight = world.pathAt(a, b) - 0.14 * Math.abs(side);
        if (weight > best) { best = weight; turn = side; }
      }
      const cx = Math.floor(x - map.x0), cz = Math.floor(z - map.z0);
      for (let j = Math.max(0, cz - 7); j <= Math.min(n - 1, cz + 7); j++) {
        for (let i = Math.max(0, cx - 7); i <= Math.min(n - 1, cx + 7); i++) {
          const px = i + map.x0 + 0.5, pz = j + map.z0 + 0.5;
          const t = ((px - x) * dx + (pz - z) * dz) / length;
          if (t < -0.1 || t >= 1) continue;
          const side = (px - x) * dz - (pz - z) * dx - turn * t * t;
          const d = side / (1.64 - t * 0.53);
          if (Math.abs(d) >= 1 || world.ground(px, pz) < world.waterAt(px, pz) + 0.22) continue;
          const strength = (1 - d * d) * (1 - sstep(best > 0.48 ? 0.79 : 0.48, 1, t));
          wear(i, j, strength * 285);
        }
      }
    }
  }
  // Where the rails start, the cleared bank is a little wider than the
  // planks. Continue the dusty shoulder here instead of leaving a stripe
  // of bare green soil. No blades to suppress on these dry, cleared cells.
  for (const b of world.vale.roads?.bridges ?? []) {
    if (world.vale.destruction?.parts.get(b.deckIds[0])?.mat !== 'plank') continue;
    for (const end of [-1, 1]) {
      const u = b.length / 2 - 3;
      const cx = Math.floor(b.x + b.dx * end * u - map.x0), cz = Math.floor(b.z + b.dz * end * u - map.z0);
      for (let j = Math.max(0, cz - 6); j <= Math.min(n - 1, cz + 6); j++) {
        for (let i = Math.max(0, cx - 6); i <= Math.min(n - 1, cx + 6); i++) {
          const x = i + map.x0 + 0.5, z = j + map.z0 + 0.5;
          const along = ((x - b.x) * b.dx + (z - b.z) * b.dz) * end - u;
          const side = Math.abs((z - b.z) * b.dx - (x - b.x) * b.dz) - b.width / 2;
          if (Math.abs(along) > 4.5 || side < -0.88 || side > 1.04) continue;
          if (world.grassAt(x, z) > 0.07 || world.ground(x, z) < world.waterAt(x, z) + 0.54) continue;
          const k = (j * n + i) * 2 + 1;
          const shoulder = 1 - sstep(0.37, 1.09, side);
          bytes[k] = Math.max(bytes[k], 230 * shoulder * (1 - sstep(3, 4.5, Math.abs(along))));
        }
      }
    }
  }
  tex.userData.doorPatch = (x, z, width) =>
    width > 6 || (touched[((z - map.z0) >> 2) * grid + ((x - map.x0) >> 2)] & (width <= 2 ? 2 : 1));
  tex.needsUpdate = true;
}

// The woods beyond the playable map can extend well outside tHeight.
// One two-metre sample per cell, refreshed only after Purple or reset.
function skylineShade(tex, trees, sun) {
  const { width: n, data } = tex.image;
  data.fill(0);
  for (const t of trees) {
    if (t.hide) continue;
    const reach = Math.min(t.h * 0.24, t.r * 1.07);
    const x = (n + t.x - reach * sun.x - 1) * 0.5;
    const z = (n + t.z - reach * sun.z - 1) * 0.5;
    const r = 1.21 + 0.51 * t.r;
    for (let j = Math.max(0, Math.ceil(z - r)); j <= Math.min(n - 1, z + r); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(n - 1, x + r); i++) {
        const d2 = ((i - x) ** 2 + (j - z) ** 2) / (r * r);
        data[j * n + i] = Math.max(data[j * n + i], 167 * sstep(1, 0, d2));
      }
    }
  }
  tex.needsUpdate = true;
}

// Reuse the irregular stone atlas at a much larger scale on the high fells.
// Project onto all three axes to keep the rock faces crisp on steep pitches.
export const CRAGS = /* glsl */ `
  uniform sampler2D tValeStone;
  uniform sampler2D tValePasture;
  uniform sampler2D tValeSkyline;
  uniform sampler2D tValeBrush;
  vec4 cragTexture(vec3 position, vec3 normal, float fold, float fleck) {
    vec3 p = position * vec3(0.016, 0.026, 0.018)
      + position.zxy * vec3(0.007, 0.006, -0.004)
      + vec3(fold * 0.13, fleck * 0.072, (fold + fleck) * 0.06);
    vec3 w = normal * normal;
    w *= w;
    w /= max(0.0001, w.x + w.y + w.z);
    return texture2D(tValeStone, p.zy) * w.x
         + texture2D(tValeStone, p.xz) * w.y
         + texture2D(tValeStone, p.xy) * w.z;
  }
`;

export const PAVING = /* glsl */ `
  uniform sampler2D tValePaving;
  uniform sampler2D tValeGlow;
  ${SETTS}
  uniform sampler2D tValeWear;

  // Fresh banks show the same soil layers as the meadow. Keep a soft
  // shoulder of loam both above and below the old surface. Let the paint
  // texture break the strata; the crag relief doubles as loose shale.
  vec3 exposedBank(vec3 sod, vec3 loam, vec3 clay, vec3 rock, float level, float displacement,
                   vec3 p, vec2 ink, vec2 strokes, vec2 swash, float wear) {
    float grain = dot(ink - 0.5, vec2(0.35, 0.48)) + dot(strokes - 0.5, vec2(0.27, 0.31));
    float depth = level + 0.22 * grain + 0.12 * (swash.g - 0.5);
    float ledge = smoothstep(1.70, 2.31, depth);
    vec3 soil = mix(mix(sod, loam, 0.34), loam, smoothstep(0.025, 0.34, depth));
    soil = mix(soil, clay * vec3(0.91, 0.84, 0.87), smoothstep(0.68, 1.32, depth));
    soil = mix(soil, rock * vec3(1.0, 1.05, 1.17), ledge);
    float seam = min(abs(depth - 1.0), abs(depth - 2.0));
    soil *= 0.85 + 0.15 * smoothstep(0.0, 0.13, seam);
    vec3 clod = mix(sod * 2.07, loam * 1.09, smoothstep(0.16, 0.83, wear + grain * 0.35));
    soil = mix(soil, clod, smoothstep(-0.015, 0.105, displacement));
    vec2 uv = mat2(0.250, 0.167, -0.138, 0.217) * p.xz - vec2(0.069, 0.115) * p.y + 0.048 * swash + 0.011 * strokes;
    vec4 shale = texture2D(tValeStone, uv);
    float scatter = smoothstep(0.72, 0.97, shale.a + grain * 0.39 + ledge * 0.108);
    float shard = smoothstep(0.38, 0.81, shale.r + grain * 0.46) * scatter;
    vec3 chip = mix(soil * vec3(1.33, 1.40, 1.52), vec3(0.303, 0.261, 0.228), ledge);
    chip *= 0.34 + 0.83 * shale.r + dot(shale.gb - 0.5, vec2(-0.79, 0.93));
    soil = mix(soil, chip, shard * (0.56 + 0.11 * ledge));
    float fleck = smoothstep(0.17, 0.39, abs(ink.g - 0.5)) * sign(ink.g - 0.5);
    return soil * (1.0 + 0.76 * grain + 0.26 * fleck + 0.35 * (swash.x - 0.5));
  }

  vec3 cartLane(vec3 turf, float tread, float dirt, float wear, float wash, inout vec4 ink, vec2 strokes, vec2 flecks) {
    float swale = tread + (wear - 0.5) * 0.102 + (strokes.r - 0.5) * 0.064;
    float track = smoothstep(0.654, 0.807, swale) * (1.0 - smoothstep(0.826, 0.966, swale));
    float crown = smoothstep(0.867, 0.962, swale);
    float verge = 1.0 - smoothstep(0.38, 0.992, dirt);
    float stipple = (ink.r - 0.5) * 0.21 + (strokes.r - 0.5) * 0.39 + (strokes.g - 0.5) * 0.16;
    float clay = smoothstep(0.18, 0.87, 0.69 * wear + 0.31 * wash + stipple);
    vec3 dust = uEarth * mix(vec3(0.731, 0.756, 1.263), vec3(1.031, 1.086, 1.401), clay);
    // Dry clay is buffed smooth on the line of each wheel. The crown
    // holds more of the loose, cooler grit than the worn tracks do.
    dust *= 0.91 + stipple * 0.56 + 0.39 * (wash - 0.5) - 0.154 * crown;
    dust = mix(dust, uEarth * vec3(1.17, 1.29, 1.74), track * (0.35 + 0.32 * wear));
    float grit = smoothstep(0.19, 0.39, abs(ink.g - 0.5));
    dust = mix(dust, mix(dust * 0.53, uSand, step(0.5, ink.g)), grit * (0.63 - 0.4 * track));
    // The wider stipple stays legible when the small gravel is below
    // a pixel. Scuffs stay sparse in the tracks and gather on the crown.
    float scuff = smoothstep(0.071, 0.26, abs(strokes.g - 0.5)) * sign(strokes.g - 0.5);
    float streak = (flecks.x - flecks.y) * 0.184 + (0.22 + 0.16 * wear) * scuff;
    dust *= 1.0 + 0.37 * (ink.g - 0.5) + streak * (0.79 + 0.21 * crown - 0.38 * track);
    // Scatter windrows of dry straw across the last handspan of bare
    // ground before the grass. Break them at gates and in the wheel ruts.
    float tuft = smoothstep(0.396, 0.693, 0.52 * wear + 0.48 * strokes.r - (ink.g - 0.5) * 0.24);
    float stem = smoothstep(0.514, 0.795, ink.r + 0.236 * (strokes.g - 0.5));
    float side = smoothstep(0.03, 0.29, tread) * (1.0 - smoothstep(0.51, 0.734, swale - stem * 0.053));
    vec3 straw = mix(vec3(0.216, 0.211, 0.056), vec3(0.349, 0.414, 0.073), stem);
    dust = mix(dust, straw, side * (0.13 + 0.57 * tuft + stem * 0.28));
    float gravel = smoothstep(0.748, 0.948, ink.b);
    vec3 flint = mix(vec3(0.289, 0.263, 0.244), vec3(0.479, 0.338, 0.229), clay);
    flint *= 0.194 + 1.47 * ink.a;
    dust = mix(dust, flint, gravel * (0.89 - 0.39 * track));
    ink.ba = mix(ink.ba, vec2(0.5) + uSun.xz * (ink.a - 0.5), smoothstep(0.725, 0.851, ink.b));
    // Tufts thin out to dry straw immediately beside the clay.
    float fray = smoothstep(0.32, 0.67, 0.46 * wear + 0.54 * ink.r - stipple * 1.4);
    vec3 edge = mix(turf, uG3 * vec3(0.67, 0.655, 0.41), dirt * verge * (0.94 + stipple));
    return mix(edge, dust, dirt * (1.0 - (0.06 + 0.46 * fray) * verge));
  }

  vec3 stonePaving(vec2 xz, float coverage, vec3 soil, vec4 ink, float wear, vec2 strokes, out vec3 bevel) {
    bevel = vec3(0.0);
    if (coverage < 0.02) return soil;
    float warp = aNoise(xz * 0.67);
    vec4 stone = texture2D(tValeSetts, settUV(xz, warp, wear));
    float chips = (warp - 0.5) * 0.46 + (stone.a - 0.5) * 0.57;
    float edge = smoothstep(0.15, 0.89, coverage + chips * coverage * (1.0 - coverage) * 4.0);
    vec3 pigment = settColor(stone, warp, wear, ink.rg, strokes);
    bevel.xz = (stone.gb - 0.502) * edge * 1.04;
    return mix(soil, pigment, edge);
  }
`;

// East and west, the walkable boundary comes right up to the lower-detail
// horizon mesh. Bake just its first four metres for the last tufts of grass.
// Two 9 x 1280 strips, 45 KiB. Sampling the rendered triangles keeps the
// blades rooted on steep banks even where the terrain has fewer vertices.
function grassFringe(scene, tex) {
  const { width, height: n, data } = tex.image;
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const c = new THREE.Vector3(), w = new THREE.Vector3();
  for (const mesh of scene.getObjectsByProperty('name', 'Bellwater horizon')) {
    const g = mesh.geometry, pos = g.attributes.position, ix = g.index.array;
    if (pos.getX(0) !== pos.getX(n)) continue; // north and south are beyond the play area
    const east = pos.getX(0) > 0;
    const at = (v, i) => {
      v.fromBufferAttribute(pos, i);
      const h = v.y;
      v.set(2 * (Math.abs(v.x - 0.25) - VALE_MAP.size / 2), 2 * (v.z - VALE_MAP.z0 - 0.25), 0);
      return h;
    };
    for (let t = 0; t < ix.length; t += 3) {
      if (ix[t] > n && ix[t + 1] > n && ix[t + 2] > n) {
        if (g.userData.horizonSlices) continue; // The angular slices interleave rows.
        break;
      }
      const ha = at(a, ix[t]), hb = at(b, ix[t + 1]), hc = at(c, ix[t + 2]);
      const lo = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y)));
      const hi = Math.min(n - 1, Math.floor(Math.max(a.y, b.y, c.y)));
      for (let j = lo; j <= hi; j++) for (let i = 0; i <= 8; i++) {
        THREE.Triangle.getBarycoord(p.set(i, j, 0), a, b, c, w);
        if (Math.min(w.x, w.y, w.z) < -1e-6) continue;
        data[j * width + (east ? 9 : 0) + i] = THREE.DataUtils.toHalfFloat(ha * w.x + hb * w.y + hc * w.z);
      }
    }
  }
  tex.needsUpdate = true;
}

// Physical contact darkening is separate from the path mask. Retain the
// original contributors so that removing a wall does not erase the shade
// from a neighbouring tree. Most revisions affect only a few ground cells.
export function createTerrainDetail(uniforms, map, n) {
  const cell = map.size / n;
  // R is paving coverage, G is the decorative growth between farm ruts.
  // Keep both out of tKind, which also drives fire and footsteps.
  const paving = new Uint8Array(n * n * 2), shade = new Uint8Array(n * n);
  const tex = new THREE.DataTexture(paving, n, n, THREE.RGFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  uniforms.tValePaving = { value: tex };
  uniforms.tValeStone = { value: cobbles() };
  uniforms.tValePasture = { value: pasture() };
  const skyline = new THREE.DataTexture(new Uint8Array(512 * 512), 512, 512, THREE.RedFormat);
  skyline.minFilter = skyline.magFilter = THREE.LinearFilter;
  skyline.needsUpdate = true;
  uniforms.tValeSkyline = { value: skyline };
  const fringe = new THREE.DataTexture(new Uint16Array(18 * n), 18, n, THREE.RedFormat, THREE.HalfFloatType);
  fringe.minFilter = fringe.magFilter = THREE.LinearFilter;
  uniforms.tValeFringe = { value: fringe };
  uniforms.tValeBrush = { value: brushwork() };
  uniforms.tValeSetts = { value: streetSetts() };
  uniforms.tValeWear = { value: wheelWear(map) };
  // Soft reflected light from the lanterns needs much less resolution than
  // the paving. Bake one byte per square metre only when a parent changes.
  const lights = [], m = n / 2, glow = new Uint8Array(m * m);
  const pool = new THREE.DataTexture(glow, m, m, THREE.RedFormat);
  pool.minFilter = pool.magFilter = THREE.LinearFilter;
  pool.needsUpdate = true;
  uniforms.tValeGlow = { value: pool };
  let lampsChanged = false, lightRevision = -1, lightNativeRevision = -1;
  function registerLamp({ x, y, z, parent }) {
    if (!Number.isFinite(x + y + z)) return;
    lights.push({ x, y, z, parent, visible: false });
    lampsChanged = true;
  }
  function lightGround(world, d) {
    if (!lampsChanged && d?.revision === lightRevision && d?.nativeRevision === lightNativeRevision) return;
    lightRevision = d?.revision;
    lightNativeRevision = d?.nativeRevision;
    let changed = false;
    for (const l of lights) {
      const p = typeof l.parent === 'string' ? d?.parts.get(l.parent) : l.parent;
      const visible = !p?.broken && !p?.detached;
      if (l.visible !== visible) { l.visible = visible; changed = true; }
    }
    lampsChanged = false;
    if (!changed) return;
    glow.fill(0);
    for (const l of lights) if (l.visible) {
      // Bake against the undisturbed grade. The shader masks crater cells
      // as they are dug or restored, independently of other lamps changing.
      const h = l.y - world.ground(l.x, l.z) + (world.dugAt?.(l.x, l.z) ?? 0);
      if (h < 0 || h >= 5) continue;
      const power = 255 * sstep(5, 1.8, h), radius = 1.8 + h * 0.67;
      const x = l.x - map.x0 - 0.5, z = l.z - map.z0 - 0.5;
      for (let j = Math.max(0, Math.ceil(z - radius)); j <= Math.min(m - 1, z + radius); j++) {
        for (let i = Math.max(0, Math.ceil(x - radius)); i <= Math.min(m - 1, x + radius); i++) {
          const a = Math.max(0, 1 - ((i - x) ** 2 + (j - z) ** 2) / (radius * radius)), k = j * m + i;
          glow[k] = Math.min(255, glow[k] + power * a * a * a);
        }
      }
    }
    pool.needsUpdate = true;
  }
  // A one-bit occupancy map avoids submitting blades in the sea, on roads
  // and inside buildings. Spells can suppress grass but never add more than
  // the authored ground allowed. Keep this conservative mask across resets.
  const stride = Math.ceil(n / 32);
  let grass;
  function recordGrass(kind) {
    grass = new Uint32Array(n * stride);
    for (let j = 0, k = 3; j < n; j++) for (let i = 0; i < n; i++, k += 4) {
      if (kind[k] || paving[k >>> 1]) grass[j * stride + (i >>> 5)] |= 1 << (i & 31);
    }
  }
  function canGrow(x, z, size) {
    if (!grass) return true;
    // Include neighbouring texels for the linearly interpolated edge.
    // The decorative skirt uses the nearest full column of meadow. Keep
    // it off the sea and continue to reject everything beyond the skirt.
    if (x + size < -map.size / 2 - 3.75 || x > map.size / 2 + 4.25) return false;
    const i0 = Math.min(n - 2, Math.max(0, Math.floor((x - map.x0) / cell - 0.51)));
    const j0 = Math.max(0, Math.floor((z - map.z0) / cell - 0.51));
    const i1 = Math.max(1, Math.min(n - 1, Math.ceil((x + size - map.x0) / cell - 0.49)));
    const j1 = Math.min(n - 1, Math.ceil((z + size - map.z0) / cell - 0.49));
    if (i0 > i1 || j0 > j1) return false;
    const first = i0 >>> 5, last = i1 >>> 5;
    const lo = -1 << (i0 & 31), hi = -1 >>> (31 - (i1 & 31));
    for (let w = first; w <= last; w++) {
      const bits = (w === first ? lo : -1) & (w === last ? hi : -1);
      for (let j = j0; j <= j1; j++) if (grass[j * stride + w] & bits) return true;
    }
    return false;
  }
  const contacts = [];
  let treeCount = 0, partCount = 0, buildingsRevision = -1, nativeRevision = -1, treeRevision = -1;

  function add(source, tree) {
    const { x, z } = source;
    const c = tree ? 1 : source.ax[0], s = tree ? 0 : source.ax[8];
    const halfW = tree ? 0 : source.w * 0.5, halfD = tree ? 0 : source.d * 0.5;
    // A broad patch of shade follows the canopy away from the sun. Keep
    // the darkest patch at the trunk, even on a steep hillside.
    const sun = uniforms.uSun.value;
    const canopy = tree ? Math.min(5.47, 1.29 + source.r * 0.96) : 0;
    const shift = tree ? Math.min(source.h * 0.21, source.r * 0.86) : 0;
    const radius = tree ? Math.min(2.65, 0.75 + source.r * 0.42) : Math.min(1.65, 0.67 + source.h * 0.35);
    const darkness = tree ? 0.52 : Math.min(0.47, 0.27 + source.h * 0.08);
    const hx = tree ? canopy + shift * Math.abs(sun.x) : source.px + radius;
    const hz = tree ? canopy + shift * Math.abs(sun.z) : source.pz + radius;
    const i0 = Math.max(0, Math.floor((x - hx - map.x0) / cell)), i1 = Math.min(n - 1, Math.ceil((x + hx - map.x0) / cell));
    const j0 = Math.max(0, Math.floor((z - hz - map.z0) / cell)), j1 = Math.min(n - 1, Math.ceil((z + hz - map.z0) / cell));
    const samples = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = map.x0 + (i + 0.5) * cell - x, dz = map.z0 + (j + 0.5) * cell - z;
      const a = Math.max(0, Math.abs(dx * c - dz * s) - halfW);
      const b = Math.max(0, Math.abs(dx * s + dz * c) - halfD);
      const d = Math.sqrt(a * a + b * b);
      let weight = darkness * sstep(radius, 0, d);
      if (tree) {
        const d2 = ((dx + sun.x * shift) ** 2 + (dz + sun.z * shift) ** 2) / (canopy * canopy);
        weight = Math.max(weight, 0.39 * sstep(1, 0, d2));
      }
      if (!weight) continue;
      const grain = 1 + 0.15 * noise((x + dx) * 0.93, (z + dz) * 0.93);
      const v = Math.round(255 * weight * grain);
      // 21-bit cell index and 8-bit shadow ink.
      if (v) samples.push(((j * n + i) << 8) | v);
    }
    if (samples.length) contacts.push({
      source, samples: new Uint32Array(samples), visible: false,
      box: [x - hx, z - hz, x + hx, z + hz],
    });
  }
  function gather(world, parts) {
    contacts.length = 0;
    shade.fill(0);
    if (parts) for (const p of parts.values()) {
      if (!p.solid || !p.flat || p.h < 0.18) continue;
      const ground = world.ground(p.x, p.z);
      if (p.bottom <= ground + 0.34 && p.top >= ground + 0.04) add(p, false);
    }
    for (let i = 1; i < world.trees.length; i++) {
      const t = world.trees[i];
      if (Math.abs(t.y - world.ground(t.x, t.z)) < 0.65) add(t, true);
    }
    treeCount = world.trees.length;
    partCount = parts?.size ?? 0;
  }
  function sync(world, write, upload) {
    const ctx = world.vale;
    if (!ctx) return;
    const wear = uniforms.tValeWear.value;
    if (ctx.buildings?.lots && !wear.userData.doorPatch) doorstepWear(world, wear, map);
    if (!grass) {
      recordGrass(uniforms.tKind.value.image.data);
      if (ctx.scene) grassFringe(ctx.scene, fringe);
    }
    const d = ctx.destruction, v = ctx.vegetation;
    if (v?.skyline && skyline.userData.baked !== (v.skylineRevision ?? 0)) {
      skylineShade(skyline, v.skyline, uniforms.uSun.value);
      skyline.userData.baked = v.skylineRevision ?? 0;
    }
    lightGround(world, d);
    const rebuild = treeCount !== world.trees.length || partCount !== (d?.parts?.size ?? 0);
    if (!rebuild && buildingsRevision === d?.revision && nativeRevision === d?.nativeRevision && treeRevision === v?.revision) return;
    buildingsRevision = d?.revision;
    nativeRevision = d?.nativeRevision;
    treeRevision = v?.revision;
    if (rebuild) {
      for (const c of contacts) for (const a of c.samples) { shade[a >>> 8] = 0; write(a >>> 8); }
      gather(world, d?.parts);
    }
    const changed = [];
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of contacts) {
      const visible = !c.source.broken && !c.source.detached && (!c.source.down || !!c.source.stump);
      if (visible === c.visible) continue;
      c.visible = visible;
      changed.push(c);
      box[0] = Math.min(box[0], c.box[0]); box[1] = Math.min(box[1], c.box[1]);
      box[2] = Math.max(box[2], c.box[2]); box[3] = Math.max(box[3], c.box[3]);
      if (!visible) for (const a of c.samples) shade[a >>> 8] = 0;
    }
    if (!changed.length && !rebuild) return;
    for (const c of contacts) if (c.visible) {
      if (c.box[2] < box[0] || c.box[0] > box[2] || c.box[3] < box[1] || c.box[1] > box[3]) continue;
      for (let i = 0; i < c.samples.length; i++) {
        const a = c.samples[i], k = a >>> 8;
        shade[k] = Math.max(shade[k], a & 255);
      }
    }
    for (const c of changed) for (const a of c.samples) write(a >>> 8);
    if (rebuild) upload();
    else if (box[2] - box[0] <= 96 && box[3] - box[1] <= 96) upload(box);
    else if (changed.length > 64) upload();
    else for (const c of changed) upload(c.box);
  }
  return { paving, shade, sync, canGrow, registerLamp, paved() { tex.needsUpdate = true; } };
}
