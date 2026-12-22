// Bellwater's height field is independent of the renderer. The baked one-metre
// base is immutable. Building pads and half-metre spell edits live in world.js.
import { BROOK, COAST, CROSSINGS, FORDS, RIVER, ROADS, SITES } from './layout.js';
import { noise } from '../noise.js';

const SEA = -0.14;
// The Hushwood spring sits between the raised timber walk and the north
// cabin. Its shallow margin is much softer than the larger river banks.
export const SPRING = { x: -19, z: -183.15, rx: 4.2, rz: 3.35, level: 17.76 };
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const mix = (a, b, t) => a + (b - a) * t;
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const run = Math.hypot(2.6, 5);
const chute = { dx: -2.6 / run, dz: 5 / run, width: 13, run };
export const FALLS = [
  { ...chute, x: -200.4, z: -193, top: 35, bottom: 20 },
  { ...chute, x: -194.16, z: -205, top: 43, bottom: 35 },
];

// Coarse buckets keep the cost of measuring the roads independent of how
// many are added elsewhere on the map. The same index serves the rivers.
const BIN = 32;
function segments(lines, reach) {
  const bins = new Map();
  for (const points of lines) {
    let along = 0;
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [ex, ez] = points[i];
      const dx = ex - x, dz = ez - z, length = Math.hypot(dx, dz);
      if (!length) continue;
      const seg = { x, z, dx, dz, scale: 1 / (length * length), length, along };
      for (let u = Math.floor((Math.min(x, ex) - reach) / BIN); u <= Math.floor((Math.max(x, ex) + reach) / BIN); u++) {
        for (let v = Math.floor((Math.min(z, ez) - reach) / BIN); v <= Math.floor((Math.max(z, ez) + reach) / BIN); v++) {
          const key = u + 1024 * v;
          if (!bins.has(key)) bins.set(key, []);
          bins.get(key).push(seg);
        }
      }
      along += length;
    }
  }
  return bins;
}
function distance(bins, x, z, projection) {
  const list = bins.get(Math.floor(x / BIN) + 1024 * Math.floor(z / BIN));
  if (!list) return 1e4;
  let best = 1e8;
  for (let i = 0; i < list.length; i++) {
    const s = list[i], u = x - s.x, v = z - s.z;
    const t = clamp((u * s.dx + v * s.dz) * s.scale);
    const a = u - s.dx * t, b = v - s.dz * t, d = a * a + b * b;
    if (d < best) {
      best = d;
      if (projection) projection.s = s.along + s.length * t;
    }
  }
  return Math.sqrt(best);
}
// Round the bends without moving bridge decks or fords away from their
// approaches. Leave the centre of every authored road walkable.
function easeRoad(line) {
  const result = [line[0]];
  for (let i = 1; i < line.length - 1; i++) {
    const [x, z] = line[i];
    if ([...CROSSINGS, ...FORDS].some(p => Math.hypot(x - p.x, z - p.z) < 2)) {
      result.push(line[i]);
      continue;
    }
    const [ax, az] = line[i - 1], [bx, bz] = line[i + 1];
    const a = Math.min(0.32, 3.5 / Math.hypot(ax - x, az - z));
    const b = Math.min(0.32, 3.5 / Math.hypot(bx - x, bz - z));
    for (let k = 0; k <= 4; k++) {
      const t = k / 4, u = a * (1 - t) ** 2, v = b * t * t;
      result.push([x + u * (ax - x) + v * (bx - x), z + u * (az - z) + v * (bz - z)]);
    }
  }
  result.push(line[line.length - 1]);
  return result;
}
const roads = segments(ROADS.map(easeRoad), 8), river = segments([RIVER], 55);
const brook = segments([BROOK], 45), coast = segments([COAST], 48);
// Reject empty 4m squares once instead of testing their 64 half-metre
// probes against every nearby road. The extra half-diagonal covers even
// the corners of the square. The wider 8m road bins include this margin.
export function roadCells(map) {
  const n = map.size / 4, cells = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = map.x0 + 4 * i + 2, z = map.z0 + 4 * j + 2;
    if (distance(roads, x, z) < 7) cells[j * n + i] = 1;
  }
  return cells;
}
export function pathAt(x, z) {
  const d = distance(roads, x, z);
  if (d > 4) return 0;
  const grain = 0.35 * noise(x * 0.25, z * 0.25 + 7) + 0.23 * noise(x * 0.76, z * 0.76);
  return smooth(2.8, 1.58, d + grain);
}

