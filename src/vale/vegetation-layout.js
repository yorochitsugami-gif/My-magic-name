// Permanent placements. Generation and interaction are identical on all hardware.
// Small ground plants and the silhouette beyond the map never affect the match.
import { noise, rng } from '../noise.js';
import { BOUNDS, OLD_BOUNDS, SITES, ROADS, RIVER, BROOK } from './layout.js';
import { FALLS } from './terrain.js';
import { coverQuery } from './vegetation-cover.js';
import { crownSpheres } from './vegetation-models.js';
import { garden } from './vegetation-garden.js';

const TAU = Math.PI * 2;
const clamp = (x) => Math.max(0, Math.min(x, 1));
const sq = (x) => x * x;
const CELL = 16;
const cell = (x) => Math.floor(x / CELL);
const key = (x, z) => z * 4096 + x;

// Centre-indexed grid. Short-range queries borrow a temporary array; a small
// ring allows nested queries from callbacks such as a ray test while steering.
export function makeIndex() {
  const map = new Map(),
    scratch = Array.from({ length: 8 }, () => []);
  let largest = 0,
    turn = 0;
  function add(p) {
    largest = Math.max(largest, p.r ?? 0);
    const i = key(cell(p.x), cell(p.z));
    let list = map.get(i);
    if (!list) map.set(i, (list = []));
    list.push(p);
  }
  function move(p, x, z) {
    const before = key(cell(x), cell(z));
    if (before === key(cell(p.x), cell(p.z))) return;
    const list = map.get(before);
    const i = list?.indexOf(p) ?? -1;
    if (i !== -1) {
      list[i] = list[list.length - 1];
      list.pop();
      if (!list.length) map.delete(before);
    }
    add(p);
  }
  function blocked(x, z, r = 0.4) {
    const d = r + largest,
      x1 = cell(x + d),
      z1 = cell(z + d);
    for (let i = cell(x - d); i <= x1; i++)
      for (let j = cell(z - d); j <= z1; j++) {
        const list = map.get(key(i, j));
        if (list)
          for (let k = 0; k < list.length; k++) {
            const p = list[k];
            if (!p.tree?.down && sq(x - p.x) + sq(z - p.z) < sq(r + p.r)) return true;
          }
      }
    return false;
  }
  function segment(x, z, u, v, r = 5) {
    const out = scratch[turn++ & 7];
    out.length = 0;
    if (!Number.isFinite(x + z + u + v + r)) return out;
    const d = r + largest,
      x1 = cell(Math.max(x, u) + d),
      z0 = cell(Math.min(z, v) - d),
      z1 = cell(Math.max(z, v) + d);
    const dx = u - x,
      dz = v - z,
      inv = 1 / (dx * dx + dz * dz || 1);
    const long = Math.abs(dx) > CELL * 2 && Math.abs(dz) > CELL * 2;
    for (let i = cell(Math.min(x, u) - d); i <= x1; i++) {
      let start = z0,
        end = z1;
      if (long) {
        // Only visit rows reached by the ray as it crosses this column.
        // Expand the slab by the largest radius before clipping the ray.
        const a = z + dz * clamp((i * CELL - d - x) / dx);
        const b = z + dz * clamp(((i + 1) * CELL + d - x) / dx);
        start = cell(Math.min(a, b) - d);
        end = cell(Math.max(a, b) + d);
      }
      for (let j = start; j <= end; j++) {
        const list = map.get(key(i, j));
        if (list)
          for (let k = 0; k < list.length; k++) {
            const p = list[k],
              px = p.x - x,
              pz = p.z - z,
              h = clamp((px * dx + pz * dz) * inv);
            if (sq(px - dx * h) + sq(pz - dz * h) <= sq(r + (p.r ?? 0))) out.push(p);
          }
      }
    }
    return out;
  }
  return { add, move, blocked, segment, near: (x, z, r = 4) => segment(x, z, x, z, r) };
}

