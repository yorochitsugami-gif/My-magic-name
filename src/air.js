// What every painted thing in this world shares: the sun, the sky's light, the air between, the wind, and the maps
// of the ground.
//
// The look is a painter's: the sun is warm and the sky's light is blue, so whatever the sun does not reach goes
// cool, never grey; and the air is thick and blue, so that each thing further off is paler and bluer than the one
// before it, and the land falls into layers.
//
// The ground is known to everything through three pictures of it, laid over the same square:
//   tHeight  r height, g displacement, b exposed earth, a positive detached
//            turf ID, zero otherwise. Bellwater stores contact shade as
//            negative alpha. Turf uses an unfiltered positive ID only.
//   tKind    what it is: r bare earth (the path), g shore, b how thick flowers grow, a how well grass grows;
//   tState   what has been done to it, which is what magic writes: r burnt, g frozen, b burning now, a overgrown.
// Trees have their own small picture, tTrees, one point a tree: r how much of it has burnt away, g frost, b burning now.
// And whatever is alight or aglow is a lamp: four of them, which everything painted is also lit by.
// And there is one clock, uNow, which everything that moves is a function of: it can be slowed, stopped or run back.
import * as THREE from 'three';
import { receiveWalker } from './vale/walker-shadow.js';
import { SIGIL } from './sigil.js';
import { VALE } from './vale/layout.js';

import { daylight, VALLEY_MIST } from './vale/daylight.js';
const day = daylight(VALE, globalThis.location?.search);
export const SUN = new THREE.Vector3(...day.direction).normalize();
export const MAP = VALE ? { x0: -448, z0: -576, size: 896 } : { x0: -128, z0: -128, size: 256 };
const lin = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

export function createAir() {
  const uniforms = {
    uNow: { value: 0 },
    uSun: { value: SUN.clone() },
    uSunCol: { value: lin(...day.sun) },
    uSkyCol: { value: lin(...day.sky) },
    uHaze: { value: lin(day.haze) },
    uHazeSun: { value: lin(day.gold) },
    uAirK: { value: day.density },
    uWind: { value: new THREE.Vector4(0.86, 0.5, 0.55, 0) },
    uPush: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] },
    uRide: { value: Array.from({ length: 16 }, () => new THREE.Matrix4()) },
    tHeight: { value: null }, tKind: { value: null }, tState: { value: null }, tTrees: { value: null }, tRunes: { value: null },
    uLamp: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 1)) }, uLampCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
    uGust: { value: new THREE.Vector4(0, 0, 1, 0) }, uGustDir: { value: new THREE.Vector2(1, 0) }, uGustTail: { value: 0 }, uLampOn: { value: 0 }, uShock: { value: new THREE.Vector4(0, 0, 0, 0) }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uTwist: { value: new THREE.Vector4(0, 0, 1, 0) },
    // (the Shrine's water: where its middle is, how far it has run, how much of it there is: what grows there is under it)
    uRiftPhase: {value:new THREE.Vector4()}, uRiftRoots:{value:Array.from({length:64},()=>new THREE.Vector3())},
    uRibs:{value:Array.from({length:9},()=>new THREE.Vector4(0,0,0,0))},uLoose:{value:0}, uClash:{value:0}, uRiftCount:{value:0}, uFold:{value:new THREE.Vector4(0,0,0,0)}, uAxis:{value:new THREE.Vector4()},
    uPurpleSky: { value: new THREE.Vector4(0,0,1,0) },
    uPurpleCut: { value: new THREE.Vector4(0,0,0,0) }, uPurpleHeat: { value: new THREE.Vector2(0,0) },
    uFlood: { value: new THREE.Vector4(0, 0, 1, 0) },
    // (the Cleave's cut: its sheet (normal, offset), its seam's glow and width, where it was cut from and how far, and the two ways its stretch is measured by)
    uCut: { value: new THREE.Vector4(0, 1, 0, -1e4) }, uCutGlow: { value: new THREE.Vector4(0, 0.07, 0, 0) }, uCutO: { value: new THREE.Vector4() }, uCutA: { value: new THREE.Vector4(1, 0, 0, 0) }, uCutB: { value: new THREE.Vector4(0, 0, 1, 0) },
    // (the Gaze's well: where, how wide, how strongly it shows; and how strong the weight is, 0 to 1)
    uWell: { value: new THREE.Vector4(0, 0, 1, 0) }, uWellS: { value: 0 },
    uSeal: { value: new THREE.Vector4(0, 0, 1, 0) }, uSealCol: { value: new THREE.Vector3(1, 1, 1) }, uSealSides: { value: 3 }, uSealWritten: { value: 1 },
    // (and six more circles, each its own colour: a duel has several on the ground at once)
    uRing: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector4(0, 0, 1, 0)) }, uRingCol: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3(1, 1, 1)) }, uRingSides: { value: [3, 3, 3, 3, 3, 3] },
    uMap: { value: new THREE.Vector4(MAP.x0, MAP.z0, 1 / MAP.size, MAP.size) },
    // the meadow's greens: fresh, yellow, straw, lush
    uG1: { value: lin('#56b23a') }, uG2: { value: lin('#8cc63a') }, uG3: { value: lin('#cfd058') }, uG4: { value: lin('#2a8c46') },
    // (the Sun That Walks's day: how far the ground has gone to pale ash, how far what grows is charred, how far it has dried, how much of the grass is gone)
    uScorch: { value: new THREE.Vector4(0, 0, 0, 0) },
    uEarth: { value: lin('#d4a468') }, uSand: { value: lin('#d9c896') }, uAsh: { value: lin('#2a2622') }, uFrost: { value: lin('#dff2ff') },
  };
  // (the parts of trees: 512 of them at most, three rows: rest, now, turn)
  const PW = 1024, partData = new Float32Array(PW * 3 * 4);
  for (let i = 0; i < PW; i++) partData[(2 * PW + i) * 4 + 3] = 1;
  const partTex = new THREE.DataTexture(partData, PW, 3, THREE.RGBAFormat, THREE.FloatType);
  partTex.magFilter = partTex.minFilter = THREE.NearestFilter; partTex.needsUpdate = true;
  uniforms.tParts = { value: partTex };
  return { uniforms, parts: { data: partData, tex: partTex, W: PW }, share(s) { for (const k of Object.keys(uniforms)) s.uniforms[k] = uniforms[k]; } };
}