// Signed distance to the shore. The parity test matters around Saltwind's
// headland, where a vertical line intersects the shore three times.
function shore(x, z) {
  if (z < -40 || (x < 140 && z < 108)) return 100;
  if (x < -400) return 209 - z;
  if (x > 425) {
    // Shape the coast outside the atlas. Keep the tip inside 24 m so
    // the last coarse strip is deep before horizonWater stretches it.
    const rock = 9 * noise(x * .021, 2) + 5 * noise(x * .032, 5);
    const point = 18 * smooth(598, 641, x) * (1 - smooth(659, 718, x));
    const edge = 8 + rock + point + 13 * smooth(775, 875, x);
    return smooth(425, 498, x) * Math.min(24, Math.max(0, edge)) - z;
  }
  let land = true;
  for (let i = 1; i < COAST.length; i++) {
    const a = COAST[i - 1], b = COAST[i];
    if ((a[0] > x) !== (b[0] > x) && a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]) < z) land = !land;
  }
  const d = Math.min(48, distance(coast, x, z));
  return (land ? d : -d) + 1.3 * noise(x * 0.07, z * 0.07) + 0.45 * noise(x * 0.27, z * 0.27);
}

const siteHeights = { bellbridge: 4.7, copper: 21.6, academy: 16, cider: 9, saltwind: 1.6, inn: 6, hushwood: 18, star: 37 };
const aprons = { copper: 2.54, hushwood: 2.5, star: 3.66, inn: 2.4 };
const towns = Object.values(SITES).map(p => ({
  ...p, y: siteHeights[p.id], ir2: 1 / (p.r * p.r), reach: aprons[p.id] ?? 2.08,
}));
// Height, falloff and aspect of the spurs that separate the routes.
const hills = [
  [-287,-182,116,119,18], [-101,-212,96,93,14], [125,-225,117,91,12],
  [-183,-126,96,84,10], [-1,-170,63,84,6], [165,-192,76,98,11],
  [266,-115,92,123,15], [62,-96,87,66,11], [-64,-114,47,69,9],
  [-245,-30,92,63,10], [-109,-25,55,47,6], [-154,69,82,66,5],
  [129,-24,59,54,7], [223,4,66,72,6], [60,4,50,34,4],
  [-63,56,54,47,4.5], [-176,162,68,58,5], [-101,111,32,46,6],
  [-249,165,70,63,7], [-9,132,45,52,5], [19,173,57,59,9],
  [76,223,48,44,7], [105,110,36,25,2.5], [245,169,50,50,7],
  // Beyond the old edges: clear of the original rectangle by their width (x) and depth (z) plus a margin.
  [-400,-120,50,80,12], [-420,60,40,60,8], [-410,-300,40,60,9],
  [-390,-430,60,60,10], [-180,-450,80,60,12], [260,-440,90,70,14], [60,-500,70,50,10],
].map(([x,z,w,d,h]) => ({x,z,h,iw:1/(w*w),id:1/(d*d)}));
// Bake cells visit the same few hills repeatedly. Keep their exact order
// and include every hill within the largest possible noise warp. Beyond
// the editable field retain the full list for the horizon sampler.
// The 64 m cells start on the same lattice as before (-448 + 128 = -320), so the old valley keeps its lists.
const HX0 = -448, HX1 = 448, HZ0 = -576, HZ1 = 320, HCX = (HX1 - HX0) / 64;
const hillBins = Array.from({ length: HCX * (HZ1 - HZ0) / 64 }, (_, i) => {
  const x = HX0 + (i % HCX) * 64 + 32, z = HZ0 + Math.floor(i / HCX) * 64 + 32;
  // Each signed Perlin gradient is bounded by 2, noise scales by 1.4.
  return hills.filter(h => Math.abs(h.x - x) <= 32 + 9 + 1 / Math.sqrt(h.iw) &&
    Math.abs(h.z - z) <= 32 + 18 + 1 / Math.sqrt(h.id));
});
function hillsAt(x, z) {
  const n = noise(x * 0.011 + 2, z * 0.011);
  const detail = noise(x * 0.032 + 7, z * 0.032);
  const grain = noise(x * 0.089, z * 0.089 + 4);
  const north = smooth(-90, -278, z), west = smooth(-135, -273, x);
  let y = 6.1 + north * 20 + west * 5 + 2.7 * n + 0.9 * detail + 0.23 * grain;
  const px = x + detail * 3.2, pz = z + n * 6.1;
  const local = x >= HX0 && x < HX1 && z >= HZ0 && z < HZ1
    ? hillBins[Math.floor((x - HX0) / 64) + Math.floor((z - HZ0) / 64) * HCX] : hills;
  for (let i = 0; i < local.length; i++) {
    const h = local[i], dx = px - h.x, dz = pz - h.z;
    const v = 1 - dx * dx * h.iw - dz * dz * h.id;
    if (v > 0) y += h.h * v * v;
  }
  const cap = smooth(-227, -355, z), wall = smooth(240, 375, Math.abs(x)) * smooth(209, -10, z);
  const rim = cap + wall - cap * wall;
  if (rim) y += rim * (44 + 19 * n + 6 * detail + 1.4 * grain + 30 * noise(x * 0.007, z * 0.007 + 22));
  for (let i = 0; i < towns.length; i++) {
    const p = towns[i], dx = x - p.x, dz = z - p.z, r2 = (dx * dx + dz * dz) * p.ir2;
    if (r2 < 21) {
      const reach = p.reach + 0.32 * n + 0.16 * detail;
      y = mix(p.y + 0.16 * n + 0.09 * detail + 0.045 * grain, y, smooth(0.91, reach, Math.sqrt(r2)));
    }
  }
  // The library stands on the southwestern spur, beyond the level main
  // court. Let the hill carry its corners and meet the rear steps partway.
  if (x > 117 && x < 215 && z > -89 && z < -21) {
    const dx = x - 166, dz = z + 55;
    const edge = smooth(14.5, 33.5, Math.sqrt(0.48 * dx * dx + dz * dz));
    y = mix(15.75 + 0.16*n + 0.09*detail + 0.045*grain, y, edge);
    // Cut a shallow flight down to the garden. The steps in
    // buildings-academy.js take their height from the foot of this dip.
    const c = Math.cos(2.72), s = Math.sin(2.72);
    const across = Math.abs(c * dx - s * dz), down = -s * dx - c * dz;
    if (down > 10 && across < 13) {
      const grade = 15.6 - 4 * smooth(9, 21.5, down);
      y = mix(y, Math.min(y, grade), smooth(13, 3.5, across));
    }
  }
  // The eastern trail descends 21m between the orchard terrace and the
  // Academy. Spread the grade over the whole neck between the two sites.
  if (x > 102 && x < 231 && z > -205 && z < -121) {
    const t = clamp((z + 196) / 64);
    const slope = (t < 0.2 ? 2.5*t*t : t > 0.8 ? 0.8 - 2.5*(1-t)*(1-t) : t - 0.1) / 0.8;
    const track = 160 + 20 * t;
    const apron = smooth(46, 8, Math.abs(x - track)) * smooth(-205, -196, z) * smooth(-121, -132, z);
    y = mix(y, 37 - 21 * slope + 0.12*n + 0.06*detail, apron);
  }
  return y;
}

