import {along,landscape,offsetAt,trench} from './fracture-math.js';
import { purpleSky } from '../purple-sky.js';
import { outerSoil } from './outer-soil.js';
import { distantWoods } from './distant-woods.js';
import { cacheNightSky } from './mobile-sky.js';
// The meadow: open grass and flowers under a wide sky, a stream through it that widens to a pond, round trees
// standing singly and in twos, a few dark pines at its edges, and on a rise at the far side a ring of standing
// stones. Beyond are wooded hills, blue with distance, and one mountain.
//
// It is small, and what is in it is put there by hand. Only the grass, the flowers and the far woods are scattered.
import * as THREE from 'three';
import { ARENA, GARDENS, LANES, PADS, YARDS } from '../structures.js';
import { noise, rng } from '../noise.js';
import { lineDamage, matchesLine } from './line-damage.js';
import { ball, block, knead, put, roll, sstep } from '../shape.js';
import { AIR, GROUND, MAP, SUN, shadowed } from '../air.js';
import { createGrass, createFlowers } from '../grass.js';
import { fightWoods } from './mobile-woods.js';
import { fightLand, fightHorizon } from './mobile-arena.js';
import { performanceBoss, performanceMeadow } from '../vale/environment-quality.js';
import { createPaint, createDabs, createSolids } from '../paint.js';
import { VALE, BOUNDS, ROADS } from '../vale/layout.js';
import { height as valeHeight, pathAt as valePath, waterAt as valeWater, SPRING, roadCells } from '../vale/terrain.js';
import { createValeLand } from '../vale/terrain-mesh.js';
import { terrainUploads } from '../vale/terrain-uploads.js';
import { createRubbleGrass, PRESSED } from '../vale/rubble-grass.js';
import { cloudBank, ridgeAngle, ridgeCoast, RANGES as VALE_RANGES } from '../vale/terrain-sky.js';
import { cumulus, LOW_CLOUDS } from '../vale/clouds.js';
import { ORCHARD_CHART, bindOrchardChart } from '../vale/orchard-chart.js';
import { createOrchardSky } from '../vale/daylight.js';
import { createTerrainDetail, CRAGS, PAVING, meadowPigment } from '../vale/terrain-detail.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, C = (hex) => new THREE.Color(hex);
export const WATER = -0.14;
const waterTable = VALE ? valeWater : () => WATER;
const sweepOptions = (VALE || performanceMeadow) && new URLSearchParams(globalThis.location?.search);
const CAP_BOUNDS = VALE && sweepOptions.get('groundfast') !== '0' && sweepOptions.get('capbounds') !== '0';
const HOME = VALE ? [0, 0] : [0, -4], EDGE = VALE ? Math.hypot(BOUNDS.x1, BOUNDS.z1) : 84;
const CIRCLE = [5, -31], POND = [19, 5, 7.5];
// (a hill at the meadow's north end, behind the hamlet, to stand on above its roofs: where, how far its foot is, how high)
const HILL = [4, 72, 27, 9];
// A sheet can cut the whole valley. The classic Meadow still has one cuttable hill.
const onHill = VALE
  ? (x, z) => x >= BOUNDS.x0 && x <= BOUNDS.x1 && z >= BOUNDS.z0 && z <= BOUNDS.z1
  : (x, z) => Math.hypot(x - HILL[0], z - HILL[1]) < HILL[2] + 3;
const STREAM = [[-140, 22], [-70, 12], [-34, 7], [-14, 2.5], [0, 4.5], [10, 3.5], [19, 5], [34, 1], [60, -8], [140, -24]];
const WAY = [[0, 36], [-1, 26], [-3, 16], [-1.5, 8], [0, 4.5], [1.5, -2], [0.5, -12], [3, -22], [5, -30]];
const STEPS = [[-0.9, 6.3], [-0.4, 5.2], [0.1, 4.2], [0.5, 3.2], [0.9, 2.3]];

const streamLine = new THREE.CatmullRomCurve3(STREAM.map(([x, z]) => V(x, 0, z))).getPoints(90).map((p) => [p.x, p.z]);
const wayLine = new THREE.CatmullRomCurve3(WAY.map(([x, z]) => V(x, 0, z))).getPoints(60).map((p) => [p.x, p.z]);
const nearWay = along(wayLine);
/** How far inside the water's edge (x, z) is: above 0 in the stream or the pond. */
const landscapeData={streamLine,ARENA,POND,HOME,CIRCLE,HILL,STEPS,WATER};
const {raw,wet,level}=landscape(landscapeData);
// The ground can be dug. How far each place has been moved from how it was made (m): below 0 dug out, above 0 heaped
// up. One number for each cell of the picture of its height, read between cells as the picture is.
const DN = MAP.size * 2, DCELL = MAP.size / DN;
// The playable square is the MAP square. Its centre is (0, CENTRE_Z) in the shaders below.
const CENTRE_Z = MAP.z0 + MAP.size / 2;
const lineGrid = Object.freeze({ x0: MAP.x0, z0: MAP.z0, size: MAP.size, n: DN });
// (A hole can go this far below the water that lies under the meadow, at the height of the stream: then there is water in the bottom of it.)
const SUNK = 0.95;
function sampleGrid(grid, x, z, base = false) {
  const u = (x - MAP.x0) / DCELL - 0.5, v = (z - MAP.z0) / DCELL - 0.5, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= DN - 1 || j >= DN - 1) return base ? valeHeight(x, z) : 0;
  const fu = u - i, fv = v - j, k = j * DN + i;
  return (grid[k] * (1 - fu) + grid[k + 1] * fu) * (1 - fv) + (grid[k + DN] * (1 - fu) + grid[k + DN + 1] * fu) * fv;
}
// Where something is built the ground is made level for it, easing back into the meadow round about (structures.js).
let levelled = false;
function meadowGround(x, z) {
  if (!levelled) {
    levelled = true;
    const groups = {};
    for (const p of PADS) { p.y = raw(p.x, p.z); (groups[p.group ?? p.name] ??= []).push(p); }
    for (const list of Object.values(groups)) { const y = list.reduce((a, p) => a + p.y, 0) / list.length; for (const p of list) p.y = y; }
  }
  return level(x, z, PADS);
}

// A prediction, replay or second match may coexist with the local game.
// Keep both its building pads and its spell edits on that world's own maps.
function terrainState(madeAt) {
  const dugMap = new Float32Array(DN * DN);
  const state = { dugMap, dugAny: false, ground, dugAt };
  function ground(x, z) {
    const y = VALE ? sampleGrid(madeAt, x, z, true) : meadowGround(x, z);
    return state.dugAny ? y + sampleGrid(dugMap, x, z) : y;
  }
  function dugAt(x, z) {
    return state.dugAny ? sampleGrid(dugMap, x, z) : 0;
  }
  return state;
}
// Preserve the module-level lookups for single-world callers. Multiple
// instances use world.ground and world.dugAt throughout their lifetimes.
let currentTerrain;
export function ground(x, z) {
  return currentTerrain ? currentTerrain.ground(x, z) : VALE ? valeHeight(x, z) : meadowGround(x, z);
}
export function dugAt(x, z) {
  return currentTerrain ? currentTerrain.dugAt(x, z) : 0;
}
const laneLines = LANES.map((l) => along(new THREE.CatmullRomCurve3(l.map(([x, z]) => V(x, 0, z))).getPoints(24).map((p) => [p.x, p.z])));
const nearLane = (x, z) => Math.min(...laneLines.map((f) => f(x, z)));
const inside = (list, x, z) => Math.max(...list.map(([x0, z0, x1, z1]) => Math.min(x - x0, x1 - x, z - z0, z1 - z)));

// What is under the meadow, going down: topsoil, earth, clay, stone.
const EARTH = ['#3a2b20', '#80603f', '#b89060', '#6e5a48'].map((hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; });