export const AIR = /* glsl */ `
uniform float uNow; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uHaze; uniform vec4 uPurpleSky; uniform vec3 uHazeSun; uniform float uAirK; uniform vec4 uScorch;
uniform vec4 uWind; uniform vec4 uPush[4]; uniform vec4 uGust; uniform vec2 uGustDir; uniform float uGustTail; uniform float uLampOn; uniform vec4 uShock; uniform vec4 uHole; uniform vec4 uTwist; uniform vec4 uFlood;
uniform vec4 uLamp[4]; uniform vec3 uLampCol[4]; uniform sampler2D tTrees;
// The Cleave's seam: a thin band of hot light where its cut lies, on whatever it cut (within its stretch only).
uniform vec4 uCut; uniform vec4 uCutGlow; uniform vec4 uCutO; uniform vec4 uCutA; uniform vec4 uCutB;
vec3 cutSeam(vec3 w) {
  if (uCutGlow.x <= 0.0) return vec3(0.0);
  // (wider further off, so that it is never thinner than a line on the screen)
  vec3 v = w - uCutO.xyz; float far = length(v), wd = uCutGlow.y * (1.0 + far * 0.035);
  float d = abs(dot(w, uCut.xyz) - uCut.w);
  if (d > wd) return vec3(0.0);
  float a = atan(dot(v, uCutB.xyz), dot(v, uCutA.xyz));
  float inside = step(-0.035, a) * step(a, uCutA.w + 0.035) * step(far, uCutO.w);
  float k = 1.0 - smoothstep(wd * 0.25, wd, d);
  // (uCutGlow.z: the Shrine's seam, red)
  return mix(mix(vec3(2.4, 0.9, 0.22), vec3(3.2, 2.6, 1.6), k * k), mix(vec3(2.6, 0.12, 0.06), vec3(3.4, 0.8, 0.5), k * k), uCutGlow.z) * k * uCutGlow.x * inside;
}
// Parts of trees, which can be moved: for each, where it was grown, where it is now (and whether it has moved at all), and how it is turned. (0: no part.)
uniform sampler2D tParts; uniform sampler2D tHeight; uniform vec4 uMap; uniform mat4 uRide[16];
vec3 partTurn(float part, vec3 n) { if (part < 0.5) return n; int i = int(part + 0.5); if (texelFetch(tParts, ivec2(i, 1), 0).w < 0.5) return n; vec4 q = texelFetch(tParts, ivec2(i, 2), 0); return n + 2.0 * cross(q.xyz, cross(q.xyz, n) + q.w * n); }
vec3 partAt(float part, vec3 p) {
  if (part < 0.5) return p;
  int i = int(part + 0.5); vec4 cur = texelFetch(tParts, ivec2(i, 1), 0);
  if (cur.w < 0.5) return p;
  vec3 v = p - texelFetch(tParts, ivec2(i, 0), 0).xyz; vec4 q = texelFetch(tParts, ivec2(i, 2), 0);
  vec3 r = cur.xyz + v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v);
  // (a tree that lies is pressed against the ground: nothing of it goes under)
  if (cur.w > 1.5) r.y = max(r.y, texture2D(tHeight, (r.xz - uMap.xy) * uMap.z).r + 0.07);
  return r;
}
// how much of a part's leaves have been stripped from it (0 to 1)
float partStrip(float part) { return part < 0.5 ? 0.0 : texelFetch(tParts, ivec2(int(part + 0.5), 0), 0).w; }
float aHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float aNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(aHash(i), aHash(i + vec2(1, 0)), f.x), mix(aHash(i + vec2(0, 1)), aHash(i + vec2(1, 1)), f.x), f.y); }
float aHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float aNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(aHash3(i), aHash3(i + vec3(1, 0, 0)), f.x), mix(aHash3(i + vec3(0, 1, 0)), aHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(aHash3(i + vec3(0, 0, 1)), aHash3(i + vec3(1, 0, 1)), f.x), mix(aHash3(i + vec3(0, 1, 1)), aHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// the air between the eye and a place
vec3 air(vec3 col, vec3 world) {
  vec3 v = world - cameraPosition; float d = length(v);
  ${VALE ? VALLEY_MIST : `float f = (1.0 - exp(-d * uAirK)) * 0.97;
  vec3 haze = mix(uHaze, uHazeSun, pow(max(dot(v / max(d, 1e-3), uSun), 0.0), 3.0) * 0.6);