// Water uses a continuous profile even at the joins between segments.
// Reaches through settlements are level so that both banks meet their bridge.
function riverHeight(x, z) {
  const a = x + z;
  if (z < -180) {
    // The eastern wall recedes behind the mill, leaving its back door on
    // the lower terrace. Keep the full sheet of water at the lip intact.
    let rise = 0;
    for (let i = 0; i < FALLS.length; i++) {
      const f = FALLS[i], t = (x - f.x) * f.dx + (z - f.z) * f.dz;
      const bank = Math.max(0, (x - f.x) * f.dz - (z - f.z) * f.dx - 7);
      rise += (f.top - f.bottom) * smooth(f.run + 0.65 * bank, 0, t + 2 * bank);
    }
    return FALLS[0].bottom + rise * smooth(-180, -188, z) + 9 * smooth(-227,-345,z);
  }
  return 20 - 9 * smooth(-320, -224, a) - 4.9 * smooth(-194, -116, a)
    - 3.1 * smooth(-78, -44, a) - 1.7 * smooth(35, 107, a) - 1.44 * smooth(139, 255, a);
}
const brookHeight = z => 5.8 - 4.3 * smooth(67, 141, z) - 1.64 * smooth(163, 235, z);
const projection = { s: 0 };
function fordPositions(channel, isBrook) {
  const positions = [];
  for (const p of [...CROSSINGS, ...FORDS]) {
    if (!!p.brook !== isBrook) continue;
    distance(channel, p.x, p.z, projection);
    positions.push(projection.s + (p.id ? 11 : 0));
  }
  return positions;
}
const riverFords = fordPositions(river, false), brookFords = fordPositions(brook, true);
function fordDepth(s, positions, depth) {
  let d = 99;
  for (let i = 0; i < positions.length; i++) d = Math.min(d, Math.abs(s - positions[i]));
  return mix(0.2, depth, smooth(3.8, 9, d));
}

