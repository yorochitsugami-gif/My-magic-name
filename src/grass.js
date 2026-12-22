// Grass, and the flowers in it.
//
// A blade is a thin strip of a few pieces, wide at its foot and coming to a point. There are some hundreds of
// thousands of them, and they are not planted anywhere: each has a place in a square tile, and the tile is laid
// again and again round the eye, so that wherever one stands the grass is thick underfoot and thins with distance
// into the painted ground, which is the colour the grass was. What a blade is (how tall, what green, whether it is
// burnt stubble or white with frost, which way it is leaning) it works out for itself, each frame, from where it
// has ended up: from the maps of the ground, the wind, and whoever is walking through it.
//
// Flowers are the same idea: a stem and a head that faces the eye, standing where the ground says flowers grow.
import * as THREE from 'three';
import { MAP, shadowed } from './air.js';
import { rng } from './noise.js';
import { VALE } from './vale/layout.js';
import { performanceDetail, performanceMeadow } from './vale/environment-quality.js';

// The original lawn submits an entire square of blades, even behind the
// camera. Bellwater and the Performance meadow batch blades by patch.
// Submit only batches on visible patches, at the same density per m².
const BATCH = 32;
const PATCHES = VALE || performanceMeadow;
const lawnOptions = PATCHES && new URLSearchParams(globalThis.location?.search ?? '');
// Performance renders at reduced resolutions. Keep the seed grids and
// full density underfoot, then hand over to the matching ground colours
// before the distant blades become subpixel. Other presets use the full lawn.
const COMPACT = PATCHES && performanceDetail && lawnOptions.get('grassMobile') !== '0';
const SKIP_EMPTY = PATCHES && lawnOptions.get('grassskip') !== '0';
const EARLY = SKIP_EMPTY && lawnOptions.get('grassearly') !== '0';
// &grasstemplate=0 restores one instance per seed. The older &grassskip=0
// control also restores that layout. &grassearly=0 is independent of it.
const TEMPLATE = SKIP_EMPTY && lawnOptions.get('grasstemplate') !== '0';
const CACHE_BOUNDS = PATCHES && lawnOptions.get('grasscache') !== '0';
// Independent comparison switches. All variants use the same materials
// across quality changes, including automatic quality selection.
const FAST = PATCHES && lawnOptions.get('groundfast') !== '0';
const LIVE = FAST && lawnOptions.get('grasslive') !== '0';
const CLIP = FAST && lawnOptions.get('grassclip') !== '0';
const SHORT = FAST && lawnOptions.get('grassgrade') !== '0';
const RANGES = FAST && lawnOptions.get('grassrange') !== '0';
const SEED_SOURCE = TEMPLATE ? 'attribute vec4 lawnSeed;' : `uniform vec4 uLawnSeed[${BATCH}];`;
const SEED_READ = TEMPLATE ? 'lawnSeed' : `uLawnSeed[gl_InstanceID % ${BATCH}]`;
const SEED = PATCHES ? `attribute vec4 lawnPatch; ${SEED_SOURCE} uniform sampler2D tValeWear; uniform sampler2D tValeFringe;
  ${LIVE || CLIP ? 'uniform vec4 uLawn;' : ''}` : 'attribute vec4 seed;';

// The outermost half-metre of the Bellwater fuel map has no slope
// neighbour. Only the rendered grass uses the last full column instead.
// The playable square is the MAP square, centred on (0, MAP.z0 + half).
const DN_SOIL = MAP.size * 2, HALF_MAP = MAP.size / 2, CENTRE_Z = MAP.z0 + HALF_MAP;
const SOIL_UV = VALE ? `vec2(clamp(gUv.x, 1.5 / ${DN_SOIL}.0, 1.0 - 1.5 / ${DN_SOIL}.0), gUv.y)` : 'gUv';
const OUTER_FADE = 'float gKeep = 1.0 - smoothstep(uFade.x, uFade.y, gDist + (seed.z - 0.5) * uFade.z);';
const INNER_FADE = 'smoothstep(uFade.w - 2.0, uFade.w + 2.0, gDist + (seed.w - 0.5) * 3.0)';
const EMPTY = '{ gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }';
// A patch can straddle the view by several metres. Reject only whole plants
// whose bounding spheres miss a side plane of this actual perspective view.
// Root to tip including full lean <= .38*1.55*1.35*1.5, plus at most .15
// width. Growth may multiply height by 2.1. Leave the fringe and moving
// terrain to the ordinary projection after their final displacements.
const CLIP_ROOT = CLIP ? /* glsl */ `
  if (uLawn.z == 0.0 && abs(gW.x - 0.25) <= ${HALF_MAP}.0) {
    vec3 gEye = mat3(viewMatrix) * (vec3(gW.x, gY + 0.32, gW.y) - cameraPosition);
    vec2 gScale = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    vec2 gPad = sqrt(gScale * gScale + 1.0) * (uLawn.y > 0.0 ? ${performanceMeadow ? '3.3 : 1.65' : '2.95 : 1.48'});
    if (any(greaterThan(abs(gEye.xy) * gScale + gEye.z, gPad))) ${EMPTY}
  }` : '';