`}
  if(uPurpleSky.w>0.){
    float align=max(dot(v/max(.001,d),uPurpleSky.xyz),0.);
    float halo=pow(align,14.);
    vec3 dusk=vec3(.044,.015,.105)+vec3(.37,.065,.58)*halo;
    haze=mix(haze,dusk,uPurpleSky.w);
    col*=mix(vec3(1.),vec3(.61,.37,.85),uPurpleSky.w*smoothstep(6.,80.,d));
  }
  return mix(col, haze, f);
}
// the light of whatever is burning or aglow nearby, at a place
vec3 lamps(vec3 world) {
  vec3 s = vec3(0.0);
  if (uLampOn < 0.5) return s;
  for (int i = 0; i < 4; i++) { float d = distance(world, uLamp[i].xyz) / max(uLamp[i].w, 0.001); s += uLampCol[i] * (1.0 - smoothstep(0.6, 1.0, d)) / (1.0 + 7.0 * d * d); }
  return s;
}
// a thing's colour under so much sun (0 to 1) and so much open sky (0 to 1)
vec3 lit(vec3 albedo, float sun, float sky) { return albedo * (uSunCol * sun + uSkyCol * (0.42 + 0.58 * sky)); }
`;

export const GROUND = /* glsl */ `
uniform sampler2D tKind; uniform sampler2D tState;
uniform vec3 uG1; uniform vec3 uG2; uniform vec3 uG3; uniform vec3 uG4; uniform vec3 uEarth; uniform vec3 uSand; uniform vec3 uAsh; uniform vec3 uFrost;
vec2 mapUv(vec2 xz) { return (xz - uMap.xy) * uMap.z; }
// what has been done to the ground at a place (its edges are ragged: it is read a little to one side, differently everywhere)
vec4 stateAt(vec2 xz) { return texture2D(tState, mapUv(xz + vec2(sin(xz.y * 1.31 + sin(xz.x * 0.53) * 2.0), sin(xz.x * 1.17 + sin(xz.y * 0.61) * 2.0)) * 0.55 + vec2(sin(xz.y * 4.3), sin(xz.x * 3.9)) * 0.16)); }
// A seal: the circle a spell draws on the ground where it works. Rings, a three-cornered figure turning inside
// them, and runes round the rim, in light.
uniform vec4 uSeal; uniform vec3 uSealCol; uniform float uSealSides; uniform float uSealWritten; uniform vec4 uRing[6]; uniform vec3 uRingCol[6]; uniform float uRingSides[6]; uniform sampler2D tRunes;
` + SIGIL + /* glsl */ `
float sealOf(vec2 xz, vec4 s, float sides, float written) {
  if (s.w <= 0.0) return 0.0;
  vec2 q = (xz - s.xy) / s.z;
  if (dot(q, q) > 1.0) return 0.0;
  // (fewer than no corners: the circle in its heavier hand, and as much of it as is written yet)
  if (sides < 0.0) return min(sigilBold(q, -sides, uNow * 0.45, written, 0.014), 1.6) * s.w;
  return min(sigil(q, sides, uNow * 0.45, 1.0, 0.014), 1.6) * s.w;
}
float seal(vec2 xz) { return sealOf(xz, uSeal, uSealSides, uSealWritten); }
// the light of every circle there is at a place
// The Gaze's well: a flat disc of light on the ground, in hard bands like cut paper: red at its rim, orange within,
// yellow at its heart, their edges a little uneven and never still. More of it is hot the stronger the weight.
uniform vec4 uWell; uniform float uWellS;
vec3 wellLight(vec2 xz) {
  if (uWell.w <= 0.0) return vec3(0.0);
  vec2 q = (xz - uWell.xy) / uWell.z; float d = length(q);
  if (d > 1.06) return vec3(0.0);
  float a = atan(q.y, q.x);
  if (uWellS < 0.0) {
    // (not yet cast: only its mark. A ring where the ball would meet the ground, a smaller one, eight short strokes
    // between them turning slowly, and a point at its middle)
    float ringO = 1.0 - smoothstep(0.0, 0.018, abs(d - 0.97)), ringI = 1.0 - smoothstep(0.0, 0.012, abs(d - 0.32));
    float spoke = fract(a / 6.2832 * 8.0 + uNow * 0.25) - 0.5, tick = (1.0 - smoothstep(0.0, 0.03, abs(spoke) * d * 0.8)) * step(0.72, d) * step(d, 0.97);
    float mid = 1.0 - smoothstep(0.035, 0.05, d);
    return vec3(3.0, 0.4, 0.1) * (ringO + 0.7 * ringI + 0.7 * tick + mid) * uWell.w;
  }
  float wob = 0.02 * sin(a * 5.0 + uNow * 1.3) + 0.012 * sin(a * 11.0 - uNow * 2.1);
  float e = d + wob, S = uWellS;
  // How it goes, as the weight comes on. First the whole disc is one flat red. Then an orange one opens at its
  // middle and spreads; then a yellow one inside that; then a pale heart: each a flat colour with a hard edge, each
  // wider as it goes. Near the full weight the whole of it burns toward yellow-white, and the ground under it
  // cracks: dark lines run out from the middle, through the disc and a little beyond it.
  float ro = 0.82 * smoothstep(0.04, 0.5, S), ry = 0.6 * smoothstep(0.3, 0.78, S), rc = 0.36 * smoothstep(0.58, 0.97, S);
  vec3 c = vec3(2.4, 0.07, 0.04);
  c = mix(c, vec3(3.3, 0.8, 0.05), (1.0 - smoothstep(0.0, 0.012, e - ro)) * step(0.001, ro));
  c = mix(c, vec3(3.8, 2.4, 0.2), (1.0 - smoothstep(0.0, 0.012, e - ry)) * step(0.001, ry));
  c = mix(c, vec3(4.6, 4.2, 1.9), (1.0 - smoothstep(0.0, 0.012, e - rc)) * step(0.001, rc));
  float lit = (1.0 - smoothstep(0.985, 1.0, e));
  // As the ground under it breaks (and it does break: it is cracked, driven down in steps and stripped), the light
  // thins to let that be seen: the flat colours sink to a wash over the broken earth, and what stays bright is the
  // edge of each, a thin ring to a step.
  float thin = smoothstep(0.35, 0.95, S);
  float rim = (1.0 - smoothstep(0.0, 0.03, abs(e - 0.97)));
  rim += (1.0 - smoothstep(0.0, 0.022, abs(e - ro))) * step(0.001, ro) + (1.0 - smoothstep(0.0, 0.022, abs(e - ry))) * step(0.001, ry) + (1.0 - smoothstep(0.0, 0.022, abs(e - rc))) * step(0.001, rc);
  return c * lit * (mix(1.0, 0.16, thin) + min(rim, 1.0) * thin * 0.9) * uWell.w;
}
vec3 sealLight(vec2 xz) { vec3 c = wellLight(xz) + uSealCol * sealOf(xz, uSeal, uSealSides, uSealWritten); for (int i = 0; i < 6; i++) c += uRingCol[i] * sealOf(xz, uRing[i], uRingSides[i], 1.0); return c; }
// the meadow's colour at a place: at the foot of its grass, and at the tips
void meadow(vec2 xz, out vec3 root, out vec3 tip) {
  float a = aNoise(xz * 0.03 + 3.0) * 0.65 + aNoise(xz * 0.09 + 31.0) * 0.35, lush = aNoise(xz * 0.07 + 17.0), dry = aNoise(xz * 0.016 + 40.0);
  tip = mix(uG1, uG2, smoothstep(0.3, 0.72, a));
  tip = mix(tip, uG3, smoothstep(0.6, 0.86, dry) * 0.45);
  tip = mix(tip, uG4, smoothstep(0.58, 0.9, lush) * 0.6);
  ${VALE ? `
  // The same swath of colour runs through individual blades and the
  // ground that takes over on the farther hillsides.
  vec2 wood = (xz - vec2(-10.0, -179.0)) * vec2(0.015, 0.018);
  float understory = 1.0 - smoothstep(0.27, 1.0, dot(wood, wood) + (a - 0.5) * 0.32);
  float sunlight = smoothstep(0.27, 0.76, a * 0.44 + dry * 0.56);
  tip = mix(tip, uG3, 0.06 + 0.24 * sunlight);
  float clover = smoothstep(0.36, 0.73, 0.74 * lush + 0.26 * (1.0 - dry));
  tip = mix(tip, uG4 * vec3(1.13, 1.2, 1.3), 0.32 * clover);
  tip *= vec3(0.85, 0.84, 1.13) * (0.93 + 0.20 * a - 0.07 * clover);
  tip = mix(tip, uG4 * vec3(1.22, 0.78, 1.22), understory * 0.72);
  ` : ''}
  root = tip * vec3(0.2, 0.42, 0.5);
}
`;