export async function createWorld({ air, scene, renderer, say, turn, farMagic = false, grade = null, quality = 'high', start = null }) {
  const U = air.uniforms, group = new THREE.Group(), R = rng(4242), any = (list) => list[Math.floor(R() * list.length)];
  // Keep the sandbox tree shader and bounds so Rift can lift whole trees with the ground.
  const paint = createPaint(air, performanceBoss && grade?.fixed ? renderer : null), dabs = createDabs(paint.leaf, paint.leafDepth), solids = createSolids(paint.solid, paint.solidDepth);
  const colliders = [], crowns = [], tmp = new THREE.Color(), nrm = V(0, 1, 0);
  // These props share one draw call with the forest. Move each stone as a
  // unit, including its shadow, without re-uploading the trees or bending the rock.
  const rockBeds = [];
  function addRock(x, z, geometry, tint, options) {
    const first = solids.vertexCount;
    const part = solids.add(geometry, tint, options);
    if (air.rift) rockBeds.push({x,z,first,original:part.attributes.position.array,offset:0});
  }
  function seatRocks() {
    if (!rockBeds.length) return;
    const p = solidMesh.geometry.attributes.position;
    for (const rock of rockBeds) {
      const {x,z,first,original} = rock;
      const offset = U.uRiftCount.value ? dugAt(x,z) : 0;
      if (offset === rock.offset) continue;
      rock.offset = offset;
      const start = first * 3;
      for (let i=1; i<original.length; i+=3) p.array[start+i] = original[i]+offset;
      p.addUpdateRange(start,original.length);
      p.needsUpdate = true;
    }
  }
  let seed = 10, kindMap = null, heightData = null;
  const world_ = {}, madeAt = new Float32Array(DN * DN), bareMap = new Float32Array(DN * DN);
  const terrain = terrainState(madeAt), { ground, dugAt, dugMap } = terrain;
  let tiledLand;
  const detail = VALE ? createTerrainDetail(U, MAP, DN) : null;
  const foundations = VALE ? new Uint8Array(Math.ceil(DN * DN / 8)) : null;
  // Match the exposed bed under a Rift. The water table
  // itself stays unchanged, so later digs keep the original depth limit.
  function waterAt(x, z) {
    const level = waterTable(x, z);
    if (VALE && (world_.boiled?.(x, z) >= .95 ||
      (U.uRiftCount.value > 0 && dugAt(x, z) < -1 && ground(x, z) < level + .74))) return -1000;
    return level;
  }
  function followGround(box, restoring = false) {
    if (!VALE || !world_.vale?.vegetation) return;
    const [x0, z0, x1, z1] = box;
    world_.vale.vegetation.groundChanged?.((x0+x1)/2, (z0+z1)/2, Math.hypot(x1-x0, z1-z0)/2, 1, restoring);
  }
  const floors = [], caps = [];
  /** A cell of the picture of the ground's height is written again, from how it was made and how far it has been moved. */
  // ---- what is cut off the land and goes on its way (cap, slide) ----
  // A block is columns of earth over cells of the ground as it was made: for each cell how thick (cells), how far its
  // underside is above the flat underside its cut gave it (b), and how far its top is below the turf (d: 0 is turf).
  // A body is blocks that move as one stiff thing. rideMap says which block the grass of a cell rides on.
  const rideMap = new Uint8Array(DN * DN), riding = [], RIDES = 16, capQ = new THREE.Quaternion(), capV = V(0, 0, 0), capN = V(0, 1, 0), capW = V(0, 0, 0);
  let capRank = 0;
  // The original sheet, both cut faces and every subsequent remesh each
  // carry their bounds in block space. Three applies the current pose for
  // each view, including the light. Check spell uniforms at the render
  // boundary because spells can start after the regular camera update.
  const movedBox = new THREE.Box3();
  function boundCap(geometry) {
    if (CAP_BOUNDS) {
      geometry.computeBoundingBox();
      geometry.boundingBox.expandByScalar(.125);
      geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere());
    }
    return geometry;
  }
  if (CAP_BOUNDS) {
    const previous = scene.onBeforeRender;
    scene.onBeforeRender = function () {
      previous?.apply(this, arguments);
      if (!caps.length) return;
      const deform = U.uFold.value.w > 0 || U.uRiftPhase.value.z > 0;
      for (const cp of caps) for (const body of cp.bodies) {
        for (const bl of body.blocks) bl.mesh.frustumCulled = !deform;
      }
    };
  }
  function capInRange(body, block, x, z, radius) {
    const b = movedBox.copy(block.mesh.geometry.boundingBox).applyMatrix4(body.M);
    const dx = Math.max(0, b.min.x - x, x - b.max.x);
    const dz = Math.max(0, b.min.z - z, z - b.max.z);
    return dx * dx + dz * dz <= radius * radius;
  }
  const cellXZ = (c) => { const i = c % DN; return [MAP.x0 + (i + 0.5) * DCELL, MAP.z0 + ((c - i) / DN + 0.5) * DCELL]; };
  // (a new body lies where its cut put it; one made `from` another, broken or cut off it, begins as that one lies now)
  const capBody = (cap, blocks, rank, from) => {
    let n = 0, x = 0, z = 0; for (const bl of blocks) { x += bl.mid[0] * bl.cells.size; z += bl.mid[1] * bl.cells.size; n += bl.cells.size; } x /= Math.max(1, n); z /= Math.max(1, n);
    const p0 = V(x, cap.planeAt(x, z), z), q0 = from ? from.q.clone() : new THREE.Quaternion(), p1 = from ? p0.clone().applyMatrix4(from.M) : p0.clone(), n0 = cap.n.clone().applyQuaternion(q0);
    return { blocks, rank, p0, p1, at0: p1.clone(), q0, n0, q: q0.clone(), nrm: n0.clone(), v: [0, 0], vy: 0, still: 0, age: 0, rest: false, M: new THREE.Matrix4(), Mi: new THREE.Matrix4() };
  };
  const capPose = (cap, bd) => {
    bd.q.setFromUnitVectors(bd.n0, bd.nrm).multiply(bd.q0); bd.M.makeRotationFromQuaternion(bd.q); capV.copy(bd.p0).applyQuaternion(bd.q);
    bd.M.setPosition(bd.p1.x - capV.x, bd.p1.y - capV.y, bd.p1.z - capV.z); bd.Mi.copy(bd.M).invert();
    for (const bl of bd.blocks) { bl.mesh.matrix.copy(bd.M); bl.mesh.matrixWorldNeedsUpdate = true; if (bl.id) U.uRide.value[bl.id - 1].copy(bd.M); }
  };
  // (how far a body's top is above its flat underside at a place given in cells: smooth from cell to cell, as its mesh is)
  const thickAt = (blocks, fx, fz) => {
    const i = Math.floor(fx - 0.5), j = Math.floor(fz - 0.5), u = fx - 0.5 - i, w = fz - 0.5 - j; let sum = 0, any = false;
    for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) { const c = (j + dj) * DN + i + di; for (const bl of blocks) { const t = bl.cells.get(c); if (t !== undefined) { any = true; sum += (di ? u : 1 - u) * (dj ? w : 1 - w) * (t + (bl.b.get(c) ?? 0)); break; } } }
    return any ? sum : null;
  };
  // (a body's top over a place, and its underside there)
  const bodyTop = (bd, x, z, step = false) => {
    const yb = bd.p1.y - (bd.nrm.x * (x - bd.p1.x) + bd.nrm.z * (z - bd.p1.z)) / bd.nrm.y;
    capW.set(x, yb, z).applyMatrix4(bd.Mi);
    const fx = (capW.x - MAP.x0) / DCELL, fz = (capW.z - MAP.z0) / DCELL; let best = null;
    // A moving cut can cross the valley edge. Reject positions outside
    // its original atlas before the column can wrap into the next row.
    if (VALE && (fx < .5 || fx > DN - .5 || fz < .5 || fz > DN - .5)) return null;
    if (step) { const c = Math.floor(fz) * DN + Math.floor(fx); for (const bl of bd.blocks) { const t = bl.cells.get(c); if (t !== undefined && t + (bl.b.get(c) ?? 0) >= 0.15) best = yb + (t + (bl.b.get(c) ?? 0)) / bd.nrm.y; } }
    else { const h = thickAt(bd.blocks, fx, fz); if (h !== null && h >= 0.15) best = yb + h / bd.nrm.y; }
    return best === null ? null : [best, yb];
  };
  // (the top of whatever of it is at a place, for feet at a height: nothing where there is none, or where it is overhead and can be walked under)
  const capTop = (x, z, y) => {
    let best = null;
    for (const cp of caps) for (const bd of cp.bodies) { const r = bodyTop(bd, x, z); if (!r || (y !== undefined && r[1] > y + 1.8)) continue; if (best === null || r[0] > best) best = r[0]; }
    return best;
  };
  // (a block's shape, from its columns: a top, an underside, and at its edges the top brought down to the underside over one cell)
  const capGeo = (cells, bm, dm, planeAt, n) => {
    const index = new Map(), pos = [], nor = [], th = [], face = [], tri = [], quads = new Set();
    const high = (c, own) => { const t = cells.get(c); if (t === undefined) return own; const [x, z] = cellXZ(c); return planeAt(x, z) + (bm.get(c) ?? 0) + t; };
    const vert = (i, j, top, edge = false) => {
      const key = (j * DN + i) * 4 + (top ? 1 : 0) + (edge ? 2 : 0);
      let v = index.get(key);
      if (v !== undefined) return v;
      const c = j * DN + i, [x, z] = cellXZ(c), y = planeAt(x, z), has = cells.has(c);
      let t = cells.get(c) ?? 0, b = bm.get(c) ?? 0, d = dm.get(c) ?? 0;
      if (!has) for (const o of [c + 1, c - 1, c + DN, c - DN, c + DN + 1, c + DN - 1, c - DN + 1, c - DN - 1]) if (cells.has(o)) { b = bm.get(o) ?? 0; d = (dm.get(o) ?? 0) + cells.get(o); break; }
      v = pos.length / 3; index.set(key, v);
      pos.push(x, y + b + (top ? t : 0), z);
      const turf = top && has && d === 0 && !edge;
      th.push(top ? (turf ? t : d) : d + t); face.push(turf ? 1 : 0);
      if (top && has) { const own = y + b + t, hx = (high(c + 1, own) - high(c - 1, own)) / (2 * DCELL), hz = (high(c + DN, own) - high(c - DN, own)) / (2 * DCELL), l = Math.hypot(hx, 1, hz); nor.push(-hx / l, 1 / l, -hz / l); } else if (top) nor.push(n.x, n.y, n.z); else nor.push(-n.x, -n.y, -n.z);
      return v;
    };
    for (const c of cells.keys()) { const i = c % DN, j = (c - i) / DN; for (const [qi, qj] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) quads.add(qj * DN + qi); }
    for (const k of quads) {
      const i = k % DN, j = (k - i) / DN;
      // (a square at its edge, with a corner that is not of it, is the face it was cut or broken by: earth)
      const edge = !cells.has(k) || !cells.has(k + 1) || !cells.has(k + DN) || !cells.has(k + DN + 1);
      const a = vert(i, j, true, edge), b2 = vert(i + 1, j, true, edge), c = vert(i, j + 1, true, edge), d = vert(i + 1, j + 1, true, edge);
      tri.push(a, c, b2, b2, c, d);
      const e = vert(i, j, false), f = vert(i + 1, j, false), g = vert(i, j + 1, false), h = vert(i + 1, j + 1, false);
      tri.push(e, f, g, f, h, g);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('aThick', new THREE.Float32BufferAttribute(th, 1)); geo.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1));
    geo.setIndex(tri);
    return boundCap(geo);
  };
  const capSome = (bl) => { let q = 0, x = 0, z = 0; bl.some = []; for (const c of bl.cells.keys()) { const [cx, cz] = cellXZ(c); x += cx; z += cz; if (q++ % 5 === 0) bl.some.push([cx, cz]); } bl.mid = [x / Math.max(1, bl.cells.size), z / Math.max(1, bl.cells.size)]; };
  const capRemesh = (cap, bl) => { const old = bl.mesh.geometry; bl.mesh.geometry = capGeo(bl.cells, bl.b, bl.d, cap.planeAt, cap.n); old.dispose(); capSome(bl); };
  // (a block is no more: its mesh, its number, and the grass that rode on it)
  const capGone = (bl) => { group.remove(bl.mesh); bl.mesh.geometry.dispose(); for (const c of bl.cells.keys()) if (bl.id && rideMap[c] === bl.id) { rideMap[c] = 0; show(c); } if (bl.id) { riding[bl.id] = false; U.uRide.value[bl.id - 1].identity(); bl.id = 0; } bl.cells = new Map(); };
  // (a cut, and all that was cut from what it cut, put away: reset, and time wound back past it)
  // Ride IDs stay in the cells of the original sheet even after recuts.
  const dirtyCap = cp => dirty(U.tHeight.value, upload || tiledLand ? (cp.root ?? cp).box : null);
  const capDrop = (cap) => { for (const k of cap.kids) capDrop(k); for (const bl of cap.blocks) capGone(bl); cap.dead = true; const q = caps.indexOf(cap); if (q >= 0) caps.splice(q, 1); dirtyCap(cap); };
  /**
   * The Cleave's sheet through blocks that were cut before: each one it passes through is cut again. What of a block
   * is above the sheet becomes a block of its own, in the same frame as the one it came off and lying as that one
   * lies, which then goes on its way as any cut piece does; what is below keeps a flat cut top. Says how many.
   */
  const capRecut = ({ eye, n, d0, e1, e2, theta, reach, slide }) => {
    let made = 0;
    const flat = Math.hypot(slide.x, slide.z) || 1;
    for (const cp of [...caps]) {
      if (cp.phase === 'hang') continue;
      for (const bd of [...cp.bodies]) for (const bl of [...bd.blocks]) {
        if (CAP_BOUNDS && !capInRange(bd, bl, eye.x, eye.z, reach)) continue;
        // the sheet, as it lies in this block's own frame
        const nh = n.clone().applyQuaternion(capQ.copy(bd.q).invert());
        if (nh.y < 0.25) continue;
        capV.setFromMatrixPosition(bd.M);
        const dh = d0 - n.dot(capV), sheet = (x, z) => (dh - nh.x * x - nh.z * z) / nh.y, planeAt = cp.planeAt;
        const stay = new Map(), go = new Map(); let split = 0, most = 0, turf = false;
        for (const [c, t] of bl.cells) {
          const [x, z] = cellXZ(c), ref = planeAt(x, z), b = bl.b.get(c) ?? 0, d = bl.d.get(c) ?? 0, h = sheet(x, z) - ref;
          capW.set(x, ref + b + t * 0.5, z).applyMatrix4(bd.M);
          const vx = capW.x - eye.x, vy = capW.y - eye.y, vz = capW.z - eye.z, a = Math.atan2(vx * e2.x + vy * e2.y + vz * e2.z, vx * e1.x + vy * e1.y + vz * e1.z);
          if (Math.hypot(vx, vy, vz) > reach || a < -0.03 || a > theta + 0.03 || h >= b + t - 0.05) { stay.set(c, [t, b, d]); continue; }
          if (d === 0) turf = true;
          if (h <= b + 0.05) { go.set(c, [t, Math.max(0, b - h), d]); most = Math.max(most, t); continue; }
          split++; stay.set(c, [h - b, b, d + (b + t - h)]); go.set(c, [b + t - h, 0, d]); most = Math.max(most, b + t - h);
        }
        if (split < 12 || go.size < 40 || most < 0.5 || stay.size < 12) continue;
        let id = 0;
        if (turf) { for (let k = 1; k <= RIDES; k++) if (!riding[k]) { id = k; break; } if (!id) continue; riding[id] = true; }
        // what stays, with its flat new top
        bl.cells = new Map(); bl.b = new Map(); bl.d = new Map();
        for (const [c, [t, b, d]] of stay) { bl.cells.set(c, t); if (b) bl.b.set(c, b); if (d) bl.d.set(c, d); }
        capRemesh(cp, bl);
        // what goes, and takes its grass with it
        const kid = { cells: new Map(), b: new Map(), d: new Map(), id, un: 0, unf: 0, some: [], mid: [0, 0] };
        for (const [c, [t, b, d]] of go) { kid.cells.set(c, t); if (b) kid.b.set(c, b); if (d) kid.d.set(c, d); else if (id) { rideMap[c] = id; show(c); } }
        const root = cp.root ?? cp;
        const kc = { n: nh, planeAt: sheet, way: [slide.x / flat, slide.z / flat], steep: Math.sqrt(Math.max(0, 1 - n.y * n.y)), t: 0, phase: 'hang', blocks: [kid], bodies: [], kids: [], root, most, dead: false };
        kid.mesh = new THREE.Mesh(capGeo(kid.cells, kid.b, kid.d, sheet, nh), capMat);
        kid.mesh.frustumCulled = false; kid.mesh.castShadow = true; kid.mesh.receiveShadow = false; kid.mesh.matrixAutoUpdate = false;
        group.add(kid.mesh); capSome(kid);
        kc.bodies.push(capBody(kc, [kid], 2e9 + capRank++, bd)); capPose(kc, kc.bodies[0]);
        root.kids.push(kc); caps.push(kc);
        dirtyCap(root);
        made++;
      }
    }
    return made;
  };
  /** Whatever of a block is within a blast is gone (dig): the blast and its dust are what hide the block's shape changing. */
  const capBite = (x, z, r) => {
    const rr = (0.8 * r) ** 2;
    for (const cp of [...caps]) {
      if (cp.phase === 'hang') continue;
      for (const bd of [...cp.bodies]) for (const bl of [...bd.blocks]) {
        // Even the largest possible noise offset (2 * 1.4) gives a
        // squared threshold below 2. Round the outer reach up from
        // sqrt(2) * 0.8. Keep the exact original test on surviving cells.
        if (CAP_BOUNDS && !capInRange(bd, bl, x, z, 1.2 * r)) continue;
        let gone = 0;
        for (const [c, t] of CAP_BOUNDS ? bl.cells : [...bl.cells]) {
          const [cx, cz] = cellXZ(c); capW.set(cx, cp.planeAt(cx, cz) + (bl.b.get(c) ?? 0) + t, cz).applyMatrix4(bd.M);
          const d2 = ((capW.x - x) ** 2 + (capW.z - z) ** 2) / rr;
          if ((CAP_BOUNDS && d2 > 2) || d2 > 1 + 0.35 * (noise(cx * 0.7, cz * 0.7) - 0.5)) continue;
          bl.cells.delete(c); bl.b.delete(c); bl.d.delete(c); gone++;
          if (bl.id && rideMap[c] === bl.id) { rideMap[c] = 0; show(c); }
        }
        if (!gone) continue;
        if (bl.cells.size < 30) { capGone(bl); bd.blocks.splice(bd.blocks.indexOf(bl), 1); if (!bd.blocks.length) cp.bodies.splice(cp.bodies.indexOf(bd), 1); } else capRemesh(cp, bl);
        dirtyCap(cp);
      }
    }
  };
  const preparedTiles = new WeakMap();
  let revision = 0;
  // Alpha above zero is a detached patch ID, read by integer texel address.
  // While grounded the otherwise unused channel carries contact shade.
  let pressure;
  const writeContact = c => {
    heightData[c * 4 + 3] = THREE.DataUtils.toHalfFloat(rideMap[c] ||
      (pressure?.occupied(c) ? PRESSED : detail?.shade[c] ? -detail.shade[c] / 255 : 0));
  };
  const show = (c) => { revision++; writeContact(c); heightData[c * 4] = THREE.DataUtils.toHalfFloat(madeAt[c] + dugMap[c]); heightData[c * 4 + 1] = THREE.DataUtils.toHalfFloat(dugMap[c]); heightData[c * 4 + 2] = THREE.DataUtils.toHalfFloat(bareMap[c]); };
  // Allocate once per edit. The undo record uses the same precision as
  // the live maps and includes only cells touched at the time of impact.
  function groundEdit(box, capacity) {
    const changed = new Uint32Array(capacity), heights = new Float32Array(capacity), cover = new Float32Array(capacity);
    const colours = new Uint32Array(capacity), previous = new Uint8Array(capacity * 3);
    let count = 0, painted = 0;
    function put(c, dl, gone, bottom) {
      const k = c * 4, was = dugMap[c], bareWas = bareMap[c];
      if (bottom === undefined) {
        const i = c % DN, j = (c - i) / DN;
        bottom = waterTable(MAP.x0 + (i + 0.5) * DCELL, MAP.z0 + (j + 0.5) * DCELL) - SUNK;
      }
      const now = Math.min(1.5, Math.max(Math.min(was, bottom - madeAt[c]), was + dl)), bare = Math.max(bareWas, gone);
      if (now === was && bare === bareWas) return;
      changed[count] = c; heights[count] = was; cover[count++] = bareWas;
      dugMap[c] = now; bareMap[c] = bare; show(c);
      const f = sstep(0.15, 0.6, bare);
      if (f > 0) {
        const p = painted * 3;
        colours[painted++] = k;
        previous[p] = kindMap[k]; previous[p + 1] = kindMap[k + 2]; previous[p + 2] = kindMap[k + 3];
        kindMap[k + 2] *= 1 - f; kindMap[k + 3] *= 1 - f;
      }
    }
    function finish() {
      // Avoid holding a large, nearly empty buffer after overlapping hits.
      const keep = (a, len) => len * 3 < a.length ? a.slice(0, len) : a.subarray(0, len);
      const kept = {
        box, k: keep(colours, painted), was: keep(previous, painted * 3),
        dug: { c: keep(changed, count), was: keep(heights, count), bare: keep(cover, count) },
      };
      (kindMap.bares ??= []).push(kept);
      terrain.dugAny = true;
      dirty(U.tHeight.value, box); dirty(U.tKind.value, box);
      return kept;
    }
    return { put, finish };
  }

  // The trees magic can touch: where each is, the boughs of its crown, and what has happened to it. (0 is no tree.)
  const trees = [null], treeData = new Uint8Array(64 * 4), treeTex = new THREE.DataTexture(treeData, 64, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  treeTex.magFilter = treeTex.minFilter = THREE.NearestFilter;
  treeTex.needsUpdate = true;
  U.tTrees.value = treeTex;
  const woods = VALE ? {
    sweep(p, r, dir, fx) { world_.vale?.vegetation?.sweep?.(p, r, dir, fx); },
    reset() { world_.vale?.vegetation?.reset?.(); },
  } : farMagic ? distantWoods(air.parts) : null;
  let farPart = 0;
  let growing = null;
  const begin = (x, z, y, h, r, far) => { growing = far ? null : { id: trees.length, x, z, y, h, r, clumps: [], parts: [], kind: null, burnt: 0, frost: 0, burning: 0, warm: 0 }; if (growing) trees.push(growing); dabs.tree = solids.tree = growing ? growing.id : 0;
    farPart = far && woods ? woods.add(x,y,z,h) : 0;
    if(farPart) solids.part=farPart;
  };
  const end = () => { farPart=0; growing = null; dabs.tree = solids.tree = 0; dabs.part = solids.part = 0; };
  // The parts a tree is grown in, that it may be broken into: stretches of its trunk, and the boughs of its crown. (0 is no part.)
  const parts = [null];
  let seed2 = 9000;
  const newPart = (o) => { const id = parts.length; parts.push({ id, tree: growing.id, ...o }); growing.parts.push(id); return id; };
  /** A trunk that can be broken. It is one piece to look at, as it always was; but each stretch of its height is a part of its own, and where two
   * meet there is the pale wood that shows if they come apart. Under its foot, out of sight until it is torn up, the earth its roots hold. */
  function trunk(pts, rad, K, bark, o) {
    const g = knead(roll(pts, rad, { around: o.around, every: o.every }), o.amount, o.grain, seed++);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), N = 80, S = [];
    for (let i = 0; i <= N; i++) S.push(curve.getPointAt(i / N));
    const yA = pts[0].y, yB = pts[pts.length - 1].y, cut = (k) => { if (k >= K) return N; const y = yA + ((yB - yA) * k) / K; let i = 0; while (i < N && S[i].y < y) i++; return i; };
    const ids = [];
    for (let k = 0; k < K; k++) { const a = S[cut(k)], b = S[cut(k + 1)]; ids.push(newPart({ kind: 'trunk', a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], c: [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2], r: rad((cut(k) + cut(k + 1)) / 2 / N), wide: o.wide ? o.wide((k + 0.5) / K) : 0 })); }
    const at = (y) => ids[Math.max(0, Math.min(K - 1, Math.floor(((y - yA) / (yB - yA)) * K)))];
    solids.add(g, bark, { bark: true, scale: o.scale, moss: o.moss, partOf: (cx, cy) => at(cy) });
    const disc = (i, up, part) => { const t = curve.getTangentAt(i / N); if (!up) t.negate(); const d = new THREE.CircleGeometry(rad(i / N) * 0.97, 9); d.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), t)); d.translate(S[i].x, S[i].y, S[i].z); solids.part = part; solids.add(d, '#e0bd8a', { scale: 7 }); };
    for (let k = 1; k < K; k++) { disc(cut(k), true, ids[k - 1]); disc(cut(k), false, ids[k]); }
    // (the earth its roots hold: a rough ball of it, no wider than the foot of the trunk and a little more)
    const rr = rad(0.0) * 0.8;
    solids.part = ids[0];
    solids.add(put(knead(ball(1, 2).scale(rr, rr * 0.5, rr), rr * 0.3, 2.4 / rr, seed2++, 5, rr * 0.6), pts[0].x, pts[0].y - rr * 0.3, pts[0].z, 0), '#3f2f24', { scale: 4 });
    // and the roots themselves: a few, going out and down from the foot
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + seed2 * 1.7, l = rr * (1.3 + 0.5 * ((i * 7) % 3)), b0 = pts[0]; solids.add(roll([V(b0.x + Math.cos(a) * rr * 0.4, b0.y + 0.15, b0.z + Math.sin(a) * rr * 0.4), V(b0.x + Math.cos(a) * l * 0.6, b0.y - 0.25, b0.z + Math.sin(a) * l * 0.6), V(b0.x + Math.cos(a + 0.3) * l, b0.y - 0.65, b0.z + Math.sin(a + 0.3) * l)], (u) => rad(0.3) * (0.42 - 0.34 * u), { around: 6, every: 0.3 }), bark, { bark: true, scale: 14 }); }
    solids.part = 0;
    return { ids, at };
  }

  // ============================================================================================== the maps of the ground
  say(VALE ? 'Carving Bellwater Vale' : 'Waking the meadow');
  await turn();
  {
    const N = DN, h = heightData = new Uint16Array(N * N * 4), kind = kindMap = new Uint8Array(N * N * 4);
    const roads = VALE && roadCells(MAP);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = MAP.x0 + ((i + 0.5) / N) * MAP.size, z = MAP.z0 + ((j + 0.5) / N) * MAP.size, k = (j * N + i) * 4;
      const y = VALE ? valeHeight(x, z) : ground(x, z);
      madeAt[j * N + i] = y; h[(j * N + i) * 4] = THREE.DataUtils.toHalfFloat(y);
      if (VALE) {
        const dry = y - waterAt(x, z);
        const path = roads[(j >> 3) * (N >> 3) + (i >> 3)] && dry > 0.04 ? valePath(x, z) * sstep(0.04, 0.27, dry) : 0;
        const spring = Math.abs(x - SPRING.x) < 14 && Math.abs(z - SPRING.z) < 13;
        // Outside the bank both masks saturate, even with the maximum
        // noise excursion (0.22 * 2 * 1.4). Skip that octave on dry land.
        const level = dry * (spring ? 4 : 1);
        const bank = level > 1.78 || level < -0.54 ? level : level + 0.22 * noise(x * 0.34, z * 0.34 + 6);
        const shore = sstep(1.16, 0.12, bank);
        const grass = (1 - path) * sstep(0.08, 0.54, bank) * sstep(66, 41, y);
        const flowers = !grass || shore === 1 ? 0 : 0.055 + 0.65 * sstep(0.12, 0.6, noise(x * 0.035 + 50, z * 0.035) + 0.5 * noise(x * 0.11, z * 0.11 + 9));
        kind[k] = path * 255; kind[k + 1] = shore * 255;
        kind[k + 2] = grass * flowers * (1 - shore) * 255; kind[k + 3] = grass * 255;
        continue;
      }
      // the path, the lanes that leave it for each door, and the yards trodden bare
      const lane = Math.max(sstep(0.95, 0.35, nearLane(x, z) + 0.3 * noise(x * 0.7 + 9, z * 0.7)), 0.8 * sstep(-0.1, 0.6, inside(YARDS, x, z) + 0.5 * noise(x * 0.8, z * 0.8)));
      const path = Math.max(ARENA ? 0 : sstep(1.25, 0.5, nearWay(x, z) + 0.35 * noise(x * 0.6, z * 0.6)), lane) * sstep(WATER + 0.05, WATER + 0.35, y), w = wet(x, z);
      const shore = sstep(-1.6, -0.2, w), ring = ARENA ? 99 : Math.hypot(x - CIRCLE[0], z - CIRCLE[1]);
      // flowers: thick in drifts, none on the path, the shore or among the stones
      // (and thickest of all in a garden)
      const drift = Math.max(0.07 + 0.62 * sstep(0.12, 0.6, noise(x * 0.035 + 50, z * 0.035) + 0.5 * noise(x * 0.11, z * 0.11 + 9)), sstep(0, 0.5, inside(GARDENS, x, z))) * (1 - path) * (1 - shore);
      const grass = (1 - path) * sstep(WATER + 0.02, WATER + 0.22, y) * (1 - 0.55 * sstep(3.2, 1.6, ring));
      kind[k] = path * 255; kind[k + 1] = shore * 255; kind[k + 2] = drift * 255; kind[k + 3] = grass * 255;
    }
    if (VALE) {
      // Grass on a vertical cut looks suspended in space. Let the stone
      // show through as the bank steepens, particularly beside the falls.
      for (let k = N + 1; k < N * (N - 1) - 1; k++) {
        const dx = madeAt[k - 1] - madeAt[k + 1], dz = madeAt[k - N] - madeAt[k + N];
        const slope2 = dx * dx + dz * dz;
        if (slope2 > 0.25) {
          const soil = sstep(0.84, 0.25, slope2);
          kind[k * 4 + 2] *= soil; kind[k * 4 + 3] *= soil;
        }
      }
    }
    const tex = (data, format, type) => { const t = new THREE.DataTexture(data, N, N, format, type); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    U.tHeight.value = tex(h, THREE.RGBAFormat, THREE.HalfFloatType);
    U.tKind.value = tex(kind, THREE.RGBAFormat, THREE.UnsignedByteType);
    if (VALE || performanceMeadow) {
      for (const t of [U.tHeight.value, U.tKind.value]) t.onUpdate = () => { t.userData.uploaded = t.version; };
    }
  }
  const upload = (VALE || performanceMeadow) && terrainUploads(scene, renderer, MAP);
  // Fallback for a renderer without copyTextureToTexture. Three's RGBA
  // update ranges are measured in components and span one row.
  // Avoid uploading the entire valley for a crater. A pending full refresh
  // (first frame, reset or cut) always takes precedence over partial writes.
  function dirty(tex, box, contactOnly = false) {
    if (tiledLand && tex === U.tHeight.value && !contactOnly) tiledLand.dirty(box);
    if (upload) return upload(tex, box, contactOnly);
    // Preserve the height revision on renderers using row updates too.
    if (contactOnly) {
      if (!tex.updateRanges.length && tex.userData.uploaded !== tex.version) return;
      tex.userData.terrainRevision ??= tex.version;
    } else if (tex.userData.terrainRevision != null) tex.userData.terrainRevision++;
    if (VALE && box && (tex.userData.uploaded === tex.version || tex.updateRanges.length)) {
      const i0 = Math.max(0, Math.floor((box[0] - MAP.x0) / DCELL) - 1);
      const i1 = Math.min(DN - 1, Math.ceil((box[2] - MAP.x0) / DCELL) + 1);
      const j0 = Math.max(0, Math.floor((box[1] - MAP.z0) / DCELL) - 1);
      const j1 = Math.min(DN - 1, Math.ceil((box[3] - MAP.z0) / DCELL) + 1);
      if (i0 > i1 || j0 > j1) return;
      for (let j = j0; j <= j1; j++) tex.addUpdateRange((j * DN + i0) * 4, (i1 - i0 + 1) * 4);
    } else if (VALE) tex.clearUpdateRanges();
    tex.needsUpdate = true;
  }
  if (VALE) world_.rubbleGrass = () => pressure ??= createRubbleGrass(
    MAP, DN, c => madeAt[c] + dugMap[c], () => revision,
    writeContact, box => dirty(U.tHeight.value, box, true));
  const uploadContact = box => dirty(U.tHeight.value, box);
  const prepareTerrain = () => detail.sync(world_, writeContact, uploadContact);
  function markLot({ x, z, w, d, y = ground(x, z), yaw = 0, angle = yaw, blend = 2, surface, strength = 0.8 }, mode) {
    const level = mode === 'level', clear = mode === 'clear';
    const c = Math.cos(angle), s = Math.sin(angle), r = Math.hypot(w, d) * 0.5 + blend + 0.5;
    const box = [x - r, z - r, x + r, z + r];
    const i0 = Math.max(0, Math.floor((box[0] - MAP.x0) / DCELL));
    const i1 = Math.min(DN - 1, Math.ceil((box[2] - MAP.x0) / DCELL));
    const j0 = Math.max(0, Math.floor((box[1] - MAP.z0) / DCELL));
    const j1 = Math.min(DN - 1, Math.ceil((box[3] - MAP.z0) / DCELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = MAP.x0 + (i + 0.5) * DCELL - x, dz = MAP.z0 + (j + 0.5) * DCELL - z;
      const ex = Math.max(0, Math.abs(c * dx - s * dz) - w / 2);
      const ez = Math.max(0, Math.abs(s * dx + c * dz) - d / 2);
      const t = Math.hypot(ex, ez);
      if (t > blend + 0.4) continue;
      const k = j * DN + i;
      const edge = clear ? 0.35 : 0;
      const keep = level ? sstep(0.35, 1.1, t) : sstep(edge, edge + Math.max(0.01, blend), t);
      if (mode === 'regrow') {
        // Only the unworn centre of a farm track. Preserve banks and flower
        // placement, and leave the navigable width of the road unchanged.
        const mask = (1 - keep) * Math.min(1, Math.max(0, strength));
        detail.paving[k * 2 + 1] = Math.max(detail.paving[k * 2 + 1], 255 * mask);
        continue;
      }
      if (level) {
        if (t <= 0.4) foundations[k >> 3] |= 1 << (k & 7);
        madeAt[k] += (y - madeAt[k]) * sstep(0.4 + Math.max(0.01, blend), 0.4, t);
        show(k);
      }
      if (!clear) {
        kindMap[k * 4] = Math.max(kindMap[k * 4], (1 - keep) * 255);
        if (surface === 'stone') detail.paving[k * 2] = Math.max(detail.paving[k * 2], (1 - keep) * 255);
        kindMap[k * 4 + 1] *= keep;
      }
      kindMap[k * 4 + 2] *= keep;
      kindMap[k * 4 + 3] *= keep;
      detail.paving[k * 2 + 1] *= keep;
    }
    if (level) dirty(U.tHeight.value, box);
    if (surface === 'stone' || mode === 'regrow') detail.paved();
    if (mode !== 'regrow') dirty(U.tKind.value, box);
    return y;
  }
  const flatten = options => markLot(options, 'level');
  const pavePath = options => markLot({ blend: 0.9, ...options }, 'path');
  const clearGrass = options => markLot({ blend: 0.5, ...options }, 'clear');
  const regrowPath = options => markLot({ blend: 0.38, ...options }, 'regrow');
  // what has been done to the ground: nothing yet. Magic writes here.
  const STATE = MAP.size, state = new Uint8Array(STATE * STATE * 4), stateTex = new THREE.DataTexture(state, STATE, STATE, THREE.RGBAFormat, THREE.UnsignedByteType);
  stateTex.magFilter = stateTex.minFilter = THREE.LinearFilter;
  stateTex.needsUpdate = true;
  if (upload) stateTex.onUpdate = () => { stateTex.userData.uploaded = stateTex.version; };
  U.tState.value = stateTex;

  // ============================================================================================================ the sky
  say('Painting the sky');
  await turn();
  const skyNoise = /* glsl */ `
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float nFbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p.yzx * 2.07 + vec3(3.1, 7.7, 1.3); a *= 0.5; } return s; }
  `;
  const cacheSky = performanceBoss && sweepOptions.get('boss') === 'night';
  const skyLast = VALE || cacheSky;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: skyLast,
    uniforms: { uRiftPhase: U.uRiftPhase, uFold: U.uFold, uAxis: U.uAxis, uClash: U.uClash, uPurpleSky: U.uPurpleSky, uPurpleFront: { value: new THREE.Vector3() }, uNow: U.uNow, uSun: U.uSun, uZenith: { value: C('#2f79e6') }, uHorizon: { value: C('#b9e2ff') }, uCloud: { value: C('#fffaf0').multiplyScalar(1.45) }, uCloudMid: { value: C('#f6e4ee') }, uCloudShade: { value: C('#9fb4ea') }, uEclipse: { value: new THREE.Vector4(0, 0, 0, 0.023) }, uDoomSky: { value: new THREE.Vector4(0, 1, 0, 0) }, uDoomB: { value: new THREE.Vector4(0.1, 0, 0, 0) }, uStarSky: { value: new THREE.Vector4(0, 1, 0, 0) }, uStarB: { value: new THREE.Vector4(1, 1, 1, 0) }, uStarC: { value: new THREE.Vector4(0, 0.05, 0, 0) }, uBlow: { value: new THREE.Vector4(0, 1, 0, 0) }, uBlowK: { value: 0 }, uGiant: { value: new THREE.Vector4(0.03, 0, 0, 0) } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ${skyLast ? 'gl_Position.z = gl_Position.w;' : ''} }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec4 uFold,uAxis,uRiftPhase; uniform float uClash; uniform vec4 uPurpleSky; uniform vec3 uPurpleFront; uniform float uNow; uniform vec3 uSun; uniform vec4 uEclipse; uniform vec4 uDoomSky; uniform vec4 uDoomB; uniform vec4 uStarSky; uniform vec4 uStarB; uniform vec4 uStarC; uniform vec4 uBlow; uniform float uBlowK; uniform vec4 uGiant; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uCloud; uniform vec3 uCloudMid; uniform vec3 uCloudShade;
      ${VALE ? 'uniform sampler2D uCloudField; uniform sampler2D tCumulus; uniform float uOrchard;' : ''}
      ${VALE ? ORCHARD_CHART : ''}
      ${skyNoise}
      #ifdef CACHED_NIGHT
      uniform sampler2D tNightFields;
      #endif
      // ---- the night (the Sun That Walks's last, once his sun is a black hole) ----
      // Its stars are small balls in a grid of cells that the sky's sphere cuts through: no seam, no pole, each as
      // round and as fine as a pixel allows. Few are bright. They are blue-white through white to gold.
      vec3 nStars(vec3 d, float S, float many, float wide, float px, float tw) {
        vec3 p = d * S, i = floor(p), f = p - i - 0.5; float h = h3(i);
        if (h > many) return vec3(0.0);
        vec3 o = (vec3(h3(i + 17.0), h3(i + 31.0), h3(i + 53.0)) - 0.5) * 0.5;
        float r = min(0.2, max(wide, px * S * 0.9)), dist = length(f - o), mag = pow(h3(i + 71.0), 7.0), t = h3(i + 91.0);
        float b = (0.5 + 5.0 * mag) * (wide * wide) / (r * r) * (exp(-dist * dist / (r * r * 0.4)) + 0.1 * mag * exp(-dist / (r * 1.6)));
        vec3 c = t < 0.5 ? mix(vec3(0.6, 0.74, 1.0), vec3(1.0), t * 2.0) : mix(vec3(1.0), vec3(1.0, 0.74, 0.5), (t - 0.5) * 2.0);
        return c * b * (1.0 + tw * 0.35 * sin(uNow * (3.0 + 6.0 * t) + h * 40.0));
      }
      // The whole of it one way: the dark, lighter toward the land; the band of the galaxy about pole, its heart
      // toward heart, clouds of light with lanes of dust down its middle, where the faintest stars crowd; the stars.
      vec3 nNightSky(vec3 d, vec3 pole, vec3 heart, float px) {
        vec3 dark = mix(vec3(0.012, 0.02, 0.05), vec3(0.002, 0.004, 0.014), smoothstep(0.0, 0.5, d.y));
        #ifdef CACHED_NIGHT
        if (d.y <= -.02) return dark;
        vec2 field = .5 + .48 * d.xz * inversesqrt(1. + d.y);
        field.y *= .5;
        vec4 fog = texture2D(tNightFields, field);
        vec2 tint = texture2D(tNightFields, field + vec2(0., .5)).rg;
        float warp = fog.x, clouds = fog.y, fine = fog.z, lane = fog.w;
        #else
        float warp = nFbm(d * 2.6 + 11.0), clouds = nFbm(d * 6.5 + 2.0), fine = nFbm(d * 17.0 + 5.0);
        float lane = nFbm(d * 4.6 + vec3(9.0, 1.0, 4.0));
        vec2 tint = vec2(nFbm(d * 5.2 + 20.0), nFbm(d * 3.1 + 40.0));
        #endif
        float lat = dot(d, pole), toward = 0.5 + 0.5 * dot(d, heart);
        float wide = 0.13 + 0.16 * toward * toward, l2 = lat + 0.1 * (warp - 0.5);
        float band = exp(-l2 * l2 / (wide * wide));
        float dust = smoothstep(0.4, 0.62, lane * 0.75 + 0.25 * fine) * exp(-lat * lat / (wide * wide * 0.3));
        float glow = band * (0.4 + 1.0 * clouds + 0.5 * fine) * (0.5 + 0.8 * toward * toward) * (1.0 - 0.85 * dust);
        vec3 mw = mix(vec3(0.2, 0.28, 0.72), vec3(0.95, 0.66, 0.5), smoothstep(0.35, 0.95, toward) * band) * glow * 0.085;
        mw += vec3(0.75, 0.16, 0.38) * smoothstep(0.52, 0.74, tint.x) * band * (1.0 - dust) * 0.07;
        mw += vec3(0.1, 0.34, 0.42) * smoothstep(0.56, 0.8, tint.y) * 0.035;
        vec3 st = nStars(d, 38.0, 0.1, 0.085, px, 1.0) * 2.4 + nStars(d, 110.0, 0.15, 0.13, px, 0.6) + nStars(d, 230.0, min(0.8, 0.16 + 0.45 * glow), 0.15, px, 0.0) * 0.7 + nStars(d, 420.0, min(0.85, 0.06 + 0.6 * glow), 0.17, px, 0.0) * 0.5;
        return dark + (mw + st * (1.0 - 0.6 * dust)) * smoothstep(-0.02, 0.16, d.y);
      }
      // how much cloud there is one way: heaped clouds with level bottoms, bigger and closer together toward the horizon
      float cloud(vec3 d) {
        ${VALE ? `
        if (d.y <= 0.0) return 0.0;
        vec2 p = d.xz / (d.y + 0.24) * 1.69 + vec2(uNow * 0.006, 0.0);
        float m = texture2D(uCloudField, p * 0.0625 + 0.42).r, ds = dot(d, uSun);
        ` : `
        vec2 p = d.xz / (d.y + 0.2) * 1.35 + vec2(uNow * 0.006, 0.0);
        #ifdef CACHED_NIGHT
        if (d.y <= 0. || uStarB.w >= 1.) return 0.;
        // Mirror at the tile boundary so wind never exposes a seam.
        vec2 uv = (p + 7.) / vec2(16., 14.);
        uv.x = 1. - abs(2. * fract(uv.x * .5) - 1.);
        float m = texture2D(tNightFields, vec2(uv.x, .5 + .5 * uv.y)).b, ds = dot(d, uSun);
        #else
        float m = fbm(p * 0.9 + 3.0) + 0.22 * fbm(p * 3.3), ds = dot(d, uSun);
        #endif
        `}
        // (none stands before the sun; and for Gather they draw right back from it)
        // (the gap they leave is no circle: its edge wanders, as theirs do)
        // (worked out only near the sun: the rest of the sky is as cheap as it was)
        if (ds > 0.7) { float gap = ds + 0.07 * (n2(p * 1.7 + 11.0) - 0.5) + 0.035 * (n2(p * 4.3 + 5.0) - 0.5); m -= 0.42 * max(smoothstep(0.9, 0.99, gap), uEclipse.x * smoothstep(0.7, 0.95, ds)); }
        // (Gather's landing: they are blown away in a ring that goes out across the sky from over the place)
        if (uBlowK > 0.0) m -= 0.55 * uBlowK * (1.0 - smoothstep(uBlow.w - 0.16, uBlow.w, acos(clamp(dot(d, uBlow.xyz), -1.0, 1.0))));
        return smoothstep(0.6, 0.76, m) * smoothstep(0.0, ${VALE ? '0.14' : '0.07'}, d.y);
      }
      void main() {
        vec3 d = normalize(vDir);
        float pullSky=0.,bendSky=0.;
        if(uFold.w>0.){
          vec3 right=vec3(-uAxis.w,0.,uAxis.z);
          float x=dot(right,d),aim=dot(d.xz,uAxis.zw);
          pullSky=uFold.w*smoothstep(-.1,.6,aim);
          bendSky=abs(x);
          d=normalize(d+pullSky*(right*x*(.37+.13*sin(5.*d.y+uNow*.94))+
            vec3(0.,.14-.32*abs(x)+.061*sin(x*12.+uNow*.59),0.)));
        }
        float up = clamp(d.y, 0.0, 1.0), toSun = max(dot(d, uSun), 0.0);
        float skyHeight = pow(up, ${VALE ? '0.405' : '0.55'});
        ${VALE ? `
        // Rose at the skyline, indigo overhead. Keep the drift and direction
        // fixed in the world so the first few stars stay put when turning.
        skyHeight = mix(skyHeight, smoothstep(.18, .69, skyHeight), uOrchard);
        ` : ''}
        vec3 col = mix(uHorizon, uZenith, skyHeight);
        ${VALE ? `
        if (uOrchard > 0.0) {
          float px = max(length(dFdx(d)), length(dFdy(d)));
          col += nStars(d, 52.0, .32, .097, px, .21) * (uOrchard * smoothstep(.08, .34, up));
        }
        col += orchardChart(d);
        ` : ''}
        // (the sun, and its glare: none of it when something stands before it)
        col = mix(col, vec3(1.0, 0.93, 0.8), pow(toSun, 6.0) * 0.5 * (1.0 - uEclipse.y) * (1.0 - 0.9 * uGiant.y));
        col += vec3(1.0, 0.9, 0.7) * (pow(toSun, 900.0) * 30.0 + pow(toSun, 60.0) * 0.5) * (1.0 - uEclipse.y) * (1.0 - 0.8 * uGiant.z);
        // (the Sun That Walks's day: the sun swells, gold and then red, its face mottled and slowly turning over, darker
        //  toward its edge, flares along it and a glow about it. uGiant: its half-width as the eye sees it, how far it
        //  has gone to red, how far the heat has risen)
        if (uGiant.z > 0.0) {
          // (across its face, in its own radii: 1 at its limb)
          vec3 gx = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), gy = cross(gx, uSun);
          vec2 gp = vec2(dot(d, gx), dot(d, gy)) / sin(uGiant.x); float gl = dot(d, uSun) > 0.0 ? length(gp) : 9.0, gAA = fwidth(gl) * 1.3, gPx = fwidth(gl);
          vec2 gd = gp / max(length(gp), 1e-4);
          float gShow = smoothstep(0.0, 0.06, uGiant.z) * (1.0 - uEclipse.y), gRed = uGiant.y, gT = uNow * 0.07, gH = max(gl - 1.0, 0.0), gK = clamp(uGiant.x / 0.065, 1.0, 6.0), gF = max(1.86, gK * 0.6);
          // its light in the sky about it
          col += mix(vec3(1.0, 0.8, 0.42), vec3(1.0, 0.2, 0.06), gRed) * (exp(-gH * 2.4) * 0.34 + exp(-gH * 9.0) * 0.36) * gShow * smoothstep(0.0, 0.2, uGiant.z);
          if (gl < 1.6) {
            // the fires that stand off it all round: small, and here and there a long tongue; grainy, thinned toward their tips
            float g1 = n3(vec3(gd * 7.0 * gF, gl * 6.0 * gF - gT * 5.0)), g2 = n3(vec3(gd * 19.0 * gF + 4.0, gl * 16.0 * gF - gT * 10.0)), g3 = n3(vec3(gd * 52.0 * gF + 9.0, gl * 43.0 * gF - gT * 17.0));
            float gReach = (0.09 + 0.3 * g1 * g1 + 0.14 * g2) * 0.95 / gF;
            float gUp = clamp(gH / gReach, 0.0, 1.0), gFlame = smoothstep(0.08, 0.6, (1.0 - gUp) * (0.5 + 0.8 * g2) + (g3 - 0.5) * 0.7 * (1.0 - smoothstep(0.45, 0.9, 43.0 * gF * gPx)));
            vec3 gFire = mix(mix(vec3(1.0, 0.6, 0.1), vec3(1.0, 0.3, 0.04), gRed), mix(vec3(0.98, 0.4, 0.04), vec3(0.9, 0.12, 0.02), gRed), smoothstep(0.0, 0.45, gUp));
            gFire = mix(gFire, mix(vec3(0.9, 0.22, 0.02), vec3(0.6, 0.04, 0.01), gRed), smoothstep(0.45, 1.0, gUp));
            col = mix(col, gFire * 1.25, gFlame * 0.92 * gShow);
            if (gl < 1.0) {
              // its skin: read on the ball it is, turning slowly; the place it is read at is pulled about, and drifts
              vec3 gn = vec3(gp, sqrt(max(1.0 - gl * gl, 0.0)));
              float gca = cos(uNow * 0.012), gsa = sin(uNow * 0.012); vec3 gq0 = vec3(gn.x * gca + gn.z * gsa, gn.y, gn.z * gca - gn.x * gsa);
              // (the great slow currents in it, themselves dragged about: its skin goes with them, so its grain runs in streams and whorls)
              vec3 gc0 = gq0 * 2.3 + vec3(0.0, gT * 0.35, 0.0), gcu = vec3(n3(gc0 + 11.0), n3(gc0 + 23.0), n3(gc0 + 37.0)) - 0.5;
              vec3 gc1 = gq0 * 4.6 + gcu * 2.4 - vec3(gT * 0.5, 0.0, 0.0), gcv = vec3(n3(gc1 + 3.0), n3(gc1 + 17.0), n3(gc1 + 29.0)) - 0.5;
              vec3 gq = (gq0 + gcv * 0.17 + gcu * 0.08) * 3.4 * gK;
              vec3 gw = vec3(n3(gq * 1.3 + gT), n3(gq * 1.3 + 5.0 - gT), n3(gq * 1.3 + 9.0 + gT * 0.7)) - 0.5;
              gq += gw * 0.9;
              // mottling at five sizes, each finer one drifting faster; and over it a fine grain of brighter flecks
              float gf = 0.0, ga = 1.0, gsum = 0.0, gfr = 3.4 * gK; vec3 gpp = gq;
              for (int i = 0; i < 6; i++) { float gk = ga * (1.0 - smoothstep(0.45, 0.9, gfr * gPx)); gf += gk * n3(gpp + vec3(0.0, -gT * (0.8 + 0.7 * float(i)), gT)); gsum += gk; gpp = gpp * 2.13 + 3.1; ga *= 0.66; gfr *= 2.13; }
              gf /= max(gsum, 1e-3);
              float gs1 = n3(gq0 * 42.0 * gK + gw * 3.0 + vec3(0.0, gT * 2.0, 0.0)), gs2 = n3(gq0 * 95.0 * gK - vec3(gT * 3.0, 0.0, 0.0));
              float gF1 = 0.55 * (1.0 - smoothstep(0.45, 0.9, 42.0 * gK * gPx)), gF2 = 0.45 * (1.0 - smoothstep(0.45, 0.9, 95.0 * gK * gPx));
              float gFleck = smoothstep(0.42, 0.72, gs1) * gF1 + smoothstep(0.45, 0.75, gs2) * gF2;
              float gHeat = (gf - 0.5) * 3.0 + 0.4 + 0.42 * (gFleck - 0.35 * (gF1 + gF2)) + 0.22 * (1.0 - gRed);
              // great cooler and hotter regions; a few places where it is brightest; and dark threads winding through it
              float gBig = n3(gq0 * 1.7 + gcv * 0.9 + vec3(gT * 0.2, 0.0, 5.0)) * 0.6 + n3(gq0 * 3.9 + gcv * 1.5 + 8.0) * 0.4;
              float gAct = smoothstep(0.6, 0.8, n3(gq0 * 2.9 + gcu * 1.6 + vec3(31.0, gT * 0.25, 0.0)));
              float gThr = smoothstep(0.86, 0.97, 1.0 - abs(2.0 * n3(gq0 * 3.3 + gcv * 2.6 + 40.0) - 1.0)) * smoothstep(0.35, 0.6, n3(gq0 * 2.1 + 60.0));
              gHeat += (gBig - 0.5) * 1.5 + gAct * 0.6 - gThr * 0.75;
              // by its heat, in flat tones: gold's are the game's own sun's; the red giant's are deeper, and never white
              vec3 gc = mix(mix(vec3(0.84, 0.17, 0.01), vec3(0.3, 0.015, 0.008), gRed), mix(vec3(1.0, 0.38, 0.03), vec3(0.62, 0.05, 0.012), gRed), smoothstep(0.15, 0.4, gHeat));
              gc = mix(gc, mix(vec3(1.0, 0.56, 0.06), vec3(0.9, 0.14, 0.02), gRed), smoothstep(0.38, 0.56, gHeat));
              gc = mix(gc, mix(vec3(1.0, 0.78, 0.18), vec3(1.0, 0.34, 0.04), gRed), smoothstep(0.58, 0.78, gHeat));
              gc = mix(gc, mix(vec3(1.0, 0.95, 0.6), vec3(1.0, 0.62, 0.14), gRed), smoothstep(0.82, 1.02, gHeat));
              // its edge: it brightens toward it, and right at it there is a thin band of light
              float gRim = 1.0 - gn.z;
              gc = mix(gc, mix(vec3(1.0, 0.7, 0.12), vec3(0.95, 0.2, 0.03), gRed), smoothstep(0.35, 0.8, gRim) * 0.45);
              gc = mix(gc, mix(vec3(1.0, 0.9, 0.34), vec3(1.0, 0.36, 0.05), gRed), smoothstep(0.72, 0.9, gRim) * 0.7);
              gc = mix(gc, mix(vec3(1.0, 0.98, 0.6), vec3(1.0, 0.6, 0.16), gRed), smoothstep(0.9, 0.98, gRim));
              col = mix(col, gc * mix(1.35, 1.2, gRed), (1.0 - smoothstep(1.0 - gAA, 1.0, gl)) * gShow);
            }
          }
        }
        ${VALE ? LOW_CLOUDS : ''}
        // clouds, painted in three tones: lit where they face the sun, rose in their bodies, blue underneath
        float c = cloud(d) * (1.0 - smoothstep(0.08, 0.55, uGiant.z))${VALE ? ' * mix(.34,1.,smoothstep(.21,.48,d.y))' : ''};
        if (c > 0.0) {
          vec3 toS = normalize(uSun - d * dot(uSun, d));
          float c2 = cloud(normalize(d + toS * 0.045)), c3 = cloud(normalize(d - vec3(0.0, 0.05, 0.0)));
          float light = clamp((c - c2) * 2.2 + 0.55, 0.0, 1.0), under = clamp((c3 - c) * 1.5 + 0.2, 0.0, 1.0);
          vec3 cc = mix(uCloudShade, uCloudMid, smoothstep(0.15, 0.5, light));
          cc = mix(cc, uCloud, smoothstep(0.5, 0.85, light));
          cc = mix(cc, uCloudShade * 0.9, under * 0.5);
          col = mix(col, cc, c * 0.96);
        }
        if (uEclipse.y > 0.0 || uEclipse.z > 0.0) {
          // (Gather: something stands before the sun. The day goes out of the sky: deep blue overhead, and an ember of
          // light left along the whole horizon. What light gets round the thing is a thin hot ring at its edge and a
          // crown standing out from it in streamers; and as the spell grows, gold, in long rays)
          vec3 sx = normalize(cross(uSun, vec3(0.0, 1.0, 0.0))), sy = cross(sx, uSun);
          float ang = atan(dot(d, sy), dot(d, sx)), ts = max(dot(d, uSun), 0.0);
          float rays = 0.5 + 0.5 * sin(ang * 7.0 + 1.7 * sin(ang * 3.0 + uNow * 0.11)) * sin(ang * 19.0 - uNow * 0.07);
          float lum = dot(col, vec3(0.3, 0.5, 0.2));
          vec3 dusk = mix(vec3(0.56, 0.31, 0.15), vec3(0.035, 0.055, 0.14), smoothstep(-0.02, 0.4, d.y + 0.05 * (rays - 0.5)));
          col = mix(col, dusk * (0.3 + 1.0 * lum), uEclipse.y * 0.92);
          float past = max(acos(min(dot(d, uSun), 1.0)) - uEclipse.w, 0.0);
          float crown = exp(-past / 0.006) * 2.2 + exp(-past / 0.06) * (0.2 + 0.8 * rays) * 0.75 + exp(-past / 0.22) * 0.16;
          col += vec3(1.0, 0.95, 0.86) * crown * uEclipse.y;
          col = mix(col, dot(col, vec3(0.3, 0.5, 0.2)) * vec3(1.25, 0.95, 0.6), uEclipse.z * 0.5 * (1.0 - 0.6 * pow(ts, 1.5)));
          col += vec3(1.0, 0.8, 0.42) * uEclipse.z * (pow(ts, 5.0) * 0.62 * (0.15 + 0.85 * rays) + pow(ts, 16.0) * 0.5);
        }
        float nPx = max(length(dFdx(d)), length(dFdy(d)));
        if (uStarSky.w > 0.0 || uStarB.w > 0.0) {
          // (The Sun That Walks's last: his sun lives a star's life, and the sky is its sky. Its colour takes the day,
          // brightest about it. Then it is a black hole and the day is gone: night.)
          vec3 nAx = uStarSky.xyz; float nAng = acos(clamp(dot(d, nAx), -1.0, 1.0)), nLum = dot(col, vec3(0.3, 0.5, 0.2));
          vec3 nCast = uStarB.rgb * (0.22 + 0.78 * nLum) * (0.38 + 2.5 * exp(-nAng * 1.7));
          col = mix(col, nCast, uStarSky.w * 0.88);
          float nK = uStarB.w;
          if (nK > 0.0) {
            // (The night is clear. The band of the galaxy lies across the sky through the hole, its heart behind
            // it; and the hole draws the whole sky round itself, the faster the nearer, so the band is wound in.)
            float nR = uStarC.y, nOut = max(nAng - nR, 0.0), nA = uStarC.x * (0.05 + 0.55 * exp(-nAng * 2.1)), nC = cos(nA), nS = sin(nA);
            vec3 nD = d * nC + cross(nAx, d) * nS + nAx * dot(nAx, d) * (1.0 - nC);
            vec3 nH = normalize(cross(vec3(0.0, 1.0, 0.0), nAx)), nPole = cross(nAx, 0.8 * nH + 0.6 * cross(nAx, nH));
            vec3 nNight = nNightSky(nD, nPole, nAx, nPx);
            nNight += vec3(1.0, 0.62, 0.28) * exp(-nOut * 5.0) * 0.14;
            col = mix(col, nNight, nK);
          }
        }
        if (uDoomSky.w > 0.0) {
          // (Doom: the sky goes to one flat crimson, as a stain that spreads from the place in it where the hole will
          // be, its edge ragged: brightest about that place, deepening away from it to near black behind. What clouds
          // there were are only a little lighter in it. Long soft strokes of paler red are wound in about the place.)
          float R = uDoomB.x; vec3 ax = uDoomSky.xyz;
          float ang = acos(clamp(dot(d, ax), -1.0, 1.0));
          vec3 dx = normalize(cross(ax, vec3(0.0, 1.0, 0.0))), dy = cross(dx, ax);
          float phi = atan(dot(d, dy), dot(d, dx)), reach = uDoomSky.w * 3.7;
          float k = (1.0 - smoothstep(reach - 0.3, reach, ang + 0.16 * (fbm(vec2(cos(phi), sin(phi)) * 2.6 + 3.0) - 0.5))) * smoothstep(0.0, 0.04, uDoomSky.w);
          vec3 red = mix(vec3(0.3, 0.005, 0.05), vec3(0.115, 0.003, 0.032), smoothstep(0.1, 1.4, ang));
          red = mix(red, vec3(0.03, 0.002, 0.024), smoothstep(1.3, 2.9, ang) * 0.85) * (0.72 + 0.28 * smoothstep(0.0, 0.3, d.y));
          red = mix(red, red * 1.5 + vec3(0.03, 0.0, 0.012), c * 0.3);
          float turn = phi + 2.2 * log(ang + 0.05) + uDoomB.y, v = log(ang + 0.05) * 1.5 - uDoomB.y * 0.16;
          float st = fbm(vec2(cos(turn), sin(turn)) * 0.9 + vec2(v * 2.2, -v * 1.3) + 4.0);
          red = mix(red, vec3(0.6, 0.17, 0.27), smoothstep(0.55, 0.68, st) * 0.4 * uDoomB.w * (1.0 - smoothstep(1.2, 2.4, ang)) * smoothstep(R * 1.4, R * 1.4 + 0.12, ang));
          col = mix(col, red, k);
        }
        if(pullSky>0.){
           float halo=exp(-bendSky*6.);
           float shaft=pow(.5+.5*sin(29.*bendSky+2.*fbm(d.xy*6.)+uNow*.36),8.);
           col*=mix(vec3(1.),vec3(.42,.59,.81),pullSky*.75);
           col+=pullSky*vec3(1.,.68,.33)*(halo*(.39+shaft*.42)+.32*uClash);
        }
        // A world-space opening. Its two star layers drift at different
        // rates while the edges remain locked to the player's fault.
        if(uRiftPhase.y>0.){
          vec3 ray=normalize(vDir);
          float aim=dot(ray.xz,uAxis.zw);
          vec2 p=vec2(dot(ray.xz,vec2(-uAxis.w,uAxis.z)),ray.y);
          float g=uRiftPhase.y*smoothstep(-.05,.5,aim)*smoothstep(-.04,.24,p.y);
          float spine=(.045*sin(p.y*7.)+.021*sin(p.y*26.)+.006*sin(p.y*71.))*smoothstep(0.,.4,p.y);
          float edge=abs(p.x-spine)-g*(.14+.16*p.y+.036*sin(p.y*19.));
          if(g>0. && edge<.17){
            float cloud=fbm(p*vec2(7.,4.)+vec2(.07*uNow,0.));
            edge+=g*(.048*(cloud-.5)+.008*sin(221.*p.y));
            vec3 night=vec3(.002,.003,.021)+vec3(.08,.043,.27)*pow(max(.0,cloud),2.);
            night+=vec3(.028,.19,.37)*exp(-abs(p.x-.16*sin(p.y*6.)+.08*cloud)*21.)*cloud;
            for(int i=0;i<2;i++){
              vec2 st=(p+vec2(0.,uNow*(.002+.004*float(i))))*(i==0?62.:131.);
              vec2 cell=floor(st),v=fract(st)-.5;
              float seed=fract(sin(dot(cell,vec2(43.73,87.16)))*41319.);
              v+=.32*sin(cell.yx*5.41);
              night+=vec3(.73,.86,1.26)*step(.81,seed)*exp(-dot(v,v)*(i==0?107.:45.))*(.84+.51*sin(uNow*2.+seed*871.));
            }
            col=mix(col,night,(1.-smoothstep(-.003,.002,edge))*smoothstep(0.,.14,g));
            col+=g*(vec3(.17,.49,1.)*exp(-abs(edge)*44.)+vec3(1.4,1.62,1.9)*exp(-abs(edge)*330.));
          }
        }
        ${farMagic ? purpleSky : ''}
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  sky.frustumCulled = false;
  if (cacheSky) cacheNightSky(renderer, sky.material, skyNoise);
  if (VALE) {
    const skyU = sky.material.uniforms;
    U.uCloudField = { value: cloudBank() };
    skyU.uCloudField = U.uCloudField;
    skyU.uZenith.value.set('#2d69e9');
    skyU.uHorizon.value.set('#b6e8ff').multiplyScalar(1.21);
    skyU.uCloudMid.value.set('#fff3e8').multiplyScalar(1.144);
    skyU.uCloudShade.value.set('#a0c0fa');
  }
  const orchardSky = VALE ? createOrchardSky(U, sky.material.uniforms) : null;
  // The sky does not write depth. Draw after solid surfaces so hardware
  // can reject fragments hidden by the hills and the roofs.
  sky.renderOrder = skyLast ? 90 : -10;
  group.add(sky);

  // ========================================================================================================= the ground
  say('Rolling out the grass');
  await turn();
  // (the land near by has a point for each cell of the picture of its height, and is set where the picture says as it
  // is drawn: so what is dug out of it, or heaped on it, is seen at once and costs nothing more)
  let valeLand, hills;
  const landMat = (near) => {
    const outer = !near && farMagic;
    // On the fixed Performance preset, let whole stretches of undisturbed
    // ground skip noise calculations whose contribution would be zero.
    const compact = (VALE || performanceMeadow) && grade?.fixed && grade.name === 'performance';
    const lean = compact && sweepOptions.get('landMobile') !== '0';
    const pigment = lean && near && sweepOptions.get('landPigment') !== '0' && meadowPigment(renderer, U, AIR + GROUND);
    const when = condition => compact ? `if (${condition}) ` : '';
    const m = shadowed(air, {
      key: `land-${near}-${outer}${compact ? '-compact' : ''}${lean ? '-lean' : ''}${pigment ? '-pigment' : ''}`,
      vertexPars: 'varying vec3 vWorld; varying vec3 vNw;' + (near && (VALE || performanceMeadow) ? 'attribute vec2 aTile;' : '') + (outer ? ' attribute float fault; varying float vFault;' : ''),
      vertex: near ? /* glsl */ `#include <begin_vertex>
  ${VALE ? 'transformed.xz += aTile;' : performanceMeadow ? 'transformed.xz = min(transformed.xz + aTile, uMap.xy + vec2(uMap.w - 0.25));' : ''}
  vec2 lUv = mapUv(transformed.xz); float lE = 1.0 / ${DN}.0;
  transformed.y = texture2D(tHeight, lUv).r;
  float lhx = texture2D(tHeight, lUv + vec2(lE, 0.0)).r - texture2D(tHeight, lUv - vec2(lE, 0.0)).r, lhz = texture2D(tHeight, lUv + vec2(0.0, lE)).r - texture2D(tHeight, lUv - vec2(0.0, lE)).r;
  vWorld = transformed; vNw = normalize(vec3(-lhx, 2.0 * uMap.w * lE, -lhz));` : VALE ? /* glsl */ `#include <begin_vertex>
  // Use the exact same half-float sample as the last row of the near map.
  vec2 lRing = abs(position.xz - vec2(0.25, ${CENTRE_Z + 0.25}));
  vNw = normal;
  if (max(lRing.x, lRing.y) < ${MAP.size / 2}.5) {
    vec2 uv = mapUv(position.xz), ex = vec2(1.0 / ${DN}.0, 0.0);
    transformed.y = texture2D(tHeight, uv).r;
    float dx = texture2D(tHeight, uv - ex).r - texture2D(tHeight, uv + ex).r;
    float dz = texture2D(tHeight, uv - ex.yx).r - texture2D(tHeight, uv + ex.yx).r;
    vNw = normalize(vec3(dx, 1.0, dz));
  }
  vWorld = transformed; ${outer ? `vFault = max(lRing.x, lRing.y) < ${MAP.size / 2}.5 ? max(0.,-texture2D(tHeight,mapUv(position.xz)).g) : fault;` : ''}` : '#include <begin_vertex>\n  vWorld = position; vNw = normal;' + (outer ? ' vFault = fault;' : ''),
      fragmentPars: 'varying vec3 vWorld; varying vec3 vNw; uniform vec4 uPurpleCut; uniform vec2 uPurpleHeat; uniform float uRiftCount; uniform vec4 uFold,uAxis;' + (outer ? ' varying float vFault;' : '') + (VALE ? CRAGS : '') + (near && VALE ? PAVING : '')
        + (lean ? 'uniform vec3 uLandActive;' : '') + (pigment ? 'uniform sampler2D tPigment;' : ''),
      fragment: /* glsl */ `
  vec2 xz = vWorld.xz, uv = mapUv(xz);
  if(uFold.w>.006){
    vec2 rel=xz-uAxis.xy;
    float reach=dot(rel,uAxis.zw);
    if(reach>7.6&&reach<106.4&&abs(dot(rel,vec2(-uAxis.w,uAxis.z)))<2.92)discard;
  }
  float inMap = ${VALE ? '1.0 - smoothstep(0.495, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)))' : 'step(abs(uv.x - 0.5), 0.498) * step(abs(uv.y - 0.5), 0.498)'};
  ${near || VALE ? '' : 'if (inMap > 0.5) discard;'}
  vec4 lKind = mix(vec4(0.0, 0.0, 0.0, 1.0), texture2D(tKind, uv), inMap), lSt = ${lean ? 'uLandActive.x == 0. ? vec4(0.) : ' : ''}stateAt(xz) * inMap;
  ${VALE && near ? `
  vec2 lPaving = texture2D(tValePaving, uv).rg;
  lKind.r *= 1.0 - smoothstep(0.17, 0.82, lPaving.g);
  lKind.a = max(lKind.a, lPaving.g * 0.65);
  ` : ''}
  vec3 lRoot, lTip;
  ${pigment ? `
  if (uLandActive.z > 0.) {
    lTip = texture2D(tPigment, uv).rgb;
    lRoot = lTip * vec3(0.2, 0.42, 0.5);
  } else` : ''} meadow(xz, lRoot, lTip);
  float lD = distance(vWorld, cameraPosition);
  // near, it is the dark between the blades; further, where the blades give out, it is the grass itself seen from above
  vec3 lCol = mix(lRoot * 1.2, lTip * ${VALE ? '0.935' : '0.8'}, smoothstep(5.0, 44.0, lD));
  ${VALE ? `
  // Two different scales and directions of brushwork. The long marks
  // bend along the contours, short ones break up their edges.
  vec4 lWash = texture2D(tValePasture, mat2(0.0064, 0.0032, -0.0038, 0.0084) * xz
    + vWorld.y * vec2(0.0028, 0.0019));
  vec4 lSward = texture2D(tValePasture, mat2(0.013, -0.019, 0.016, 0.015) * xz
    + vWorld.y * vec2(-0.0063, 0.0048) + lWash.r * vec2(0.014, -0.009));
  float lRock = dot(lSward.rg, vec2(0.68, 0.32));
  float lBreak = dot(lWash.rg, vec2(0.76, 0.24));
  // Past the height texture, continue the beach on the actual triangles.
  // Only the headwater lies above sea level on the outer ring. Its last
  // reach rises another metre before it levels off in the hills.
  float lExtent = max(abs(xz.x), abs(xz.y - ${CENTRE_Z}.0));
  float lVerge = smoothstep(${MAP.size / 2 - 1}.0, ${MAP.size / 2 + 5}.0, lExtent);
  if (inMap < 1.0) {
    float lLevel = -0.14;
    if (xz.y < -316.0 && abs(xz.x + 172.0) < 20.0) {
      float lHead = clamp((-xz.y - 297.0) / 68.0, 0.0, 1.0);
      vec2 lSource = xz + vec2(170.0 + 3.0 * lHead, 297.0 + 68.0 * lHead);
      lLevel = mix(43.0 + 9.0 * smoothstep(227.0, 345.0, -xz.y), lLevel,
        smoothstep(12.0, 17.0, length(lSource)));
    }
    float lDry = vWorld.y - lLevel + 0.35 * (lSward.g - 0.5) + 0.14 * (lWash.g - 0.5);
    float lShore = 1.0 - smoothstep(0.12, 1.16, lDry);
    float lSod = smoothstep(0.08, 0.54, lDry) * (1.0 - smoothstep(41.0, 66.0, vWorld.y))
      * smoothstep(0.69, 0.9, vNw.y);
    lKind.gba += (1.0 - inMap) * vec3(lShore, lSod * (1.0 - lShore) * (0.035 + 0.28 * lBreak), lSod - 1.0);
    lCol = mix(lCol, lTip * 0.84, lVerge);
  }
  float lField = max(smoothstep(12.0, 33.0, lD), lVerge);
  float lPool = 0.56 * lBreak + 0.26 * lRock + 0.18 * lWash.g + 0.19 * dot(vNw.xz, uSun.xz);
  float lClover = 1.0 - smoothstep(0.24, 0.51, lPool);
  float lHay = smoothstep(0.53, 0.83, lPool);
  vec3 lPasture = mix(lCol, uG4 * vec3(0.67, 0.69, 1.04), lClover * 0.75);
  lPasture = mix(lPasture, uG3 * vec3(0.97, 0.96, 0.89), lHay * 0.79);
  lCol = mix(lCol, lPasture * (0.947 + 0.42 * (lSward.g - 0.5) + 0.34 * (lWash.g - 0.5)), lField);

  // Shaded granite on the faces of the falls, pale scree on the high ridges.
  float lSteep = 1.0 - smoothstep(0.64, 0.85, vNw.y + (lRock - 0.5) * 0.21);
  float lHigh = smoothstep(36.0, 69.0, vWorld.y + 12.0 * lBreak);
  float lAlpine = smoothstep(65.0, 98.0, vWorld.y + 15.0 * lRock - 8.0 * lBreak);
  vec3 lStone = mix(vec3(0.105, 0.12, 0.17), vec3(0.38, 0.355, 0.32), smoothstep(0.24, 0.76, lRock));
  // On the wooded slopes the clearings run down between broken spurs,
  // rather than stopping at a contour line around the entire mountain.
  float lPines = smoothstep(0.28, 0.72, (1.0 - lBreak) * 0.68 + lRock * 0.32);
  float lWooded = max(lHigh, smoothstep(${MAP.size / 2 + 4}.0, ${MAP.size / 2 + 47}.0, lExtent)) * (0.19 + 0.63 * lPines);
  lCol = mix(lCol, uG4 * vec3(0.53, 0.43, 0.86) * (0.59 + 0.73 * lSward.g), lWooded);
  if (lSteep > 0.01 && lD < 104.0 && lHigh < 1.0) {
    // Wind-cut shelves. Offset horizontal bands by the shape of the rock,
    // with a darker lower face and sparse moss along their upper edges.
    float lCut = vWorld.y * 0.46 + 0.73 * lRock + 0.2 * lSward.g + 1.46 * lBreak;
    float lLayer = fract(lCut);
    float lSlab = aNoise(vec2(dot(xz, vec2(0.47, -0.37)), floor(lCut) * 0.81));
    float lChip = lSward.g;
    float lEdge = 1.0 - smoothstep(0.04, 0.18, abs(lLayer - 0.19));
    float lLight = smoothstep(0.68, 0.86, lLayer) * smoothstep(0.25, 0.68, lSlab);
    vec3 lWall = lStone * (0.70 + 0.42 * lSlab + 0.26 * lChip + 0.36 * lLight - 0.22 * lEdge);
    float lMoss = smoothstep(0.66, 0.82, lChip * 0.43 + lSlab * 0.57) * smoothstep(0.41, 0.95, lLayer);
    lStone = mix(lStone, mix(lWall, uG3 * 0.47, lMoss * 0.82), (1.0 - lHigh) * (1.0 - smoothstep(37.0, 104.0, lD)));
  }
  float lCliff = max(lHigh, 0.28 * smoothstep(0.08, 0.92, lSteep));
  float lCrag = max(lSteep * (1.0 - lHigh * (0.19 + 0.56 * lPines)), lAlpine * 0.82);
  // Skip the three stone projections on high grass. The rock also
  // colours the wet banks at the falls, even where the stone is level.
  if (lCliff > 0.0 && max(lCrag, lKind.g) > 0.0) {
    vec4 lFacetMap = cragTexture(vWorld, vNw, lBreak, lRock);
    float lFacet = smoothstep(0.27, 0.73, lFacetMap.a * 0.32 + lRock * 0.68);
    vec3 lSlate = mix(vec3(0.061, 0.091, 0.142), vec3(0.238, 0.265, 0.321), lFacet);
    float lRelief = dot(lFacetMap.gb - 0.5, vec2(-0.41, 0.63));
    lSlate *= 0.66 + 0.31 * lBreak + 0.27 * lFacetMap.r + 0.52 * lRelief;
    lStone = mix(lStone, lSlate, lCliff);
  }
  lCol = mix(lCol, lStone, lCrag);
  lCol = mix(lCol, vec3(0.69, 0.78, 0.93), smoothstep(77.0, 98.0, vWorld.y + 11.0 * lRock - 7.0 * lBreak) * (1.0 - lSteep));
  ` : `
  // the far hills are wooded: darker in drifts
  lCol = mix(lCol, uG4 * 0.4, ${outer ? 'smoothstep(127.,150.,max(abs(xz.x),abs(xz.y)))' : '(1.0 - inMap)'} * smoothstep(0.42, 0.62, aNoise(xz * 0.02 + 5.0) * 0.7 + aNoise(xz * 0.07) * 0.3) * 0.8);
  `}
  // (burnt ground is not one black: char, and paler drifts of ash on it)
  ${when('lSt.r > 0. || lSt.b > 0.')}lCol = mix(lCol, mix(uAsh * 0.7, vec3(0.2, 0.19, 0.18), smoothstep(0.4, 0.72, aNoise(xz * 1.9 + 11.0)) * 0.7 * lSt.r), max(lSt.r, min(1.0, lSt.b * 1.7)) * 0.92);
  ${VALE && near ? `
  vec4 lInk = texture2D(tValeBrush, xz / 7.7);
  vec2 lMarks = texture2D(tValeBrush, mat2(0.028, -0.011, 0.011, 0.028) * xz).rg;
  float lBrush = lMarks.r - 0.5;
  // The verges feather irregularly into the rut and track. Keep this in
  // the material, independent of walkability or the authored path mask.
  ${lean ? `
  vec4 lHt = texture2D(tHeight, uv) * inMap;
  vec2 lRoute = texture2D(tValeWear, uv).rg;
  float lWear = max(max(lKind.r, lRoute.g), max(lPaving.r, lHt.b)) > 0. ? aNoise(xz * 1.3) : 0.;
  ` : 'float lWear = aNoise(xz * 1.3);'}
  float lRag = (lWear - 0.5) * 0.392 + lBrush * 0.576 + (lInk.r - 0.5) * 0.487 + (lSward.g - 0.5) * 0.34;
  lKind.r = smoothstep(0.31, 0.994, lKind.r + lRag * lKind.r * (1.0 - lKind.r) * 3.93);
  ${lean ? '' : 'vec2 lRoute = texture2D(tValeWear, uv).rg;'}
  float lStep = smoothstep(0.154, 0.831, lRoute.g + lRag * lRoute.g * (1.0 - lRoute.g) * 1.94);
  float lDust = max(lKind.r, lStep);
  if (lDust > 0.001 && lPaving.r < 0.999)
    lCol = cartLane(lCol, lRoute.r, lDust, lWear, lRock, lInk, lMarks, lSward.ba);
  lInk.ba = mix(lInk.ba, vec2(0.5), lPaving.r);
  float lGreens = (1.0 - lDust) * lKind.a;
  lCol *= 1.0 + lGreens * (0.55 * lBrush + 0.38 * (lInk.r - 0.5));
  // Pine litter turns Hushwood's trails a deeper brown. The turf and
  // paths share a soft edge so adjoining yards retain their own colour.
  vec2 lWood = (xz - vec2(-10.0, -179.0)) * vec2(0.015, 0.018);
  float lForest = 1.0 - smoothstep(0.27, 1.0, dot(lWood, lWood) + 0.17 * (lBreak - 0.5));
  vec3 lNeedles = vec3(0.7, 0.6, 0.56) + (lInk.r - 0.5) * 0.44;
  lCol *= mix(vec3(1.0), lNeedles, lForest * lDust);
  ` : VALE ? `
  float lGreens = lKind.a;
  if (lD < 48.0) {
    float lShort = texture2D(tValeBrush, xz / 7.7).r - 0.5;
    float lLong = texture2D(tValeBrush, mat2(0.028, -0.011, 0.011, 0.028) * xz).r - 0.5;
    lCol *= 1.0 + lGreens * (0.55 * lLong + 0.38 * lShort) * (1.0 - smoothstep(33.0, 48.0, lD));
  }
  ` : 'lCol = mix(lCol, uEarth * (0.82 + 0.36 * smoothstep(0.3, 0.7, aNoise(xz * 1.3))), lKind.r);'}
  ${VALE ? `
  // Follow the planted flowers past the end of their draw distance.
  // Cornflowers grow in the grass, buttercups on the sunnier slopes.
  float lDrift = smoothstep(21.0, 39.0, lD + 7.0 * lVerge) * lGreens * min(1.0, lKind.b * 1.83 + 0.11);
  lDrift *= (1.0 - smoothstep(0.1, 0.5, lSt.r + lSt.b)) * (1.0 - 0.7 * lSt.g);
  vec2 lPetals = smoothstep(vec2(0.058), vec2(0.67), lSward.ba + lWash.ba * 0.098);
  vec3 lGold = mix(vec3(1.0, 0.64, 0.61), vec3(1.0, 0.9, 0.32), smoothstep(0.33, 0.65, lBreak));
  lCol = mix(lCol, vec3(0.055, 0.105, 0.83), lDrift * lPetals.x * 0.86);
  lCol = mix(lCol, lGold, lDrift * lPetals.y * 0.72);
  ` : ''}
  // (burnt out: pale ash over everything, darker in drifts; what a spell has charred is still black on it)
  ${when('uScorch.x > 0.')}lCol = mix(lCol, vec3(0.6, 0.585, 0.56) * (0.72 + 0.4 * aNoise(xz * 0.7 + 5.0)) * (1.0 - 0.7 * smoothstep(0.6, 0.82, aNoise(xz * 0.31 + 21.0))), uScorch.x * (1.0 - 0.9 * lSt.r));
  ${lean ? 'if (lKind.g > 0.) {' : ''}
  vec3 lBank = mix(uSand, uEarth * 0.55, smoothstep(0.3, 0.8, aNoise(xz * 0.8)));
  ${VALE ? `
  // The cataract has a wet rock apron. Keep the river's sandy sediment
  // on the level shores, never in a strip up the waterfall wall.
  vec2 lMill = xz - vec2(-199.0,-191.0);
  float lFalls = 1.0 - smoothstep(490.0, 1400.0, dot(lMill, lMill));
  lBank = mix(lBank, mix(lStone, lBank * vec3(0.48, 0.55, 0.76), 0.34), lFalls);
  lCol = mix(lCol, lBank, lKind.g * (1.0 - lSteep * lFalls));
  ` : 'lCol = mix(lCol, lBank, lKind.g);'}
  ${lean ? '}' : ''}
  ${VALE && near ? 'vec3 lBevel; lCol = stonePaving(xz, lPaving.r, lCol, lInk, lWear, lMarks, lBevel);' : ''}
  // Dug ground. What is under the meadow lies in layers, and a hole shows them as rings down its sides: a dark line of
  // topsoil under the turf, brown earth, ochre clay, and stony ground at the bottom of a deep one. Earth thrown out
  // and heaped is loose: brown, and dark where it is damp. (None of it is one flat colour, and its edge is ragged.)
  ${lean && near && VALE ? '' : 'vec4 lHt = texture2D(tHeight, uv) * inMap;'}
  float lDug = lHt.g, lDeep = max(-lDug, 0.0), lHeap = max(lDug, 0.0);
  // Noise can push undisturbed dirt over the cutoff. Restrict the
  // expensive crater material and its shadow walk to exposed texels.
  float lBare = ${lean ? 'lHt.b <= 0. ? 0. : ' : ''}smoothstep(0.22, 0.5, lHt.b + (aNoise(xz * 2.1 + 4.0) - 0.5) * 0.4 + (aNoise(xz * 7.0) - 0.5) * 0.15);
  ${outer ? 'lDeep = vFault; lBare = smoothstep(.01,.55,vFault * (.68 + aNoise(xz*1.3)));' : ''}
  if (lBare > 0.0) {
    float lw = lDeep + (aNoise(xz * 0.9 + 5.0) - 0.5) * 0.34 + (aNoise(xz * 4.0 + 9.0) - 0.5) * 0.1;
    ${VALE && near ? `
    vec3 lE0 = exposedBank(${EARTH[0]}, ${EARTH[1]}, ${EARTH[2]}, ${EARTH[3]},
                          lw, lDug, vWorld, lInk.rg, lMarks, lSward.rg, lWear);
    ` : `
    vec3 lE0 = mix(${EARTH[0]}, ${EARTH[1]}, smoothstep(0.16, 0.24, lw));
    lE0 = mix(lE0, ${EARTH[2]}, smoothstep(0.95, 1.05, lw));
    lE0 = mix(lE0, ${EARTH[3]}, smoothstep(1.95, 2.08, lw));
    // (a thin dark seam where one layer gives way to the next; and stones in the lowest)
    lE0 *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.05, abs(lw - 1.0))) - 0.28 * (1.0 - smoothstep(0.0, 0.05, abs(lw - 2.0)));
    lE0 *= 0.9 + 0.2 * smoothstep(0.2, 0.8, aNoise(xz * 2.3 + 3.0));
    lE0 = mix(lE0, vec3(0.42, 0.39, 0.35), smoothstep(1.95, 2.1, lw) * smoothstep(0.66, 0.74, aNoise(xz * 2.6 + 40.0)) * 0.6);
    // (what was thrown out: clods, lighter where they have dried)
    vec3 lE1 = mix(${EARTH[0]} * 1.7, ${EARTH[1]} * 1.05, smoothstep(0.15, 0.85, aNoise(xz * 1.9 + 13.0)));
    lE0 = mix(lE0, lE1, smoothstep(0.0, 0.06, lHeap) * (1.0 - smoothstep(0.0, 0.1, lDeep)));
    `}
    // (soot where it was burnt, in streaks: never the whole of it black)
    lE0 = mix(lE0, uAsh * 1.4, lSt.r * 0.5 * smoothstep(0.4, 0.75, aNoise(xz * 1.1 + 31.0)));
    lCol = mix(lCol, lE0, lBare);
  }
  // frost lies on whatever is there: grass, a path, a shore
  ${when('lSt.g > 0.')}lCol = mix(lCol, uFrost * (0.78 + 0.14 * aNoise(xz * 2.2 + 3.0)), lSt.g * 0.85);
  vec3 lN = ${compact ? 'lBare == 0. ? normalize(vNw) : ' : ''}normalize(vNw + lBare * 0.3 * vec3(aNoise(xz * 4.3 + 1.0) - 0.5, 0.0, aNoise(xz * 4.3 + 7.0) - 0.5));
  ${VALE && near ? `
  lN = normalize(lN + lBevel * (1.0 - lBare));
  lN.xz += (lInk.ba - 0.5) * lKind.r * (1.0 - lBare) * 0.5;
  float lUnder = max(0.0, -lHt.a) * (1.0 - lBare);
  lCol *= 1.0 - lUnder * mix(vec3(0.91, 0.88, 0.81), vec3(1.37, 1.18, 0.72), smoothstep(22.0, 56.0, lD));
  ` : ''}
  ${VALE ? `
  // The playable rectangle ends before the square ground mesh does.
  // Its outer strip shares the hillside trees with the horizon ring.
  if (xz.y > 282.0 || xz.y < ${BOUNDS.z0 + 6}.0 || abs(xz.x) > ${BOUNDS.x1 - 6}.0)
    lCol *= 1.0 - texture2D(tValeSkyline, xz / 1024.0 + 0.5).r * vec3(1.1, 0.95, 0.71);
  ` : ''}
  // (dug ground shades itself: the side of a hole toward the sun throws its shadow across the floor. The picture of
  // the ground's height is walked toward the sun a little way, and only where the ground has been dug.)
  float lSelf = 1.0, lHollow = 0.0;
  if (inMap > .5 && lBare > 0.0) for (int i = 1; i <= 9; i++) { vec3 lq = vWorld + vec3(0.0, 0.05, 0.0) + uSun * (float(i) * 0.75); lSelf = min(lSelf, smoothstep(-0.22, 0.03, lq.y - texture2D(tHeight, mapUv(lq.xz)).r)); }
  // (and a hollow is dark: what lies lower than the ground a pace to each side of it sees less of the sky, and less of the sun)
  if (inMap > .5 && lBare > 0.0) { float le = 1.1 * uMap.z; lHollow = clamp((0.25 * (texture2D(tHeight, uv + vec2(le, 0.0)).r + texture2D(tHeight, uv - vec2(le, 0.0)).r + texture2D(tHeight, uv + vec2(0.0, le)).r + texture2D(tHeight, uv - vec2(0.0, le)).r) - vWorld.y) * 1.3, 0.0, 0.8); }
  float lSun = smoothstep(-0.1, 0.55, dot(lN, uSun)) * outgoingLight.g * lSelf * (1.0 - 0.6 * lHollow);
  // (the bottom of a hole sees less of the sky)
  vec3 lC = lit(lCol, lSun * mix(1.0, ${VALE ? '0.62 + 0.1 * smoothstep(27.0, 50.0, lD)' : '0.62'}, lKind.a * (1.0 - lBare)), (1.0 - 0.55 * smoothstep(0.3, 2.4, lDeep)) * (1.0 - 0.75 * lHollow)) + lCol * lamps(vWorld);
  ${VALE && near ? `
  float lGlow = texture2D(tValeGlow, uv).r * (1.0 - lBare);
  lC += (lCol * vec3(0.77, 0.31, 0.065) + vec3(0.05, 0.014, 0.001)) * lGlow;
  ` : ''}
  // where it is alight the ground glows between the blades; and a seal is drawn on it in light
  float lTurf = (1.0 - lKind.r) * (1.0 - lKind.g) * (1.0 - lBare);
  ${when('lSt.b > 0.')}lC += vec3(2.2, 0.55, 0.06) * lSt.b * smoothstep(0.35, 0.75, aNoise(xz * 5.0 + uNow * vec2(0.7, 1.3))) * lTurf;
  ${when('lSt.r > 0.')}lC += vec3(1.6, 0.3, 0.03) * lTurf * lSt.r * (1.0 - lSt.b) * smoothstep(0.78, 0.9, aNoise(xz * 9.0 + 17.0)) * (0.5 + 0.5 * sin(uNow * 2.0 + xz.x * 3.0)) * step(lSt.r, 0.98);
  // The moving front leaves thin hot faults in the exposed soil. The start
  // of the trench cools first. Undisturbed grass and water stay dark.
  if (uPurpleHeat.x > 0. && lBare > .01 && lDeep > .025) {
    vec2 ray = uPurpleCut.zw - uPurpleCut.xy;
    float along = clamp(dot(xz-uPurpleCut.xy,ray)/max(.001,dot(ray,ray)),0.,1.);
    float width = length(xz - (uPurpleCut.xy+ray*along));
    float heat = lBare*(1.-smoothstep(6.5,13.2,width))*smoothstep(0.,.34,uPurpleHeat.x-.18*(1.-along));
    float veins = aNoise(xz*1.32+.38*aNoise(xz*3.7))+.19*aNoise(xz*5.3);
    float edge = abs(veins-.56);
    float pulse = .67+.33*sin(along*26.-uPurpleHeat.y*5.+veins*4.);
    float stripe = 1.-smoothstep(.01,.041,edge);
    lC=mix(lC,lC*vec3(.36,.18,.54),heat*.89);
    lC+=heat*pulse*(vec3(.49,.042,1.45)*exp(-edge*15.)+vec3(.96,.29,1.85)*stripe);
  }
  if(uRiftCount>0. && lBare>.02){
    float shade = .41+.67*max(0.,dot(normalize(cross(dFdx(vWorld),dFdy(vWorld))),uSun));
    vec3 rock=mix(vec3(.065,.077,.117),vec3(.32,.248,.19),smoothstep(-2.,5.,vWorld.y));
    float strata=fract(vWorld.y*.48+dot(xz,vec2(.56,-.22))+aNoise(xz*1.1)*.32);
    rock*=shade*(.56+.64*aNoise(xz*.84+floor(vWorld.y*2.))+.31*strata);
    rock*=.64+.78*aNoise(xz*3.45+vWorld.y*.7);
    rock+=vec3(.19,.12,.062)*smoothstep(1.,6.,lHeap)*shade;
    rock+=vec3(.21,.114,.044)*smoothstep(.85,1.,strata)*shade;
    float face=1.-abs(normalize(cross(dFdx(vWorld),dFdy(vWorld))).y);
    float exposed=max(smoothstep(.2,1.8,max(lDeep,lHeap)),smoothstep(.08,.44,face));
    lC=mix(lC,rock,exposed*lBare);
    lC=mix(lC,vec3(.076,.114,.19),.57*smoothstep(3.,12.,lDeep));
  }
  ${lean ? 'if (uLandActive.y > 0.) ' : ''}lC += sealLight(xz) * 1.1;
  gl_FragColor = vec4(air(lC, vWorld), 1.0);`,
    });
    if (lean) {
      const signals = new THREE.Vector3(), before = m.onBeforeCompile;
      const tint = { value: pigment?.texture };
      // Heat changes the meadow greens. Both surfaces switch to live
      // colours while it is active, or after a lost render target.
      const ready = { get value() { return !!tint.value && U.uScorch.value.z === 0; } };
      if (pigment) {
        U.tPigment = tint;
        U.uPigmentReady = ready;
      }
      m.onBeforeCompile = s => {
        before(s);
        s.uniforms.uLandActive = { get value() {
          const ink = U.uWell.value.w > 0 || U.uSeal.value.w > 0 || U.uRing.value.some(r => r.w > 0);
          return signals.set(+((stateTex.userData.terrainRevision ?? stateTex.version) !== 1), +ink, +ready.value);
        } };
      };
      if (pigment) {
        // Render targets lose their contents on context loss. Fall back
        // to procedural colour when Safari resumes after a suspension.
        const lost = () => { tint.value = null; };
        renderer.domElement.addEventListener('webglcontextlost', lost, { once: true });
        m.addEventListener('dispose', () => {
          renderer.domElement.removeEventListener('webglcontextlost', lost);
          pigment.dispose();
        });
      }
    }
    return m;
  };
  if (VALE) {
    valeLand = createValeLand(group, landMat, quality, farMagic);
    hills = valeLand.hills;
  } else {
    if (performanceMeadow) tiledLand = fightLand(MAP, DN, madeAt, terrain);
    const landNear = tiledLand?.mesh ?? new THREE.PlaneGeometry(MAP.size - DCELL, MAP.size - DCELL, DN - 1, DN - 1).rotateX(-Math.PI / 2);
    landNear.deleteAttribute('uv');
    const near = new THREE.Mesh(landNear, landMat(true));
    near.receiveShadow = true; near.frustumCulled = false;
    // Sandbox spells carve distant hills using the uniform spacing of the original plane.
    const fg = performanceBoss ? fightHorizon() : new THREE.PlaneGeometry(1800, 1800, 300, 300).rotateX(-Math.PI / 2), p = fg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) - 0.25);
    if (farMagic) hills = outerSoil(fg);
    fg.computeVertexNormals();
    const far = new THREE.Mesh(fg, landMat(false));
    far.frustumCulled = false;
    group.add(near, far);
    if (tiledLand) {
      const distant = new THREE.Mesh(tiledLand.far, near.material);
      distant.receiveShadow = true; distant.frustumCulled = false;
      group.add(distant);
    }
  }
  // What is cut off the land (see `cap`): painted as the land is. On top, the green the meadow is where it came from,
  // as grass is seen from a little way off; beneath, and where it thins to nothing at its edge, the layers of the earth.
  const capMat = shadowed(air, {
    key: 'cap', side: THREE.DoubleSide,
    vertexPars: 'attribute float aThick; attribute float aFace; varying vec3 vWorld; varying vec3 vNw; varying vec2 vHome; varying float vThick; varying float vFace;',
    vertex: '#include <begin_vertex>\n  vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = normalize(mat3(modelMatrix) * normal); vHome = position.xz; vThick = aThick; vFace = aFace;',
    fragmentPars: 'varying vec3 vWorld; varying vec3 vNw; varying vec2 vHome; varying float vThick; varying float vFace;',
    fragment: /* glsl */ `
  vec3 cRoot, cTip; meadow(vHome, cRoot, cTip);
  float cw = vThick + (aNoise(vHome * 0.9 + 5.0) - 0.5) * 0.34 + (aNoise(vHome * 4.0 + 9.0) - 0.5) * 0.1;
  vec3 cE = mix(${EARTH[0]}, ${EARTH[1]}, smoothstep(0.16, 0.24, cw));
  cE = mix(cE, ${EARTH[2]}, smoothstep(0.95, 1.05, cw));
  cE = mix(cE, ${EARTH[3]}, smoothstep(1.95, 2.08, cw));
  cE *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.05, abs(cw - 1.0))) - 0.28 * (1.0 - smoothstep(0.0, 0.05, abs(cw - 2.0)));
  cE *= 0.9 + 0.2 * smoothstep(0.2, 0.8, aNoise(vHome * 2.3 + 3.0));
  // (the turf: strokes of the meadow's two greens, as its grass is at a distance)
  vec3 cG = mix(cRoot * 1.3, cTip * 0.82, smoothstep(0.25, 0.7, aNoise(vHome * 3.1) * 0.6 + aNoise(vHome * 9.0 + 4.0) * 0.4));
  vec3 cCol = vFace > 0.5 ? mix(cE, cG, smoothstep(0.1, 0.32, vThick)) : cE;
  vec3 cN = normalize(vNw);
  float cSun = smoothstep(-0.1, 0.55, dot(cN, uSun)) * outgoingLight.g;
  gl_FragColor = vec4(air(lit(cCol, cSun * (vFace > 0.5 ? 0.8 : 1.0), 1.0) + cCol * lamps(vWorld), vWorld), 1.0);`,
  });
  // grass in two rings, and the flowers
  // Only bypass the frustum for patches that can actually ride a cut.
  // A recut still samples the original sheet's cells, even after landing.
  const ridingGrass = (x, z, size) => {
    if (x === undefined) return caps.length > 0;
    for (const cap of caps) {
      if (cap.root) continue;
      const b = cap.box;
      if (x + size >= b[0] && z + size >= b[1] && x <= b[2] && z <= b[3]) return true;
    }
    return false;
  };
  const lawns = [
    createGrass(air, { count: 300000, tile: 30, segs: 4, fade: [10, 15, 6, -100], size: [0.016, VALE ? 0.345 : 0.42, 0.012], seed: 11, riding: ridingGrass }),
    createGrass(air, { count: 420000, tile: 104, segs: 2, fade: [34, 52, 14, 9], size: [0.03, VALE ? 0.38 : 0.46, 0.022], seed: 23, riding: ridingGrass }),
    createFlowers(air, { count: 110000, tile: 84, fade: [32, 42, 8, -100], seed: 37, riding: ridingGrass }),
  ];
  group.add(...lawns);
  const turfFrustum = new THREE.Frustum(), turfMatrix = new THREE.Matrix4(), lastView = new THREE.Matrix4();
  let lawnVersion = -1, wasFolded = false;
  function valeStats() {
    // A draw can now carry many blades per instance. Report logical counts.
    const count = ({ geometry: g }) => g.userData.lawnCount ?? g.instanceCount;
    const grassNear = count(lawns[0]), grassFar = count(lawns[1]);
    const flowers = count(lawns[2].children[0]);
    const faces = ({ geometry: g }) => g.userData.lawnTris ?? g.index.count / 3;
    const flowerFaces = faces(lawns[2].children[0]) + faces(lawns[2].children[1]);
    const lawnTriangles = grassNear * faces(lawns[0]) + grassFar * faces(lawns[1]) + flowers * flowerFaces;
    return { grassNear, grassFar, flowers, lawnTriangles, ...valeLand.stats() };
  }

  // ============================================================================================================= water
  // Where the water has been boiled away, and how far (0 to 1): a picture of the meadow as the ground's state is,
  // read by the water only. (It is not the ground's `burnt`: a bolt of fire that lands in the pond does not dry it.)
  const BOIL = MAP.size, boilMap = new Uint8Array(BOIL * BOIL), boilTex = new THREE.DataTexture(boilMap, BOIL, BOIL, THREE.RedFormat, THREE.UnsignedByteType);
  boilTex.magFilter = boilTex.minFilter = THREE.LinearFilter; boilTex.needsUpdate = true;
  if (!VALE) {
    const water = new THREE.Mesh(new THREE.CircleGeometry(190, 96).rotateX(-Math.PI / 2).translate(0, WATER, 0), new THREE.ShaderMaterial({
      uniforms: { ...Object.fromEntries(Object.keys(U).map((k) => [k, U[k]])), uDeep: { value: C('#2a78a4') }, uShallow: { value: C('#6fd0c4') }, uSkyLow: { value: C('#b9e2ff') }, uSkyHigh: { value: C('#3f86ea') }, tBoil: { value: boilTex }, uBoilDrop: { value: 1.3 } },
      vertexShader: /* glsl */ `varying vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: AIR + GROUND + /* glsl */ `
        varying vec3 vWorld; uniform vec4 uFold,uAxis; uniform float uRiftCount; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSkyLow; uniform vec3 uSkyHigh; uniform sampler2D tBoil; uniform float uBoilDrop;
        // Cracks in ice: long and nearly straight, running a few ways, each there for a stretch and then not, some
        // broad and some no more than a hair.
        float cracks(vec2 p) {
          float m = 0.0;
          // (none is straight: each bends as it goes, and jogs)
          p += (vec2(aNoise(p * 0.3), aNoise(p * 0.3 + 19.0)) - 0.5) * 1.8 + (vec2(aNoise(p * 1.9 + 7.0), aNoise(p * 1.9 + 43.0)) - 0.5) * 0.22;
          for (int k = 0; k < 3; k++) {
            float fk = float(k), an = fk * 1.07 + 0.4 + 0.3 * sin(fk * 5.0), fr = 0.36 + 0.13 * fk;
            vec2 d = vec2(cos(an), sin(an));
            float f = dot(p, d) * fr + fk * 3.7, id = floor(f), h = aHash(vec2(id, fk * 7.0)), h2 = aHash(vec2(id + 31.0, fk * 3.0));
            float there = smoothstep(0.5, 0.56, aNoise(vec2(id * 5.3 + fk * 11.0, dot(p, vec2(-d.y, d.x)) * 0.13 + h * 30.0)));
            m = max(m, (1.0 - smoothstep(0.0, 0.007 + 0.045 * h * h * h, abs(fract(f) - (0.25 + 0.5 * h2)) / fr)) * there);
          }
          return m;
        }
        void main() {
          vec2 xz = vWorld.xz;
          vec2 ht=texture2D(tHeight,mapUv(xz)).rg;
          if(uRiftCount>0. && ht.g < -1.0 && ht.r < 0.6) discard;
          if(uFold.w>.01 && dot(xz-uAxis.xy,uAxis.zw)>5. && distance(uAxis.xy,xz)<120.) discard;
          float depth = vWorld.y - ht.r;
          // (boiled away: it stands lower by more than it is deep anywhere, so none of it is left; at the edge of
          // what was boiled, where less of it went, the shallows go first)
          float gone = texture2D(tBoil, mapUv(xz)).r;
          if (gone > 0.01) depth -= gone * uBoilDrop;
          if (depth < -0.02) discard;
          vec4 st = stateAt(xz);
          vec3 V = normalize(cameraPosition - vWorld);
          // ripples: long soft ones, drawn out along the way the water goes
          vec2 f = xz * vec2(0.55, 1.6) + vec2(uNow * 0.35, 0.0);
          float r1 = aNoise(f), r2 = aNoise(f * 2.3 + 9.0 - vec2(uNow * 0.2, 0.0));
          vec3 N = normalize(vec3((r1 - 0.5) * 0.22, 1.0, (r2 - 0.5) * 0.22));
          float fres = pow(1.0 - max(dot(V, N), 0.0), 3.0);
          vec3 bed = mix(uShallow, uDeep, smoothstep(0.0, 0.6, depth));
          vec3 refl = mix(uSkyLow, uSkyHigh, clamp(reflect(-V, N).y * 1.4, 0.0, 1.0));
          vec3 col = mix(lit(bed, 0.75, 1.0), refl * 1.05, clamp(0.12 + fres * 0.85, 0.0, 1.0));
          // painted streaks of light on it, and where the sun is, glints
          col += vec3(1.0) * smoothstep(0.6, 0.74, r1 * 0.6 + r2 * 0.4) * 0.07;
          col += uSunCol * smoothstep(0.93, 0.97, aNoise(xz * vec2(3.0, 9.0) + vec2(uNow * 1.1, uNow * 0.3))) * pow(max(dot(reflect(-V, N), uSun), 0.0), 6.0) * 5.0;
          // a pale line where it meets the land
          float foam = 1.0 - smoothstep(0.02, 0.09, depth + (aNoise(xz * 4.0 + uNow * 0.25) - 0.5) * 0.06);
          col = mix(col, vec3(1.25), foam * 0.75);
          // frozen: pale ice, cracked, with a little of the sky in it and no ripple
          float ice = smoothstep(0.3, 0.55, st.g);
          if (ice > 0.0) {
            // Ice is looked into, not at: cracks on its face, and cracks seen again deeper down, dimmer and bluer,
            // sliding under the first as the eye moves. Bubbles are caught in it, and frost lies on it in drifts.
            vec2 into = V.xz / max(V.y, 0.3);
            float body = aNoise(xz * 0.5 + 3.0) * 0.6 + aNoise(xz * 1.7) * 0.4;
            vec3 iceCol = mix(vec3(0.22, 0.54, 0.8), vec3(0.62, 0.86, 0.97), body) * mix(1.08, 0.86, smoothstep(0.0, 0.6, depth));
            float c0 = cracks(xz), c1 = cracks(xz - into * 0.1 + 31.0), c2 = cracks(xz * 0.8 - into * 0.26 + 77.0);
            iceCol += vec3(0.2, 0.5, 0.8) * c2 * 0.4 + vec3(0.5, 0.82, 1.0) * c1 * 0.55;
            vec2 bp = (xz - into * 0.16) * 9.0;
            iceCol += vec3(0.6, 0.85, 1.0) * 0.5 * step(0.9, aHash(floor(bp))) * (1.0 - smoothstep(0.1, 0.36, length(fract(bp) - 0.5))) * smoothstep(0.52, 0.72, aNoise(xz * 0.6 + 50.0));
            vec3 iced = lit(iceCol, 0.85, 1.0);
            iced = mix(iced, mix(uSkyLow, uSkyHigh, clamp(V.y * 1.4, 0.0, 1.0)) * 1.05, clamp(0.03 + pow(1.0 - max(V.y, 0.0), 3.0) * 0.3, 0.0, 0.35));
            iced = mix(iced, lit(vec3(0.93, 0.98, 1.0), 1.0, 1.0), c0 * 0.92);
            // (it is frosted over, white and matt, with windows of clear ice in it: nothing like the water beside it)
            float drift = smoothstep(0.4, 0.68, aNoise(xz * 0.45 + 13.0) * 0.65 + aNoise(xz * 1.9 + 5.0) * 0.35);
            iced = mix(iced, lit(vec3(0.84, 0.93, 1.0), 0.92, 1.0), 0.1 + drift * 0.78);
            iced += uSunCol * pow(max(dot(reflect(-V, vec3(0.0, 1.0, 0.0)), uSun), 0.0), 50.0) * 2.2 * (1.0 - drift);
            // snow lies along its edge
            iced = mix(lit(vec3(0.96, 0.98, 1.0), 0.95, 1.0), iced, smoothstep(0.5, 0.96, st.g));
            col = mix(col, iced, ice);
          }
          col += (mix(bed, vec3(1.0), 0.3) * lamps(vWorld)) + sealLight(xz) * 0.9;
          gl_FragColor = vec4(air(col, vWorld), 1.0);
        }`,
    }));
    water.frustumCulled = false;
    group.add(water);
    if (!ARENA) for (const [sx, sz] of STEPS) addRock(sx,sz,put(knead(ball(1, 3).scale(0.55 + 0.1 * R(), 0.2, 0.5 + 0.1 * R()), 0.05, 2.5, seed++), sx, WATER - 0.02, sz, R() * 3), any(['#b4aea4', '#c0b8aa', '#a8a298']), { scale: 1.6, moss: 0.25 });
  }

  // ============================================================================================================= trees
  say('Growing the trees');
  await turn();
  const GREEN = { ramp: ['#0f4a3a', '#1f7a3c', '#4fa83a', '#9fd040', '#e2e85a'].map(C), gold: C('#f4d84a') };
  const WARM = { ramp: ['#1f5236', '#3c8a3a', '#84b838', '#cfd844', '#f6ec6a'].map(C), gold: C('#ffd24a') };
  const PINE = { ramp: ['#062a30', '#0d4038', '#1b5c40', '#3c8448', '#86b050'].map(C) };
  const FAR = { ramp: ['#134a3c', '#256e40', '#4f983e', '#93c446', '#d8e060'].map(C), gold: C('#ecd658') };
  const ramp = (pal, t) => { t = Math.min(0.999, Math.max(0, t)) * 4; const i = Math.floor(t); return tmp.copy(pal.ramp[i]).lerp(pal.ramp[i + 1], t - i); };
  /** A bough of leaves: a dark mass, and touches of leaves all over it and loosely round its edge. `mid`: the middle of the whole crown. */
  function clump(c, r, pal, mid, { leaf = 0.2, dens = 150, squash = 0.8, sway = 0.6 } = {}, part = 0) {
    if (Math.hypot(c.x - HOME[0], c.z - HOME[1]) < 80) crowns.push([c.x, c.y, c.z, r]);
    growing?.clumps.push([c.x, c.y, c.z, r, part]);
    dabs.part = farPart || part;
    nrm.copy(c).sub(mid).normalize();
    dabs.add(c.x, c.y - r * 0.08, c.z, { w: r * 0.86, h: r * 0.8 * squash, turn: R() * TAU, seed: R(), kind: 2, colour: ramp(pal, 0.12 + 0.1 * R()), normal: nrm.clone(), inner: 0.35, sway });
    const n = Math.round(dens * r * r);
    for (let i = 0; i < n * 1.3; i++) {
      const edge = i >= n, u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u), k = edge ? 0.95 + 0.32 * R() : 0.4 + 0.6 * Math.cbrt(R());
      const px = c.x + Math.cos(a) * s * r * k, py = c.y + u * r * squash * k, pz = c.z + Math.sin(a) * s * r * k;
      // (which way out of the crown it faces: half from the bough it is on, half from the whole tree)
      nrm.set(Math.cos(a) * s, u, Math.sin(a) * s).multiplyScalar(0.55).add(V(px - mid.x, py - mid.y, pz - mid.z).normalize().multiplyScalar(0.75)).normalize();
      // (its own green: lighter the more it faces the sky and the sun, with a little chance in it)
      const tone = 0.2 + 0.5 * (nrm.dot(SUN) * 0.5 + 0.5) + 0.22 * (nrm.y * 0.5 + 0.5) + 0.2 * (R() - 0.5) + (edge ? 0.05 : 0);
      ramp(pal, tone);
      if (pal.gold && tone > 0.7 && R() < 0.12) tmp.lerp(pal.gold, 0.5);
      tmp.offsetHSL((R() - 0.5) * 0.025, 0, (R() - 0.5) * 0.04);
      const w = leaf * (0.75 + 0.6 * R()) * (edge ? 0.8 : 1);
      dabs.add(px, py, pz, { w, turn: R() * TAU, seed: R(), kind: 0, colour: tmp, normal: nrm.clone(), inner: edge ? 1 : 0.45 + 0.55 * Math.min(1, k), sway });
    }
  }
  /** A round tree: a trunk that forks, boughs out to its crown, and the crown a dome of boughs of leaves. */
  function tree(x, z, { h = 9, spread = 4, pal = GREEN, lean = 0, far = false, bark = '#8f5a3c' } = {}) {
    const y0 = ground(x, z) - 0.25, r0 = 0.1 + h * 0.034;
    begin(x, z, y0, h, spread, far);
    const fork = V(x + lean * 0.4 + (R() - 0.5) * 0.4, y0 + h * 0.42, z + (R() - 0.5) * 0.4), top = V(x + lean, y0 + h * 0.66, z + (R() - 0.5) * 0.5), mid = V(x + lean, y0 + h * 0.66, z);
    let stem = null, core = 0;
    if (!far) {
      growing.kind = 'tree';
      stem = trunk([V(x, y0, z), V(x + lean * 0.1 + (R() - 0.5) * 0.3, y0 + h * 0.2, z + (R() - 0.5) * 0.3), fork, top], (t) => r0 * (1.3 - 0.95 * t) * (1 + 0.9 * Math.max(0, 0.1 - t) / 0.1), 4, bark, { around: 12, every: 0.3, amount: 0.03, grain: 2.2, scale: 13, moss: 0.35 });
      // (the middle of the crown is one part; each bough that reaches out from it is another)
      core = newPart({ kind: 'crown', c: [mid.x, mid.y + spread * 0.5, mid.z], side: spread * 1.0, to: stem.ids[3], at: [top.x, top.y, top.z] });
      colliders.push({ x, z, r: r0 + 0.25, tree: growing });
    } else solids.add(roll([V(x, y0, z), top], (t) => r0 * (1.2 - 0.8 * t), { around: 6, every: 1.5 }), bark, { bark: true, scale: 5 });
    const boughs = far ? 4 : 7, opts = far ? { leaf: 0.42, dens: 34 } : {};
    clump(top.clone().add(V(0, spread * 0.55, 0)), spread * 0.52, pal, mid, opts, core);
    if (!far) for (let i = 0; i < 3; i++) clump(top.clone().add(V((R() - 0.5) * spread * 0.9, spread * (0.5 + 0.3 * R()), (R() - 0.5) * spread * 0.9)), spread * 0.36, pal, mid, opts, core);
    for (let i = 0; i < boughs; i++) {
      const a = (i / boughs) * TAU + R() * 0.6, out = spread * (0.62 + 0.22 * R()), end = V(mid.x + Math.cos(a) * out, mid.y + (R() - 0.25) * spread * 0.4, mid.z + Math.sin(a) * out);
      let bough = 0;
      if (!far) {
        const from = fork.clone().lerp(top, R() * 0.7);
        bough = newPart({ kind: 'crown', c: [end.x, end.y + spread * 0.1, end.z], side: spread * 0.6, to: stem.at(from.y), at: [from.x, from.y, from.z] });
        solids.part = bough;
        solids.add(roll([from, from.clone().lerp(end, 0.55).add(V(0, 0.2 * out, 0)), end], (t) => r0 * (0.42 - 0.34 * t), { around: 7, every: 0.45 }), bark, { bark: true, scale: 16 });
        solids.part = 0;
      }
      clump(end, spread * (0.4 + 0.12 * R()), pal, mid, opts, bough);
      if (!far) clump(V(end.x + (R() - 0.5) * spread * 0.5, end.y + spread * (0.22 + 0.2 * R()), end.z + (R() - 0.5) * spread * 0.5), spread * (0.3 + 0.1 * R()), pal, mid, opts, bough);
    }
    for (let i = 0; i < (far ? 2 : 4); i++) clump(V(mid.x + (R() - 0.5) * spread * 0.9, mid.y + spread * (0.3 + 0.3 * R()), mid.z + (R() - 0.5) * spread * 0.9), spread * (0.34 + 0.1 * R()), pal, mid, opts, core);
    end();
  }
  /** A pine: a tall dark stem, tiers of boughs that droop and lift at their ends, bare stubs low down. */
  function pine(x, z, h = 15, far = false) {
    const y0 = ground(x, z) - 0.25, r0 = 0.16 + h * 0.016, mid = V(x, y0 + h * 0.6, z);
    begin(x, z, y0, h, h * 0.25, far);
    const pts = [V(x, y0, z), V(x + (R() - 0.5) * 0.3, y0 + h * 0.5, z + (R() - 0.5) * 0.3), V(x, y0 + h * 0.98, z)], rad = (t) => r0 * (1.25 - 1.1 * t) * (1 + 0.7 * Math.max(0, 0.08 - t) / 0.08);
    let stem = null;
    if (growing) {
      growing.kind = 'pine';
      // (each stretch of its stem carries the tiers of boughs that leave it there)
      stem = trunk(pts, rad, 5, '#6a4030', { around: 10, every: 0.5, amount: 0.02, grain: 2.5, scale: 12, moss: 0.2, wide: (f) => (f < 0.2 ? 0 : ((1 - (f - 0.2) / 0.8) ** 0.85 * h * 0.3 + 0.5) * 1.1) });
      for (const t of [0.3, 0.5, 0.7, 0.88]) growing.clumps.push([x, y0 + h * t, z, (1 - t) * h * 0.28 + 0.6, stem.at(y0 + h * t)]);
      colliders.push({ x, z, r: r0 + 0.25, tree: growing });
    } else solids.add(knead(roll(pts, rad, { around: 6, every: 1.5 }), 0.02, 2.5, seed++), '#6a4030', { bark: true, scale: 12, moss: 0.2 });
    const tiers = Math.round(h * 0.95), from = 0.2;
    for (let k = 0; k < tiers; k++) {
      const t = k / (tiers - 1), y = y0 + h * (from + (1 - from) * t), reach = (1 - t) ** 0.85 * h * 0.3 + 0.5, arms = far ? 5 : 7 + Math.floor(R() * 2);
      dabs.part = stem ? stem.at(y) : farPart;
      for (let j = 0; j < arms; j++) {
        const a = (j / arms) * TAU + k * 0.9 + R() * 0.5, dx = Math.cos(a), dz = Math.sin(a), len = reach * (0.75 + 0.4 * R()), steps = Math.max(3, Math.round(len / (far ? 0.8 : 0.27)));
        for (let s = 1; s <= steps; s++) {
          const u = s / steps, out = len * u, droop = -len * 0.34 * Math.sin(u * 2.4) + len * 0.1 * u * u;
          nrm.set(dx * 0.6, 0.75, dz * 0.6).normalize();
          ramp(PINE, (0.25 + 0.55 * u + 0.25 * (R() - 0.5)) * (0.7 + 0.3 * (nrm.dot(SUN) * 0.5 + 0.5)));
          const w = (far ? 1.0 : 0.44) * (1.05 - 0.4 * u) * (0.85 + 0.3 * R());
          // (the bough itself, under its needles: a dark flat mass, so that a pine is a solid thing and not a haze of lines)
          if (s % 2 === 1 || far) { const body = PINE.ramp[0].clone().lerp(PINE.ramp[1], 0.3 + 0.5 * u); dabs.add(x + dx * out * 0.96, y + droop - 0.1, z + dz * out * 0.96, { w: w * 1.15, h: w * 0.42, turn: (R() - 0.5) * 0.3, seed: R(), kind: 2, colour: body, normal: nrm.clone(), inner: 0.4 + 0.5 * u, sway: 0.3 + 0.5 * u }); }
          dabs.add(x + dx * out + (R() - 0.5) * 0.15, y + droop + (R() - 0.5) * 0.1, z + dz * out + (R() - 0.5) * 0.15, { w, h: w * 1.05, turn: (R() - 0.5) * 0.7, seed: R(), kind: 1, colour: tmp, normal: nrm.clone(), inner: 0.45 + 0.55 * u, sway: 0.3 + 0.5 * u });
        }
      }
    }
    // the stubs of boughs it has lost
    if (!far) for (let i = 0; i < 5; i++) { const a = R() * TAU, y = y0 + h * (0.1 + 0.2 * R()), l = 0.5 + 0.9 * R(); solids.part = stem.at(y); solids.add(roll([V(x, y, z), V(x + Math.cos(a) * l, y + 0.15 * l, z + Math.sin(a) * l)], (t) => 0.06 - 0.045 * t, { around: 5, every: 0.5 }), '#4a2c26', { bark: true, scale: 14 }); }
    end();
  }
  /** A bush: a low heap of leaves. */
  function bush(x, z, r = 1, pal = GREEN) {
    const y = ground(x, z), mid = V(x, y + r * 0.3, z);
    begin(x, z, y, r, r, false);
    clump(V(x, y + r * 0.5, z), r, pal, mid, { leaf: 0.15, dens: 170, squash: 0.7 });
    for (let i = 0; i < 2; i++) clump(V(x + (R() - 0.5) * r * 1.5, y + r * 0.34, z + (R() - 0.5) * r * 1.5), r * 0.62, pal, mid, { leaf: 0.15, dens: 170, squash: 0.7 });
    end();
  }
  // (a fight's place has few: lone ones, far apart)
  if (!VALE && ARENA) { tree(-30, -22, { h: 10.5, spread: 5.0, lean: -0.5 }); tree(31, -27, { h: 9.5, spread: 4.6 }); tree(-33, 19, { h: 10, spread: 4.6, pal: WARM }); tree(34, 22, { h: 9, spread: 4.2, pal: WARM }); tree(11, 35, { h: 10, spread: 4.8 }); tree(-15, 37, { h: 9, spread: 4.2, pal: WARM, lean: 0.5 }); tree(18, 6, { h: 7.5, spread: 3.6 }); } else if (!VALE) {
  tree(-9, 15, { h: 11.5, spread: 5.2, lean: -0.6 });
  tree(12.5, 21, { h: 9, spread: 4.2, pal: WARM });
  tree(-23, -2, { h: 10, spread: 4.6, pal: WARM, lean: 0.5 });
  tree(23, -13, { h: 10.5, spread: 4.8 });
  tree(-14, -25, { h: 9.5, spread: 4.4 });
  tree(-31, 23, { h: 10, spread: 4.6 });
  tree(31, 27, { h: 9.5, spread: 4.4, pal: WARM });
  tree(-5, -47, { h: 11, spread: 5 });
  tree(27, -39, { h: 9, spread: 4.2, pal: WARM });
  tree(29, 11.5, { h: 8.5, spread: 3.8, lean: -0.8 });
  tree(-36, -30, { h: 10, spread: 4.6 });
  tree(14, -44, { h: 8.5, spread: 3.8, pal: WARM });
  for (const [x, z, h] of [[-40, -14, 17], [-44, -3, 15], [39, -26, 17], [43, -12, 14.5], [-33, -43, 16], [18, -55, 17.5], [-12, -58, 15.5], [-46, 12, 16], [46, 6, 15]]) pine(x, z, h);
  }
  if (!VALE) for (const [x, z, r] of ARENA ? [[12.5, -9, 1.1], [16.5, -4, 0.9], [-9, 3.5, 1.0], [-14.5, -1, 0.8], [5.5, 19, 1.0], [-23, -7, 0.9], [21.5, 13.5, 1.0], [-25, 16, 1.1], [26, -11, 0.9], [-7.5, 23, 0.8], [2, -12, 0.7]] : [[-12.5, 12, 1.1], [15, 18.5, 0.9], [-20, 1, 1.0], [25.5, -10, 1.1], [-17, -22, 0.9], [9, 9.5, 0.8], [-7, -6, 0.9], [12, -20, 1.0], [-27, 13, 1.1], [33, 20, 1.0], [-3, -40, 0.9], [22, -33, 1.0], [26, 14, 0.8]]) bush(x, z, r, R() < 0.4 ? WARM : GREEN);

  // ===================================================================================================== rocks and stones
  say('Setting the stones');
  await turn();
  const ROCK = ['#b4aea4', '#a8a298', '#c0b8aa', '#9c988f'];
  /** A boulder: a lump with flats on it. */
  function boulder(x, z, s = 1, sink = 0.25) {
    const g = knead(ball(1, 2).scale(s * (0.9 + 0.4 * R()), s * (0.6 + 0.25 * R()), s * (0.8 + 0.35 * R())), s * 0.16, 1.1 / s, seed++, 5, s * 0.8);
    addRock(x,z,put(g, x, ground(x, z) + s * (0.3 - sink), z, R() * 6), any(ROCK), { scale: 0.9 / s + 0.5, moss: 0.4 });
    if (s > 0.7) colliders.push({ x, z, r: s * 0.85 });
  }
  if (!VALE) for (const [x, z, s] of ARENA ? [[-10.5, -15.5, 1.4], [-16.5, -18.5, 0.9], [-11.5, -20, 0.7], [8, -8, 0.8], [13, -5, 0.7], [17.5, 0.5, 0.9], [7.5, 3.5, 0.8], [-7.5, -1.5, 1.0], [-15, 4, 0.8], [-19, -6, 0.9], [-23.5, -11.5, 0.7], [2, 15, 0.9], [6.5, 19.5, 0.7], [17.5, 13.5, 1.0], [22.5, 8.5, 0.8], [26.5, 5.5, 1.2], [21.5, 0.5, 0.7], [-24.5, 12, 1.1], [-19.5, 16.5, 0.8], [15.5, -21, 1.0], [10.5, -25, 0.7], [-1, 13.5, 0.9], [-5.5, 9, 0.7], [-8, 23.5, 0.9], [26, -15, 0.8], [0, -6, 0.5], [-3, -16, 0.6], [30, 16, 1.3], [-31, 2, 1.2], [-4, 32, 1.1], [34, -6, 1.0], [-27, -26, 1.2]] : [[-5.5, 6.5, 0.9], [-7, 5.4, 0.5], [4.5, 2.2, 0.7], [6, 6.2, 1.1], [13, 1, 0.8], [27, 7, 1.3], [24.5, 11.5, 0.7], [-18, 6.5, 1.0], [-21, 3.2, 0.6], [-3.5, 20, 0.6], [8, -8, 1.4], [9.6, -9.6, 0.6], [-10, -14, 0.9], [18, -24, 1.2], [-25, -16, 1.5], [-26.6, -14.2, 0.7], [33, -2, 1.0], [-30, 8, 0.8]]) boulder(x, z, s);
  // the ring of standing stones on the rise
  const stones = [];
  if (!VALE && !ARENA) {
    const [cx, cz] = CIRCLE, n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.35, x = cx + Math.cos(a) * 6.2, z = cz + Math.sin(a) * 6.2, y = ground(x, z), h = 2.7 + 1.1 * R(), w = 0.95 + 0.35 * R(), d = 0.5 + 0.2 * R(), face = Math.atan2(cx - x, cz - z);
      const fallen = i === 4;
      const g = knead(block(w, h, d, 0.12, 0.3), 0.07, 1.2, seed++, 6, 0.5);
      // (each leans a little; one has fallen)
      if (fallen) g.rotateX(Math.PI / 2 - 0.12).translate(0, d * 0.4, h * 0.3); else g.rotateZ((R() - 0.5) * 0.14).rotateX((R() - 0.5) * 0.12).translate(0, h / 2 - 0.35, 0);
      addRock(x,z,put(g, x, y, z, face), any(ROCK), { scale: 0.75, moss: 0.3 });
      colliders.push({ x, z, r: fallen ? 1.2 : 0.7 });
      if (!fallen) stones.push({ x, y, z, h, d, face });
    }
    addRock(cx,cz,put(knead(turned_(1.5, 0.5), 0.05, 1.5, seed++, 4, 0.6), cx, ground(cx, cz) - 0.05, cz), ROCK[1], { scale: 0.8, moss: 0.3 });
    colliders.push({ x: cx, z: cz, r: 1.5 });
  }
  function turned_(r, h) { const g = block(r * 2, h, r * 2, 0.16, 0.3); return g.translate(0, h / 2, 0); }

  // The runes on the standing stones: each stone has three, cut one under another into its inward face, and they
  // glow, slowly, not all together. The letters are this world's own: every one is a stave with strokes off it.
  if (!VALE || typeof document !== 'undefined') {
    const COLS = 8, ROWS = 4, cv = document.createElement('canvas');
    cv.width = 512; cv.height = 256;
    const g = cv.getContext('2d'), RR = rng(77);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let k = 0; k < COLS * ROWS; k++) {
      const ox = (k % COLS) * 64, oy = Math.floor(k / COLS) * 64, P = (c, r) => [ox + 20 + c * 12, oy + 10 + r * 11];
      g.lineWidth = 4.5;
      const line = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); };
      const stave = Math.floor(RR() * 3);
      if (RR() < 0.85) line(P(stave, 0), P(stave, 4));
      const strokes = 2 + Math.floor(RR() * 2);
      for (let s = 0; s < strokes; s++) {
        const r0 = Math.floor(RR() * 4), c1 = (stave + 1 + Math.floor(RR() * 2)) % 3, r1 = Math.min(4, Math.max(0, r0 + (RR() < 0.5 ? 1 : -1) * (1 + Math.floor(RR() * 2))));
        line(P(stave, r0), P(c1, r1));
        if (RR() < 0.35) line(P(c1, r1), P(stave, Math.min(4, r1 + 1)));
      }
      if (RR() < 0.3) { const [x, y] = P(Math.floor(RR() * 3), Math.floor(RR() * 5)); g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); }
    }
    const atlas = new THREE.CanvasTexture(cv);
    atlas.colorSpace = THREE.NoColorSpace;
    atlas.generateMipmaps = false; atlas.minFilter = atlas.magFilter = THREE.LinearFilter;
    U.tRunes.value = atlas;
    const pos = [], uv = [], ph = [], index = [];
    stones.forEach((s, si) => {
      for (let k = 0; k < 3; k++) {
        const glyph = Math.floor(R() * COLS * ROWS), u0 = (glyph % COLS) / COLS, v0 = 1 - (Math.floor(glyph / COLS) + 1) / ROWS, yc = s.y + s.h * (0.62 - 0.2 * k) - 0.35, hw = 0.24, hh = 0.24, out = s.d / 2 + 0.06;
        const cx = s.x + Math.sin(s.face) * out, cz = s.z + Math.cos(s.face) * out, rx = Math.cos(s.face), rz = -Math.sin(s.face), p = pos.length / 3;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(cx + rx * a * hw, yc + b * hh, cz + rz * a * hw); uv.push(u0 + ((a + 1) / 2) / COLS, v0 + ((b + 1) / 2) / ROWS); ph.push(si * 1.7 + k * 0.6); }
        index.push(p, p + 1, p + 2, p, p + 2, p + 3);
      }
    });
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    rg.setAttribute('phase', new THREE.Float32BufferAttribute(ph, 1));
    rg.setIndex(index);
    const runes = new THREE.Mesh(rg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uNow: U.uNow, tRunes: { value: atlas }, uGlow: { value: C('#6fe6ff') } },
      vertexShader: /* glsl */ `attribute float phase; varying vec2 vUv; varying float vPhase; void main() { vUv = uv; vPhase = phase; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vPhase; uniform float uNow; uniform sampler2D tRunes; uniform vec3 uGlow;
        void main() {
          float a = texture2D(tRunes, vUv).r, pulse = 0.55 + 0.45 * sin(uNow * 0.8 + vPhase);
          gl_FragColor = vec4(uGlow * a * (0.9 + 2.6 * pulse), 1.0);
        }`,
    }));
    runes.frustumCulled = false;
    runes.renderOrder = 4;
    if (stones.length) group.add(runes);
    world_.atlas = atlas;
  }

  // =========================================================================================================== far off
  say('Laying in the hills');
  await turn();
  // Claim both paintings after terrain generation so the worker can
  // prepare the sky without delaying the first rendered frame.
  if (VALE) {
    bindOrchardChart(sky.material);
    sky.material.uniforms.tCumulus = { value: cumulus() };
  }
  {
    // woods on the hills beyond: trees and pines, hundreds of them, small with distance
    let made = 0;
    for (let i = 0; !VALE && i < 2400 && made < (ARENA ? 80 : 300); i++) {
      const a = R() * TAU, r = (ARENA ? 135 : 100) + (ARENA ? 205 : 240) * R() * R(), x = HOME[0] + Math.cos(a) * r, z = HOME[1] + Math.sin(a) * r;
      if (wet(x, z) > -5 || noise(x * 0.02 + 5, z * 0.02) * 0.7 + noise(x * 0.07, z * 0.07) * 0.3 < -0.05) continue;
      if (R() < 0.3) pine(x, z, 13 + 6 * R(), true); else tree(x, z, { h: 8 + 5 * R(), spread: 3.6 + 1.6 * R(), pal: FAR, far: true });
      made++;
    }
    // and the ranges past them, one behind another, to the mountain
    const RANGES = [
      { far: 760, lo: 2.5, hi: 6.5, f: 2.4, pig: '#2f8a52', s: 3, wood: 1 },
      { far: 900, lo: 4.5, hi: 9.5, f: 2.0, pig: '#3f7fa0', s: 11, wood: 0.5 },
      { far: 1500, lo: 6.5, hi: 13, f: 1.7, pig: '#5f86c8', s: 19, wood: 0 },
      { far: 2400, lo: 8, hi: 14, f: 1.4, pig: '#8fa8e0', s: 29, wood: 0, peak: true },
    ];
    const SEG = VALE ? 1536 : 720, pos = [], col = [], dat = [], index = [], pig = new THREE.Color();
    const coast = { offset: 0, mist: 0 };
    RANGES.forEach(({ far, lo, hi, f, pig: colour, s, wood, peak }, layer) => {
      const first = pos.length / 3;
      pig.set(colour);
      for (let i = 0; i <= SEG; i++) {
        const a = (i / SEG) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        const sw = Math.min(1, Math.max(0, 0.5 + 0.55 * noise(ca * f + s, sa * f + s * 1.7) + 0.26 * noise(ca * f * 2.9 + s * 3, sa * f * 2.9) + 0.08 * noise(ca * f * 8 + 5, sa * f * 8 + s)));
        let deg = lo + (hi - lo) * sw;
        // the mountain: to the north, a little left of the way ahead
        if (peak) { const da = Math.atan2(Math.sin(a + 1.86), Math.cos(a + 1.86)); deg += 15 * Math.exp(-((Math.abs(da) / 0.2) ** 1.5)) * (0.92 + 0.12 * noise(a * 30, 3)) + 7 * Math.exp(-((Math.abs(da - 0.4) / 0.14) ** 1.6)); }
        if (VALE) deg = ridgeAngle(ca, sa, layer, deg, wood);
        if (VALE) ridgeCoast(coast, a, layer, ca, sa);
        const crest = far + .46 * coast.offset, base = far + coast.offset;
        const top = crest * Math.tan((deg * Math.PI) / 180);
        pos.push(ca * crest, top, HOME[1] + sa * crest, ca * base, -30, HOME[1] + sa * base);
        for (let k = 0; k < 2; k++) { col.push(pig.r, pig.g, pig.b); dat.push(VALE ? coast.mist : a, k, top, wood + (peak ? 10 : 0)); }
        if (i) { const p = first + (i - 1) * 2; index.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('dat', new THREE.Float32BufferAttribute(dat, 4));
    g.setIndex(index);
    const ranges = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, vertexColors: true, uniforms: Object.fromEntries(Object.keys(U).map((k) => [k, U[k]])),
      vertexShader: /* glsl */ `attribute vec4 dat; varying vec3 vCol; varying vec4 vDat; varying vec3 vWorld; void main() { vCol = color; vDat = dat; vWorld = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: AIR + (VALE ? VALE_RANGES : /* glsl */ `
        varying vec3 vCol; varying vec4 vDat; varying vec3 vWorld;
        void main() {
          float a = vDat.x, top = vDat.z, down = (top - vWorld.y) / max(top, 1.0), peak = step(5.0, vDat.w), wood = clamp(vDat.w - 10.0 * peak, 0.0, 1.0);
          // painted in planes: spurs that catch the sun on one side and are blue on the other
          float spur = aNoise(vec2(a * 46.0 + down * 5.0, down * 3.0 + vDat.z * 0.01)), plane = smoothstep(0.42, 0.56, spur);
          vec3 col = vCol * mix(0.62, 1.2, plane);
          // woods on the nearer ones: darker, in drifts along the crest and down the folds
          col = mix(col, vCol * 0.5, wood * smoothstep(0.4, 0.6, aNoise(vec2(a * 120.0, down * 14.0))) * 0.6);
          // snow on the mountain, lying further down in the gullies
          float snow = peak * (1.0 - smoothstep(0.2, 0.34, down + (spur - 0.5) * 0.22)) * step(520.0, top);
          col = mix(col, mix(vec3(0.62, 0.74, 1.0), vec3(1.25, 1.2, 1.15), plane), snow);
          vec3 view = vWorld;
          gl_FragColor = vec4(air(col * (uSunCol * 0.75 + uSkyCol * 0.6), view), 1.0);
        }`),
    }));
    ranges.frustumCulled = false;
    group.add(ranges);
  }

  const leaves = VALE ? null : dabs.build();
  if(air.rift) for(const t of trees) if(t && t.id<64) U.uRiftRoots.value[t.id].set(t.x,t.y,t.z);
  const solidMesh = VALE ? null : solids.build();
  const batchedWoods = performanceBoss && grade?.fixed && leaves ? fightWoods(group, solidMesh, leaves, trees, grade, air.parts) : null;
  if (leaves && !batchedWoods) group.add(solidMesh, leaves);
  scene.add(group);

  // ============================================================================================================ the light
  // (the lamp is only there to throw shadows: see air.js)
  const lamp = new THREE.DirectionalLight('#ffffff', Math.PI);
  lamp.position.copy(SUN).multiplyScalar(160).add(V(HOME[0], 0, HOME[1]));
  lamp.target.position.set(HOME[0], 0, HOME[1]);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(grade?.shadow ?? 4096, grade?.shadow ?? 4096);
  const shadowSpan = VALE ? 64 : 84;
  Object.assign(lamp.shadow.camera, { left: -shadowSpan, right: shadowSpan, top: shadowSpan, bottom: -shadowSpan, near: 20, far: 340 });
  lamp.shadow.camera.updateProjectionMatrix();
  // The depth interval covers 320 metres. A constant .0006 bias alone
  // leaves almost 20 cm of light between a foot and the cobbles. Use the
  // shadow map's actual texel size so contacts tighten on finer settings.
  function tuneShadow() {
    const texel = 2 * shadowSpan / lamp.shadow.mapSize.x;
    const depth = lamp.shadow.camera.far - lamp.shadow.camera.near;
    lamp.shadow.bias = VALE ? -(.022 + .83 * texel) / depth : -.0006;
    lamp.shadow.normalBias = VALE ? .022 + .25 * texel : .05;
    lamp.shadow.radius = VALE && texel < .05 ? 1.65 : 1.4;
  }
  tuneShadow();
  scene.add(lamp, lamp.target);
  const shadowRight = V(0, 1, 0).cross(SUN).normalize(), shadowUp = SUN.clone().cross(shadowRight);
  function followShadow(p) {
    // Anchor in light space to whole shadow texels, including on a diagonal
    // sprint. Infrequent low-quality shadow passes then keep the same grid.
    const texel = 2 * shadowSpan / lamp.shadow.mapSize.x;
    const target = lamp.target.position.copy(p);
    const x = target.dot(shadowRight), y = target.dot(shadowUp);
    target.addScaledVector(shadowRight, Math.round(x / texel) * texel - x);
    target.addScaledVector(shadowUp, Math.round(y / texel) * texel - y);
    lamp.position.copy(target).addScaledVector(SUN, 160);
  }

  // (a fight's place is come into from the south, the sun behind them)
  const [sx, sz] = ARENA ? [0, -24] : WAY[0];
  Object.assign(world_, {
    ground, colliders, home: HOME, edge: EDGE, water: WATER, hills, woods, trees, paint,
    ...(VALE ? { waterAt, flatten, pavePath, clearGrass, regrowPath, registerLamp: detail.registerLamp, prepareTerrain, bounds: BOUNDS, boilTex, valeStats } : {}),
    /** The ground as it is walked on: frozen water bears a walker. */
    walk(x, z, y) {
      let g = ground(x, z);
      if (caps.length) { const t = capTop(x, z, y); if (t !== null && t > g && (y === undefined || t <= y + 0.75)) g = t; }
      const level = waterAt(x, z);
      if (g < level) {
        const k = Math.floor((z - MAP.z0) / (MAP.size / STATE)) * STATE + Math.floor((x - MAP.x0) / (MAP.size / STATE));
        if (state[k * 4 + 1] > 110) g = level + 0.02;
        else if (VALE) g = Math.max(g, level - 1.1);
      }
      if (!terrain.dugAny || dugAt(x, z) > -0.2) for (const f of floors) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && f.y > g) g = f.y;
      return g;
    },
    /** The parts trees are grown in. */
    parts,
    /** The ground is torn bare about a place (where a tree was pulled up). */
    bare(x, z, r) {
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN);
      // (what was there is kept, so that the spell of time can put it back)
      const kept = { k: [], was: [], box: [x-r, z-r, x+r, z+r] };
      (kindMap.bares ??= []).push(kept);
      for (let j = Math.max(0, at(z - r, MAP.z0)); j <= Math.min(DN - 1, at(z + r, MAP.z0)); j++) for (let i = Math.max(0, at(x - r, MAP.x0)); i <= Math.min(DN - 1, at(x + r, MAP.x0)); i++) {
        const d = Math.hypot(MAP.x0 + ((i + 0.5) / DN) * MAP.size - x, MAP.z0 + ((j + 0.5) / DN) * MAP.size - z) / r, k = (j * DN + i) * 4;
        if (d < 1) { const f = 1 - d * d; kept.k.push(k); kept.was.push(kindMap[k], kindMap[k + 2], kindMap[k + 3]); kindMap[k] = Math.max(kindMap[k], 255 * f); kindMap[k + 2] *= 1 - f; kindMap[k + 3] *= 1 - f; }
      }
      dirty(U.tKind.value, upload ? kept.box : null);
    },
    /** How many times the ground has been torn bare; and back to how it was after only so many of them. */
    bared: 0,
    unbare(n) {
      const all = kindMap.bares ?? [];
      let box = null;
      while (all.length > n) {
        const b = all.pop();
        for (let i = b.k.length - 1; i >= 0; i--) { const k = b.k[i]; kindMap[k] = b.was[i * 3]; kindMap[k + 2] = b.was[i * 3 + 1]; kindMap[k + 3] = b.was[i * 3 + 2]; }
        if (upload && b.k.length) dirty(U.tKind.value, b.box);
        // (what was dug is filled again, and what was heaped taken away)
        if (b.rift && --U.uRiftCount.value === 0) valeLand?.faultBounds(null);
        if (b.cap) b.cap.drop();
        if (b.dug) { for (let i = b.dug.c.length - 1; i >= 0; i--) { const c = b.dug.c[i]; dugMap[c] = b.dug.was[i]; bareMap[c] = b.dug.bare[i]; show(c); } box = box ? [Math.min(box[0], b.box[0]), Math.min(box[1], b.box[1]), Math.max(box[2], b.box[2]), Math.max(box[3], b.box[3])] : [...b.box]; }
      }
      if (!upload) dirty(U.tKind.value);
      if (box) {
        seatRocks();
        // Only journalled cells can still differ. A rewind that removes
        // the last crater should not scan 1.64 million empty samples.
        terrain.dugAny = VALE && upload
          ? all.some(b => b.dug?.c.some(i => dugMap[i] !== 0))
          : dugMap.some(v => v !== 0);
        dirty(U.tHeight.value, upload || tiledLand ? box : null);
        followGround(box, true);
        world_.onDig?.(box);
      }
    },
    /**
     * The ground is dug out about a place: a bowl `r` across its half and `depth` deep, steep under its edge, with
     * a lip of earth thrown up round it and streaks of it flung further. No two are the same shape. Nothing grows in
     * it. It is put back with the rest (`unbare`), last dug first.
     */
    /** The shape of a hole that `dig` would dig, worked out ahead of it: everything about each place in it that does
     *  not depend on how the ground lies when it is dug (which is most of what digging costs). `work(ms)` does so many
     *  milliseconds more of it and says whether it is finished; `dig`, handed it, has then only to write it down. */
    digPlan(x, z, r, depth, { lip = 0.17 * depth, rays = 1, spread = 2.4 } = {}) {
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN), far = r * spread, sd = x * 0.37 + z * 0.73;
      const j0 = Math.max(0, at(z - far, MAP.z0)), j1 = Math.min(DN - 1, at(z + far, MAP.z0)), i0 = Math.max(0, at(x - far, MAP.x0)), i1 = Math.min(DN - 1, at(x + far, MAP.x0)), w = Math.max(0, i1 - i0 + 1), n = w * Math.max(0, j1 - j0 + 1);
      const plan = { x, z, r, depth, lip, rays, spread, far, i0, i1, j0, j1, w, row: j0, done: n === 0, water: VALE && n >= 4096 ? new Float64Array(n) : null, U: new Float64Array(n), A1: new Float64Array(n), A2: new Float64Array(n), B: new Float64Array(n), C: new Float64Array(n), G: new Float64Array(n),
        work(ms = Infinity) {
          const t0 = performance.now(), { U: PU, A1, A2, B, C, G } = plan;
          for (; plan.row <= j1; plan.row++) {
            if (ms !== Infinity && performance.now() - t0 > ms) return false;
            const j = plan.row;
            for (let i = i0; i <= i1; i++) {
              const q = (j - j0) * w + (i - i0), px = MAP.x0 + (i + 0.5) * DCELL, pz = MAP.z0 + (j + 0.5) * DCELL, dx = px - x, dz = pz - z, d = Math.hypot(dx, dz);
              if (d > far) { PU[q] = -1; continue; }
              // The valley's water table is fixed. All living terrain, including
              // any other cuts made while a spell is in flight, is read in dig().
              if (plan.water) plan.water[q] = waterTable(px, pz) - SUNK;
              const ax = dx / (d || 1), az = dz / (d || 1);
              // (its edge is not a circle: it wanders in and out as it goes round)
              const wob = 1 + 0.2 * (noise(ax * 1.6 + sd, az * 1.6 - sd) - 0.5) + 0.1 * (noise(ax * 4.3 - sd, az * 4.3 + sd) - 0.5), u = d / (r * wob);
              PU[q] = u;
              // (the bowl: steep under its edge, and its floor not level)
              if (u < 1) { A1[q] = 1 - u ** 2.4; A2[q] = 0.9 + 0.2 * noise(px * 0.4 + 7, pz * 0.4); B[q] = 0.16 * (noise(px * 1.1, pz * 1.1 + 3) - 0.5) * (1 - u); }
              // (the lip: a bank just outside the edge, higher in some places than others; beyond it a thin litter of earth, and streaks of what was flung furthest)
              const bank = 0.65 + 0.7 * noise(ax * 2.2 + sd * 2, az * 2.2 + 9), ray = sstep(0.5, 0.74, noise(ax * 9 + sd, az * 9 - 5)) * sstep(2.35, 1.3, u) * sstep(1.0, 1.25, u);
              C[q] = lip * Math.exp(-(((u - 1.12) / 0.2) ** 2)) * bank + 0.05 * sstep(1.9, 1.15, u) * sstep(0.95, 1.1, u) + rays * 0.08 * ray * (0.5 + noise(px * 2.3, pz * 2.3));
              // (and how much of the turf is gone: all of it in the bowl and on the bank, less and less beyond, and along the streaks)
              G[q] = Math.max(sstep(1.62, 1.22, u + 0.34 * (noise(px * 0.8 + 11, pz * 0.8) - 0.5)), 0.9 * ray);
            }
          }
          plan.done = true;
          return true;
        } };
      return plan;
    },
    dig(x, z, r, depth, { lip = 0.17 * depth, rays = 1, spread = 2.4, later = false, plan = null } = {}) {
      if (caps.length) capBite(x, z, r);
      // (`spread`: how far out, in radii, anything is changed. A hole with no lip and nothing flung needs less than a crater does, and costs less.
      // `later`: whoever keeps the physics' ground is not told now, which is most of what a hole costs: the stretch is kept in `dugLater` for `tellDug`.
      // `plan`: its shape, worked out ahead (`digPlan`, with the same numbers): used if it is of this very hole, and finished here if it was not)
      if (!plan || plan.x !== x || plan.z !== z || plan.r !== r || plan.depth !== depth || plan.lip !== lip || plan.rays !== rays || plan.spread !== spread) plan = world_.digPlan(x, z, r, depth, { lip, rays, spread });
      if (!plan.done) plan.work();
      const far = r * spread, { U: PU, A1, A2, B, C, G, i0, i1, j0, j1, w } = plan;
      const edit = groundEdit([x - far, z - far, x + far, z + far], PU.length);
      // (no deeper than a little way into the water under the meadow)
      const room = ground(x, z) - (waterTable(x, z) - SUNK + 0.1), deep = Math.min(depth, Math.max(0.4, room * 0.94)), k0 = deep / depth;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const q = (j - j0) * w + (i - i0), u = PU[q];
        if (u < 0) continue;
        let dl = 0;
        if (u < 1) dl -= deep * A1[q] * A2[q] + B[q];
        dl += k0 * C[q];
        edit.put(j * DN + i, dl, G[q], plan.water?.[q]);
      }
      const kept = edit.finish();
      if (VALE) world_.vale?.vegetation?.groundChanged?.(x, z, r, spread);
      if (later) world_.dugLater.push(kept.box); else world_.onDig?.(kept.box);
      return kept.dug.c.length;
    },
    /**
     * The ground is gashed along a line (points [x, z], in order): a furrow `w` to either side and `depth` deep at
     * its middle, its sides thrown up a little, wider in some places than others. Put back with the rest (`unbare`).
     * `small`: how finely the physics is to follow it (m).
     */
    // A permanent trench and inclined ridges, kept by the ordinary reset journal.
    faultConfig() { return { MAP, DN, DCELL, madeAt, PADS, landscapeData, vale: VALE }; },
    faultRevision() { return revision; },
    planFault(origin, forward, planner) {
      const ox = origin.x,
        oz = origin.z,
        a = forward.x,
        b = forward.z;
      const endX = ox + a * 108,
        endZ = oz + b * 108;
      const box = [Math.min(ox, endX) - 34, Math.min(oz, endZ) - 34, Math.max(ox, endX) + 34, Math.max(oz, endZ) + 34];
      // An aquifer breaks through the left bank. Use one waterline for the
      // carved bed and its surface so steering follows the local terrain.
      const spring = ground(ox + 32*a + 15*b, oz + 32*b - 15*a) + 1.65;
      // Only geometry is predicted. Read and journal the live surface at contact.
      // Prepare the texture words in the existing row budget. The live journal
      // still wins if another spell touched a cell before the banks collide.
      const args = {ox,oz,a,b,box,spring};
      const fallback = () => trench(args,{MAP,DN,DCELL,madeAt},dugMap);
      return planner?.terrain(args,dugMap,revision,fallback) ?? fallback();
    },
    fault(plan) {
      plan.work(Infinity);
      const { box, cells, heights } = plan;
      const fits = plan.revision === revision ? plan.fits : null;
      revision++;
      U.uRiftCount.value++;
      valeLand?.faultBounds(box);
      const n = cells.length;
      const kept = { rift: true, k: new Uint32Array(n), was: new Uint8Array(3*n),
        dug: { c: cells, was: new Float32Array(n), bare: new Float32Array(n) }, box };
      (kindMap.bares ??= []).push(kept);
      for (let k = 0; k < cells.length; k++) {
        const c = cells[k],
          h = heights[k],
          was = dugMap[c];
        kept.dug.was[k]=was;
        kept.dug.bare[k]=bareMap[c];
        dugMap[c] = Math.max(-17, Math.min(16, was + h));
        bareMap[c] = 1;
        const tile = c * 4;
        if (was === plan.before[k]) {
          heightData[tile] = plan.surface[k];
          heightData[tile + 1] = plan.depth[k];
          heightData[tile + 2] = 0x3c00; // half-float 1. The ride channel is untouched.
        } else show(c);
        kept.k[k]=tile;
        kept.was[3*k]=kindMap[tile];
        kept.was[3*k+1]=kindMap[tile+2];
        kept.was[3*k+2]=kindMap[tile+3];
        kindMap[tile + 2] = kindMap[tile + 3] = 0;
      }
      terrain.dugAny = true;
      seatRocks();
      dirty(U.tHeight.value, box); dirty(U.tKind.value, box);
      followGround(box);
      if (fits) preparedTiles.set(box,{revision,fits,jobs:plan.jobs});
      world_.dugLater.push(box);
    },
    lineGrid,
    gash(pts, w, depth, { budgetGround = false, lip = 0.16 * depth, small = 2, later = false, relay = true, plan = null } = {}) {
      if (pts.length < 2) return 0;
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN), far = w * 2.4;
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (const [x, z] of pts) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
      const box = [x0 - far, z0 - far, x1 + far, z1 + far];
      let edit;
      if (pts.length === 2 && w >= 2) {
        const [a, b] = pts;
        if (!matchesLine(plan, lineGrid, a, b, w, depth, lip)) plan = lineDamage(lineGrid, a, b, w, depth, lip);
        edit = groundEdit(box, plan.count);
        for (let i = 0; i < plan.count; i++) edit.put(plan.cells[i], plan.delta[i], plan.bare[i]);
      } else {
        const seen = new Map();
        // (each stretch of the line in turn: the cells near it, and for each how near the line it is, kept if nearer than by any other stretch)
        for (let q = 0; q < pts.length - 1; q++) {
          const [ax, az] = pts[q], [bx, bz] = pts[q + 1], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez;
          if (l2 > 49 || l2 < 1e-6) continue;
          for (let j = Math.max(0, at(Math.min(az, bz) - far, MAP.z0)); j <= Math.min(DN - 1, at(Math.max(az, bz) + far, MAP.z0)); j++) for (let i = Math.max(0, at(Math.min(ax, bx) - far, MAP.x0)); i <= Math.min(DN - 1, at(Math.max(ax, bx) + far, MAP.x0)); i++) {
            const px = MAP.x0 + (i + 0.5) * DCELL, pz = MAP.z0 + (j + 0.5) * DCELL, t = Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / l2)), d = Math.hypot(px - ax - ex * t, pz - az - ez * t), c = j * DN + i;
            if (d < far && d < (seen.get(c) ?? 1e9)) seen.set(c, d);
          }
        }
        edit = groundEdit(box, seen.size);
        for (const [c, d] of seen) {
          const i = c % DN, j = (c - i) / DN, px = MAP.x0 + (i + 0.5) * DCELL, pz = MAP.z0 + (j + 0.5) * DCELL;
          const u = d / (w * (0.85 + 0.3 * noise(px * 0.35 + 3, pz * 0.35 + 8)));
          let dl = 0;
          if (u < 1) dl -= depth * (1 - u) ** 1.2 * (0.8 + 0.4 * noise(px * 0.8, pz * 0.8 + 5));
          dl += lip * Math.exp(-(((u - 1.3) / 0.3) ** 2)) * (0.4 + 1.2 * noise(px * 1.3 + 9, pz * 1.3));
          const gone = sstep(2.0, 1.45, u + 0.4 * (noise(px * 1.1 + 11, pz * 1.1) - 0.5));
          edit.put(c, dl, gone);
        }
      }
      const kept = edit.finish();
      // (`relay` false: a scratch, the Shrine's. It is seen, but the physics' ground is not laid again for it)
      followGround(kept.box);
      if (!relay) { /* seen, and that is all */ } else if (later) world_.dugLater.push(kept.box); else ((budgetGround && world_.onDigSoon) || world_.onDig)?.(kept.box, small);
      return kept.dug.c.length;
    },
    /**
     * A sheet cuts the land (the Cleave's: from `eye`, facing up along `n`, swept from `e1` round to `e2` by `theta`,
     * as far as `reach`). Whatever of the ground stands above it, a rise or the top of a hill, is taken off: the land
     * there is lowered to the sheet, and what was above it becomes a piece of its own, its turf on top and the layers
     * of the earth on its underside, as on the face it was cut from. That piece is lifted, hangs a moment, and goes
     * the way `slide` says, in blocks that break off as they lose what is under them (`slide`, below).
     * Says whether anything was taken off. (Only a sheet that lies somewhat level takes a top off; not under buildings.)
     */
    cap({ eye, n, e1, e2, theta, reach, slide, budgetGround = false }) {
      if (n.y < 0.3) return false;
      const d0 = n.dot(eye), planeAt = (x, z) => (d0 - n.x * x - n.z * z) / n.y, at = (v, o) => Math.floor(((v - o) / MAP.size) * DN);
      // (blocks cut before are cut again, before the land is: so that what this cut takes off the land is not cut by it twice)
      const recut = capRecut({ eye, n, d0, e1, e2, theta, reach, slide });
      // Compute the swept extent first. The old hill restriction only applies in Meadow.
      const hr = VALE ? Infinity : HILL[2] + 3;
      const i0 = Math.max(1, at(eye.x - reach, MAP.x0), at(HILL[0] - hr, MAP.x0)), i1 = Math.min(DN - 2, at(eye.x + reach, MAP.x0), at(HILL[0] + hr, MAP.x0)), j0 = Math.max(1, at(eye.z - reach, MAP.z0), at(HILL[1] - hr, MAP.z0)), j1 = Math.min(DN - 2, at(eye.z + reach, MAP.z0), at(HILL[1] + hr, MAP.z0));
      if (i1 < i0 || j1 < j0) return recut ? { recut } : false;
      const width = i1-i0+3, all = new Float64Array(width * (j1-j0+3));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * DN + i, x = MAP.x0 + (i + 0.5) * DCELL, z = MAP.z0 + (j + 0.5) * DCELL, y = planeAt(x, z), t = madeAt[c] + dugMap[c] - y;
        if (t < 0.25) continue;
        // (within the sweep of the stroke, and no further than it reaches)
        const vx = x - eye.x, vy = y - eye.y, vz = z - eye.z, far = Math.hypot(vx, vy, vz), a = Math.atan2(vx * e2.x + vy * e2.y + vz * e2.z, vx * e1.x + vy * e1.y + vz * e1.z);
        if (far > reach || a < -0.03 || a > theta + 0.03) continue;
        if (!onHill(x, z)) continue;
        if (VALE) {
          // Leave submerged ground and actual building pads in place.
          if ((foundations[c >> 3] & (1 << (c & 7))) || y < waterTable(x, z)) continue;
        } else if (PADS.some((p) => Math.abs(x - p.x) < p.hx + p.fall && Math.abs(z - p.z) < p.hz + p.fall)) continue;
        all[(j-j0+1)*width + (i-i0+1)] = t;
      }
      // Traverse connected rises once in the original order. An empty
      // perimeter catches the four neighbours at the edge of the sweep.
      const pieces = [], stack = [];
      const flat = Math.hypot(slide.x, slide.z) || 1, way = [slide.x / flat, slide.z / flat];
      for (let start = 0; start < all.length; start++) {
        if (!all[start]) continue;
        const thick = new Map(), lo = [i1,j1], hi = [i0,j0];
        let most = 0, s0 = Infinity, s1 = -Infinity, mx = 0, mz = 0;
        stack.push(start);
        while (stack.length) {
          const k = stack.pop(), t = all[k];
          if (!t) continue;
          const i = i0-1 + k % width, j = j0-1 + ((k / width) | 0);
          const x = MAP.x0 + (i+.5)*DCELL, z = MAP.z0 + (j+.5)*DCELL;
          const along = x*way[0] + z*way[1];
          most = Math.max(most,t); s0 = Math.min(s0,along); s1 = Math.max(s1,along);
          lo[0] = Math.min(lo[0],i); lo[1] = Math.min(lo[1],j);
          hi[0] = Math.max(hi[0],i); hi[1] = Math.max(hi[1],j);
          mx += x; mz += z;
          thick.set(j*DN+i,t);
          all[k] = 0;
          stack.push(k+1,k-1,k+width,k-width);
        }
        if (thick.size >= 80 && most >= 1.4) pieces.push({thick, lo, hi, most, mx, mz, s0, s1});
      }
      if (!pieces.length) return recut ? { recut } : false;
      let told = null;
      for (const {thick, lo, hi, most, mx, mz, s0, s1} of pieces) {
        const free = [];
        for (let id = 1; id <= RIDES; id++) if (!riding[id]) free.push(id);
        if (!free.length) break;
        // ---- it is one piece until it breaks, and where it can break is settled now: in bands across the way it will go ----
        const nb = Math.max(1, Math.min(free.length, 6, Math.round((s1 - s0) / 11)));
        const bandOf = (c) => {
          const x = MAP.x0 + (c%DN+.5)*DCELL, z = MAP.z0 + (((c/DN)|0)+.5)*DCELL;
          return Math.max(0, Math.min(nb - 1, Math.floor(((x * way[0] + z * way[1] - s0) / (s1 - s0 + 1e-6)) * nb)));
        };
        // A valley-wide stroke can cross tens of thousands of texels.
        // Resolve each quad's owner once, in the same top-left first order
        // as the corner samples. Padding leaves a ring for wall queries.
        const xStart = lo[0]-2, zStart = lo[1]-2, stride = hi[0]-lo[0]+5;
        const area = stride * (hi[1]-lo[1]+5), atLocal = (i,j) => (j-zStart)*stride + i-xStart;
        const corner = new Uint8Array(area), faceOwner = new Uint8Array(area);
        const bands = Array.from({ length: nb }, () => ({ cells: new Map(), list: [], verts: 0, walls: 0 }));
        const used = new Uint8Array(area);
        function cornerOf(p, b) {
          if (used[p] & (1<<b)) return;
          used[p] |= 1<<b;
          bands[b].verts++;
        }
        for (const [c,t] of thick) {
          const b = bandOf(c);
          bands[b].cells.set(c,t);
          corner[atLocal(c % DN, (c / DN) | 0)] = b+1;
        }
        for (let j = lo[1]-1; j <= hi[1]; j++) for (let i = lo[0]-1; i <= hi[0]; i++) {
          const p = atLocal(i,j), owner = corner[p] || corner[p+1] || corner[p+stride] || corner[p+stride+1];
          if (!owner) continue;
          faceOwner[p] = owner;
          const b = owner-1;
          bands[b].list.push(p);
          cornerOf(p,b); cornerOf(p+1,b); cornerOf(p+stride,b); cornerOf(p+stride+1,b);
          // Count both faces of each break as the second quad arrives.
          const left = faceOwner[p-1], above = faceOwner[p-stride];
          if (left && left !== owner) { bands[b].walls++; bands[left-1].walls++; }
          if (above && above !== owner) { bands[b].walls++; bands[above-1].walls++; }
        }
        const blocks = [], index = new Uint32Array(area * 2);
        for (let b = 0; b < nb; b++) {
          const { cells, list, verts, walls } = bands[b];
          if (!cells.size) continue;
          // Surface vertices are shared within each band, never across a break.
          index.fill(0);
          const count = verts*2 + walls*4;
          const pos = new Float32Array(count*3), nor = new Float32Array(count*3);
          const th = new Float32Array(count), face = new Float32Array(count);
          const Index = count <= 65535 ? Uint16Array : Uint32Array;
          const tri = new Index(list.length*12 + walls*6);
          let next = 0, end = 0;
          function quad(a,b,c,d) {
            tri[end++] = a; tri[end++] = b; tri[end++] = c;
            tri[end++] = c; tri[end++] = b; tri[end++] = d;
          }
          const vert = (i, j, top) => {
            const key = atLocal(i,j) * 2 + (top ? 1 : 0);
            let v = index[key];
            if (v) return v-1;
            const c = j * DN + i, x = MAP.x0 + (i + 0.5) * DCELL, z = MAP.z0 + (j + 0.5) * DCELL, y = planeAt(x, z), t = thick.get(c) ?? 0;
            v = next++; index[key] = v+1;
            const k = v*3;
            pos[k] = x; pos[k+1] = top ? y+t : y; pos[k+2] = z;
            th[v] = t; face[v] = top ? 1 : 0;
            if (top) {
              const left = i === 0 ? c : c - 1, right = i === DN - 1 ? c : c + 1;
              const hx = (madeAt[right] + dugMap[right] - madeAt[left] - dugMap[left]) / ((right - left) * DCELL);
              const hz = (madeAt[c + DN] + dugMap[c + DN] - madeAt[c - DN] - dugMap[c - DN]) / (2 * DCELL);
              const l = Math.hypot(hx, 1, hz);
              nor[k] = -hx/l; nor[k+1] = 1/l; nor[k+2] = -hz/l;
            } else {
              nor[k] = -n.x; nor[k+1] = -n.y; nor[k+2] = -n.z;
            }
            return v;
          };
          const wall = (i, j, i2, j2, nx, nz) => {
            const add = (i, j, top) => {
              const x = MAP.x0 + (i+.5)*DCELL, z = MAP.z0 + (j+.5)*DCELL, y = planeAt(x,z);
              const t = thick.get(j*DN+i) ?? 0, v = next++, k = v*3;
              pos[k] = x; pos[k+1] = top ? y+t : y; pos[k+2] = z;
              th[v] = top ? .02 : t;
              nor[k] = nx; nor[k+1] = .25; nor[k+2] = nz;
              return v;
            };
            const a = add(i, j, true), b2 = add(i2, j2, true), c = add(i, j, false), d = add(i2, j2, false);
            quad(a, c, b2, d);
          };
          for (const p of list) {
            const i = xStart + p % stride, j = zStart + ((p / stride) | 0);
            const a = vert(i, j, true), b2 = vert(i + 1, j, true), c = vert(i, j + 1, true), d = vert(i + 1, j + 1, true);
            quad(a, c, b2, d);
            const e = vert(i, j, false), f = vert(i + 1, j, false), g = vert(i, j + 1, false), h = vert(i + 1, j + 1, false);
            tri[end++] = e; tri[end++] = f; tri[end++] = g; tri[end++] = f; tri[end++] = h; tri[end++] = g;
            const r = faceOwner[p+1]-1, l = faceOwner[p-1]-1, u = faceOwner[p+stride]-1, dn = faceOwner[p-stride]-1;
            if (r >= 0 && r !== b) wall(i + 1, j, i + 1, j + 1, 1, 0);
            if (l >= 0 && l !== b) wall(i, j, i, j + 1, -1, 0);
            if (u >= 0 && u !== b) wall(i, j + 1, i + 1, j + 1, 0, 1);
            if (dn >= 0 && dn !== b) wall(i, j, i + 1, j, 0, -1);
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          geo.setAttribute('aThick', new THREE.BufferAttribute(th, 1)); geo.setAttribute('aFace', new THREE.BufferAttribute(face, 1));
          geo.setIndex(new THREE.BufferAttribute(tri,1));
          const mesh = new THREE.Mesh(boundCap(geo), capMat);
          // (it throws a shadow and takes none: thin as it is at its edges, its own shadow fell on it in stripes)
          mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false;
          group.add(mesh);
          const id = free.shift(), some = [];
          let q = 0, bx = 0, bz = 0;
          for (const c of cells.keys()) {
            const x = MAP.x0 + (c%DN+.5)*DCELL, z = MAP.z0 + (((c/DN)|0)+.5)*DCELL;
            bx += x; bz += z;
            if (q++ % 5 === 0) some.push([x, z]);
            rideMap[c] = id;
          }
          riding[id] = true;
          blocks.push({ id, mesh, cells, b: new Map(), d: new Map(), some, mid: [bx / cells.size, bz / cells.size], un: 0, unf: 0 });
        }
        // ---- the land under it: lowered to the sheet, bare. Its grass is not taken away: it rides on the blocks (rideMap) ----
        const kept = { k: [], was: [], dug: { c: [], was: [], bare: [] }, box: [MAP.x0 + lo[0] * DCELL - 2, MAP.z0 + lo[1] * DCELL - 2, MAP.x0 + (hi[0] + 1) * DCELL + 2, MAP.z0 + (hi[1] + 1) * DCELL + 2] };
        (kindMap.bares ??= []).push(kept);
        for (const [c, t] of thick) { kept.dug.c.push(c); kept.dug.was.push(dugMap[c]); kept.dug.bare.push(bareMap[c]); dugMap[c] -= t; bareMap[c] = 1; show(c); }
        terrain.dugAny = true;
        dirty(U.tHeight.value, kept.box);
        const cap = {
          box: kept.box,
          n: n.clone(), planeAt, way, steep: Math.sqrt(Math.max(0, 1 - n.y * n.y)), t: 0, phase: 'hang', blocks, bodies: [], kids: [], most, mid: [mx / thick.size, mz / thick.size], dead: false,
          drop() { capDrop(cap); },
        };
        cap.bodies.push(capBody(cap, [...blocks], 1e9));
        kept.cap = cap; caps.push(cap);
        world_.onCap?.((x, z) => (!VALE || onHill(x, z)) && thick.has(at(z, MAP.z0) * DN + at(x, MAP.x0)), slide);
        followGround(kept.box);
        // Erebus can cut again while the last wave is still landing. Update the
        // terrain immediately, but fit its collision tiles on the existing queue.
        ((budgetGround && world_.onDigSoon) || world_.onDig)?.(kept.box, 2);
        told = { pieces: pieces.length, blocks: (told?.blocks ?? 0) + blocks.length, cells: (told?.cells ?? 0) + thick.size, most: Math.max(told?.most ?? 0, most), mid: cap.mid };
      }
      return told ?? (recut ? { recut } : null);
    },
    /**
     * What was cut off the land goes on its way: `real` seconds by the clock on the wall (while it hangs), `dt` by the
     * world's. It is not worked out by the engine that works out stones: each body of blocks is one stiff thing that
     * lies on the ground under it (a plane laid through the ground there, lifted clear of the highest of it), slides
     * as that ground slopes, slowly on turf and easily on a fresh cut, and breaks where it was always going to break
     * when the block at its end has little left under it. What comes to rest becomes ground.
     */
    slide(dt, real, fx, heave) {
      let moving = 0;
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN);
      const dust = (x, y, z, n, big) => { if (fx) for (let i = 0; i < n; i++) fx.spawn({ kind: 2, x: x + fx.rnd(1.5), y: y + 0.3, z: z + fx.rnd(1.5), vx: fx.rnd(2), vy: 0.6 + 1.6 * Math.random(), vz: fx.rnd(2), life: 1.6 + 1.4 * Math.random(), size: big ? [1.8, 7] : [1.2, 4.5], colour: [0.5, 0.4, 0.3], alpha: 0.38, drag: 0.85 }); };
      for (const cp of [...caps]) {
        if (cp.phase === 'done' || cp.dead) continue;
        moving++;
        cp.t += cp.phase === 'hang' ? real : dt;
        if (cp.phase === 'hang') {
          // (lifted off its bed quickly, and held: as what the Cleave cuts off a building is)
          const u = Math.min(1, cp.t / 0.2), e = 1 - (1 - u) ** 3, bd = cp.bodies[0];
          if (!bd) { cp.phase = 'done'; continue; }
          bd.p1.copy(bd.at0).addScaledVector(bd.n0, 0.7 * e); capPose(cp, bd);
          if (cp.t >= 1.0) { cp.phase = 'go'; cp.t = 0; const v0 = 2.2 + 6 * cp.steep; bd.v[0] = cp.way[0] * v0; bd.v[1] = cp.way[1] * v0; }
          continue;
        }
        let awake = 0;
        for (const bd of [...cp.bodies]) {
          if (bd.rest || !bd.blocks.length) continue;
          awake++; bd.age += dt;
          const calm = bd.settle !== undefined;
          if (!calm) { bd.p1.x += bd.v[0] * dt; bd.p1.z += bd.v[1] * dt; }
          capPose(cp, bd);
          // ---- what is under it: the ground, and any block that lies still or broke off before it. What stands a metre
          // over its underside is a wall to it: not lain on, and it stops there ----
          const pts = [];
          let bed = 0, hits = 0;
          for (let bi = 0; bi < bd.blocks.length; bi++) for (const [x, z] of bd.blocks[bi].some) {
            capV.set(x, cp.planeAt(x, z), z).applyMatrix4(bd.M);
            const X = capV.x, Y = capV.y, Z = capV.z, ci = at(X, MAP.x0), cj = at(Z, MAP.z0);
            let g = Math.max(ground(X, Z), waterAt(X, Z) - 0.4), slick = ci >= 0 && cj >= 0 && ci < DN && cj < DN && bareMap[cj * DN + ci] > 0.5, other = null;
            for (const oc of caps) { if (oc.phase === 'hang') continue; for (const o of oc.bodies) { if (o === bd || (!o.rest && o.rank >= bd.rank)) continue; const r = bodyTop(o, X, Z, true); if (r && r[0] > g) { g = r[0]; slick = true; other = o; } } }
            // (a block does not climb another block, though it will go a metre up the land: what of one stands over its
            // underside is a wall to it while it is coming at it. Two that have just parted go the same way, and are not)
            if (g > Y + (other ? 0.35 : 1.0)) { if ((X - bd.p1.x) * (bd.v[0] - (other ? other.v[0] : 0)) + (Z - bd.p1.z) * (bd.v[1] - (other ? other.v[1] : 0)) > 0.02) hits++; continue; }
            if (slick) bed++;
            pts.push([X - bd.p1.x, Z - bd.p1.z, g, bi]);
          }
          // ---- how it would lie there. A plane through what is under it, twice: plainly, and leaning on what is highest
          // (so it lies on its bed with its end in the air). It lies the second way while its middle is held up, and the
          // first when it is not: then it tips. Both are settled by where it is alone, so it cannot hunt between them ----
          const fit = (w) => {
            let s1 = 0, sx = 0, sz = 0, sg = 0, sxx = 0, szz = 0, sxz = 0, sxg = 0, szg = 0;
            for (let i = 0; i < pts.length; i++) { const k = w ? w[i] : 1, x = pts[i][0], z = pts[i][1], g = pts[i][2]; s1 += k; sx += k * x; sz += k * z; sg += k * g; sxx += k * x * x; szz += k * z * z; sxz += k * x * z; sxg += k * x * g; szg += k * z * g; }
            const det = sxx * (szz * s1 - sz * sz) - sxz * (sxz * s1 - sz * sx) + sx * (sxz * sz - szz * sx);
            if (Math.abs(det) < 1e-6) return [0, 0, sg / Math.max(1e-6, s1)];
            return [(sxg * (szz * s1 - sz * sz) - sxz * (szg * s1 - sz * sg) + sx * (szg * sz - szz * sg)) / det, (sxx * (szg * s1 - sz * sg) - sxg * (sxz * s1 - sz * sx) + sx * (sxz * sg - szg * sx)) / det, (sxx * (szz * sg - sz * szg) - sxz * (sxz * sg - szg * sx) + sxg * (sxz * sz - szz * sx)) / det];
          };
          let a = 0, b = 0, c = bd.p1.y - 1;
          for (const bl of bd.blocks) bl.unf = 0;
          if (pts.length >= 3) {
            const plain = fit(null);
            let lean = plain;
            for (let pass = 0; pass < 2; pass++) lean = fit(pts.map(([x, z, g]) => Math.exp(1.5 * Math.max(-4, Math.min(2, g - (lean[0] * x + lean[1] * z + lean[2]))))));
            let far = 0; for (const [x, z] of pts) far = Math.max(far, x * x + z * z);
            let near = 0, under = 0; for (const [x, z, g] of pts) if (x * x + z * z < 0.12 * far) { near++; under += g - (lean[0] * x + lean[1] * z + lean[2]); }
            [a, b, c] = !near || under / near > -0.6 ? lean : plain;
            const tilt = Math.hypot(a, b); if (tilt > 1.2) { a *= 1.2 / tilt; b *= 1.2 / tilt; }
            // (set down on the highest of what is under it)
            let lift = -1e9; for (const [x, z, g] of pts) lift = Math.max(lift, g - (a * x + b * z + c));
            c += lift - 0.05;
            // (how much of each block has nothing under it)
            const cnt = bd.blocks.map(() => 0), un = bd.blocks.map(() => 0);
            for (const [x, z, g, bi] of pts) { cnt[bi]++; if (g < a * x + b * z + c - 0.5) un[bi]++; }
            bd.blocks.forEach((bl, bi) => { bl.unf = cnt[bi] ? un[bi] / cnt[bi] : 0; });
          }
          capN.set(-a, 1, -b).normalize();
          bd.nrm.lerp(capN, 1 - Math.exp(-6 * dt)).normalize();
          // ---- it falls to that, or is lifted onto it ----
          let grounded = true;
          if (bd.p1.y > c + 0.02) {
            bd.vy -= 9.8 * dt; bd.p1.y += bd.vy * dt; grounded = bd.p1.y < c + 0.25;
            if (bd.p1.y <= c) {
              if (bd.vy < -3) { for (const bl of bd.blocks) for (let i = 0; i < bl.some.length; i += 4) { capV.set(bl.some[i][0], cp.planeAt(bl.some[i][0], bl.some[i][1]), bl.some[i][1]).applyMatrix4(bd.M); dust(capV.x, capV.y, capV.z, 1, true); if (i % 16 === 0) heave?.(capV.x, capV.z, 1.2, { sods: 0, clods: 2, power: 0.5 }); } }
              bd.p1.y = c; bd.vy = 0;
            }
          } else { bd.p1.y += Math.min(c - bd.p1.y, 8 * dt); bd.vy = 0; }
          // ---- and goes as what is under it slopes: easily on a fresh cut, hardly on turf ----
          let sp = Math.hypot(bd.v[0], bd.v[1]);
          if (grounded && !calm) {
            const mu = 0.42 - 0.32 * (bed / Math.max(1, pts.length)), fr = mu * 9.8 * bd.nrm.y, ax = 9.8 * bd.nrm.y * bd.nrm.x, az = 9.8 * bd.nrm.y * bd.nrm.z;
            if (sp < 0.2 && Math.hypot(ax, az) <= fr) { bd.v[0] = bd.v[1] = 0; sp = 0; } else {
              bd.v[0] += ax * dt; bd.v[1] += az * dt; sp = Math.hypot(bd.v[0], bd.v[1]);
              const k = sp > 0 ? Math.min(16, Math.max(0, sp - fr * dt)) / sp : 0; bd.v[0] *= k; bd.v[1] *= k; sp *= k;
            }
          }
          if (hits >= 3 || calm) { bd.v[0] = bd.v[1] = 0; sp = 0; }
          // (earth and dust shaken off it as it goes)
          if (sp > 0.5 && Math.random() < 6 * dt * bd.blocks.length) { const bl = bd.blocks[Math.floor(Math.random() * bd.blocks.length)], s = bl.some[Math.floor(Math.random() * bl.some.length)]; if (s) { capV.set(s[0], cp.planeAt(s[0], s[1]), s[1]).applyMatrix4(bd.M); dust(capV.x, capV.y, capV.z, 1, false); } }
          // ---- the block at an end with little left under it breaks off, and is a body of its own ----
          if (bd.blocks.length > 1 && grounded && !calm) {
            for (const bl of [bd.blocks[bd.blocks.length - 1], bd.blocks[0]]) {
              if (bl.unf < 0.55) continue;
              const nw = capBody(cp, [bl], capRank++, bd);
              nw.v[0] = bd.v[0]; nw.v[1] = bd.v[1]; nw.vy = bd.vy;
              bd.blocks.splice(bd.blocks.indexOf(bl), 1);
              const left = capBody(cp, bd.blocks, bd.rank, bd);
              bd.p0.copy(left.p0); bd.p1.copy(left.p1); bd.at0.copy(left.at0); bd.q0.copy(left.q0); bd.n0.copy(left.n0); bd.nrm.copy(left.nrm);
              cp.bodies.push(nw); capPose(cp, nw); capPose(cp, bd);
              for (let i = 0; i < bl.some.length; i += 3) { capV.set(bl.some[i][0], cp.planeAt(bl.some[i][0], bl.some[i][1]), bl.some[i][1]).applyMatrix4(nw.M); dust(capV.x, capV.y, capV.z, 1, true); }
              heave?.(nw.p1.x, nw.p1.z, 2.5, { sods: 2, clods: 6, power: 0.6 });
              break;
            }
          }
          // ---- once it has all but stopped it is let settle, and then it sleeps: a block at rest is never worked out again ----
          bd.still = grounded && sp < 0.08 ? bd.still + dt : 0;
          if (!calm && (bd.still > 0.35 || bd.age > 14)) { bd.settle = 0.7; bd.v[0] = bd.v[1] = 0; }
          if (calm) { bd.settle -= dt; if (bd.settle <= 0 && (grounded || bd.age > 17)) bd.rest = true; }
          capPose(cp, bd);
        }
        if (!awake) cp.phase = 'done';
      }
      return moving;
    },
    /** For looking at it from outside: where each body of blocks is, and whether it sleeps. */
    capState() { return caps.flatMap((cp) => cp.bodies.map((bd) => ({ at: [bd.p1.x, bd.p1.y, bd.p1.z], lie: [bd.nrm.x, bd.nrm.y, bd.nrm.z], rest: bd.rest, blocks: bd.blocks.length, cells: bd.blocks.reduce((s, bl) => s + bl.cells.size, 0), phase: cp.phase, cut: cp.root ? 2 : 1 }))); },
    /** How far the ground at a place has been moved from how it was made (m): below 0 dug, above 0 heaped. */
    dugAt,
    onHill,
    /**
     * A speck of what the Cleave cuts off the land, drawn while the game loads (under the ground, where nobody sees it),
     * with its shadow: a card builds a thing the first time it draws it, and for this that was the first cut on the hill,
     * a tenth of a second with the picture stopped.
     */
    /**
     * How much of the meadow is drawn (quality.js: `leaves`, `leafSize`, `leafShadow`, `shadow`, `grass`, `grassWide`).
     * All of it is always there: this says how many of the leaves and blades the card is given, how big each is,
     * and how fine the shadows are. It can be said again at any time.
     */
    less(g) {
      if (leaves) { leaves.userData.less(g.leaves); paint.leafGrow.value = g.leaves < 1 ? g.leafSize : 1; leaves.castShadow = Boolean(g.leafShadow); }
      if (valeLand) valeLand.quality(g.name ?? quality);
      for (const l of lawns) l.userData.less(g.grass, g.grassWide, g.name ?? quality);
      lawnVersion = -1;
      if (lamp.shadow.mapSize.x !== g.shadow) {
        lamp.shadow.mapSize.set(g.shadow, g.shadow);
        lamp.shadow.map?.dispose();
        lamp.shadow.map = null;
        tuneShadow();
      }
    },
    warm(on) {
      if (on && !world_.speck) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.02, 0, 0, 0, 0, 0.02], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
        g.setAttribute('aThick', new THREE.Float32BufferAttribute([1, 1, 1], 1)); g.setAttribute('aFace', new THREE.Float32BufferAttribute([1, 0, 1], 1));
        const m = world_.speck = new THREE.Mesh(g, capMat);
        m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; m.position.set(HOME[0], -40, HOME[1]);
        group.add(m);
      } else if (!on && world_.speck) { group.remove(world_.speck); world_.speck.geometry.dispose(); world_.speck = null; }
    },
    /** Feet are kept out of what was cut off the land where its face is too high to step up: put back where they last stood clear. */
    capBlock(f) {
      if (!caps.length) return;
      const high = (x, z) => { const t = capTop(x, z, f.y); return t !== null && t > f.y + 0.75 && t > ground(x, z) + 0.75; };
      if (!high(f.x, f.z)) { f.capOk = [f.x, f.z]; return; }
      // (unless where they stood is in it too: a block has come over them, and they may walk out)
      if (!f.capOk || high(f.capOk[0], f.capOk[1])) return;
      if (!high(f.x, f.capOk[1])) f.z = f.capOk[1]; else if (!high(f.capOk[0], f.z)) f.x = f.capOk[0]; else { f.x = f.capOk[0]; f.z = f.capOk[1]; }
    },
    /** A terrace is laid: it is walked on at its own height, and nothing grows through it. */
    pave(f) {
      floors.push(f);
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN);
      for (let j = Math.max(0, at(f.z0 - 0.4, MAP.z0)); j <= Math.min(DN - 1, at(f.z1 + 0.4, MAP.z0)); j++) for (let i = Math.max(0, at(f.x0 - 0.4, MAP.x0)); i <= Math.min(DN - 1, at(f.x1 + 0.4, MAP.x0)); i++) { kindMap[(j * DN + i) * 4] = 255; kindMap[(j * DN + i) * 4 + 2] = 0; kindMap[(j * DN + i) * 4 + 3] = 0; }
      dirty(U.tKind.value);
    },
    /** What has been done to the ground, for whoever works on it: the numbers, how to find a place in them, and how to say they changed. */
    state: { changed: null, N: STATE, data: state, cell: MAP.size / STATE, x0: MAP.x0, z0: MAP.z0, touch() { dirty(stateTex); } },
    /** How well grass grows at a place, 0 to 1. */
    /** How much of a trodden path a place is, 0 to 1. */
    pathAt(x, z) { const i = Math.floor(((x - MAP.x0) / MAP.size) * DN), j = Math.floor(((z - MAP.z0) / MAP.size) * DN); return i < 0 || j < 0 || i > DN - 1 || j > DN - 1 ? 0 : kindMap[(j * DN + i) * 4] / 255; },
    grassAt(x, z) { const i = Math.floor(((x - MAP.x0) / MAP.size) * DN), j = Math.floor(((z - MAP.z0) / MAP.size) * DN); return i < 0 || j < 0 || i > DN - 1 || j > DN - 1 ? 0 : kindMap[(j * DN + i) * 4 + 3] / 255; },
    /** Says a tree has changed, so that its leaves and trunk show it. */
    treeChanged(t) { if (t.id * 4 >= treeData.length) return; treeData.set([t.burnt * 255, t.frost * 255, t.burning * 255, (t.shake ?? 0) * 255], t.id * 4); treeTex.needsUpdate = true; },
    /** What a line from o along d first meets within `max`: the ground (or the water), or a tree's crown. */
    aim(o, d, max = 70) {
      const cover = {}, stop = world_.coverRay?.(o, d, max, cover);
      let hit = stop ?? max, tree = cover.tree ?? null;
      const candidates = world_.nearTreesOnSegment?.(o.x, o.z, o.x + d.x * max, o.z + d.z * max, 6) ?? trees;
      for (let i = candidates === trees ? 1 : 0; i < candidates.length; i++) for (const [x, y, z, r] of candidates[i].clumps) {
        if ((VALE && candidates[i].gone) || candidates[i].burnt > 0.9) break;
        const lx = x - o.x, ly = y - o.y, lz = z - o.z, s = lx * d.x + ly * d.y + lz * d.z;
        if (s < 0 || s - r > hit) continue;
        const off2 = lx * lx + ly * ly + lz * lz - s * s, rr = r * r * 0.8;
        if (off2 < rr) { const at = s - Math.sqrt(rr - off2); if (at > 0 && at < hit) { hit = at; tree = candidates[i]; } }
      }
      const over = (t) => o.y + d.y * t - Math.max(ground(o.x + d.x * t, o.z + d.z * t), waterAt(o.x + d.x * t, o.z + d.z * t));
      let a = 0, found = false;
      for (let t = 0.6; t < hit; t += 0.6 + t * 0.02) { if (over(t) < 0) { let b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; } hit = b; tree = null; found = true; break; } a = t; }
      const point = V(o.x + d.x * hit, o.y + d.y * hit, o.z + d.z * hit);
      return { point, dist: hit, tree, ground: found, water: found && ground(point.x, point.z) < waterAt(point.x, point.z), none: !found && !tree && stop == null };
    },
    start: VALE ? (start ?? { x: 0, z: 25, yaw: Math.PI }) : { x: sx, z: sz, yaw: ARENA ? 0 : Math.atan2(WAY[1][0] - sx, WAY[1][1] - sz) },
    way: new THREE.CatmullRomCurve3((VALE ? ROADS[4] : WAY).map(([x, z]) => V(x, 0, z))).getPoints(160).map((p) => [p.x, p.z]),
    fov: 62, far: 6000, sun: SUN,
    /** Holes dug with `later`: so many of them (all, if none is said) are now told to whoever keeps the physics' ground, laid so coarsely (m). */
    dugLater: [],
    takePreparedTiles(box) {
      const prepared = preparedTiles.get(box);
      // The undo journal retains the box. The collision plan belongs only to the rebuild.
      preparedTiles.delete(box);
      return prepared;
    },
    /** (`slowly`: not all in the one frame, but a little of it in each of the frames that follow: ruin.js `onDigSoon`) */
    tellDug(n = Infinity, coarse = 2, slowly = false) { const tell = (slowly && world_.onDigSoon) || world_.onDig; if (!tell) { world_.dugLater.length = 0; return; } while (n-- > 0 && world_.dugLater.length) tell(world_.dugLater.shift(), coarse); },
    /**
     * Gather: how far the clouds have drawn back from the sun; how much of the sun is covered (0 to 1: the sky goes
     * dark, and so does the light on everything under it); how far it has all gone to gold; and how big the thing
     * before the sun is, as the eye sees it (its half-width, in radians).
     */
    eclipse(clear, cover = 0, gold = 0, wide = 0.023) {
      sky.material.uniforms.uEclipse.value.set(clear, cover, gold, wide);
      if (cover === world_.covered) return;
      world_.covered = cover;
      const L = world_.dayOf();
      U.uSunCol.value.copy(L.sun).lerp(L.dSun, cover); U.uSkyCol.value.copy(L.sky).lerp(L.dSky, cover);
      U.uHaze.value.copy(L.haze).lerp(L.dHaze, cover); U.uHazeSun.value.copy(L.hazeSun).lerp(L.dHazeSun, cover);
    },
    covered: 0,
    /**
     * The Sun That Walks's day: how far the heat has risen (0 to 1). At none it is the meadow as it is; half way it
     * is parched (the sun three times its size and gold, the sky bleached, the grass gone to straw, leaves yellowed);
     * at the whole of it the sun is a red giant over a third of the sky, the ground is pale ash with little left
     * standing on it, what grows is charred, and shadows are teal. The day that Gather darkens and Doom bloodies is
     * this one, as it is then.
     */
    heat(k) {
      k = Math.min(1, Math.max(0, k));
      if (k === world_.hot) return;
      world_.hot = k;
      const L = world_.dayOf(), su = sky.material.uniforms, G = [U.uG1, U.uG2, U.uG3, U.uG4];
      const H = (world_.heats ??= (() => {
        const c = (hex, m = 1) => new THREE.Color(hex).multiplyScalar(m);
        return {
          cool: { sun: L.sun.clone(), sky: L.sky.clone(), haze: L.haze.clone(), hazeSun: L.hazeSun.clone(), zen: su.uZenith.value.clone(), hor: su.uHorizon.value.clone(), g: G.map((u) => u.value.clone()), earth: U.uEarth.value.clone() },
          dry: { sun: c('#ffe2a6', 1.32), sky: c('#c9b47c', 0.6), haze: c('#f1e3b4'), hazeSun: c('#fff2c8'), zen: c('#d6c28a'), hor: c('#fff4d8'), g: [c('#c2a84e'), c('#d6bf62'), c('#e6d68c'), c('#a48f42')], earth: c('#dcb478') },
          burnt: { sun: c('#ffb092', 1.2), sky: c('#1d7480', 0.85), haze: c('#3b1712'), hazeSun: c('#b8401f'), zen: c('#170808'), hor: c('#6a1d12'), g: [c('#191513'), c('#1f1a17'), c('#2a2420'), c('#120f0e')], earth: c('#cfc6ba') },
        };
      })());
      const a = k < 0.5 ? H.cool : H.dry, b = k < 0.5 ? H.dry : H.burnt, t = k < 0.5 ? k * 2 : k * 2 - 1, late = Math.max(0, k * 2 - 1);
      const ease = (x, x0, x1) => { const v = Math.min(1, Math.max(0, (x - x0) / (x1 - x0))); return v * v * (3 - 2 * v); };
      L.sun.copy(a.sun).lerp(b.sun, t); L.sky.copy(a.sky).lerp(b.sky, t); L.haze.copy(a.haze).lerp(b.haze, t); L.hazeSun.copy(a.hazeSun).lerp(b.hazeSun, t);
      su.uZenith.value.copy(a.zen).lerp(b.zen, t); su.uHorizon.value.copy(a.hor).lerp(b.hor, t);
      G.forEach((u, i) => u.value.copy(a.g[i]).lerp(b.g[i], t)); U.uEarth.value.copy(a.earth).lerp(b.earth, t);
      U.uScorch.value.set(ease(late, 0.1, 0.9), ease(late, 0, 0.7), Math.min(1, k * 2), ease(late, 0.05, 0.85));
      world_.giantWide = 0.03 + 0.31 * Math.pow(k, 1.25);
      su.uGiant.value.set(0.03 + 0.31 * Math.pow(k, 1.25), ease(k, 0.45, 0.95), k, 0);
      // (the light as it is now, under whatever a spell has done to it)
      const d = world_.doomed, D = world_.blood, to = d > 0 && D ? D : { sun: L.dSun, sky: L.dSky, haze: L.dHaze, hazeSun: L.dHazeSun }, w = d > 0 && D ? d : world_.covered;
      U.uSunCol.value.copy(L.sun).lerp(to.sun, w); U.uSkyCol.value.copy(L.sky).lerp(to.sky, w);
      U.uHaze.value.copy(L.haze).lerp(to.haze, w); U.uHazeSun.value.copy(L.hazeSun).lerp(to.hazeSun, w);
    },
    hot: 0,
    dayOf() { return (world_.day ??= { sun: U.uSunCol.value.clone(), sky: U.uSkyCol.value.clone(), haze: U.uHaze.value.clone(), hazeSun: U.uHazeSun.value.clone(), dSun: new THREE.Color(0.14, 0.105, 0.07), dSky: new THREE.Color(0.085, 0.105, 0.2), dHaze: new THREE.Color(0.1, 0.12, 0.2), dHazeSun: new THREE.Color(0.5, 0.33, 0.19) }); },
    /**
     * The Sun That Walks's last (titan-fight.js): the day under a star at another age. `k`: how far the sky and the
     * light on everything have gone to its colour (`col`, r g b); `dir`: which way from the eye it is; `night`: how
     * far the day is gone altogether (it is a black hole: stars, drawn round it, `spin` how far round; `wide` its
     * half-width as the eye sees it, radians). With nothing, the day as it was.
     */
    star(k = 0, dir = null, col = null, night = 0, spin = 0, wide = 0.05) {
      const u = sky.material.uniforms;
      if (dir) u.uStarSky.value.set(dir.x, dir.y, dir.z, k); else u.uStarSky.value.w = k;
      if (col) u.uStarB.value.set(col[0], col[1], col[2], night); else u.uStarB.value.w = night;
      u.uStarC.value.set(spin, wide, 0, 0);
      const L = world_.dayOf();
      if (k <= 0 && night <= 0) {
        if (world_.starred) { world_.starred = false; U.uSunCol.value.copy(L.sun); U.uSkyCol.value.copy(L.sky); U.uHaze.value.copy(L.haze); U.uHazeSun.value.copy(L.hazeSun); }
        return;
      }
      world_.starred = true;
      const S = (world_.starry ??= { c: new THREE.Color(), t: new THREE.Color(), dark: new THREE.Color(0.03, 0.03, 0.06), darkSky: new THREE.Color(0.016, 0.018, 0.045) });
      const B = u.uStarB.value; S.c.setRGB(Math.min(1.3, B.x), Math.min(1.3, B.y), Math.min(1.3, B.z));
      U.uSunCol.value.copy(L.sun).lerp(S.t.copy(S.c).multiplyScalar(1.15), k * 0.85).lerp(S.dark, night * 0.93);
      U.uSkyCol.value.copy(L.sky).lerp(S.t.copy(S.c).multiplyScalar(0.3), k * 0.8).lerp(S.darkSky, night * 0.95);
      U.uHaze.value.copy(L.haze).lerp(S.t.copy(S.c).multiplyScalar(0.5), k * 0.7).lerp(S.darkSky, night * 0.95);
      U.uHazeSun.value.copy(L.hazeSun).lerp(S.t.copy(S.c).multiplyScalar(0.8), k * 0.7).lerp(S.dark, night * 0.9);
    },
    /**
     * Doom: how far the day has gone to blood (0 to 1: the sky, and the light on everything under it); which way
     * from the eye the place in the sky is that it is wound in about (`dir`), how big that is as the eye sees it
     * (`wide`, its half-width in radians), how far round the sky has been wound (`spin`), and how bright the last
     * light at its edge is (`rim`).
     */
    doom(k, dir = null, wide = 0.1, spin = 0, rim = 1, lit = k) {
      const u = sky.material.uniforms;
      if (dir) u.uDoomSky.value.set(dir.x, dir.y, dir.z, k); else u.uDoomSky.value.w = k;
      u.uDoomB.value.set(wide, spin, 0, rim);
      // (`k`: how far over the sky it has spread; `lit`: how far the light on everything has gone with it; `rim`: how strongly the strokes of wind are in the sky)
      if (lit === world_.doomed) return;
      world_.doomed = lit; k = lit;
      const L = world_.dayOf(), D = (world_.blood ??= { sun: new THREE.Color(0.8, 0.075, 0.17), sky: new THREE.Color(0.2, 0.026, 0.075), haze: new THREE.Color(0.11, 0.006, 0.03), hazeSun: new THREE.Color(0.4, 0.03, 0.08) });
      U.uSunCol.value.copy(L.sun).lerp(D.sun, k); U.uSkyCol.value.copy(L.sky).lerp(D.sky, k);
      U.uHaze.value.copy(L.haze).lerp(D.haze, k); U.uHazeSun.value.copy(L.hazeSun).lerp(D.hazeSun, k);
    },
    doomed: 0,
    /** Gather's landing: the clouds are gone within so wide a circle of the sky (radians) about a way, so wholly (0 to 1). */
    purpleWeather(dir,amount,swell,hit,clock) {
      const u=sky.material.uniforms;
      u.uPurpleSky.value.set(dir.x,dir.y,dir.z,amount);
      u.uPurpleFront.value.set(swell,hit,clock);
    },
    blow(dir, wide, k) { const u = sky.material.uniforms; u.uBlow.value.set(dir.x, dir.y, dir.z, wide); u.uBlowK.value = k; },
    /**
     * Gather's landing: the turf is stripped from the ground where a wall of air has just passed, between r0 and r1
     * metres of a place: all of it near, in streaks further out, none past `far`. Put back with the rest (`unbare`).
     */
    scour(x, z, r0, r1, far) {
      const at = (v, o) => Math.floor(((v - o) / MAP.size) * DN), kept = { k: [], was: [] }, sd = x * 0.37 + z * 0.73;
      for (let j = Math.max(0, at(z - r1, MAP.z0)); j <= Math.min(DN - 1, at(z + r1, MAP.z0)); j++) {
       // (of each row, the two stretches the ring crosses, left of its middle and right of it; one stretch where the row misses its hollow)
       const pz = MAP.z0 + ((j + 0.5) / DN) * MAP.size, dz = pz - z, o2 = r1 * r1 - dz * dz;
       if (o2 <= 0) continue;
       const outer = Math.sqrt(o2), inner = r0 > Math.abs(dz) ? Math.sqrt(r0 * r0 - dz * dz) : 0;
       let next = Math.max(0, at(x - outer, MAP.x0) - 1);
       for (let side = 0; side < 2; side++) {
        const i0 = Math.max(next, side ? at(x + inner, MAP.x0) - 1 : 0), i1 = Math.min(DN - 1, (side ? at(x + outer, MAP.x0) : inner > 0 ? at(x - inner, MAP.x0) : at(x + outer, MAP.x0)) + 1);
        next = Math.max(next, i1 + 1);
        for (let i = i0; i <= i1; i++) {
        const px = MAP.x0 + ((i + 0.5) / DN) * MAP.size, dx = px - x, d = Math.hypot(dx, dz);
        if (d < r0 || d >= r1 || d >= far) continue;
        // (how much goes: everything out to six tenths of the way; past that, less and less, and in streaks that lie along the way the air went)
        const ax = dx / (d || 1), az = dz / (d || 1), streak = Math.min(1, Math.max(0, 0.5 + 0.42 * noise(ax * 7 + sd, az * 7 - sd) + 0.28 * noise(px * 0.17 + 3, pz * 0.17))), t = Math.max(0, (d / far - 0.6) / 0.4);
        const f = sstep(t - 0.16, t + 0.1, streak) * (1 - t * t * t);
        if (f < 0.03) continue;
        const k = (j * DN + i) * 4;
        kept.k.push(k); kept.was.push(kindMap[k], kindMap[k + 2], kindMap[k + 3]);
        kindMap[k] = Math.max(kindMap[k], 215 * f); kindMap[k + 2] *= 1 - f; kindMap[k + 3] *= 1 - f;
        }
        if (inner <= 0) break;
       }
      }
      if (!kept.k.length) return 0;
      (kindMap.bares ??= []).push(kept);
      if (upload) kept.box = [x-r1, z-r1, x+r1, z+r1];
      dirty(U.tKind.value, kept.box);
      return kept.k.length;
    },
    counts: { dabs: dabs.count, pieces: solids.count },
    /** The water within so far of a place is boiled away, all of it. */
    boil(x, z, radius) {
      const cell = MAP.size / BOIL, i0 = Math.max(0, Math.floor((x - radius - MAP.x0) / cell)), i1 = Math.min(BOIL - 1, Math.ceil((x + radius - MAP.x0) / cell)), j0 = Math.max(0, Math.floor((z - radius - MAP.z0) / cell)), j1 = Math.min(BOIL - 1, Math.ceil((z + radius - MAP.z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(MAP.x0 + (i + 0.5) * cell - x, MAP.z0 + (j + 0.5) * cell - z) / radius;
        if (d < 1) { const k = j * BOIL + i; boilMap[k] = Math.max(boilMap[k], Math.round(255 * Math.min(1, (1 - d) * 5))); }
      }
      boilTex.needsUpdate = true;
    },
    /** How far the water at a place has been boiled away, 0 to 1. */
    boiled(x, z) { const i = Math.floor((x - MAP.x0) / (MAP.size / BOIL)), j = Math.floor((z - MAP.z0) / (MAP.size / BOIL)); return i < 0 || j < 0 || i >= BOIL || j >= BOIL ? 0 : boilMap[j * BOIL + i] / 255; },
    /** The water is back: everywhere, or (given a place) within so far of it, as when a hollow is dug there and fills. */
    unboil(x, z, radius) {
      if (x === undefined) { boilMap.fill(0); boilTex.needsUpdate = true; return; }
      const cell = MAP.size / BOIL, i0 = Math.max(0, Math.floor((x - radius - MAP.x0) / cell)), i1 = Math.min(BOIL - 1, Math.ceil((x + radius - MAP.x0) / cell)), j0 = Math.max(0, Math.floor((z - radius - MAP.z0) / cell)), j1 = Math.min(BOIL - 1, Math.ceil((z + radius - MAP.z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(MAP.x0 + (i + 0.5) * cell - x, MAP.z0 + (j + 0.5) * cell - z) < radius) boilMap[j * BOIL + i] = 0;
      boilTex.needsUpdate = true;
    },
    /** Writes to what has been done to the ground: channel 0 burnt, 1 frozen, 2 wet, 3 overgrown; amount -1 to 1. */
    mark(x, z, radius, channel, amount) {
      const cell = MAP.size / STATE, i0 = Math.max(0, Math.floor((x - radius - MAP.x0) / cell)), i1 = Math.min(STATE - 1, Math.ceil((x + radius - MAP.x0) / cell)), j0 = Math.max(0, Math.floor((z - radius - MAP.z0) / cell)), j1 = Math.min(STATE - 1, Math.ceil((z + radius - MAP.z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const d = Math.hypot(MAP.x0 + (i + 0.5) * cell - x, MAP.z0 + (j + 0.5) * cell - z) / radius;
        if (d < 1) {
          const c = j * STATE + i, k = c * 4 + channel;
          state[k] = Math.min(255, Math.max(0, state[k] + amount * 255 * (1 - d * d)));
          world_.state.changed?.(c);
        }
      }
      if (upload) dirty(stateTex, [x-radius, z-radius, x+radius, z+radius]);
      else stateTex.needsUpdate = true;
    },
    /** How much sun reaches a place, 0 to 1: less under a tree. */
    sunAt(p) {
      const nearby = world_.nearTreesOnSegment?.(p.x, p.z, p.x + SUN.x * 34, p.z + SUN.z * 34, 1.2);
      let open = 1;
      for (let i = 0; i < (nearby?.length ?? 1); i++) {
        if (nearby && (nearby[i].gone || nearby[i].burnt > 0.9)) continue;
        const clumps = nearby ? nearby[i].clumps : crowns;
        for (const [x, y, z, r] of clumps) {
          const dx = x - p.x, dy = y - p.y, dz = z - p.z, s = dx * SUN.x + dy * SUN.y + dz * SUN.z;
          if (s < 0) continue;
          const d = Math.hypot(dx - SUN.x * s, dy - SUN.y * s, dz - SUN.z * s) / r;
          if (d <= 0.55) return 0;
          if (d < 1.1) open = Math.min(open, sstep(0.55, 1.1, d));
        }
      }
      return open;
    },
    prepareView(camera) {
      sky.position.copy(camera.position);
      batchedWoods?.update();
      if (valeLand) {
        orchardSky(camera.position);
        prepareTerrain();
        followShadow(camera.position);
      }
      if (valeLand || tiledLand) {
        camera.updateMatrixWorld();
        turfMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        // While Rift moves the meadow, rest-pose tiles and grass can swing into view.
        const folded = U.uFold.value.w > 0 || (performanceMeadow && U.uRiftPhase.value.z > 0);
        const heightVersion = U.tHeight.value.userData.terrainRevision ?? U.tHeight.value.version;
        if (folded || wasFolded || lawnVersion !== heightVersion || !turfMatrix.equals(lastView)) {
          turfFrustum.setFromProjectionMatrix(turfMatrix);
          valeLand?.update(camera.position, turfFrustum, folded ? U.uAxis.value : null);
          tiledLand?.update(folded ? null : turfFrustum, camera.position);
          wasFolded = folded;
          for (const l of lawns) l.userData.cull(camera.position, tiledLand && folded ? null : turfFrustum, tiledLand?.height ?? ground, detail?.canGrow);
          lastView.copy(turfMatrix);
          lawnVersion = heightVersion;
        }
      }
    },
    update(dt, feet, camera, speed = 0) {
      woods?.update?.(dt);
      world_.prepareView(camera);
      // the grass parts round whoever walks in it
      U.uPush.value[0].set(feet.x, feet.z, 1.1, 0.5 + 0.25 * Math.min(1, speed / 4));
    },
  });
  // (asked afresh each time: a number copied once would never change)
  Object.defineProperty(world_, 'bared', { get: () => kindMap.bares?.length ?? 0 });
  currentTerrain = terrain;
  return world_;
}