// Either zero factor guarantees a degenerate blade, stem or flower head.
// Test before any texture reads, but leave the multiplication order intact
// for surviving seeds, including on the fringe and under active spells.
const RADIAL = EARLY ? `
  ${OUTER_FADE}
  float gInner = ${INNER_FADE};
  if (gKeep == 0.0 || gInner == 0.0) ${EMPTY}` : '';
const PLACE = /* glsl */ `
  ${PATCHES ? `
  vec2 patchSeed = abs(lawnPatch.zw);
  vec4 seed = fract(${SEED_READ} + vec4(patchSeed, patchSeed.yx * vec2(1.71, 1.23)));
  vec2 gW = lawnPatch.xy + seed.xy * uTile.y;
  ` : `
  vec2 gCell = seed.xy * uTile.x;
  vec2 gW = gCell + floor((cameraPosition.xz - gCell) / uTile.x + 0.5) * uTile.x;
  `}
  float gDist = distance(gW, cameraPosition.xz);${RADIAL}
  vec2 gUv = mapUv(gW);
  vec4 gSurface = texture2D(tHeight, gUv);
  float gY = gSurface.r;${CLIP_ROOT}
  vec4 gKind = texture2D(tKind, ${SOIL_UV}), gState = ${LIVE ? 'uLawn.y == 0.0 ? vec4(0.0) : ' : ''}stateAt(gW);
  // (what grows on a piece of land that was cut off and has gone on its way goes with it: world.cap)
  float gRide = ${LIVE ? 'uLawn.x == 0.0 ? 0.0 : ' : ''}texelFetch(tHeight, ivec2(clamp(gUv, 0.0, 0.9999) * vec2(textureSize(tHeight, 0))), 0).a;
  mat4 gRideM = mat4(1.0);
  if (gRide > 0.5) { vec4 gWas = ${LIVE ? 'gSurface' : 'texture2D(tHeight, gUv)'}; gY = gWas.r - gWas.g; gRideM = uRide[int(gRide + 0.5) - 1]; }
  // (it thins out toward the edge of its tile, each blade at its own distance, so there is no line where grass stops)
  ${EARLY ? '' : OUTER_FADE}
  ${VALE ? `
  // The north and south approaches already have 32 metres of extra
  // land. Thin the last few tufts before the height map ends.
  if (abs(gW.y - ${CENTRE_Z}.0) > ${HALF_MAP - 8}.0) gKeep *= 1.0 - smoothstep(${HALF_MAP - 6}.0, ${HALF_MAP}.0, abs(gW.y - ${CENTRE_Z}.0) + seed.w * 2.0);
  float gEdge = abs(gW.x - 0.25) - ${HALF_MAP}.0;
  if (gEdge > 4.0) gKeep = 0.0;
  else if (gEdge > 0.0) {
    float gU = (gEdge * 2.0 + (gW.x > 0.0 ? 9.5 : 0.5)) / 18.0;
    gY = texture2D(tValeFringe, vec2(gU, gUv.y)).r + gSurface.g * (1.0 - gEdge * 0.25);
    // Sink the roots slightly where the strip meets a triangle edge.
    gY -= 0.028 * smoothstep(0.0, 0.5, gEdge);
    gKeep *= smoothstep(-0.03, 0.42, gY) * (1.0 - gSurface.b);
    gKeep *= 1.0 - smoothstep(0.88, 3.78, gEdge + (seed.w - 0.5) * 0.85);
  }
  // Negative contact ink below -.64 is reserved for settled rubble.
  // Positive ride IDs take precedence. The same seed drives blades,
  // stems and petals, all with the height sample already in hand.
  gKeep *= clamp((0.71 + gSurface.a) * 16.0, 0.0, 1.0);
  if (lawnPatch.z < 0.0) {
    float gStep = texture2D(tValeWear, gUv).g;
    gKeep *= 1.0 - smoothstep(0.056, 0.713 + (seed.z - 0.5) * 0.19, gStep);
  }` : ''}
  gKeep *= ${EARLY ? 'gInner' : INNER_FADE};
  // (under the Shrine's water it is gone)
  if (uFlood.w > 0.0) gKeep *= 1.0 - uFlood.w * (1.0 - smoothstep(uFlood.z - 0.8, uFlood.z, distance(gW, uFlood.xy)));
`;
const LEAN = /* glsl */ `
  float gAng = seed.z * 18.85;
  vec2 gFace = vec2(cos(gAng), sin(gAng)), gOwn = vec2(-gFace.y, gFace.x);
  // the wind comes over the meadow in gusts
  float gGust = aNoise(gW * 0.055 - uWind.xy * uNow * 0.85); gGust *= gGust;
  float gFlutter = sin(uNow * (2.3 + seed.w * 1.7) + seed.z * 40.0 + gW.x * 0.7);
  vec2 gLean = gFace * (0.16 + 0.26 * seed.w) + uWind.xy * uWind.z * (0.22 + 0.95 * gGust) + gOwn * gFlutter * 0.06 * uWind.z;
  // and it bends away from whoever is in it
  for (int i = 0; i < 4; i++) ${EARLY ? 'if (uPush[i].w != 0.0) ' : ''}{ vec2 dv = gW - uPush[i].xy; float dl = length(dv); gLean += (dv / max(dl, 0.05)) * (1.0 - smoothstep(0.0, uPush[i].z, dl)) * uPush[i].w; }
  // a gust lays it flat along the way it blows; frost holds it stiff
  // (and for a way behind its head the grass is still held down, springing back)
  ${EARLY ? 'float gBlow = 0.0; if (uGust.w != 0.0) {' : ''}vec2 gGd = gW - uGust.xy; float gBack = clamp(-dot(gGd, uGustDir), 0.0, uGustTail);
  gGd += uGustDir * gBack;
  ${EARLY ? '' : 'float '}gBlow = uGust.w * (1.0 - smoothstep(uGust.z * 0.25, uGust.z, length(gGd))) * (1.0 - 0.8 * gBack / max(uGustTail, 0.01)) * (0.82 + 0.18 * sin(gBack * 1.4 - uNow * 22.0 + seed.z * 3.0));
  gLean += uGustDir * gBlow;${EARLY ? ' }' : ''}
  // a blast goes out through it as a ring: flat where the ring is, and springing back behind it
  if (uShock.w > 0.0) { vec2 sv = gW - uShock.xy; float sl = length(sv); gLean += (sv / max(sl, 0.05)) * uShock.w * (sl < uShock.z ? smoothstep(uShock.z - 18.0, uShock.z, sl) : exp(-pow((sl - uShock.z) / 2.5, 2.0))); }
  // a whirlwind lays it round itself, and a little inward
  if (uTwist.w > 0.0) { vec2 tv = gW - uTwist.xy; float tl = length(tv); gLean += (vec2(-tv.y, tv.x) * 0.85 - tv * 0.45) / max(tl, 0.05) * uTwist.w * (1.0 - smoothstep(uTwist.z * 0.15, uTwist.z, tl)); }
  gLean *= 1.0 - 0.7 * gState.g;
  float gLL = length(gLean); if (gLL > 1.5) { gLean *= 1.5 / gLL; gLL = 1.5; }
`;