// The cells a surface is cut into (for cracks in bark, facets of rock): how far to the nearest wall, three numbers
// that are the cell's own, and where its middle is.
export const CELLS = /* glsl */ `
vec3 cHash3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
void cells3(vec3 p, out float edge, out vec3 id, out vec3 centre) {
  vec3 n = floor(p), f = fract(p), mg = vec3(0.0), mr = vec3(0.0); float md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)), r = g + cHash3(n + g) - f; float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = mg + vec3(float(i), float(j), float(k)), r = g + cHash3(n + g) - f, dr = r - mr;
    if (dot(dr, dr) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(dr)));
  }
  edge = md; id = cHash3(n + mg + 17.0); centre = mr;
}
`;

/** A MeshLambertMaterial used only for what three.js knows how to do (shadows, and being drawn into them): in its
 *  fragment shader, outgoingLight.g is how much sun reaches the place, 0 to 1. The painting is ours. */
export function shadowed(air, { side = THREE.FrontSide, vertexPars = '', vertex = '', fragmentPars = '', fragment = '', key, vertexColors = false, alphaToCoverage = false }) {
  const m = new THREE.MeshLambertMaterial({ side, vertexColors: false, alphaToCoverage });
  const sharedHinge = air.rift && key === 'vale-architecture';
  // Rubble, wheel fragments and saw blades already pivot at their
  // instance origins. The standalone blade has no interior light frame.
  if (sharedHinge) m.defaultAttributeValues = { aFoldOwner: [0, 0, 0], aInterior: [0, 0, 0, 0] };
  m.onBeforeCompile = (s) => {
    air.share(s);
    s.vertexShader = AIR + GROUND + vertexPars + '\n' + s.vertexShader.replace('#include <begin_vertex>', vertex);
    // Match the sandbox's 'piece' displacement for Bellwater's instanced
    // walls, attached trim and moving rubble. Calculate the world point
    // after instancing, including non-uniform scales. The wave hands off
    // to native body transforms as uLoose rises.
    const built = key?.startsWith('vale-architecture') || key === 'vale-cider-pump' || key === 'vale-reading-oak-v2';
    const atGrade = key === 'hollow-turf' || key === 'vale-inn-garden-v6' || key === 'vale-road-verges';
    if (air.rift && (built || atGrade)) {
      const offset = /* glsl */ `
        #include <project_vertex>
        if (uFold.w > 0. || uRiftPhase.z > 0.) {
          vec3 at = cameraPosition + mvPosition.xyz * mat3(viewMatrix);
          ${sharedHinge ? `
          // Decks, frames and their attached trim must follow one bank.
          vec4 owner = instanceMatrix * vec4(aFoldOwner, 1.);
          vec3 shift = riftDelta(at, (modelMatrix * owner).xz);`
            : 'vec3 shift = riftDelta(at);'}
          ${built ? 'shift *= (1. - uLoose);' : ''}
          mvPosition.xyz += mat3(viewMatrix) * shift;
          gl_Position = projectionMatrix * mvPosition;
        }`;
      const hinge = sharedHinge ? 'attribute vec3 aFoldOwner;\n' : '';
      s.vertexShader = foldAtShader + hinge + s.vertexShader.replace('#include <project_vertex>', offset);
    }
    if(air.rift && /^(land-|solid|piece|leaf|head|grass|stem|cap)/.test(key)){
      const extra = key.startsWith('piece') || key==='solid-moved' || key.startsWith('cap');
      const op = extra ? '#include <project_vertex>\n if(uFold.w>0.){mvPosition.xyz+=mat3(viewMatrix)*riftDelta(vWorld);gl_Position=projectionMatrix*mvPosition;}' : 'if(uFold.w>0.) transformed+=riftDelta(vWorld);\n#include <project_vertex>';
      let drawOp=key.startsWith('piece') ? op.replace('riftDelta(vWorld)','((1.-uLoose)*riftDelta(vWorld))') : op;
      if(key==='solid'||key==='leaf') drawOp=drawOp.replace('riftDelta(vWorld)','riftTree(vWorld,tree)');
      drawOp=drawOp.replace('if(uFold.w>0.)','if(uFold.w>0. || uRiftPhase.z>0.)');
      if(['grass','stem','head'].includes(key))drawOp+=`
        if(uFold.w>.005){
          vec2 offset=gW-uAxis.xy;
          float outwards=dot(offset,uAxis.zw);
          float side=abs(dot(offset,vec2(-uAxis.w,uAxis.z)));
          if(outwards>6.6 && outwards<107. && side<3.6)gl_Position=vec4(2.,2.,2.,1.);
        }`;
      s.vertexShader = foldShader + s.vertexShader.replace('#include <project_vertex>',drawOp);
    }
    if (air.walkerShadow && (built || atGrade || /^(land-|solid|piece|cap|grass|stem|head|vale-grove)/.test(key))) {
      receiveWalker(s, air.walkerShadow);
    }
    s.fragmentShader = AIR + GROUND + fragmentPars + '\n' + s.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = directionalLights[0].direction;')
      .replace('#include <opaque_fragment>', fragment);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// The water only follows the crest. Keep the hinge, rib transforms and
// tree transforms out of the surface, foam and spray programs.
export const crestShader = /* glsl */ `
uniform vec4 uRiftPhase, uAxis, uFold;
float riftCrest(float x,float z){
  // A crest followed by a smaller trough. It outruns the collision along
  // both banks and dies away before crossing the playable map boundary.
  float wave=0.;
  if(uRiftPhase.z>0.){
    float radius=length(vec2(x*.85,z-12.));
    float u=(radius-uRiftPhase.z)*.125;
    wave=(exp(-u*u)-.39*exp(-.8*(u+1.67)*(u+1.67)))*
      smoothstep(9.,33.,radius)*(1.-smoothstep(80.,128.,radius))*
      smoothstep(0.,23.,z)*smoothstep(6.,18.,abs(x))*(4.9+1.2*sin(x*.36+z*.17));
  }
  return wave;
}
`;

// Rotation in the vertical plane across the cast. Keep source coordinates for
// painted materials and shadow lookup. Every attached surface shares the hinge.
export const foldAtShader = crestShader + /* glsl */ `
uniform vec4 uRibs[9]; uniform float uLoose,uClash;
vec3 riftDelta(vec3 p,vec2 hinge){
  vec2 r=vec2(-uAxis.w,uAxis.z), q=p.xz-uAxis.xy;
  float z=dot(q,uAxis.zw),x=dot(q,r);
  float wave=riftCrest(x,z);
  if(uFold.w<=0.)return vec3(0.,wave,0.);
  float f=smoothstep(6.,22.,z)*(1.-smoothstep(80.,150.,length(q)));
  // Keep the arm signed about the hinge. Opposite ends of a single
  // plank rotate together instead of stretching across the opening.
  float bank=dot(hinge-uAxis.xy,r);
  float k=bank<0.?uFold.x:uFold.y;
  float side=sign(bank), a=k*f*smoothstep(0.,1.8,abs(bank));
  float h=p.y-uFold.z, c=cos(a),s=sin(a);
  float qj=clamp((z-13.)/11.,0.,7.99999);
  int k0=int(qj);
  vec4 rib=mix(uRibs[k0],uRibs[k0+1],fract(qj));
  float edge=smoothstep(0.,2.8,abs(bank));
  float across=(c-1.)*x+side*(rib.x*smoothstep(4.,11.,z)*(1.-smoothstep(80.,150.,length(q)))*edge-h*s);
  float y=f*rib.y+side*x*s+(c-1.)*h-uFold.w*f*15.*(1.-edge);
  return vec3(r.x*across,y+wave,r.y*across);
}
vec3 riftDelta(vec3 p){return riftDelta(p,p.xz);}
// One pivot per living tree keeps the crown and trunk rigid during lift.
vec3 riftTreeAt(vec3 p,float id,vec3 base){
  vec3 offset=riftDelta(p);
  if(id<.5 || uRiftPhase.x<=0.)return offset;
  vec2 right=vec2(-uAxis.w,uAxis.z),q=base.xz-uAxis.xy;
  float z=dot(q,uAxis.zw),x=dot(q,right);
  float k=uRiftPhase.x*smoothstep(8.,22.,z)*(1.-smoothstep(55.,80.,z))*(1.-smoothstep(22.,39.,abs(x)));
  if(k<=0.)return offset;
  float w=uRiftPhase.w*.96+id*11.;
  float angle=k*(.42*sin(w*.72)+.39*sign(x));
  vec3 h=p-base;
  float a=dot(h.xz,right);
  vec2 tilt=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*vec2(a,h.y);
  vec3 rise=riftDelta(base);
  float drift=sign(x)*(14.+3.*sin(id*5.4)+1.35*sin(w));
  rise.xz+=right*(tilt.x-a+k*(drift-x-dot(rise.xz,right)));
  rise.y=mix(rise.y,10.+3.*sin(id*3.81)+1.3*cos(w)+.11*z,k)+tilt.y-h.y;
  return mix(offset,rise,smoothstep(0.,.68,k));
}
`;

export const foldShader = foldAtShader + /* glsl */ `
uniform vec3 uRiftRoots[64];
vec3 riftTree(vec3 p,float id){
  if(id<.5 || id>=64. || uRiftPhase.x<=0.)return riftDelta(p);
  return riftTreeAt(p,id,uRiftRoots[int(id)]);
}
`;