// Broad phase for parcels and roads. Few narrow stalls, fences or road
// segments are ever relevant to a proposed trunk position.
function exclusion(buildings, roads) {
  const tiles = new Map();
  function reserve(x, z, hx, hz, test) {
    const x1 = cell(x + hx + 8),
      z1 = cell(z + hz + 8);
    for (let i = cell(x - hx - 8); i <= x1; i++)
      for (let j = cell(z - hz - 8); j <= z1; j++) {
        const k = key(i, j);
        if (!tiles.has(k)) tiles.set(k, []);
        tiles.get(k).push(test);
      }
  }
  for (const { x, z, hx, hz } of [...(buildings?.footprints ?? []), ...(roads?.footprints ?? [])]) {
    if (!Number.isFinite(x + z + hx + hz)) continue;
    reserve(x, z, hx, hz, (a, b, pad) => Math.abs(a - x) < hx + pad && Math.abs(b - z) < hz + pad);
  }
  for (const route of ROADS)
    for (let k = 1; k < route.length; k++) {
      const [x, z] = route[k - 1],
        [u, v] = route[k],
        dx = u - x,
        dz = v - z,
        inv = 1 / (dx * dx + dz * dz || 1);
      reserve((x + u) / 2, (z + v) / 2, Math.abs(dx) / 2 + 2, Math.abs(dz) / 2 + 2, (a, b, pad) => {
        const h = clamp(((a - x) * dx + (b - z) * dz) * inv);
        return sq(a - x - dx * h) + sq(b - z - dz * h) < sq(2.1 + pad);
      });
    }
  return (x, z, pad) => {
    const list = tiles.get(key(cell(x), cell(z)));
    if (list) for (const test of list) if (test(x, z, pad)) return true;
    return false;
  };
}

function forest(x, z) {
  // The northern fold forms a pine belt. Along the east ridge there is a
  // second, thinner wood. Leave the southern road and the river flats open.
  const edge = noise(x * 0.028 + 12, z * 0.027) * 0.25;
  const glade = (cx, cz, w, h) => clamp(1.4 - sq((x - cx) / w) - sq((z - cz) / h) + edge);
  return Math.max(
    glade(-22, -152, 112, 59),
    glade(-17, -213, 142, 41),
    glade(-267, -128, 48, 102),
    glade(262, -70, 54, 102),
    glade(106, 8, 43, 32),
    glade(-112, 48, 25, 19),
    glade(-176, 184, 34, 24),
    glade(-49, 44, 27, 21),
    glade(287, 5, 27, 24),
    glade(-100, -34, 47, 22) * 0.7,
    glade(53, -104, 28, 29) * 0.75,
  );
}
const plots = [
  // Ordered rows by the apple press and the hilltop observatory.
  { kind: 'apple', x: -246, z: 44, cols: 7, rows: 9, dx: 7.3, dz: 7.8, angle: 0.29 },
  { kind: 'apple', x: -180, z: 96, cols: 6, rows: 5, dx: 6.8, dz: 7.2, angle: -0.7 },
  { kind: 'apple', x: 124, z: -211, cols: 5, rows: 4, dx: 7.4, dz: 7.4, angle: -0.15 },
  { kind: 'apple', x: 173, z: -205, cols: 4, rows: 4, dx: 7.4, dz: 7.4, angle: 0.35 },
  { kind: 'poplar', x: -219, z: 79, cols: 1, rows: 8, dx: 6, dz: 5.5, angle: 0.55 },
  { kind: 'poplar', x: -178, z: 40, cols: 1, rows: 7, dx: 6, dz: 5.8, angle: -0.52 },
  { kind: 'poplar', x: 206, z: -50, cols: 1, rows: 7, dx: 6, dz: 6.2, angle: 0.47 },
  { kind: 'sunflower', x: -176, z: 60, cols: 22, rows: 24, dx: 0.8, dz: 0.94, angle: -0.27 },
  { kind: 'sunflower', x: -195, z: 84, cols: 23, rows: 17, dx: 0.77, dz: 0.94, angle: 0.22 },
  { kind: 'sunflower', x: -211, z: 21, cols: 20, rows: 20, dx: 0.81, dz: 0.94, angle: -0.25 },
  { kind: 'sunflower', x: -160, z: 117, cols: 13, rows: 19, dx: 0.85, dz: 1.01, angle: -0.7 },
];
function treeDimensions(kind, R) {
  if (kind === 'apple') return [4.4 + R() * 1.6, 2.2 + R() * 0.7];
  if (kind === 'pine') return [10.5 + R() * 7.5, 2.1 + R() * 1.9];
  if (kind === 'poplar') return [9 + R() * 3, 1.1 + R() * 0.5];
  return [7.6 + R() * 4.8, 3.1 + R() * 1.8];
}