// Width already goes to zero below this exact height for blades, stems and
// heads. Only after all growth, paving and spell modifiers are applied can
// we skip the rest of the vertex work for an entire degenerate instance.
const SETUP = PLACE + (SKIP_EMPTY ? '' : LEAN);
const afterHeight = (height) => SKIP_EMPTY ? `
  if (${height} < 0.001) ${EMPTY}
${LEAN}` : '';

function seeds(count, seed) {
  const R = rng(seed), a = new Float32Array(count * 4);
  for (let i = 0; i < count * 4; i++) a[i] = R();
  return a;
}

// Expand one strip or flower quad once at load. The index stream visits
// seeds in the original order. Only lawnPatch advances with each instance.
function lawnTemplate(g, points) {
  const { array, count } = g.attributes.position, indices = g.index.array;
  const position = new Float32Array(array.length * BATCH);
  const seed = new Float32Array(count * BATCH * 4);
  const Index = count * BATCH < 65536 ? Uint16Array : Uint32Array;
  const index = new Index(indices.length * BATCH);
  for (let i = 0; i < BATCH; i++) {
    const first = i * count;
    position.set(array, first * 3);
    for (let j = 0; j < indices.length; j++) index[i * indices.length + j] = first + indices[j];
    const offset = 4 * i;
    for (let j = first * 4; j < (first + count) * 4; j += 4) {
      seed[j] = points[offset];
      seed[j + 1] = points[offset + 1];
      seed[j + 2] = points[offset + 2];
      seed[j + 3] = points[offset + 3];
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('lawnSeed', new THREE.BufferAttribute(seed, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
}

function scatter(geometries, own, count, seed, air, riding) {
  if (!PATCHES) {
    const points = seeds(count, seed);
    for (const g of geometries) {
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(points, 4));
      g.instanceCount = count;
    }
    return { less(share) { for (const g of geometries) g.instanceCount = Math.max(1, Math.round(count * share)); } };
  }
  const divisions = 18, size = own.uTile.value.x / divisions, fade = own.uFade.value;
  const maxRadius = fade.y + 0.5 * fade.z, inner = Math.max(0, fade.w - 3.5);
  const slots = Math.ceil(maxRadius * 2 / size) + 2, density = count / (divisions * divisions * BATCH);
  const groups = new Float32Array(slots * slots * Math.ceil(density) * 4);
  // A patch starts with its signed batch count, followed by zeroes.
  // No seed in a patch can change without a different origin, count or
  // doorstep flag. Keep the previous packed stream between camera updates.
  const starts = RANGES ? new Int8Array(groups.length / 4) : null;
  const points = seeds(BATCH, seed), divisor = TEMPLATE ? 1 : BATCH;
  const attr = new THREE.InstancedBufferAttribute(groups, 4, false, divisor);
  attr.setUsage(THREE.DynamicDrawUsage);
  if (LIVE || CLIP) {
    // Spells can change the soil or launch a block after the camera
    // update. Resolve these flags when Three refreshes the draw uniforms.
    const mode = new THREE.Vector4(), u = air.uniforms;
    own.uLawn = { get value() {
      const ride = riding ? riding() : true;
      const motion = ride || u.uFold.value.w > 0 || u.uRiftPhase.value.z > 0;
      const seal = u.uSeal.value.w > 0 || u.uWell.value.w > 0 || u.uRing.value.some(r => r.w > 0);
      // The state map starts blank, version one. Once touched, always
      // sample it, including throughout rewinds and replay.
      const state = u.tState.value;
      return mode.set(+ride, +((state.userData.terrainRevision ?? state.version) !== 1), +motion, +seal);
    }};
  }
  for (const g of geometries) {
    g.userData.lawnTris = g.index.count / 3;
    if (TEMPLATE) lawnTemplate(g, points);
    g.setAttribute('lawnPatch', attr);
    g.instanceCount = g.userData.lawnCount = 0;
  }
  own.uTile.value.y = size;
  if (!TEMPLATE) own.uLawnSeed = { value: points };
  const box = new THREE.Box3();
  // A rolling window of terrain heights only. Retain full precision for
  // the frustum test. Occupancy, density and plant state remain live.
  const width = 2 ** Math.ceil(Math.log2(slots)), mask = width - 1;
  const heights = CACHE_BOUNDS ? new Float64Array(width * width * 4) : null;
  let lastTexture, lastVersion, lastGround;
  let perPatch = Math.round(density);
  return {
    less(share) { perPatch = Math.min(Math.ceil(density), Math.max(1, Math.round(density * share))); },
    update(p, frustum, ground, canGrow) {
      // Classic blades are taller, and a flying Cleave clod can carry
      // grass beyond its original patch. Let the shader position it.
      const ride = performanceMeadow && riding?.();
      const margin = performanceMeadow ? 1.8 : 1.5;
      const texture = air?.uniforms?.tHeight?.value;
      const doorPatch = air?.uniforms?.tValeWear?.value?.userData?.doorPatch;
      const version = texture?.userData?.terrainRevision ?? texture?.version;
      const cache = heights && Number.isFinite(version) ? heights : null;
      // Digs and resets both mark tHeight dirty, even for partial uploads.
      if (cache && (texture !== lastTexture || version !== lastVersion || ground !== lastGround)) {
        cache.fill(NaN);
        lastTexture = texture;
        lastVersion = version;
        lastGround = ground;
      } else if (!cache) lastTexture = null;
      let n = 0, first = groups.length, last = 0;
      const i0 = Math.floor((p.x - maxRadius) / size), i1 = Math.floor((p.x + maxRadius) / size);
      const j0 = Math.floor((p.z - maxRadius) / size), j1 = Math.floor((p.z + maxRadius) / size);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * size, z = j * size, cx = x + size * 0.5, cz = z + size * 0.5;
        const dx = Math.abs(p.x - cx), dz = Math.abs(p.z - cz);
        const a = Math.max(0, dx - size * 0.5), b = Math.max(0, dz - size * 0.5);
        if (a * a + b * b > maxRadius * maxRadius || (dx + size * 0.5) ** 2 + (dz + size * 0.5) ** 2 < inner * inner) continue;
        if (canGrow && !canGrow(x, z, size)) continue;
        const at = 4 * ((i & mask) + (j & mask) * width);
        let lo, hi;
        if (cache && cache[at] === i && cache[at + 1] === j) {
          lo = cache[at + 2]; hi = cache[at + 3];
        } else {
          const y0 = ground(x, z), y1 = ground(x + size, z), y2 = ground(x, z + size);
          const y3 = ground(x + size, z + size), y4 = ground(cx, cz);
          lo = Math.min(y0, y1, y2, y3, y4) - 5;
          hi = Math.max(y0, y1, y2, y3, y4) + 4;
          if (cache) {
            cache[at] = i; cache[at + 1] = j;
            cache[at + 2] = lo; cache[at + 3] = hi;
          }
        }
        box.min.set(x - margin, lo, z - margin);
        box.max.set(x + size + margin, hi, z + size + margin);
        if (frustum && !frustum.intersectsBox(box) && !(ride && riding(x, z, size))) continue;
        // The patch address fixes every seed, independent of which other
        // patches are visible or the number of batches on a quality tier.
        let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seed;
        // Seeds are nonnegative. Carry a nearby doorstep flag in the
        // sign bit so distant grass and flowers avoid another map read.
        const sign = doorPatch?.(cx, cz, size) ? -1 : 1;
        // Skip whole batches as the decorative fringe fades. Preserve
        // every blade in any patch that reaches into the playable map.
        const visibleBatches = x >= HALF_MAP || x + size <= -HALF_MAP
          ? Math.max(1, Math.round(perPatch * (1 - (Math.abs(cx) - HALF_MAP) * 0.245)))
          : perPatch;
        if (starts) {
          const slot = n >> 2, mark = sign * visibleBatches;
          if (starts[slot] === mark && groups[n] === Math.fround(x) && groups[n+1] === Math.fround(z)) {
            n += visibleBatches * 4;
            continue;
          }
          starts.fill(0, slot + 1, slot + visibleBatches);
          starts[slot] = mark;
          first = Math.min(first, n);
          last = n + visibleBatches * 4;
        }
        for (let k = 0; k < visibleBatches; k++) {
          groups[n++] = x;
          groups[n++] = z;
          h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
          groups[n++] = sign * h / 4294967296;
          h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
          groups[n++] = h / 4294967296;
        }
      }
      if (!starts) {
        attr.clearUpdateRanges();
        first = 0;
        last = n;
      }
      if (first < last) {
        // A second camera update can precede submission. Preserve every
        // outstanding write while keeping a single contiguous range.
        const pending = attr.updateRanges[0];
        if (pending) {
          last = Math.max(last, pending.start + pending.count);
          pending.start = Math.min(first, pending.start);
          pending.count = last - pending.start;
        } else attr.addUpdateRange(first, last - first);
        attr.needsUpdate = true;
      }
      // The logical count stays comparable across layouts. Keep the draw
      // count within Three's fixed patch capacity on every quality change.
      for (const g of geometries) {
        g.instanceCount = n * divisor / 4;
        g.userData.lawnCount = n * BATCH / 4;
      }
    },
  };
}

function blade(segs) {
  const pos = [], index = [];
  for (let j = 0; j < segs; j++) pos.push(-1, j / segs, 0, 1, j / segs, 0);
  pos.push(0, 1, 0);
  for (let j = 0; j < segs - 1; j++) { const a = j * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  { const a = (segs - 1) * 2; index.push(a, a + 1, a + 2); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** One layer of grass. tile: the side of the square it is laid in. fade: [from, to, raggedness, inner edge]. size: [half width, height, how much wider with distance]. */
export function createGrass(air, { count, tile, segs, fade, size, seed, riding }) {
  if (COMPACT) {
    // Keep the middle joint for wind, walking and shock waves up close.
    // Farther away a straight taper reaches the same swaying tip. Widen
    // its base to compensate for the taper and one fewer batch per patch.
    if (segs === 4) {
      segs = 2;
      fade = [9, 13, 5, -100];
    } else {
      segs = 1;
      count *= 5 / 6;
      fade = [25, 37, 10, 8];
      size = [size[0] * 1.27, size[1], size[2]];
    }
  }
  const g = blade(segs), simple = SHORT && segs === 4 ? blade(3) : null;
  const own = { uTile: { value: new THREE.Vector2(tile, 0) }, uFade: { value: new THREE.Vector4(...fade) }, uSize: { value: new THREE.Vector3(...size) } };
  const field = scatter(simple ? [g, simple] : [g], own, count, seed, air, riding);
  // Share the terrain colour cache with its grass. The blade-specific
  // variation, wind, fire, cold and lighting still run at full precision.
  const cached = COMPACT && air.uniforms?.tPigment;
  const m = shadowed(air, {
    side: THREE.DoubleSide, key: 'grass',
    vertexPars: SEED + (cached ? 'uniform sampler2D tPigment; uniform bool uPigmentReady;' : '') + (VALE ? 'uniform sampler2D tValePaving;' : '') + ' uniform vec2 uTile; uniform vec4 uFade; uniform vec3 uSize; varying float vT; varying vec3 vTip; varying vec3 vRoot; varying vec3 vWorld; varying float vGust; varying vec3 vGlow; varying vec3 vSeal;',
    vertex: SETUP + /* glsl */ `
  ${VALE ? `
  vec2 gVerge = gKind.r > 0.0 ? texture2D(tValePaving, gUv).rg : vec2(0.0);
  float gTrack = gVerge.g * (1.0 - gSurface.b);
  gKind.a += (1.0 - smoothstep(0.0, 0.26, gVerge.r)) * gKind.r * min(gKind.a * 2.1, 0.39) * (0.6 + seed.z * 0.57);
  gKind.a = max(gKind.a, gTrack * 0.65);
  ` : ''}
  float gGrow = smoothstep(${VALE ? '0.05 + seed.z * 0.1, 0.94' : '0.35, 0.6'}, gKind.a) * (1.0 - 0.82 * gState.r) * (1.0 + 1.1 * gState.a);
  float gH = uSize.y * (0.5 + 0.8 * seed.w * seed.w + 0.25 * seed.z) * gGrow * gKeep * (0.75 + 0.6 * aNoise(gW * 0.06 + 9.0));
  // (burnt out: four blades in five are gone, in drifts, and what is left is short)
  ${EARLY ? 'if (uScorch.w != 0.0) ' : ''}gH *= 1.0 - uScorch.w * mix(0.45, 1.0, step(fract(seed.z * 7.31 + seed.w * 3.7), 0.55 + 0.4 * aNoise(gW * 0.21 + 4.0)));${afterHeight('gH')}
  float gWd = uSize.x * (0.7 + 0.6 * seed.z) * (1.0 + gDist * uSize.z) * step(0.001, gH);
  float gT = position.y;
  // (its width is turned mostly square to the eye: a blade is never seen edge-on)
  vec2 gToEye = normalize(cameraPosition.xz - gW + 1e-4), gSq = vec2(-gToEye.y, gToEye.x);
  vec2 gAcross = normalize(mix(gOwn * sign(dot(gOwn, gSq) + 1e-4), gSq, 0.6));
  vec3 transformed = vec3(gW.x, gY - 0.03, gW.y);
  transformed.xz += gLean * gT * gT * gH + gAcross * position.x * gWd * pow(1.0 - gT, 0.7);
  transformed.y += gH * gT * (1.0 - 0.3 * gLL * gLL * gT);
  ${LIVE ? 'if (gRide > 0.5) ' : ''}transformed = (gRideM * vec4(transformed, 1.0)).xyz;
  vec3 gRoot, gTip;
  ${cached ? `
  if (uPigmentReady${VALE ? ' && gEdge <= 0.' : ''}) {
    gTip = texture2D(tPigment, gUv).rgb;
    gRoot = gTip * vec3(0.2, 0.42, 0.5);
  } else` : ''} meadow(gW, gRoot, gTip);
  ${VALE ? 'float gContact = max(0.0, -gSurface.a); gRoot *= 1.0 - gContact; gTip *= 1.0 - 0.66 * gContact;' : ''}
  gTip *= 0.8 + 0.4 * seed.w;
  ${VALE ? `
  // A few warm sunlit edges across a gust. Avoid a single uniform green
  // between the dark, broad roots and the translucent tips.
  gTip = mix(gTip, uG3, 0.14 * seed.w * seed.w);
  gRoot *= vec3(1.32, 1.04, 1.2);
  ` : ''}
  gTip = mix(gTip, uG3 * 1.05, step(0.94, seed.z) * 0.7);
  // (alight, it is black at once, with fire at its tip)
  float gChar = max(gState.r, min(1.0, gState.b * 1.7));
  gTip = mix(gTip, uAsh, gChar); gRoot = mix(gRoot, uAsh * 0.6, gChar);
  // (rimed: white at the tip and blue below, so that light and mist still show against it)
  gTip = mix(gTip, uFrost * 0.94, gState.g * 0.85); gRoot = mix(gRoot, vec3(0.24, 0.42, 0.78), gState.g * 0.8);
  vT = gT; vTip = gTip; vRoot = gRoot; vWorld = transformed; vGust = gGust + gBlow * 3.2;
  vGlow = vec3(gState.b * (0.55 + 0.45 * sin(uNow * 16.0 + seed.z * 40.0)) * step(0.5, fract(seed.z * 7.0 + seed.w * 3.0)), 0.0, gState.g); vSeal = ${LIVE ? 'uLawn.w == 0.0 ? vec3(0.0) : ' : ''}sealLight(gW);`,
    fragmentPars: 'varying float vT; varying vec3 vTip; varying vec3 vRoot; varying vec3 vWorld; varying float vGust; varying vec3 vGlow; varying vec3 vSeal;',
    fragment: /* glsl */ `
  float gSh = outgoingLight.g;
  vec3 gAlb = mix(vRoot, vTip, smoothstep(0.0, 0.85, vT));
  vec3 gV = normalize(cameraPosition - vWorld);
  // against the sun a blade is lit through
  float gBack = pow(max(dot(-gV, uSun), 0.0), 2.0);
  vec3 gC = lit(gAlb, gSh * (0.5 + 0.5 * vT), 0.3 + 0.7 * vT);
  gC += gAlb * uSunCol * vec3(0.85, 1.0, 0.3) * gBack * gSh * vT * 0.3;
  gC += uSunCol * 0.07 * gSh * vGust * vT * vT;
  gC += gAlb * lamps(vWorld) * (0.35 + 0.65 * vT);
  // alight: it glows from its tip down; and under a seal it is lit in the seal's lines
  gC += vec3(2.0, 0.45, 0.04) * vGlow.x * vT * vT * vT + vSeal * (0.3 + vT);
  // rimed, it glitters: here and there a crystal catches the sun, never the same one for long
  if (vGlow.z > 0.03) { vec2 gq = floor(vWorld.xz * 46.0 + vWorld.y * 23.0); float gh = aHash(gq); gC += vec3(1.3, 1.6, 2.0) * vGlow.z * step(0.95, aHash(gq + floor(uNow * 3.0 + gh * 5.0))) * (0.3 + 0.7 * vT) * (0.4 + 0.6 * gSh); }
  gl_FragColor = vec4(air(gC, vWorld), 1.0);`,
  });
  m.onBeforeCompile = ((base) => (s) => { base(s); Object.assign(s.uniforms, own); })(m.onBeforeCompile);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  /** So many of the blades are drawn (1: all), each so many times wider. */
  mesh.userData.less = (share, wide = 1, tier) => {
    field.less(share);
    own.uSize.value.x = size[0] * wide;
    // Reuse the exact same patch stream on lower tiers. Only the two
    // intermediate widths move, to thirds of the unchanged curved blade.
    if (simple) mesh.geometry = tier?.startsWith('high') ? g : simple;
  };
  mesh.userData.cull = field.update;
  return mesh;
}

// The shape of a flower's head, by how many petals it has. r: 0 at its middle, 1 at its edge. eye: 1 in its heart.
const HEAD = /* glsl */ `
  float fN = vKind.x, fRad = length(vC), fAng = atan(vC.y, vC.x), fR, fEye = 0.0, fTone = 0.0;
  if (fN < 1.5) {
    // a tuft: several small florets
    fR = 2.0;
    for (int i = 0; i < 6; i++) { float fi = float(i); vec2 h = fract(sin(vec2(fi * 12.9898 + vKind.y * 91.7, fi * 78.233 + vKind.y * 47.3)) * 43758.5453); float r = length(vC - (h - 0.5) * 1.1) / 0.42; if (r < fR) { fR = r; fTone = h.x * 2.0 - 1.0; } }
  } else {
    float turn = fAng / 6.2832 * fN + vKind.y, k = abs(fract(turn) - 0.5) * 2.0;
    float L = fN > 9.5 ? 0.78 + 0.2 * fract(sin(floor(turn) * 91.3 + vKind.y * 7.0) * 437.5) : 0.72 + 0.26 * sqrt(1.0 - k * k);
    float wide = fN > 9.5 ? 0.7 * sin(3.1416 * clamp(fRad / L, 0.0, 1.0)) + 0.1 : 2.0;
    ${VALE ? `
    // The cornflower's individual flutes and scalloped blue heart use
    // the radius and petal phase already in hand. No extra samples.
    if (fN == 8.) {
      float fold = abs(k - .36);
      fR = fRad / (L - .14 * k * k);
      fTone = 4.1 * fR - 5.8 * fold - .72;
      fEye = step(fRad, .155 + .115 * k) * (.81 + .19 * k);
    } else` : ''}
    {
      fR = max(fRad / L, k / wide);
      fTone = k * 2.0 - 1.0;
      fEye = step(fRad, fN > 9.5 ? 0.3 : 0.2);
    }
    if (fEye > 0.5) fR = fRad;
  }
`;

/** Flowers: stems and heads, in the same tiling as the grass. */
export function createFlowers(air, { count, tile, fade, seed, riding }) {
  if (COMPACT) fade = [21, 29, 7, -100];
  const own = { uTile: { value: new THREE.Vector2(tile, 0) }, uFade: { value: new THREE.Vector4(...fade) } };
  const FLOWER = /* glsl */ `
  // which flower grows here, and whether one does: kinds keep to their own drifts
  ${VALE ? 'gKind.b *= smoothstep(0.38, 0.8, gKind.a);' : ''}
  float fZone = aNoise(gW * 0.045 + 70.0), fPick = fract(seed.z * 7.13 + seed.w * 3.7);
  ${VALE ? `
  float fPatch = aNoise(gW * 0.41 + 9.0);
  // Irregular drifts of cornflowers and daisies with smaller groups of
  // poppies and pinks. The seed is tied to the patch, never to the camera.
  float fKind = fZone < 0.21 ? (fPick < 0.54 ? 0.0 : 2.0)
    : fPatch * 0.63 + fZone * 0.37 > 0.56 ? (fPick < 0.82 ? 1.0 : 2.0)
    : fPick < 0.46 ? 2.0 : fPick < 0.78 ? 4.0 : fPick < 0.9 ? 3.0 : 1.0;
  gKind.b *= 0.47 + 0.76 * smoothstep(0.24, 0.69, fPatch);
  gKind.b += 0.11 * smoothstep(0.49, 0.73, fPatch) * gKind.a;
  ` : `
  float fKind = fZone < 0.34 ? (fPick < 0.7 ? 0.0 : 3.0) : fZone < 0.52 ? (fPick < 0.75 ? 1.0 : 2.0) : fZone < 0.7 ? (fPick < 0.65 ? 2.0 : 4.0) : (fPick < 0.6 ? 3.0 : 1.0);
  `}
  float fThere = step(seed.w, min(1.0, gKind.b * 1.15 + gState.a * 1.6)) * gKind.a * gKeep * (1.0 - smoothstep(0.1, 0.5, gState.r + gState.b)) * (1.0 - 0.7 * gState.g);
  float fTall = (fKind < 0.5 ? 0.46 : fKind < 1.5 ? 0.42 : fKind < 2.5 ? 0.34 : fKind < 3.5 ? 0.3 : 0.38) * (0.75 + 0.5 * seed.z) * fThere;${afterHeight('fTall')}
  vec3 fTop = vec3(gW.x, gY, gW.y); fTop.xz += gLean * 0.42 * fTall; fTop.y += fTall * (1.0 - 0.12 * gLL * gLL);
`;
  const common = SEED + ' uniform vec2 uTile; uniform vec4 uFade;';
  // --- stems ---
  // A single tapered stem on Performance, attached to the same head.
  const sg = blade(COMPACT ? 1 : 2);
  const stemM = shadowed(air, {
    side: THREE.DoubleSide, key: 'stem',
    vertexPars: common + 'varying vec3 vWorld; varying float vT;',
    vertex: SETUP + FLOWER + /* glsl */ `
  vec2 fToEye = normalize(cameraPosition.xz - gW + 1e-4), fSq = vec2(-fToEye.y, fToEye.x);
  float fT = position.y;
  vec3 transformed = vec3(gW.x, gY - 0.02, gW.y);
  transformed.xz += gLean * 0.42 * fTall * fT * fT + fSq * position.x * ${COMPACT ? '0.009' : '0.007'} * step(0.001, fTall);
  transformed.y += fTall * (1.0 - 0.12 * gLL * gLL) * fT;
  ${LIVE ? 'if (gRide > 0.5) ' : ''}transformed = (gRideM * vec4(transformed, 1.0)).xyz;
  vWorld = transformed; vT = fT;`,
    fragmentPars: 'varying vec3 vWorld; varying float vT;',
    fragment: /* glsl */ `gl_FragColor = vec4(air(lit(uG4 * (0.55 + 0.5 * vT), outgoingLight.g * (0.5 + 0.5 * vT), 0.4 + 0.6 * vT), vWorld), 1.0);`,
  });
  // --- heads ---
  const hg = new THREE.InstancedBufferGeometry();
  hg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  hg.setIndex([0, 1, 2, 0, 2, 3]);
  const field = scatter([sg, hg], own, count, seed, air, riding);
  const headM = shadowed(air, {
    side: THREE.DoubleSide, key: 'head', alphaToCoverage: true,
    vertexPars: common + 'uniform vec3 uPetal[5]; varying vec2 vC; flat varying vec3 vKind; varying vec3 vCol; varying vec3 vWorld;',
    vertex: SETUP + FLOWER + /* glsl */ `
  vec3 transformed = ${LIVE ? 'gRide > 0.5 ? (gRideM * vec4(fTop, 1.0)).xyz : fTop' : '(gRideM * vec4(fTop, 1.0)).xyz'};
  float fSize = (fKind < 0.5 ? 0.085 : fKind < 1.5 ? 0.06 : fKind < 2.5 ? 0.055 : fKind < 3.5 ? 0.04 : 0.07) * (0.8 + 0.4 * seed.w) * step(0.001, fTall);
  ${VALE ? 'fSize *= (0.87 + 0.36 * seed.z) * smoothstep(0.0, 0.57, fThere);' : ''}
  vC = position.xy; vKind = vec3(fKind < 0.5 ? 4.0 : fKind < 1.5 ? 8.0 : fKind < 2.5 ? 13.0 : fKind < 3.5 ? 5.0 : 1.0, seed.z, fSize);
  vCol = uPetal[int(fKind)] * (0.82 + 0.36 * seed.w); vWorld = transformed;`,
    fragmentPars: 'varying vec2 vC; flat varying vec3 vKind; varying vec3 vCol; varying vec3 vWorld;',
    fragment: HEAD.replace('  float fN', '  float fN') + /* glsl */ `
  float fAA = fwidth(fR) + 1e-4, fA = 1.0 - smoothstep(1.0 - fAA, 1.0 + fAA, fR);
  if (fA < 0.03) discard;
  vec3 fAlb = vCol * (1.0 + 0.16 * fTone);
  fAlb = mix(fAlb, vec3(dot(fAlb, vec3(0.35, 0.5, 0.15))) * vec3(1.5, 1.05, 0.4), uScorch.z * 0.7); fAlb = mix(fAlb, vec3(0.04, 0.03, 0.025), uScorch.y);
  fAlb = mix(fAlb, fN > 9.5 ? vec3(0.9, 0.5, 0.03) : fN > 6.5 ? vec3(0.03, 0.03, 0.2) : fN > 4.5 ? vec3(0.75, 0.38, 0.02) : vec3(0.02, 0.015, 0.03), fEye);
  vec3 fV = normalize(cameraPosition - vWorld);
  vec3 fC = lit(fAlb, outgoingLight.g, 1.0) + fAlb * uSunCol * 0.5 * pow(max(dot(-fV, uSun), 0.0), 2.0) * outgoingLight.g + fAlb * lamps(vWorld);
  gl_FragColor = vec4(air(fC, vWorld), fA);`,
  });
  // (a head is a square laid out toward the eye, after the stem has been put where it stands)
  headM.onBeforeCompile = ((base) => (sh) => {
    base(sh);
    Object.assign(sh.uniforms, own, { uPetal: { value: ['#e8452f', '#3f6fe6', '#fff6e4', '#f7cf2a', '#f09ac8'].map((c) => new THREE.Color(c)) } });
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);\n  mvPosition.xy += position.xy * fSize;\n  gl_Position = projectionMatrix * mvPosition;');
  })(headM.onBeforeCompile);
  stemM.onBeforeCompile = ((base) => (sh) => { base(sh); Object.assign(sh.uniforms, own); })(stemM.onBeforeCompile);
  const stems = new THREE.Mesh(sg, stemM), heads = new THREE.Mesh(hg, headM);
  for (const mesh of [stems, heads]) { mesh.frustumCulled = false; mesh.receiveShadow = true; }
  const group = new THREE.Group();
  group.add(stems, heads);
  group.userData.less = field.less;
  group.userData.cull = field.update;
  return group;
}