function sample(x, z, out) {
  const sea = shore(x, z);
  if (sea < -10) { out.y = SEA - 3.4; out.water = SEA; return; }
  let y = hillsAt(x, z), water = SEA;
  if (sea < 42) {
    const beach = SEA + (sea < 0 ? 0.34 * sea : Math.min(1.7, sea * 0.21));
    y = mix(beach, y, smooth(4, 42, sea));
  }
  const main = distance(river, x, z, projection);
  const side = main >= 48 && z > 12 ? distance(brook, x, z, projection) : 1e4;
  if (main < 48 || side < 36) {
    const creek = side < main, d = creek ? side : main;
    const level = creek ? brookHeight(z) : riverHeight(x, z);
    const noiseWidth = 0.46 * noise(x * 0.094 + 4, z * 0.094) + 0.16 * noise(x * 0.36, z * 0.36);
    const width = creek ? 2.65 + 1.5 * smooth(72, 61, z) : 6 + 0.5 * smooth(-142, -165, z)
      + smooth(-39, -23, z) + 1.2 * smooth(71, 131, z);
    const edge = d - width - noiseWidth;
    const relief = creek ? 1.22 : 1.62;
    const depth = creek ? fordDepth(projection.s, brookFords, 0.38) : fordDepth(projection.s, riverFords, 0.84);
    const bank = edge < 0 ? -depth * smooth(0, creek ? -1.9 : -2.9, edge) : relief * smooth(0, creek ? 3.7 : 4.8, edge);
    const cut = mix(level + bank, y, smooth(5, creek ? 30 : 38, edge));
    // A delta can only lower the beach at the waterline. Blending the two
    // profiles there would raise a thin berm and close the river mouth.
    y = mix(Math.min(y, cut), cut, smooth(0, 9, sea));
    water = mix(SEA, level, smooth(creek ? 29 : 37, 6, edge));
    if (edge > 5 && sea > 0) y = Math.max(y, water + 0.9 * smooth(0, 9, sea));
  }
  if (Math.abs(x - SPRING.x) < 22 && Math.abs(z - SPRING.z) < 20) {
    const u = (x - SPRING.x) / SPRING.rx, v = (z - SPRING.z) / SPRING.rz;
    const shelf = (Math.sqrt(u * u + v * v) - 1) * 3.8 + 0.38 * noise(x * 0.34, z * 0.34);
    // Keep a level water surface beyond the bank for coarse water meshes.
    water = mix(water, SPRING.level, smooth(14, 4, shelf));
    if (shelf < 1.2) {
      const bed = SPRING.level - 0.37 * smooth(0, -2.2, shelf);
      const bank = mix(bed, y, smooth(0, 1.2, shelf));
      y = mix(bank, y, smooth(0, 0.3, pathAt(x, z)));
    }
  }
  out.y = y;
  out.water = water;
}

// One metre samples are shared by simulation and graphics. The cache is
// allocated only for this map. Outside it, draw the distant hills directly.
// The grid covers the whole MAP (see air.js), which begins at (HX0, HZ0).
const NX = HX1 - HX0 + 1, NZ = HZ1 - HZ0 + 1;
let base, levels;
const tmp = { y: 0, water: 0 };
function bake() {
  base = new Float32Array(NX * NZ);
  levels = new Float32Array(NX * NZ);
  for (let j = 0, k = 0; j < NZ; j++) {
    for (let i = 0; i < NX; i++, k++) {
      sample(i + HX0, j + HZ0, tmp);
      base[k] = tmp.y;
      levels[k] = tmp.water;
    }
  }
}
function read(x, z, field) {
  const u = x - HX0, v = z - HZ0, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) {
    sample(x, z, tmp);
    return field === levels ? tmp.water : tmp.y;
  }
  const k = j * NX + i, fx = u - i, fz = v - j;
  return mix(mix(field[k], field[k + 1], fx), mix(field[k + NX], field[k + NX + 1], fx), fz);
}
export function height(x, z) { if (!base) bake(); return read(x, z, base); }
export function waterAt(x, z) { if (!base) bake(); return read(x, z, levels); }
export function waterDepth(x, z) { return waterAt(x, z) - height(x, z); }