export function plantVale(ctx) {
  const { world, buildings, roads } = ctx;
  const excluded = exclusion(buildings, roads);
  const occupied = makeIndex(),
    canopy = makeIndex(),
    movement = makeIndex();
  const plotsPlaced = makeIndex(),
    models = [],
    plants = [],
    live = [],
    skyline = [];
  // Seeded passes that predate the expansion keep the original rectangle, so their placements do not move.
  const { x0, x1, z0, z1 } = OLD_BOUNDS;
  const level = (x, z) => world.waterAt?.(x, z) ?? world.water;
  const valid = (x, z, d = 1) => !excluded(x, z, d) && world.ground(x, z) > level(x, z) + 0.16;
  const sites = Object.values(SITES);
  const nearSite = (x, z, scale) => sites.some((s) => sq(x - s.x) + sq(z - s.z) < sq(s.r * scale));
  const slope = (x, z) =>
    Math.max(
      Math.abs(world.ground(x - 1, z) - world.ground(x + 1, z)),
      Math.abs(world.ground(x, z - 1) - world.ground(x, z + 1)),
    );
  const shapes = makeIndex();
  const collide = (p, shape) => {
    movement.add(p);
    shapes.add(shape);
    if (shape.tree) {
      shape.collider = p;
      shape.trunkHeight = p.h;
    }
    world.colliders.push(p);
  };
  for (const c of world.colliders) movement.add(c);
  if (!world.trees.length) world.trees.push(null);
  function object(kind, x, y, z, h, r, R) {
    // Keep the record shape stable through falls, digs and resets. Adding
    // fields during combat slows the loop that regroups thousands per pan.
    const item = {
      kind,
      x,
      y,
      z,
      h,
      r,
      yaw: R() * TAU,
      tone: R(),
      width: 0.87 + R() * 0.21,
      seed: R(),
      tree: null,
      part: 0,
      logUntil: 0,
      indexX: x,
      indexZ: z,
      lean: null,
      mound: null,
      trunk: 0,
      standingClumps: null,
      anchor: false,
      shoreline: false,
      omit: false,
      hide: false,
      homeY: y,
      homeClumpY: null,
      topple: 0,
      dirX: 0,
      dirZ: 0,
      tier: -1,
      batch: null,
      slot: 0,
      set: null,
    };
    models.push(item);
    return item;
  }
  function tree(kind, x, z, R, forced = null, far = false, scale = 1) {
    const [h0, r0] = treeDimensions(kind, R),
      h = forced?.height ?? h0 * scale,
      r = forced?.spread ?? r0 * Math.sqrt(scale);
    if (!forced && !far && (!valid(x, z, 0.9 + r * 0.51) || slope(x, z) > 1.13 || occupied.blocked(x, z, r * 0.83))) return;
    const y = forced?.baseY ?? world.ground(x, z);
    if (!Number.isFinite(y) || y < level(x, z)) return;
    const obj = object(kind, x, y, z, h, r, R);
    if (far) {
      obj.anchor = true;
      skyline.push(obj);
      return;
    }
    const pine = kind === 'pine',
      poplar = kind === 'poplar';
    // spell queries use the same clump format as Meadow trees
    const clumps = crownSpheres(obj);
    const radii = kind === 'apple' ? r * 0.104 : poplar ? 0.21 : pine ? r * 0.115 : 0.121 * r;
    const state = {
      id: world.trees.length,
      x,
      y,
      z,
      h,
      r,
      kind: pine ? 'pine' : 'tree',
      parts: [],
      clumps,
      burnt: 0,
      frost: 0,
      burning: 0,
      shake: 0,
      warm: 0,
      down: false,
      gone: false,
      stump: 0,
    };
    obj.tree = state;
    if (forced?.moundId) obj.mound = ctx.destruction?.parts?.get(forced.moundId) ?? null;
    if (forced?.leanZ || forced?.leanX) obj.lean = [forced.leanX ?? 0, forced.leanZ ?? 0];
    obj.standingClumps = clumps;
    obj.anchor = forced?.baseY != null;
    obj.trunk = radii;
    obj.topple = 0;
    live.push(obj);
    canopy.add(state);
    world.trees.push(state);
    if (forced?.collide !== false) collide({ x, z, r: radii, h: h * (pine ? 0.96 : 0.73), tree: state }, obj);
    occupied.add({ x, z, r: r * 0.89 });
    return obj;
  }
  const R = rng(58049);
  for (const t of [...(buildings?.trees ?? []), ...(roads?.trees ?? [])]) tree(t.kind ?? 'oak', t.x, t.z, R, t);
  // Follow the lip in stream coordinates, preserving the open middle of the
  // water curtain and the flume. The largest slabs are rooted in bedrock.
  const stoneRng = rng(67231);
  for (const f of FALLS)
    for (const [along, across, cy, r, ry] of [
      [0.2, -16.9, 12.5, 3.78, 4.85],
      [2.1, -13.4, 8.4, 3.54, 6.58],
      [0.5, -9.24, 11, 3.1, 5.94],
      [3.4, -8.36, 4.83, 2.6, 5.35],
      [5.3, -14.6, 1.4, 2.46, 3.6],
      [6.2, -10.4, 1.16, 2.74, 2.16],
      [7.1, -7.39, 0.16, 1.86, 1.79],
      [8.9, -5.8, -0.21, 1.17, 0.83],
      [9.5, -7.74, 0.54, 1.07, 0.61],
      [-2.2, 8.39, 10.7, 2.56, 5.34],
      [0.52, 9.3, 5.31, 3.36, 7.29],
      [2.8, 10.4, 2.41, 2.44, 4.22],
      [4.56, 8.14, 0.57, 2.55, 3.53],
      [6.45, 9.21, 0.41, 1.93, 2.13],
      [7.5, 6.44, -0.22, 1.03, 0.69],
    ]) {
      const scale = (f.top - f.bottom) / 15;
      const h = ry * scale,
        y = f.bottom + cy * scale;
      const d = scale < 0.8 ? -across : across;
      const x = f.x + f.dx * along + f.dz * d,
        z = f.z + f.dz * along - f.dx * d;
      const ground = world.ground(x, z);
      if (excluded(x, z, r * 0.72) || ground > y + h || ground < y - h - 1.75) continue;
      const boulder = object('rock', x, y, z, h, r, stoneRng);
      boulder.anchor = true;
      boulder.tone *= 0.34;
      boulder.width *= 0.85;
      occupied.add({ x, z, r: r * 0.93 });
      if (y + h - ground > 0.74) collide({ x, z, r: r * 0.81, h: y + h - ground }, boulder);
      if (h > 1.8 && stoneRng() < 0.74)
        for (let i = 0; i < 3; i++) {
          const edge = (i - 1) * 0.26 * r;
          const bush = object(
            'bush',
            x + f.dz * edge + f.dx * r * 0.24,
            y + 0.98 * h,
            z - f.dx * edge + f.dz * r * 0.24,
            0.66,
            0.72 + stoneRng() * 0.65,
            stoneRng,
          );
          bush.anchor = true;
          plants.push(bush);
        }
    }
  for (const plot of plots) {
    const { kind, cols, rows, x, z, dx, dz, angle } = plot;
    const ca = Math.cos(angle),
      sa = Math.sin(angle);
    const crop = kind === 'sunflower';
    plotsPlaced.add({ x, z, r: Math.max(dx * cols, dz * rows) * 0.5 });
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const u = (i - (cols - 1) * 0.5 + (R() - 0.5) * 0.23) * dx,
          v = (j - (rows - 1) * 0.5 + (R() - 0.5) * 0.21) * dz;
        const a = x + ca * u + sa * v,
          b = z + ca * v - sa * u;
        if (!crop) {
          tree(kind, a, b, R);
          continue;
        }
        if (R() > 0.96 || !valid(a, b, 0.26) || slope(a, b) > 0.82) continue;
        const f = object(kind, a, world.ground(a, b), b, 1.12 + R() * 0.65, 0.74 + R() * 0.33, R);
        f.yaw = (R() - 0.5) * 1.18 + 2.97;
        plants.push(f);
      }
  }
  // Do not use rendering quality to change trunk count, scatter order, or IDs.
  const trees = rng(429301);
  for (let x = x0 + 1; x < x1; x += 6)
    for (let z = z0 + 1; z < z1; z += 6) {
      const u = x + trees() * 5,
        v = z + trees() * 5;
      if (u > x1 || v > z1) continue;
      const woods = forest(u, v);
      let p = 0.085 + Math.max(-0.032, noise(u * 0.025, v * 0.026) * 0.064) + woods * 0.53;
      if (nearSite(u, v, 0.88)) p *= Math.abs(v + 179) < 23 && Math.abs(u + 10) < 24 ? 0.54 : 0.17;
      if (v > 95 && u > -170 && u < 170) p *= 0.5;
      // From the lookout the whole mouth of the bay opens up towards the port.
      if (u > 41 && u < 130 && v > 150 && v < 204) p = 0;
      if (trees() > p || plotsPlaced.blocked(u, v, 1)) continue;
      const pine = clamp(woods * 0.43 + clamp((-v - 108) / 120) * 0.43 + 0.03);
      tree(trees() < pine ? 'pine' : 'oak', u, v, trees);
    }
  // Clumps of different ages read as a single landmark. Set them to one side
  // of the tracks, leaving a choice of clearing or a short, covered detour.
  const copses = [
    // The two river tracks north of the market.
    [-39, -80, 13, 7],
    [-4, -61, 10, 5],
    [52, -61, 13, 7],
    [54, -10, 9, 4],
    // Orchard gate, ford, inn and coastal approach.
    [-107, 167, 13, 7],
    [-53, 112, 11, 6],
    [-81, 191, 12, 7],
    [-41, 82, 10, 5],
    [4, 123, 16, 9],
    [28, 117, 9, 4],
    [7, 159, 11, 5],
    [68, 107, 12, 6],
    [97, 129, 10, 6],
    // Young pine breaks at the foot of the high slopes.
    [-247, -194, 19, 13],
    [-179, -229, 19, 13],
    [123, -178, 16, 9],
    [168, -130, 15, 11],
    [139, -250, 17, 11],
    [194, -231, 18, 13],
    [238, -147, 18, 14],
    [205, -45, 12, 7],
  ];
  for (const [x, z, w, count] of copses) {
    const grove = rng(2179 + x * 41 + z * 194);
    const phase = grove() * TAU;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963 + phase + grove() * 0.6,
        dist = w * Math.sqrt(i / count);
      const u = x + Math.cos(angle) * dist,
        v = z + Math.sin(angle) * dist * 0.84;
      if (plotsPlaced.blocked(u, v, 1.6)) continue;
      const size = i === 0 ? 1.12 : 0.57 + grove() * 0.37;
      const t = tree(grove() < (z < -100 ? 0.87 : 0.09) ? 'pine' : 'oak', u, v, grove, null, false, size);
      if (t) t.tone = z > 65 ? 0.42 + 0.58 * grove() : 0.13 + 0.72 * grove();
    }
  }
  const orchard = rng(977336);
  for (const [x, z] of [
    [142, -208],
    [140, -215],
    [159, -215],
    [159, -209],
    [149, -202],
    [160, -224],
    [157, -217],
    [134, -211],
    [131, -222],
    [130.5, -229],
    [124, -229.5],
    [124, -236.5],
  ]) {
    tree('apple', x, z, orchard, null, false, 1.16);
  }
  // Small groups of stones and bushes form low cover, alternating with open
  // sight lines. An isolated rock is a landmark for a dash or a retreat.
  const outcrops = rng(70216);
  for (let i = 0; i < 334; i++) {
    const x = x0 + outcrops() * (x1 - x0),
      z = z0 + outcrops() * (z1 - z0);
    if (!valid(x, z, 2.3) || occupied.blocked(x, z, 2.3) || nearSite(x, z, 0.72) || plotsPlaced.blocked(x, z, 2)) continue;
    const r = 0.55 + outcrops() * 1.25,
      h = r * (0.68 + outcrops() * 0.62),
      y = world.ground(x, z);
    const stone = object('rock', x, y, z, h, r, outcrops);
    occupied.add({ x, z, r });
    if (r > 0.76) collide({ x, z, r: r * 0.875, h: h * 1.08 }, stone);
    const n = 2 + Math.floor(outcrops() * 5);
    for (let j = 0; j < n; j++) {
      const angle = outcrops() * TAU,
        d = r * (0.72 + outcrops() * 0.64);
      const a = x + Math.cos(angle) * d,
        b = z + Math.sin(angle) * d;
      if (!valid(a, b, 0.56)) continue;
      const s = (0.17 + 0.55 * outcrops()) * Math.min(r, 1.2);
      object(outcrops() < 0.7 ? 'rock' : 'bush', a, world.ground(a, b), b, s * 0.8, s, outcrops);
    }
  }
  const brush = rng(7802);
  for (let i = 0; i < 1080; i++) {
    const x = x0 + brush() * (x1 - x0),
      z = z0 + brush() * (z1 - z0);
    if (!valid(x, z, 1.1) || slope(x, z) > 1.17 || plotsPlaced.blocked(x, z, 1)) continue;
    const n = 1 + Math.round(brush() * 2),
      r = 0.62 + 0.67 * brush();
    for (let j = 0; j < n; j++) {
      const a = x + (brush() - 0.5) * 2.6,
        b = z + (brush() - 0.5) * 2.6;
      if (!valid(a, b, 0.5)) continue;
      const s = r * (0.7 + brush() * 0.36);
      const p = object('bush', a, world.ground(a, b), b, s * 0.89, s, brush);
      plants.push(p);
    }
  }
  // Herbaceous borders close to the orchard dome, inns and bridgeheads.
  // Flower colour and stems have no influence on cover or spawn placement.
  const border = rng(305578);
  for (const [x, z, width] of [
    [144, -214, 4],
    [156, -216, 3.8],
    [148, -220, 2.7],
    [161, -202, 3.2],
    [-11, 91, 3],
    [-26, 84, 3],
    [-13, 77, 2.4],
    [-196, 45, 3],
    [-215, 65, 3],
    [-8, -13, 3],
    [15, -24, 2.7],
    [-42, 8, 3.8],
    [185, -88, 3],
    [197, -87, 2.5],
  ]) {
    for (let i = 0; i < 14; i++) {
      const angle = border() * TAU,
        d = width * Math.sqrt(border()),
        u = x + Math.cos(angle) * d,
        v = z + Math.sin(angle) * d;
      if (!valid(u, v, 0.64) || slope(u, v) > 1.06) continue;
      const size = 0.46 + border() * 0.58;
      const plant = object('bush', u, world.ground(u, v), v, size * 1.04, size, border);
      plant.tone += 1;
      plants.push(plant);
    }
  }

  // River banks are followed outward from the river bed; the first dry
  // sample gives a good shore even where the width changes.
  const river = rng(5408);
  for (const line of [BROOK, RIVER])
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i - 1],
        [dx, dz] = [line[i][0] - x, line[i][1] - z],
        l = Math.hypot(dx, dz) || 1;
      for (let d = 0; d < l; d += 1.6 + river() * 3.1) {
        const side = river() > 0.5 ? 1 : -1;
        for (let k = 1; k < 18; k += 0.55) {
          const u = x + (dx * d) / l + (side * dz * k) / l,
            v = z + (dz * d) / l - (side * dx * k) / l;
          if (u < x0 || u > x1 || v < z0 || v > z1) break;
          const y = world.ground(u, v);
          if (y < level(u, v) - 0.11) continue;
          if (excluded(u, v, 0.8) || y > level(u, v) + 0.5) break;
          if (river() < 0.48) object('rock', u, y, v, 0.2 + river() * 0.45, 0.45 + river() * 0.38, river);
          else
            for (let j = 0; j < 3; j++) {
              const a = u + river() - 0.5,
                b = v + river() - 0.5;
              plants.push(object('rush', a, world.ground(a, b), b, 0.52 + river() * 0.88, 0.34 + river() * 0.27, river));
            }
          break;
        }
      }
    }
  const distant = rng(1390);
  for (let x = -486; x <= 486; x += 7)
    for (let z = -438; z <= 330; z += 7) {
      const u = x + distant() * 6,
        v = z + distant() * 6;
      if (u > x0 - 5 && u < x1 + 5 && v > z0 - 5 && v < z1 + 5) continue;
      // Non-colliding skyline trees: keep them off the land that is now playable.
      if (u > BOUNDS.x0 && u < BOUNDS.x1 && v > BOUNDS.z0 && v < BOUNDS.z1) continue;
      const stand = noise(u * 0.02 + 8, v * 0.021) * 0.64 + noise(u * 0.049, v * 0.047) * 0.31;
      if (distant() > 0.36 + stand) continue;
      tree(distant() < 0.85 ? 'pine' : 'oak', u, v, distant, null, true, 0.58 + distant() * 0.49 + stand * 0.35);
    }
  // Land added by the expansion gets its own seed and is appended after every older pass,
  // so the IDs and placements above do not move.
  const fresh = rng(918273), outside = (u, v) => u < x0 || u > x1 || v < z0 || v > z1;
  for (let x = BOUNDS.x0 + 1; x < BOUNDS.x1; x += 6)
    for (let z = BOUNDS.z0 + 1; z < BOUNDS.z1; z += 6) {
      const u = x + fresh() * 5, v = z + fresh() * 5;
      if (u > BOUNDS.x1 || v > BOUNDS.z1 || !outside(u, v)) continue;
      const p = 0.1 + 0.5 * forest(u, v) + 0.1 * noise(u * 0.02, v * 0.02);
      if (fresh() > p || plotsPlaced.blocked(u, v, 1) || slope(u, v) > 1.1) continue;
      tree(fresh() < 0.6 ? 'pine' : 'oak', u, v, fresh);
    }
  world.nearColliders = movement.near;
  world.nearCollidersOnSegment = movement.segment;
  world.coverRay = coverQuery(shapes.segment);
  world.nearTrees = canopy.near;
  world.nearTreesOnSegment = canopy.segment;
  // Paved courtyards and door approaches can change independently of the
  // road centreline. Remove purely decorative plants after the seeded pass,
  // preserving every trunk, boulder and combat ID on headless hosts.
  const approaches = makeIndex();
  for (const lot of buildings?.lots ?? [])
    for (const door of lot.doors ?? []) {
      for (let i = 0; i <= 5; i++) approaches.add({ x: door.x + i * door.dx, z: door.z + i * door.dz, r: 1.12 });
    }
  const visible = (p) => !p.omit;
  for (const p of plants) {
    if (p.anchor || p.kind === 'rush') continue;
    p.omit = approaches.blocked(p.x, p.z, 0.72 * p.r) || (world.pathAt?.(p.x, p.z) ?? 0) > 0.35;
  }
  const gardenStart = models.length;
  garden(ctx, object, live, approaches);
  for (let i = gardenStart; i < models.length; i++) if (models[i].kind === 'fern') plants.push(models[i]);
  return { models: models.filter(visible), plants: plants.filter(visible), trees: live, skyline, canopy, blocked: movement.blocked };
}
