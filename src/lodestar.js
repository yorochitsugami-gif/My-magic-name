// Lodestar (a working name): a blue star that goes where it is pointed, and that everything goes to.
//
// Held, the air winds round the staff's head for a moment, and then a star leaves it, in a few frames of ink, and
// goes out to where they look. The ground under it breaks at once, all round, into plates as big as carts, which
// tip toward it, come up and go to it, fast; boards and beams point at it as they go, as filings do at a lodestone.
// What reaches it hangs about it in a loose ball with its light between the pieces, and more of it goes round the
// ball in a shell. It is led about by their aim for as long as it is held: over the meadow, through a wall, up into
// the air; and the ground it goes low over is left a trench.
//
// Let go, the ball is crushed in on itself for an instant and bursts: grey dust, all of it at once, and boards
// falling out of the dust to stand in the ground.
//
// The pieces are three shapes cut with flat faces (a plate of the ground, a shard of rock, a board), drawn as many
// times as there are pieces, with a dark line round each; the stones and the trees are the buildings' and the
// meadow's own, lifted out of the physics while they are held (ruin.js `moon`). The star is drawn flat, facing the
// eye, and redrawn fourteen times a second, as a thing drawn by hand is: a white heart, tongues of cyan that wind
// round it, a torn body of deep blue, dark cracks over the light. Round it go flat white ribbons of air.
import { surfaceAt, waterLevel, mapDistance, nearbyTrees } from './spell-world.js';
import * as THREE from 'three';
import { AIR, GROUND } from './air.js';

/** How long the air winds round the staff before it leaves (s); how long it can be led; the star's own radius and
 *  the biggest the ball gets (m); how many pieces there can be; how far off it is led at most, and how near the
 *  caster at least; how long it is crushed before it bursts (s); how many ribbons of air. */
const WIND = 0.45, LAST = 20, ORB = 1, RMAX = 6.5, POOL = 1300, FAR = 42, NEAR = 9, CRUSH = 0.22, NR = 22;
/** How big the plates are that the ground breaks into (m, middle to corner); how many puffs of dust. */
const H = 1.6, ND = 150;
/** How loosely the ball hangs together while it is led (its size for what is in it), and crushed. */
const LOOSE = 1.45, TIGHT = 0.7;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The three shapes, in one piece of geometry: each corner says which shape it is of (0 a plate, 1 a shard, 2 a board). */
function shapes() {
  const pos = [], nor = [], push = [], which = [], corner = [];
  let seed = 11; const rs = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tri = (a, b, c, sh, cen) => {
    const n = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize();
    for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); const o = p.clone().sub(cen).normalize(); push.push(o.x, o.y, o.z); which.push(sh); corner.push(-1); }
  };
  const quad = (a, b, c, d, sh, cen) => { tri(a, b, c, sh, cen); tri(a, c, d, sh, cen); };
  // (a broken ring of corners above, a smaller one below)
  const prism = (sh, n, r0, r1, y1, y0, t0, t1, cen) => {
    const T = [], B = [];
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.55 * (rs() - 0.5)) / n) * 6.2832, r = r0 + (r1 - r0) * rs(), rb = r * (t0 + (t1 - t0) * rs()), ab = a + 0.3 * (rs() - 0.5);
      T.push(V(Math.cos(a) * r, y1, Math.sin(a) * r)); B.push(V(Math.cos(ab) * rb, y0 * (0.8 + 0.2 * rs()), Math.sin(ab) * rb));
    }
    const ct = V(0, y1, 0), cb = V(0, y0, 0);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(ct, T[j], T[i], sh, cen); tri(cb, B[i], B[j], sh, cen); tri(T[i], T[j], B[j], sh, cen); tri(T[i], B[j], B[i], sh, cen); }
  };
  // a plate of the ground: flat on top, broken at the edge, narrower below
  // (its six corners are the piece's own, so that plates that lay side by side fit one another: here each corner only says which it is, how far in it is drawn, and how deep)
  {
    const cen = V(0, -0.5, 0), T = [], B = [];
    for (let i = 0; i < 6; i++) { T.push([V(1, 0, 0), i]); B.push([V(0.58 + 0.3 * rs(), -(0.8 + 0.2 * rs()), 0), i]); }
    const ct = [V(0, 0, 0), 6], cb = [V(0, -1, 0), 6];
    const t3 = (a, b, c) => { tri(a[0], b[0], c[0], 0, cen); corner.splice(corner.length - 3, 3, a[1], b[1], c[1]); };
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; t3(ct, T[j], T[i]); t3(cb, B[i], B[j]); t3(T[i], T[j], B[j]); t3(T[i], B[j], B[i]); }
  }
  // a shard: five sided, coming nearly to a point
  prism(1, 5, 0.6, 1, 0.5, -0.55, 0.18, 0.5, V(0, 0, 0));
  // a board: long, with its ends broken off aslant
  {
    const c = V(0, 0, 0), p = (x, y, z) => V(x, y, z), e = [0.78, 1, 0.9, 0.7], f = [-1, -0.82, -0.72, -0.94];
    const a0 = p(f[0], -1, -1), a1 = p(f[1], 1, -1), a2 = p(f[2], 1, 1), a3 = p(f[3], -1, 1), b0 = p(e[0], -1, -1), b1 = p(e[1], 1, -1), b2 = p(e[2], 1, 1), b3 = p(e[3], -1, 1);
    quad(a1, a2, b2, b1, 2, c); quad(a0, b0, b3, a3, 2, c); quad(a3, b3, b2, a2, 2, c); quad(a0, a1, b1, b0, 2, c); quad(b0, b1, b2, b3, 2, c); quad(a0, a3, a2, a1, 2, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPush', new THREE.Float32BufferAttribute(push, 3)); g.setAttribute('aShape', new THREE.Float32BufferAttribute(which, 1)); g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 1));
  return g;
}

export function createLodestar({ air, world, fx, ruin, scene, heard = null }) {
  const U = air.uniforms, rnd = fx.rnd;
  const say = (what, o) => heard?.(what, o);
  const HASH = /* glsl */ `float lh(float n) { return fract(sin(n * 91.345 + 1.7) * 47453.5453); }`;

  // ---- the star's heart: a white bead, seen between the pieces of the ball when it has one ----
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.ShaderMaterial({
    uniforms: { uOn: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vW; void main() { vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uOn; varying vec3 vN; varying vec3 vW;
      void main() { float nv = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(mix(vec3(0.3, 1.5, 2.2), vec3(2.6, 2.9, 3.1), step(0.42, nv)) * uOn, 1.0); }`,
  }));

  // ---- the star as it is drawn: flat, facing the eye, redrawn fourteen times a second ----
  const star = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uOn: { value: 0 }, uT: { value: 0 }, uHeat: { value: 0 }, uPulse: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: AIR + HASH + /* glsl */ `
      varying vec2 vC; uniform float uOn; uniform float uT; uniform float uHeat; uniform float uPulse;
      // (noise round a circle: no seam where the angle comes round)
      float ring(float ang, float k, float s) { return aNoise(vec2(cos(ang), sin(ang)) * k + s); }
      void main() {
        // (in radii of the star; time in held drawings)
        float ts = floor(uT * 14.0) / 14.0, beat = lh(ts * 3.0);
        vec2 p = vC * 5.2; float r = length(p) / (1.0 + 0.07 * beat + 0.25 * uPulse), a = atan(p.y, p.x);
        // (everything winds round it, the inside faster than the outside)
        float sw = a - ts * 5.5 + 1.5 * log(r + 0.25), sw2 = a - ts * 3.2 + 2.1 * log(r + 0.4);
        // the body of deep blue, torn at the edge, with pieces of it come loose
        float bodyR = 2.0 + 2.2 * pow(ring(sw2, 2.1, ts * 6.0 + 3.0), 1.3) + 0.5 * ring(sw2 * 3.0, 2.0, ts * 9.0);
        float body = (1.0 - step(bodyR, r)) * step(0.3 * smoothstep(1.6, 3.2, r), aNoise(vec2(cos(sw2 * 2.0), sin(sw2 * 2.0)) * 2.2 + vec2(r * 1.1 + ts * 5.0, 9.0)));
        body = max(body, step(0.7, aNoise(p * 0.85 + vec2(ts * 5.0, -ts * 3.0))) * (1.0 - step(4.7, r)) * step(bodyR, r));
        // the tongues of cyan: petals of flame that trail the way it turns
        float petal = pow(ring(sw, 2.6, ts * 6.0 + 11.0), 1.4), tongueR = 1.55 + 1.9 * petal + 0.35 * ring(sw * 4.0, 2.2, ts * 10.0);
        float tongue = 1.0 - step(tongueR, r);
        // (and deep blue shows through them in streaks that follow the winding)
        float gap = step(aNoise(vec2(cos(sw * 2.0), sin(sw * 2.0)) * 1.8 + vec2(r * 1.25 - ts * 4.0, 5.0)), 0.3) * step(1.35, r);
        float pale = (1.0 - step(tongueR * 0.62, r)) * (1.0 - gap);
        // the heart: white, with a toothed rim
        float tooth = abs(fract(a * 11.0 / 6.2832 + lh(ts) * 3.0) - 0.5) * 2.0, heartR = 1.0 + 0.2 * tooth * (0.4 + 0.6 * ring(a, 2.0, ts * 13.0));
        float white = 1.0 - step(heartR, r);
        // dark cracks that crawl over the light
        float cn = aNoise(p * 1.05 + vec2(ts * 11.0, ts * 7.0)), crack = step(abs(cn - 0.5), 0.016) * step(aNoise(p * 0.45 - ts * 3.0), 0.46) * step(heartR, r) * step(r, tongueR * 1.25);
        vec3 col = vec3(0.0); float al = 0.0;
        col = mix(col, vec3(0.015, 0.09, 0.95), body); al = max(al, body * 0.82);
        col = mix(col, vec3(0.05, 1.05, 1.25) * 1.5, tongue * (1.0 - gap)); al = max(al, tongue);
        col = mix(col, vec3(0.5, 1.5, 1.6) * 1.5, pale);
        col = mix(col, vec3(0.0, 0.015, 0.16), crack);
        col = mix(col, vec3(3.0, 3.2, 3.4), white);
        // (and the heart's light spills over what is round it)
        col += vec3(0.7, 1.2, 1.5) * exp(-max(r - heartR, 0.0) * 2.2) * 1.3 * al;
        al *= uOn; if (al < 0.01) discard;
        gl_FragColor = vec4(col * al, al);
      }`,
  }));
  air.share(star.material);

  // ---- its light let out between the pieces: wedges of white, each standing for a drawing or two ----
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uOn: { value: 0 }, uT: { value: 0 }, uRay: { value: 0 }, uFlare: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vC; void main() { vC = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: HASH + /* glsl */ `
      varying vec2 vC; uniform float uOn; uniform float uT; uniform float uRay; uniform float uFlare;
      void main() {
        vec2 p = vC * 10.0; float r = length(p), a = atan(p.y, p.x), ts = floor(uT * 10.0);
        float f = (a + 3.14159) / 6.28318 * 17.0, cell = floor(f), u = fract(f) - 0.5;
        float h = lh(cell * 1.31 + ts * 7.7), len = 2.6 + 4.6 * lh(cell * 2.9 + ts * 3.1);
        float wide = (0.05 + 0.2 * lh(cell * 5.3 + ts)) * max(0.0, 1.0 - r / len);
        float ray = step(0.7, h) * step(abs(u), wide) * step(0.7, r);
        vec3 col = vec3(0.8, 0.97, 1.05) * ray * uRay + vec3(0.06, 0.3, 0.9) * exp(-r * 0.75) * uOn * 0.6;
        // (and a thin streak of it lies across the whole view, as a bright thing leaves on the eye)
        col += vec3(0.2, 0.5, 1.6) * exp(-abs(p.y) * 11.0) * exp(-abs(p.x) * 0.3) * (1.0 - smoothstep(8.0, 10.0, abs(p.x))) * uFlare;
        if (max(col.g, col.b) < 0.004) discard;
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));

  // ---- the air: flat white ribbons that go round it (and round the staff before it leaves), torn at the tail ----
  const ribG = new THREE.InstancedBufferGeometry();
  const rA = new THREE.InstancedBufferAttribute(new Float32Array(NR * 4), 4), rB = new THREE.InstancedBufferAttribute(new Float32Array(NR * 4), 4), rC = new THREE.InstancedBufferAttribute(new Float32Array(NR * 4), 4);
  {
    const SEG = 28, uv = [], idx = [];
    for (let i = 0; i <= SEG; i++) { uv.push(i / SEG, -1, i / SEG, 1); if (i < SEG) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    ribG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((SEG + 1) * 6), 3)); ribG.setAttribute('aUV', new THREE.Float32BufferAttribute(uv, 2)); ribG.setIndex(idx);
    ribG.setAttribute('aA', rA); ribG.setAttribute('aB', rB); ribG.setAttribute('aC', rC); ribG.instanceCount = NR;
  }
  const ribbons = new THREE.Mesh(ribG, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec2 aUV; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; varying vec2 vUV; varying vec2 vS;
      void main() {
        // (aA: what it goes round, and how far out; aB: the axis it goes round, and how far round its head is; aC: how long, how wide, how plainly seen, and which it is)
        vec3 ax = normalize(aB.xyz), e1 = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), e2 = cross(ax, e1);
        float ang = aB.w - (1.0 - aUV.x) * aC.x, rad = aA.w * (1.0 + 0.3 * (1.0 - aUV.x));
        vec3 c = aA.xyz + (cos(ang) * e1 + sin(ang) * e2) * rad, along = -sin(ang) * e1 + cos(ang) * e2;
        vec3 side = normalize(cross(along, cameraPosition - c) + vec3(1e-5, 0.0, 0.0));
        c += side * aUV.y * aC.y * pow(aUV.x, 0.7) * (1.0 - pow(aUV.x, 6.0));
        vUV = aUV; vS = aC.zw; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0);
      }`,
    fragmentShader: AIR + /* glsl */ `
      varying vec2 vUV; varying vec2 vS;
      void main() {
        if (vS.x < 0.01) discard;
        // (a ragged edge, and a tail torn into strips)
        if (abs(vUV.y) > 1.0 - 0.4 * aNoise(vec2(vUV.x * 8.0 + vS.y * 31.0, vS.y * 7.0))) discard;
        if (aNoise(vec2(vUV.x * 5.0 + vS.y * 17.0, vUV.y * 2.6 + vS.y * 3.0)) < 0.5 * (1.0 - vUV.x)) discard;
        gl_FragColor = vec4(vec3(1.3, 1.5, 1.75), vS.x);
      }`,
  }));
  air.share(ribbons.material);
  const rib = [];
  for (let i = 0; i < NR; i++) rib.push({ t: 9, T: 0.5, ax: V(0, 1, 0), ph: 0, sp: 6, span: 1.6, w: 0.5, rad: 5, shrink: 0, round: 'C', up: 0, a: 0.6 });

  // ---- the pieces ----
  const geo = shapes();
  const kindA = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 3), 3), hitAt = new THREE.InstancedBufferAttribute(new Float32Array(POOL).fill(-99), 1);
  geo.setAttribute('aKind', kindA); geo.setAttribute('aHit', hitAt);
  const p0A = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4), p1A = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4), p2A = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4);
  geo.setAttribute('aP0', p0A); geo.setAttribute('aP1', p1A); geo.setAttribute('aP2', p2A);
  const slabA = new THREE.InstancedBufferAttribute(new Float32Array(POOL * 4), 4); geo.setAttribute('aSlab', slabA);
  const NEAR_EYE = { value: 0 };
  const SHARD = /* glsl */ `
    attribute vec3 aPush; attribute float aShape; attribute float aCorner; attribute vec3 aKind; attribute float aHit; attribute vec4 aP0; attribute vec4 aP1; attribute vec4 aP2; attribute vec4 aSlab;
    varying vec3 vW; varying vec3 vL; varying vec3 vKind; varying float vHit;
    uniform float uLine; uniform float uNear;
    void main() {
      // (where asked (the duel's): a piece that comes within uNear of the eye is not drawn, so that one flying past
      // whoever it is led into does not fill all they see)
      if (uNear > 0.0 && distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition) < uNear) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      // (only the corners of the shape this piece is are drawn; the others are drawn at no size)
      float mine = step(abs(aShape - aKind.x), 0.5); mat3 m = mat3(instanceMatrix); float s2 = dot(m[0], m[0]);
      vec3 P = position, push = aPush;
      if (aCorner > -0.5) {
        // (a plate: this corner of its own six)
        vec2 c = aCorner < 0.5 ? aP0.xy : aCorner < 1.5 ? aP0.zw : aCorner < 2.5 ? aP1.xy : aCorner < 3.5 ? aP1.zw : aCorner < 4.5 ? aP2.xy : aCorner < 5.5 ? aP2.zw : vec2(0.0);
        P = vec3(c.x * position.x, position.y, c.y * position.x); push = normalize(vec3(P.x, (position.y + 0.5) * 2.0, P.z) + vec3(1e-5, 0.0, 0.0));
        if (aSlab.z > 0.5 && aCorner < 5.5) {
          // (one of a slab of several: it narrows below toward the slab's middle, not its own, and so does its dark line stand out from that; the same for every plate that has this corner)
          vec2 rel = c - aSlab.xy; float l = max(length(rel), 1e-4), low = step(position.y, -0.5), h = fract(sin(dot(floor(rel * 3.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453);
          vec2 b = c - rel / l * min(l * 0.5, 0.25 + 0.5 * h) * low;
          P = vec3(b.x, mix(position.y, -(0.8 + 0.2 * fract(h * 7.31)), low), b.y);
          float isShared = mod(floor(aSlab.w / exp2(aCorner) + 0.001), 2.0);
          push = normalize(vec3(rel.x, mix(1.0 - isShared, -1.0, low), rel.y) + vec3(1e-5, 0.0, 0.0));
        }
      }
      vL = aSlab.z > 0.5 ? P - vec3(aSlab.x, 0.0, aSlab.y) : P; vKind = aKind; vHit = aHit;
      vec4 w = modelMatrix * instanceMatrix * vec4(P * mine, 1.0);
      // (the dark line round it: the same piece a little bigger, seen from inside)
      w.xyz += normalize(m * push + vec3(1e-6)) * uLine * mine * step(1e-6, s2) * (0.03 + 0.0035 * distance(cameraPosition, w.xyz));
      vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const shardMat = new THREE.ShaderMaterial({
    uniforms: { uBall: { value: new THREE.Vector4(0, -999, 0, 1) }, uGlow: { value: 0 }, uLine: { value: 0 }, uNear: NEAR_EYE },
    vertexShader: SHARD,
    fragmentShader: AIR + GROUND + /* glsl */ `
      uniform vec4 uBall; uniform float uGlow; varying vec3 vW; varying vec3 vL; varying vec3 vKind; varying float vHit;
      void main() {
        // (every face is flat: which way it faces is read from how it lies)
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, cameraPosition - vW) < 0.0) n = -n;
        vec3 nl = normalize(cross(dFdx(vL), dFdy(vL)) + vec3(1e-9));
        // what it is made of: 0 a plate with its grass on top, 1 earth, 2 pale stone, 3 dark wood
        float top = step(vKind.x, 0.5) * step(-0.003, vL.y) * step(vKind.y, 0.5);
        vec3 green = mix(uG1, uG2, vKind.z) * (0.75 + 0.25 * step(0.5, aNoise3(vL * 2.0 + vKind.z * 9.0)));
        vec3 earth = uEarth * mix(vec3(0.36, 0.28, 0.2), vec3(0.6, 0.48, 0.34), step(0.5, aNoise3(vec3(vL.x * 1.3, vL.y * 5.0, vL.z * 1.3) + vKind.z * 17.0)));
        vec3 stone = mix(vec3(0.5, 0.52, 0.55), vec3(0.72, 0.74, 0.76), step(0.3, n.y));
        vec3 wood = vec3(0.16, 0.11, 0.07);
        vec3 albedo = vKind.y > 2.5 ? wood : vKind.y > 1.5 ? stone : earth; albedo = mix(albedo, green, top);
        vec3 col = lit(albedo, max(dot(n, uSun), 0.0), 0.45 + 0.55 * n.y);
        // (the star's light on it, in three flat steps: what faces it burns pale, what is turned from it goes dark against it)
        vec3 toC = uBall.xyz - vW; float d = length(toC), f = dot(n, toC / max(d, 0.001)), near = 1.0 / (1.0 + (d * d) / (uBall.w * uBall.w * 7.0));
        float band = 0.45 * step(0.02, f) + 0.55 * step(0.5, f);
        col = col * (1.0 + 1.1 * min(uGlow, 1.0)) + albedo * vec3(0.1, 0.16, 0.3) * uGlow;
        col *= 1.0 - 0.5 * uGlow * near * (1.0 - band);
        col += min(uGlow, 1.2) * (vec3(0.45, 1.25, 2.3) * band * (0.5 + 1.5 * near) + top * vec3(0.3, 1.25, 1.75) * 0.5);
        // (in the ball its light is all through it: each face one flat tone of it, from white to the deep of the blue, as cut glass with a lamp behind)
        float face = abs(nl.y) > 0.7 ? (nl.y > 0.0 ? 7.0 : 8.0) : floor(atan(nl.z, nl.x) / 1.0472 + 0.5); float fh = fract(sin(face * 12.9898 + vKind.z * 43.0) * 43758.5453);
        vec3 tone = fh < 0.26 ? vec3(0.015, 0.07, 0.62) : fh < 0.56 ? vec3(0.07, 0.42, 1.55) : fh < 0.84 ? vec3(0.35, 1.2, 2.05) : vec3(1.5, 2.05, 2.35);
        tone = mix(tone, wood * 0.3 + vec3(0.0, 0.02, 0.2), step(2.5, vKind.y) * 0.85);
        col = mix(col, tone * (0.9 + 0.8 * uGlow), step(-50.0, vHit) * min(1.0, uGlow) * 0.9);
        // (and for a moment after it strikes the ball, light stands on it)
        float fresh = exp(-max(uNow - vHit, 0.0) * 6.0) * step(vHit - 0.01, uNow);
        gl_FragColor = vec4(air(col, vW) + vec3(0.5, 1.1, 1.5) * fresh * 0.7, 1.0);
      }`,
  });
  air.share(shardMat);
  const lineMat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { uLine: { value: 1 }, uNear: NEAR_EYE }, vertexShader: SHARD, fragmentShader: /* glsl */ `void main() { gl_FragColor = vec4(0.004, 0.012, 0.07, 1.0); }` });
  const shards = new THREE.InstancedMesh(geo, shardMat, POOL), lines = new THREE.InstancedMesh(geo, lineMat, POOL);
  lines.instanceMatrix = shards.instanceMatrix;
  for (const m of [shards, lines]) { m.frustumCulled = false; m.count = 0; m.castShadow = false; m.receiveShadow = false; scene.add(m); }
  for (const m of [heart, star, rays, ribbons]) { m.visible = false; m.frustumCulled = false; scene.add(m); }
  const dG = new THREE.InstancedBufferGeometry();
  const d0A = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4), d1A = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4);
  dG.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); dG.setIndex([0, 1, 2, 0, 2, 3]); dG.setAttribute('aD0', d0A); dG.setAttribute('aD1', d1A); dG.instanceCount = ND;
  const dustM = new THREE.Mesh(dG, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uOut: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aD0; attribute vec4 aD1; varying vec2 vP; varying vec3 vD; varying vec3 vW;
      void main() {
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = aD0.xyz + (right * position.x + up * position.y * aD1.w) * aD0.w * step(0.0001, aD1.x) * step(aD1.x, 0.9999);
        w += vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * aD1.y * 2.4;
        vP = position.xy; vD = aD1.xyz; vW = w; vec4 cp = projectionMatrix * viewMatrix * vec4(w, 1.0), cq = projectionMatrix * viewMatrix * vec4(w + normalize(cameraPosition - w) * 1.6, 1.0); cp.z = cq.z / cq.w * cp.w; gl_Position = cp;
      }`,
    fragmentShader: AIR + HASH + /* glsl */ `
      uniform float uOut; varying vec2 vP; varying vec3 vD; varying vec3 vW;
      void main() {
        float age = vD.x; if (age <= 0.0 || age >= 1.0) discard;
        float sd = vD.y * 61.0, ts = floor(uNow * 8.0);
        vec2 p = vP * 1.04 + 0.025 * vec2(lh(ts + sd) - 0.5, lh(ts * 1.3 + sd) - 0.5);
        p += 0.16 * (vec2(aNoise(p * 2.7 + sd), aNoise(p * 2.7 + sd + 19.0)) - 0.5);
        // (a cloud of it is a handful of rounds, and the light on it a smaller round in each; it shrinks, and is eaten through, as it goes)
        float shrink = 1.0 - 0.7 * smoothstep(0.55, 1.0, age), in1 = 0.0, in2 = 0.0;
        for (int i = 0; i < 7; i++) {
          float fi = float(i);
          vec2 c = (vec2(lh(sd + fi * 1.9), lh(sd + fi * 4.3 + 7.0)) - 0.5) * vec2(1.2, 0.86);
          float rad = (0.24 + 0.24 * lh(sd + fi * 7.7 + 3.0)) * shrink;
          in1 = max(in1, step(length(p - c), rad));
          in2 = max(in2, step(length(p - c - vec2(-0.12, 0.3) * rad), rad * 0.8));
        }
        if (in1 < 0.5) discard;
        if (aNoise(p * 2.6 + sd) < (age - 0.42) * 1.5) discard;
        vec3 albedo = mix(vec3(0.47, 0.52, 0.68), vec3(0.9, 0.92, 0.97), in2) * mix(1.0, 0.78, vD.z);
        gl_FragColor = vec4(mix(air(lit(albedo, 0.75, 0.9), vW), mix(vec3(0.95, 1.6, 2.8), vec3(1.45, 1.95, 2.8), in2), uOut), 1.0);
      }`,
  }));
  air.share(dustM.material); dustM.frustumCulled = false; dustM.visible = false; scene.add(dustM);
  const dust = []; let dustAt = 0, dustLive = 0;
  for (let i = 0; i < ND; i++) dust.push({ on: false, p: V(), v: V(), t: 0, T: 1, s0: 1, s1: 2, seed: 0, tone: 0, flat: 1, drawn: 0 });
  /** A puff of the dust: where, how it goes, how big it begins and ends, how long it lasts. */
  function puff(x, y, z, vx, vy, vz, s0, s1, life, tone = Math.random(), drawn = 0, flat = 0.62 + 0.3 * Math.random()) {
    if (Math.hypot(x - eyeAt.x, y - eyeAt.y, z - eyeAt.z) < 12 + s1) return;
    const d = dust[dustAt]; dustAt = (dustAt + 1) % ND;
    d.on = true; d.p.set(x, y, z); d.v.set(vx, vy, vz); d.t = 0; d.T = life; d.s0 = s0; d.s1 = s1; d.seed = ((dustAt * 5) % 16 + 0.5 * Math.random()) / 16; d.tone = tone; d.flat = flat; d.drawn = drawn;
  }
  function dust_(dt) {
    let any = false;
    for (let i = 0; i < ND; i++) {
      const d = dust[i];
      if (!d.on) { if (d1A.getX(i) !== 0) { d1A.setX(i, 0); any = true; } continue; }
      d.t += dt; const k = d.t / d.T;
      if (k >= 1) { d.on = false; d1A.setX(i, 0); any = true; continue; }
      d.v.multiplyScalar(Math.exp(-dt * 2.4));
      // (while the star is out, what is near it of the dust is drawn up toward it)
      if (d.drawn > 0 && phase === 'out') { tA.subVectors(C, d.p); const l = tA.length() || 1; d.v.addScaledVector(tA, (d.drawn * 22 * dt) / l); }
      d.p.addScaledVector(d.v, dt);
      const size = d.s0 + (d.s1 - d.s0) * (1 - (1 - k) * (1 - k));
      d0A.setXYZW(i, d.p.x, d.p.y, d.p.z, size); d1A.setXYZW(i, Math.max(0.001, k), d.seed, d.tone, d.flat); any = true;
    }
    dustLive = dust.some((d) => d.on) ? 1 : 0; dustM.visible = dustLive > 0; dustM.material.uniforms.uOut.value = dark;
    if (any) { d0A.needsUpdate = true; d1A.needsUpdate = true; }
  }
  star.renderOrder = 8; ribbons.renderOrder = 9; rays.renderOrder = 10;

  // ---- what it is, from moment to moment ----
  const C = V(), G = V(), goal = V(), vel = V(), tipAt = V(), feet = V(), lastDig = V(0, -999, 0), axis = V(0.28, 1, 0.18).normalize(), Qm = new THREE.Quaternion(), Qi = new THREE.Quaternion();
  const pull = { x: 0, y: 0, z: 0, pull: 0, swirl: 0.9, kill: 1, range: 60 };
  const light = { x: 0, y: -999, z: 0, r: 30, c: [0.3, 1.05, 2.5], power: 0 };
  let seed0 = 0, sheetT = 0, stonesWas = 0, wakeT = 0, breakT = -1, launched = 0, flow = 0;
  const taken = new Set(), eyeAt = V();
  // (`most`: the biggest the ball gets, m: the sandbox's own unless it is asked for smaller, as the duel does)
  let near = 0, most = RMAX, tears = true;
  let phase = 'idle', held = 0, age = 0, since = 0, clock = 0, turn = 0, vol = 0, Rs = ORB, R = ORB, pack = LOOSE, heat = 0, stones = 0, debt = 0, tick = 0, pits = 0, warming = 0, dugAt_ = -9, struck = false, lowNow = 0;
  /** For the page: the frames of the instant it bursts (page.js `nova`), in the cold colours. Light and dark by turns, then flat tones, a blink of white, and back. */
  const NOVA = [1, 2, 1, 2, 3, 3, 4, 3, 5, 5], LEAVES = [1, 2, 1, 2, 3, 4], nova = { on: false, mode: 0, k: 0, frame: 0, at: new THREE.Vector2(0.5, 0.5), r: 0.1, cold: 1 }; let novaT = -1, seq = NOVA;
  let dark = 0, shake = 0, tremble = 0, fov = 0, pace = 1, ink = 0, inkT = 9, inkN = 0, stop = 0, thud = 0, flare = 0, ring = 9, on = 0;
  const pool = [], free = [], X = V(1, 0, 0), Y = V(0, 1, 0), tA = V(), tB = V(), tC = V(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), M = new THREE.Matrix4(), S = V();
  for (let i = POOL - 1; i >= 0; i--) free.push(i);
  let used = 0;
  const radiusOf = () => Math.min(most, Math.cbrt(ORB ** 3 + (3 * (vol + stones * 0.4)) / (4 * Math.PI)));
  /** How far out a thing is drawn that is so far out in the ball packed tight. */
  const out = (r) => ORB + (r - ORB) * pack;

  /** A place in the ball for the next piece: of eight tried about where it comes in, the one furthest from its neighbours. */
  function seat(toward) {
    let best = null, bestD = -2;
    for (let n = 0; n < 8; n++) {
      tA.set(toward.x + rnd(1.3), toward.y + rnd(1.3), toward.z + rnd(1.3)).normalize();
      let near = 2;
      for (const s of pool) if (s && s.on && (s.mode === 'dock' || s.mode === 'land') && s.rad > Rs * 0.5) { const d = 1 - tA.dot(s.u); if (d < near) near = d; }
      if (near > bestD) { bestD = near; best = tA.clone(); }
    }
    return best;
  }

  /** A piece comes out of the world at (x, z): which shape, so big, coming loose after so long. */
  function tear(x, z, size, shape, wait, dug, y0 = null, cell = null) {
    // (where it may take nothing of the ground (a duel's): nothing is torn up for it)
    if (!tears) return null;
    let i = free.pop();
    if (i === undefined) {
      // (none left: the one that has lain longest where an earlier one dropped it; or the one deepest in the ball)
      let pick = null;
      for (const s of pool) if (s && s.on && s.mode === 'rest' && (!pick || s.born < pick.born)) pick = s;
      if (!pick) for (const s of pool) if (s && s.on && s.mode === 'dock' && (!pick || s.rad < pick.rad)) pick = s;
      if (!pick) return false;
      i = pick.i; pick.on = false;
    }
    const y = y0 ?? world.ground(x, z), turf = world.grassAt(x, z) > 0.3 && !dug;
    const stuff = cell?.stuff ?? (shape === 2 ? 3 : shape === 1 ? (Math.random() < 0.6 ? 2 : 1) : turf ? 0 : Math.random() < 0.4 ? 2 : 1);
    const s = pool[i] ?? (pool[i] = { i, u: V(), p: V(), v: V(), q: new THREE.Quaternion(), ql: new THREE.Quaternion(), qt: new THREE.Quaternion(), ax: V(), q0: new THREE.Quaternion() });
    Object.assign(s, { on: true, gone: false, mode: 'wrench', t: cell ? -wait : 0, T: cell ? 0.34 + 0.26 * Math.random() : wait, cell: !!cell, base: cell ? 0.78 : 1, lift: 0.6 + 0.6 * Math.random(), born: clock, shape, size, whole: false, lead: null, tip: 1, jx: 0, jz: 0, spin: 2 + 6 * Math.random(), yaw: Math.random() * 6.283, sc: 1, hit: 9, rad: 0, bounced: 0, roll: Math.random() * 6.283,
      // (a third of them go round the ball for a while before they go in, and some for as long as it lasts)
      ring: Math.random() < 0.45 ? 1.5 + 3.4 * Math.random() : 0, loose: Math.random() < 0.3 ? 99 : 0.8 + 2.6 * Math.random() });
    if (shape === 0) { s.wide = 2; s.long = 2; s.thick = cell ? cell.thick : 0.5; }
    else if (shape === 1) { s.wide = size * (0.5 + 0.6 * Math.random()); s.long = size * (0.5 + 0.6 * Math.random()); s.thick = size * (0.6 + 0.8 * Math.random()); }
    else { s.wide = size * (1.6 + 1.6 * Math.random()); s.long = size * (0.1 + 0.08 * Math.random()); s.thick = size * (0.05 + 0.04 * Math.random()); }
    if (s.ring > 0 && shape === 1) { s.wide *= 0.6; s.long *= 0.6; s.thick *= 0.7; }
    if (s.ring > 0 && cell) s.base = 0.5;
    s.p.set(x, y - (shape === 0 ? 0.02 : s.thick * 0.3), z); s.v.set(0, 0, 0); s.ax.set(rnd(1), rnd(1), rnd(1)).normalize(); s.q.setFromAxisAngle(Y, s.yaw); s.q0.copy(s.q);
    if (cell) { s.p.y = y + cell.up; s.q.copy(cell.q); s.q0.copy(cell.q); const c = cell.c; p0A.setXYZW(i, c[0], c[1], c[2], c[3]); p1A.setXYZW(i, c[4], c[5], c[6], c[7]); p2A.setXYZW(i, c[8], c[9], c[10], c[11]); p0A.needsUpdate = p1A.needsUpdate = p2A.needsUpdate = true; }
    kindA.setXYZ(i, shape, stuff, cell?.tone ?? Math.random()); kindA.needsUpdate = true;
    { const sl = cell?.slab; if (sl) slabA.setXYZW(i, sl[0], sl[1], 1, sl[2]); else slabA.setXYZW(i, 0, 0, 0, 0); slabA.needsUpdate = true; } hitAt.setX(i, -99); hitAt.needsUpdate = true;
    used = Math.max(used, i + 1); shards.count = lines.count = used;
    return s;
  }

  /** The ground breaks, all of it within so far of (x, z), into plates that fit one another as the pieces of a broken
   *  pane do; and is hollowed under them. They lie where they were for a moment, cracked across, and then come up: the
   *  nearest first. Says how many. */
  const OFF = [[1, 1], [0, 2], [-1, 1], [-1, -1], [0, -2], [1, -1]], NB = [[2, 0], [-2, 0], [1, 3], [-1, 3], [1, -3], [-1, -3]], UX = H * 0.866, UZ = H * 0.5;
  const jit = (ix, iz, k) => { const a = Math.sin(ix * 127.1 + iz * 311.7 + k * 74.7 + seed0) * 43758.5453; return (a - Math.floor(a) - 0.5) * 0.86 * H; };
  /** The lattice is not even: every point of it is moved by a slow wave that lies on the land (the same wherever it is asked, so that what breaks later fits what broke before), which squeezes the plates here and draws them out there. */
  const bend = (px, pz, k) => (k ? 0.9 * Math.sin(px * 0.57 - pz * 0.21 + seed0 * 1.3 + 2) + 0.25 * Math.sin(pz * 1.19 + px * 0.6 + seed0 * 3.1) : 0.9 * Math.sin(pz * 0.57 + px * 0.21 + seed0) + 0.25 * Math.sin(px * 1.19 - pz * 0.6 + seed0 * 2.3));
  /** For measuring (shots/work/lap/lodestar-hitch.mjs): the milliseconds each part of it has taken so far. */
  const cost = { tell: 0, crack: 0, dig: 0, draw: 0, dust: 0, air: 0, show: 0, stones: 0 }, now = () => performance.now();
  function crack(x, z, r, depth, wave, always = false) { const t = now(), n = crack_(x, z, r, depth, wave, always); cost.crack += now() - t; return n; }
  function crack_(x, z, r, depth, wave, always = false) {
    if (!tears) return 0;
    const made = [], at = new Map();
    for (let rr = Math.floor((z - r) / (3 * UZ)); rr <= Math.ceil((z + r) / (3 * UZ)); rr++) {
      for (let q = Math.floor(((x - r) / UX - rr) / 2); q <= Math.ceil(((x + r) / UX - rr) / 2); q++) {
        const ix = 2 * q + rr, iz = 3 * rr, cx = ix * UX, cz = iz * UZ, d = Math.hypot(cx - x, cz - z);
        if (d > r || Math.hypot(cx - feet.x, cz - feet.z) < 4.2 || mapDistance(world, cx, cz) < 6) continue;
        const key = ix * 4096 + iz; if (taken.has(key)) continue;
        const y = world.ground(cx, cz); if (y < waterLevel(world, cx, cz) + 0.25) continue;
        taken.add(key);
        const m = { ix, iz, cx, cz, x: cx, z: cz, y, d, dug: (world.dugAt?.(cx, cz) ?? 0) < -0.3, slab: null }; made.push(m); at.set(key, m);
      }
    }
    // (neighbours are left whole together: slabs of all sizes and shapes, a few of them great, cracked only round the outside; the least of them where it struck)
    const slabs = [];
    for (const m of made.slice().sort(() => Math.random() - 0.5)) {
      if (m.slab) continue;
      const far = Math.min(1, m.d / r), want = Math.random() < 0.2 ? 1 : 2 + Math.floor(Math.pow(Math.random(), 1.4) * 6 * (0.35 + 0.65 * far));
      const g = { cells: [m] }; m.slab = g; slabs.push(g);
      const a = Math.random() * 3.1416, ax = Math.cos(a), az = Math.sin(a), long = Math.random() < 0.5;
      while (g.cells.length < want) {
        let best = null, score = -1;
        for (const c of g.cells) for (const o of NB) {
          const n = at.get((c.ix + o[0]) * 4096 + c.iz + o[1]); if (!n || n.slab) continue;
          const sc = Math.random() + (long ? 0.8 * Math.abs((n.cx - m.cx) * ax + (n.cz - m.cz) * az) / H : 0);
          if (sc > score) { score = sc; best = n; }
        }
        if (!best) break;
        best.slab = g; g.cells.push(best);
      }
    }
    for (const g of slabs) {
      const n = g.cells.length, share = new Map(); let sx = 0, sz = 0, sy = 0;
      for (const m of g.cells) {
        // (each corner is where three plates meet, and is moved the same for all three)
        const w = m.w = new Float32Array(12); let mx = 0, mz = 0;
        for (let k = 0; k < 6; k++) { const jx = m.ix + OFF[k][0], jz = m.iz + OFF[k][1], ck = jx * 4096 + jz; w[k * 2] = jx * UX + jit(jx, jz, 0) + bend(jx * UX, jz * UZ, 0); w[k * 2 + 1] = jz * UZ + jit(jx, jz, 1) + bend(jx * UX, jz * UZ, 1); mx += w[k * 2] / 6; mz += w[k * 2 + 1] / 6; share.set(ck, (share.get(ck) ?? 0) + 1); }
        m.x = mx; m.z = mz; m.y = world.ground(mx, mz); sx += mx / n; sz += mz / n; sy += m.y / n;
      }
      g.x = sx; g.z = sz; g.d = Math.hypot(sx - x, sz - z); g.rad = 0;
      for (const m of g.cells) {
        // (each about its own middle; and the slab a hand short of the next all round: the cracks)
        const c = m.c = new Float32Array(12); m.bits = 0;
        for (let k = 0; k < 6; k++) { const px = m.w[k * 2] - sx, pz = m.w[k * 2 + 1] - sz, l = Math.hypot(px, pz) || 1, f = 1 - 0.07 / l; c[k * 2] = sx + px * f - m.x; c[k * 2 + 1] = sz + pz * f - m.z; if (n > 1 && share.get((m.ix + OFF[k][0]) * 4096 + m.iz + OFF[k][1]) > 1) m.bits |= 1 << k; }
        g.rad = Math.max(g.rad, Math.hypot(m.x - sx, m.z - sz) + H * 0.9);
      }
      // (it lies as the ground lay, all but: tipped a little, and a little proud of it or sunk)
      const e = Math.max(1.2, g.rad * 0.6), nx = world.ground(sx - e, sz) - world.ground(sx + e, sz), nz = world.ground(sx, sz - e) - world.ground(sx, sz + e);
      tA.set(nx, 2 * e, nz).normalize(); g.q = new THREE.Quaternion().setFromUnitVectors(Y, tA); qA.setFromAxisAngle(tB.set(rnd(1), 0, rnd(1)).normalize(), rnd(0.035) / Math.max(1, g.rad / 1.6)); g.q.premultiply(qA);
      g.y = n > 1 ? sy : g.cells[0].y; g.up = 0.02 + 0.07 * Math.random(); g.thick = (0.34 + 0.4 * Math.random()) * (n > 1 ? 1 + 0.12 * n : 1);
    }
    slabs.sort((g, h) => g.d - h.d);
    all: for (const g of slabs) {
      const n = g.cells.length, wait = wave + g.d / 34 + 0.06 * Math.random(), tone = Math.random();
      // (the plate nearest its middle leads, and the others go as it goes until the slab breaks)
      g.cells.sort((m, o) => Math.hypot(m.x - g.x, m.z - g.z) - Math.hypot(o.x - g.x, o.z - g.z));
      const first = g.cells[0], stuff = n > 1 ? (world.grassAt(g.x, g.z) > 0.3 && !first.dug ? 0 : Math.random() < 0.4 ? 2 : 1) : undefined;
      let L = null;
      for (const m of g.cells) {
        tA.set(m.x - g.x, 0, m.z - g.z).applyQuaternion(g.q);
        const s = tear(g.x + tA.x, g.z + tA.z, 2 * H, 0, wait, m.dug, g.y + tA.y, { c: m.c, q: g.q, up: g.up, thick: g.thick, stuff, tone: n > 1 ? tone : undefined, slab: n > 1 ? [g.x - m.x, g.z - m.z, m.bits] : null });
        if (!s) break all;
        if (n === 1) break;
        if (!L) { L = s; s.whole = true; s.tip = Math.min(1, 2.2 / g.rad); s.spin *= 0.35; s.splitAt = 0.08 + 0.42 * Math.random(); s.rad0 = g.rad; }
        else { s.mode = 'ride'; s.lead = L; (s.rel ?? (s.rel = V())).set(m.x - first.x, 0, m.z - first.z); }
      }
    }
    if (world.digs && (made.length || always)) { const t = now(); world.dig(x, z, r, depth, { lip: 0, rays: 0, spread: 1.6, later: true }); cost.dig += now() - t; }
    // (dust stands in the cracks at once)
    for (let k = 2; k < made.length; k += 6) { const m = made[k]; puff(m.x + rnd(1), m.y + 0.3, m.z + rnd(1), rnd(1.5), 1 + 1.5 * Math.random(), rnd(1.5), 0.3, 0.8 + 0.9 * Math.random(), 0.5 + 0.5 * Math.random(), Math.random(), 0.8, 0.5 + 0.2 * Math.random()); }
    return made.length;
  }

  /** A slab breaks along the lines it had in it: a blink of light on the break, chips, and small pieces of it that go with the rest. */
  const riders = [], tD = V();
  function split(L) {
    L.whole = false; L.spin = 2 + 6 * Math.random(); slabA.setXYZW(L.i, 0, 0, 0, 0); slabA.needsUpdate = true;
    const w = L.rad0;
    fx.spawn({ kind: 6, x: L.p.x, y: L.p.y, z: L.p.z, life: 0.1, size: [w * 0.7, w * 1.9], colour: [0.6, 0.95, 1], alpha: 0.45 });
    for (let n = 0; n < 6; n++) fx.spawn({ kind: 4, x: L.p.x + rnd(w * 0.5), y: L.p.y + rnd(0.4), z: L.p.z + rnd(w * 0.5), vx: L.v.x * 0.6 + rnd(7), vy: L.v.y * 0.6 + rnd(7), vz: L.v.z * 0.6 + rnd(7), life: 0.5 + 0.7 * Math.random(), size: [0.14 + 0.22 * Math.random(), 0.1 + 0.14 * Math.random()], colour: Math.random() < 0.5 ? [0.75, 0.8, 0.9] : [0.1, 0.12, 0.2], drag: 1.4, rot: Math.random() * 6.283, spin: rnd(16) });
    for (let n = 0; n < 2; n++) tear(L.p.x + rnd(w * 0.5), L.p.z + rnd(w * 0.5), 0.35 + 0.5 * Math.random(), 1, 0.02, true, L.p.y + rnd(0.4));
  }
  /** One plate of a slab, from now on its own way: thrown a little out from where the slab's middle was. */
  function part(s, L) {
    tD.subVectors(s.p, L.p); if (tD.lengthSq() < 1e-4) tD.set(rnd(1), 0, rnd(1)); tD.normalize();
    s.mode = 'fly'; s.lead = null; s.t = L.on && L.mode !== 'wrench' ? L.t * 0.5 : 0; s.v.copy(L.v).addScaledVector(tD, 1.5 + 4 * Math.random()); s.v.x += rnd(1.5); s.v.y += rnd(2.5); s.v.z += rnd(1.5);
    slabA.setXYZW(s.i, 0, 0, 0, 0); slabA.needsUpdate = true;
  }

  /** A stick of what was built: long and thin, out in the air about it already, to go round it pointing at it. */
  function stick(x, y, z) {
    const s = tear(x, z, 1, 2, 0, true, y);
    if (!s) return;
    s.wide = 2.2 + 3.4 * Math.random(); s.long = 0.06 + 0.07 * Math.random(); s.thick = 0.05 + 0.05 * Math.random(); s.mode = 'fly'; s.t = 0; s.p.y = y; s.v.set(rnd(3), rnd(3), rnd(3));
    s.ring = 1.15 + 1.3 * Math.random(); s.loose = 0.8 + 2.6 * Math.random();
  }

  /** Where the next piece of land comes from: somewhere under and about it, never under their feet nor out of the lake. */
  function site(reach, to) {
    for (let n = 0; n < 8; n++) {
      const a = Math.random() * 6.283, d = reach * Math.sqrt(0.02 + 0.98 * Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d;
      if (Math.hypot(x - feet.x, z - feet.z) < 3.5 || mapDistance(world, x, z) < 6) continue;
      if (world.ground(x, z) < waterLevel(world, x, z) + 0.25) continue;
      return to.set(x, d, z);
    }
    return null;
  }
  /** Whether something built, or a tree, stands near (x, z): there, more of what comes loose is board and beam. */
  function built(x, z) {
    if (world.nearTrees) {
      for (const tree of world.nearTrees(x, z, 10)) {
        if (tree.id % 3 === 1 && Math.abs(tree.x - x) < 7 && Math.abs(tree.z - z) < 7) return true;
      }
    } else {
      for (let t = 1; t < world.trees.length; t += 3) { const tree = world.trees[t]; if (Math.abs(tree.x - x) < 7 && Math.abs(tree.z - z) < 7) return true; }
    }
    return (ruin?.near?.(x, z, 9) ?? false);
  }

  /** A ribbon of air is begun again: round the staff, round the star, or along the ground to the place under it. */
  function whip(r, i) {
    r.t = 0; r.ph = Math.random() * 6.283; r.seed = Math.random();
    if (phase === 'wind') { r.round = 'C'; r.up = 0; r.ax.set(rnd(0.6), 1, rnd(0.6)).normalize(); r.rad = 0.5 + 1.3 * Math.random(); r.w = 0.07 + 0.16 * Math.random(); r.sp = (Math.random() < 0.5 ? -1 : 1) * (11 + 8 * Math.random()); r.span = 1.6 + 1.6 * Math.random(); r.T = 0.25 + 0.25 * Math.random(); r.shrink = 1.5; r.a = 0.7; return; }
    if (i % 4 === 1 && (age < 1.1 || flare > 0.3)) {
      // (one that passes close before the eye, right across what is seen)
      tA.subVectors(eyeAt, C); const D = tA.length() || 1; tA.multiplyScalar(1 / D);
      r.round = 'C'; r.up = 0; r.ax.crossVectors(tA, tB.set(rnd(1), rnd(1), rnd(1))).normalize(); if (r.ax.lengthSq() < 0.5) r.ax.set(0, 1, 0);
      r.rad = Math.max(R + 3, (D - 5 - 7 * Math.random()) / 1.15); r.w = 0.45 + 0.8 * Math.random(); r.T = 0.45 + 0.4 * Math.random(); r.span = Math.min(2.2, (9 + 12 * Math.random()) / r.rad); r.shrink = 0.1; r.a = 0.34;
      r.sp = (Math.random() < 0.5 ? -1 : 1) * (26 + 22 * Math.random()) / r.rad;
      // (its head comes by the eye halfway through)
      tB.crossVectors(r.ax, Math.abs(r.ax.y) < 0.9 ? Y : X).normalize(); tC.crossVectors(r.ax, tB);
      r.ph = Math.atan2(tA.dot(tC), tA.dot(tB)) - r.sp * r.T * 0.5 + 0.5 * r.span;
    } else if (i % 3 === 0 && lowNow > 0.2) {
      // (along the ground, winding in to the place under it)
      r.round = 'G'; r.up = 0.35 + 0.5 * Math.random(); r.ax.set(rnd(0.08), 1, rnd(0.08)).normalize(); r.rad = 6 + (10 + 12 * heat) * Math.random(); r.w = 0.35 + 0.5 * Math.random() + 0.3 * heat; r.sp = 2.4 + 2 * Math.random(); r.span = 1 + 1 * Math.random(); r.T = 0.7 + 0.5 * Math.random(); r.shrink = 1.3; r.a = 0.75;
    } else {
      r.round = 'C'; r.up = 0; r.ax.set(rnd(1), rnd(1), rnd(1)).normalize(); r.rad = R * (1.3 + 2.6 * Math.random()) + 1.5 + 4 * Math.random(); r.w = 0.3 + 0.6 * Math.random() + 0.5 * heat; r.sp = (Math.random() < 0.5 ? -1 : 1) * (5 + 6 * Math.random()) * (1.6 / (1 + r.rad * 0.12)); r.span = 1.4 + 1.8 * Math.random(); r.T = 0.4 + 0.5 * Math.random(); r.shrink = 0.5; r.a = 0.6;
    }
  }
  function air_(dt, live) {
    for (let i = 0; i < NR; i++) {
      const r = rib[i]; r.t += dt;
      if (r.t >= r.T) { if (live && Math.random() < dt * (phase === 'wind' || age < 1.1 ? 16 : 5)) whip(r, i); else { rC.setZ(i, 0); continue; } }
      const k = r.t / r.T, c = r.round === 'G' ? G : C; r.ph += r.sp * dt; r.rad *= Math.exp(-dt * r.shrink);
      rA.setXYZW(i, c.x, c.y + r.up, c.z, r.rad); rB.setXYZW(i, r.ax.x, r.ax.y, r.ax.z, r.ph); rC.setXYZW(i, r.span * Math.min(1, k * 3), r.w, r.a * on * Math.min(1, (1 - k) * 4), r.seed);
    }
    rA.needsUpdate = rB.needsUpdate = rC.needsUpdate = true;
  }

  function show(camera) {
    const live = phase === 'wind' || phase === 'out' || phase === 'crush';
    heart.visible = star.visible = rays.visible = live && on > 0.004; ribbons.visible = live;
    // (the star: small at the staff, its own size once it is out, and as big as the ball it is in, so that it is seen round and between the pieces)
    const w = sstep(0, WIND, age), b = phase === 'wind' ? ORB * (0.05 + 0.15 * w) : Math.max(ORB, R * 0.62) * (1 + 0.25 * flare);
    heart.position.copy(C); heart.scale.setScalar(b * 0.6); heart.material.uniforms.uOn.value = on;
    for (const m of [star, rays]) { m.position.copy(C); m.quaternion.copy(camera.quaternion); }
    star.scale.setScalar(b * 5.2); rays.scale.setScalar(b * 10);
    // (`near`, where it is asked for (the duel): the flat star and its rays fade as the eye comes within that of it,
    // so that one led into whoever is looking does not fill all they see)
    const seen = near > 0 ? sstep(near * 0.35, near, camera.position.distanceTo(C) - Math.max(R, ORB)) : 1, on_ = on;
    on *= seen;
    heart.material.uniforms.uOn.value = on; heart.visible = heart.visible && on > 0.004;
    const u = star.material.uniforms; u.uOn.value = on; u.uT.value = clock; u.uHeat.value = heat; u.uPulse.value = flare;
    rays.material.uniforms.uOn.value = on; rays.material.uniforms.uT.value = clock; rays.material.uniforms.uRay.value = on * (phase === 'wind' ? 0.2 * w : 0.2 + 0.25 * heat + 0.9 * flare); rays.material.uniforms.uFlare.value = on * (phase === 'wind' ? 0.25 * w : 0.3 + 0.3 * heat + 0.9 * flare);
    on = on_;
    shardMat.uniforms.uBall.value.set(C.x, C.y, C.z, Math.max(R, 2)); shardMat.uniforms.uGlow.value = live ? on * (0.9 + 0.4 * heat + 0.6 * flare) : Math.max(0, 0.6 * (1 - since / 0.4)) * (phase === 'after' ? 1 : 0);
  }

  /** Every piece where it is this frame. */
  function draw(dt, hurry) {
    let moved = false;
    const speed = vel.length();
    for (let i = 0; i < used; i++) {
      const s = pool[i];
      if (!s || !s.on) { if (s && !s.gone) { s.gone = true; shards.setMatrixAt(i, M.makeScale(0, 0, 0)); moved = true; } continue; }
      if (s.mode === 'rest') continue;
      if (s.mode === 'ride') { riders.push(s); continue; }
      let jx = 0, jz = 0;
      if (s.mode === 'wrench') {
        // (the ground breaks: it tips, the edge nearest the star first, shaking, and comes up)
        s.t += dt; const k = s.cell ? Math.max(0, Math.min(1, s.t / s.T)) : Math.max(0, Math.min(1, (s.t - s.T * 0.35) / (s.T * 0.65))), j = s.cell ? (s.t > -0.16 ? 0.03 * (1 - k) : 0) : (1 - k) * 0.06 * s.size * (s.t > 0 ? 1 : 0);
        if (s.t > 0) {
          tA.set(C.x - s.p.x, 0, C.z - s.p.z).normalize(); tB.set(tA.z, 0, -tA.x);
          qA.setFromAxisAngle(tB, -(s.cell ? (0.03 + 0.8 * k * k) * s.lift * s.tip : (0.15 + 0.75 * k * k) * 1.6)); s.q.copy(qA).multiply(s.q0);
          if (s.cell) { s.p.y += dt * (0.5 + 10 * k * k) * s.lift; s.p.x += tA.x * dt * 2.5 * k; s.p.z += tA.z * dt * 2.5 * k; } else s.p.y += dt * (1 + 9 * k) * (0.5 + 0.2 * s.size);
          jx = Math.sin(s.t * 61 + i) * j; jz = Math.cos(s.t * 53 + i) * j;
        }
        if (s.t >= s.T) { s.mode = 'fly'; s.t = 0; launched++; s.v.set(tA.x * 4 + rnd(2), 7 + 5 * Math.random(), tA.z * 4 + rnd(2)); say('lodeTear', { x: s.p.x, y: s.p.y, z: s.p.z, size: s.size }); if (s.cell && Math.random() < 0.12) puff(s.p.x, s.p.y - 1.2, s.p.z, rnd(1.5), 1.5 + 2 * Math.random(), rnd(1.5), 0.4, 0.9 + 0.9 * Math.random(), 0.45 + 0.4 * Math.random(), Math.random(), 0.9, 0.5 + 0.25 * Math.random()); }
      } else if (s.mode === 'fly') {
        s.t += dt;
        if (s.whole && (s.t > s.splitAt || hurry)) split(s);
        tA.subVectors(C, s.p); const r = tA.length() || 1e-3; tA.multiplyScalar(1 / r);
        tB.crossVectors(axis, tA); if (tB.lengthSq() < 1e-4) tB.set(1, 0, 0); tB.normalize();
        const round = s.ring > 0 && s.loose > 0 && !hurry;
        let want;
        if (round) {
          // (round the ball, so far out, rising and falling)
          s.loose -= dt; const e = Math.max(-1, Math.min(1, (r - Math.min(s.ring * R + 1.5, Math.max(R + 1.5, Math.hypot(C.x - feet.x, C.z - feet.z) - 3))) / 3));
          tC.copy(tB).addScaledVector(tA, e).addScaledVector(Y, 0.45 * Math.sin(s.t * 1.7 + i)).normalize(); want = speed + 14 + 12 * heat;
        } else {
          // (to it: winding in from far off, straight at the last, faster and faster)
          const sw = Math.min(0.8, Math.max(0, (r - R) / 16));
          tC.copy(tA).addScaledVector(tB, sw).normalize(); want = (speed + 18 + 62 * Math.min(1, s.t / 0.45) ** 2) * (hurry ? 1.6 : 1);
        }
        s.v.lerp(tC.multiplyScalar(want), 1 - Math.exp(-dt * 8)); s.p.addScaledVector(s.v, dt);
        if (s.cell && !s.whole) s.sc += (s.base - s.sc) * Math.min(1, dt * 3.5);
        const floor = world.ground(s.p.x, s.p.z) + 0.2; if (s.p.y < floor) s.p.y = floor;
        if (s.shape === 2) {
          // (a board points at the star, as a filing at a lodestone, turning about its own length)
          s.roll += s.spin * 0.5 * dt; qA.setFromUnitVectors(X, tA); qB.setFromAxisAngle(X, s.roll); qA.multiply(qB); s.q.slerp(qA, Math.min(1, dt * 10));
        } else { qA.setFromAxisAngle(s.ax, s.spin * dt); s.q.premultiply(qA); }
        if (!round && r < R * 0.9 + s.size * 0.4 + want * dt) {
          // (it is there: a place in the ball is found for it, near where it came in)
          tC.copy(tA).negate().applyQuaternion(Qi); s.u.copy(seat(tC)); s.rad = Math.max(ORB * 1.1, Rs * (s.cell ? 0.78 + 0.3 * Math.random() : 0.45 + 0.5 * Math.random())); s.mode = 'land'; s.t = 0; if (s.whole) split(s);
          if (s.cell) { s.qt.setFromUnitVectors(Y, s.u); qB.setFromAxisAngle(s.ax, rnd(0.6)); s.qt.multiply(qB); }
        }
      } else if (s.mode === 'land') {
        s.t += dt; const k = Math.min(1, s.t / 0.07);
        tA.copy(s.u).applyQuaternion(Qm); tB.copy(C).addScaledVector(tA, out(s.rad)); s.p.lerp(tB, k);
        if (s.cell) { qA.copy(Qm).multiply(s.qt); s.q.slerp(qA, k); }
        if (k >= 1) {
          s.mode = 'dock'; s.hit = 0; s.ql.copy(Qi).multiply(s.q); hitAt.setX(i, U.uNow.value); hitAt.needsUpdate = true;
          vol += (s.shape === 2 ? 0.5 : 3) * s.wide * s.long * s.thick + 0.25; thud = Math.max(thud, Math.min(1, s.size / 4));
          say('lodeDock', { x: s.p.x, y: s.p.y, z: s.p.z, size: s.size });
          // (it strikes: a blink of light, and chips thrown off the ball, which the ball takes back)
          fx.spawn({ kind: 6, x: s.p.x, y: s.p.y, z: s.p.z, life: 0.12, size: [s.size * 0.8, s.size * 2.2], colour: [0.6, 0.95, 1], alpha: 0.5 });
          for (let n = 0; n < 4; n++) { const sp = 8 + 14 * Math.random(); fx.spawn({ kind: 4, x: s.p.x, y: s.p.y, z: s.p.z, vx: tA.x * sp + rnd(9), vy: tA.y * sp + rnd(9), vz: tA.z * sp + rnd(9), life: 0.5 + 0.7 * Math.random(), size: [0.12 + 0.2 * Math.random(), 0.1 + 0.14 * Math.random()], colour: Math.random() < 0.5 ? [0.75, 0.8, 0.9] : [0.1, 0.12, 0.2], drag: 1.4, rot: Math.random() * 6.283, spin: rnd(16) }); }
        }
      } else if (s.mode === 'dock') {
        // (in the ball: it turns with it, and is as small as the ball is crushed)
        if (s.hit < 0.2) s.hit += dt;
        s.sc += (s.base * Math.pow(pack / LOOSE, 0.8) - s.sc) * Math.min(1, dt * 24);
        tA.copy(s.u).applyQuaternion(Qm); s.p.copy(C).addScaledVector(tA, out(s.rad) * (1 - 0.12 * Math.max(0, 1 - s.hit / 0.2))); s.q.copy(Qm).multiply(s.ql);
      } else if (s.mode === 'dust') {
        // (it goes to dust where it is)
        s.t += dt; s.sc = Math.max(0, 1 - s.t / s.T); s.p.addScaledVector(s.v, dt);
        if (s.sc <= 0) { s.on = false; free.push(s.i); }
      } else if (s.mode === 'debris') {
        s.t += dt; s.v.y -= 26 * dt; s.p.addScaledVector(s.v, dt);
        qA.setFromAxisAngle(s.ax, s.spin * dt); s.q.premultiply(qA);
        const floor = world.ground(s.p.x, s.p.z) + (s.shape === 2 ? s.wide * 0.22 : s.thick * 0.2);
        if (s.p.y < floor) {
          s.p.y = floor;
          const hard = Math.hypot(s.v.x, s.v.y, s.v.z);
          if (s.shape === 2) {
            // (a board comes down end first and stands in the ground where it struck)
            tA.set(rnd(0.5), -1, rnd(0.5)).normalize(); s.q.setFromUnitVectors(X, tA); s.mode = 'rest'; s.born = clock; say('lodeLand', { x: s.p.x, y: s.p.y, z: s.p.z, size: 1, hard });
            fx.spawn({ kind: 2, x: s.p.x, y: floor - s.wide * 0.2, z: s.p.z, vx: rnd(1.5), vy: 1.2, vz: rnd(1.5), life: 0.9, size: [0.4, 1.6], colour: [0.62, 0.62, 0.64], alpha: 0.3, drag: 1 });
          } else if (hard > 8 && s.bounced < 1) {
            s.bounced++; s.v.set(s.v.x * 0.45, -s.v.y * 0.22, s.v.z * 0.45); s.spin *= 0.5; say('lodeLand', { x: s.p.x, y: s.p.y, z: s.p.z, size: s.size, hard });
            if (Math.random() < 0.6) fx.spawn({ kind: 2, x: s.p.x, y: floor + 0.3, z: s.p.z, vx: rnd(2.5), vy: 1 + 1.6 * Math.random(), vz: rnd(2.5), life: 1 + 0.9 * Math.random(), size: [0.6, 1.6 + s.size * 0.5], colour: [0.6, 0.62, 0.66], alpha: 0.26, drag: 0.9 });
            if (world.digs && s.size > 2.2 && hard > 14 && pits < 5 && s.p.y > waterLevel(world, s.p.x, s.p.z) + 0.3 && (world.dugAt?.(s.p.x, s.p.z) ?? 0) > -1) { pits++; world.dig(s.p.x, s.p.z, s.size * 0.6, Math.min(1.5, s.size * 0.3), { rays: 0, spread: 1.9, later: true }); }
          } else { s.mode = 'rest'; s.born = clock; s.p.y = floor - s.thick * 0.1; }
        }
      }
      if (s.shape === 2) S.set(s.wide * 0.5 * s.sc, s.thick * s.sc, s.long * s.sc); else if (s.shape === 1) S.set(s.wide * 0.5 * s.sc, s.thick * 0.5 * s.sc, s.long * 0.5 * s.sc); else S.set(s.wide * 0.5 * s.sc, s.thick * s.sc, s.long * 0.5 * s.sc);
      s.jx = jx; s.jz = jz;
      if (jx || jz) { tC.copy(s.p); tC.x += jx; tC.z += jz; shards.setMatrixAt(i, M.compose(tC, s.q, S)); } else shards.setMatrixAt(i, M.compose(s.p, s.q, S));
      moved = true;
    }
    // (the plates of a slab that is still whole: each where the one that leads has it)
    for (const s of riders) {
      const L = s.lead;
      if (L.on && L.whole && (L.mode === 'wrench' || L.mode === 'fly')) { tC.copy(s.rel).multiplyScalar(L.sc).applyQuaternion(L.q); s.p.copy(L.p).add(tC); s.q.copy(L.q); s.sc = L.sc; tC.copy(s.p); tC.x += L.jx; tC.z += L.jz; }
      else if (!L.on) { s.on = false; free.push(s.i); continue; }
      else { part(s, L); tC.copy(s.p); }
      S.set(s.wide * 0.5 * s.sc, s.thick * s.sc, s.long * 0.5 * s.sc); shards.setMatrixAt(s.i, M.compose(tC, s.q, S)); moved = true;
    }
    riders.length = 0;
    if (moved) shards.instanceMatrix.needsUpdate = true;
  }

  /** It bursts: all that it held goes to grey dust at once, and what is left of it falls out of the dust. */
  function burst() {
    phase = 'after'; since = 0; ring = 0; inkN = 0; novaT = 0; seq = NOVA; stop = NOVA.length / 30; flare = 1; pits = 0; dark = 0;
    let boards = 0;
    for (const s of pool) {
      if (!s || !s.on) continue;
      if (s.mode === 'ride') { if (!s.lead.on || s.lead.mode === 'wrench') { s.on = false; free.push(s.i); } else part(s, s.lead); }
    }
    for (const s of pool) if (s && s.on && s.whole) { s.whole = false; slabA.setXYZW(s.i, 0, 0, 0, 0); slabA.needsUpdate = true; }
    for (const s of pool) {
      if (!s || !s.on || s.mode === 'rest' || s.mode === 'debris' || s.mode === 'dust') continue;
      if (s.mode === 'wrench') { s.on = false; free.push(s.i); continue; }
      tA.subVectors(s.p, C); const l = tA.length(); if (l < 0.01) tA.set(rnd(1), 0.5, rnd(1)); tA.normalize();
      const falls = s.shape === 2 ? boards++ < 40 : Math.random() < 0.22, sp = 6 + 16 * Math.random();
      s.t = 0; s.bounced = 0; s.sc = s.base; hitAt.setX(s.i, -99); hitAt.needsUpdate = true; s.v.set(tA.x * sp + vel.x * 0.4, tA.y * sp * 0.7 + 3 + 8 * Math.random() + vel.y * 0.3, tA.z * sp + vel.z * 0.4); s.spin = 2 + 6 * Math.random();
      if (falls) s.mode = 'debris'; else { s.mode = 'dust'; s.T = 0.08 + 0.14 * Math.random(); s.v.multiplyScalar(0.5); }
    }
    if (ruin) ruin.moonBurst(C, 16); stones = 0;
    // (the dust: three greys of it, flat, all that the ball was, at once)
    const n = Math.round(16 + 24 * heat);
    for (let k = 0; k < 30 + 26 * heat; k++) {
      tA.set(rnd(1), rnd(0.8), rnd(1)).normalize(); const d = R * (0.3 + 0.9 * Math.random()), sp = 4 + 14 * Math.random(), s1 = 2.5 + R * (0.5 + 0.6 * Math.random());
      puff(C.x + tA.x * d, Math.max(G.y + 1.2, C.y + tA.y * d), C.z + tA.z * d, tA.x * sp, tA.y * sp * 0.6 + 1.5, tA.z * sp, 1 + R * 0.35, s1, 1.2 + 1.5 * Math.random(), Math.random());
    }
    // (and it rolls out along the ground under where it was)
    if (C.y - G.y < R * 2 + 6) for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283 + rnd(0.2), sp = 9 + 9 * Math.random(); puff(G.x + Math.cos(a) * R, G.y + 1, G.z + Math.sin(a) * R, Math.cos(a) * sp, 0.6, Math.sin(a) * sp, 1.2, 3.2 + 2.6 * Math.random(), 1.1 + 0.9 * Math.random(), Math.random()); }
    for (let k = 0; k < n; k++) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const d = R * Math.cbrt(Math.random()), sp = 5 + 20 * Math.random(), g = [[0.78, 0.79, 0.82], [0.58, 0.59, 0.63], [0.4, 0.41, 0.46]][k % 3]; fx.spawn({ kind: 2, x: C.x + tA.x * d, y: Math.max(G.y + 0.4, C.y + tA.y * d), z: C.z + tA.z * d, vx: tA.x * sp, vy: tA.y * sp * 0.6 + 1, vz: tA.z * sp, life: 1.1 + 1.5 * Math.random(), size: [1 + R * 0.5, 3 + R * 1.5], colour: g, alpha: 0.5, drag: 2.6 }); }
    for (let k = 0; k < n * 4; k++) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const sp = 10 + 30 * Math.random(); fx.spawn({ kind: 4, x: C.x + tA.x * R * 0.6, y: C.y + tA.y * R * 0.6, z: C.z + tA.z * R * 0.6, vx: tA.x * sp, vy: tA.y * sp + 4, vz: tA.z * sp, life: 1.2 + 1.6 * Math.random(), size: [0.1 + 0.22 * Math.random(), 0.1 + 0.14 * Math.random()], colour: Math.random() < 0.5 ? [0.3, 0.22, 0.14] : [0.3, 0.3, 0.33], grav: -9, drag: 0.5, rot: Math.random() * 6.283, spin: rnd(14) }); }
    fx.spawn({ kind: 6, x: C.x, y: C.y, z: C.z, life: 0.2, size: [R * 3, R * 9 + 8], colour: [0.6, 0.92, 1], alpha: 0.7 });
    for (const tree of nearbyTrees(world, G.x, G.z, 50)) { if (!tree) continue; if (Math.hypot(tree.x - G.x, tree.z - G.z) < 50) { tree.shake = 1; world.treeChanged(tree); } }
    if (fx.attract === pull) fx.attract = null;
    U.uHole.value.w = 0; U.uPush.value[3].w = 0;
    say('lodeBurst', { x: C.x, y: C.y, z: C.z, heat });
  }

  const api = {
    get busy() { return phase !== 'idle' && !(phase === 'after' && since > 1.2); },
    get phase() { return phase; },
    get centre() { return C; }, get ground() { return G; }, get radius() { return R; },
    /** How much it has taken, 0 to 1; and how fast it is going (m/s). */
    /** How near the eye it may come before its star fades (m; 0, never: as in the sandbox). */
    get near() { return near; }, set near(v) { near = v; NEAR_EYE.value = v > 0 ? Math.min(4.5, v * 0.45) : 0; },
    /** The biggest the ball may get (m; no more than the sandbox's own). */
    get most() { return most; }, set most(v) { most = Math.max(ORB + 0.5, Math.min(RMAX, v)); },
    /** Whether it tears up the ground it passes over (true, as in the sandbox; a duel's takes nothing of it). */
    get tears() { return tears; }, set tears(v) { tears = Boolean(v); },
    get heat() { return phase === 'out' || phase === 'crush' ? heat : phase === 'wind' ? 0.05 : 0; },
    get speed() { return vel.length(); },
    /** How much of the ground or of a wall is leaving for it now, 0 to 1 (forty pieces a second is all of it). */
    get flow() { return phase === 'out' ? flow : 0; },
    /** For the page and the eye: how dark and blue the day is, how shaken the view, how much the staff shakes in the hand, how much wider the eye opens, how slowly the instant goes. */
    get dark() { return dark; }, get shake() { return shake; }, get tremble() { return tremble; }, get fov() { return fov; }, get pace() { return pace; },
    /** The ink of the instant it leaves the staff, and of the instant it bursts (1, -1 or 0); and how hard it bends what is seen round it (not at all, for now). */
    get ink() { return ink; }, nova, get lens() { return 0; },
    /** Its light on the place. */
    light,
    /** A piece struck the ball this frame: how big (0 to 1). */
    get thud() { return thud; },
    /** For looking into it. */
    /** For measuring (shots/work/lap/lodestar-parts.mjs): what it draws, each to be put out of sight by its layer. */
    parts: { shards, lines, dust: dustM, heart, star, rays, ribbons }, cost,
    get counts() { return { slabs: pool.filter((s) => s?.on).length, flying: pool.filter((s) => s?.on && (s.mode === 'fly' || s.mode === 'wrench' || s.mode === 'land' || s.mode === 'ride')).length, whole: pool.filter((s) => s?.on && s.whole).length, riding: pool.filter((s) => s?.on && s.mode === 'ride').length, round: pool.filter((s) => s?.on && s.mode === 'fly' && s.ring > 0 && s.loose > 0).length, docked: pool.filter((s) => s?.on && s.mode === 'dock').length, lying: pool.filter((s) => s?.on && s.mode === 'rest').length, stones, Rs: +Rs.toFixed(2), R: +R.toFixed(2), speed: +vel.length().toFixed(1), high: +(C.y - G.y).toFixed(1) }; },

    /** Begun: the air winds round the staff's head. */
    begin(tip, eye) {
      // (what the last one left lying stays where it lies; only what was still in the air is cleared)
      for (const s of pool) if (s && s.on && s.mode !== 'rest') { s.on = false; free.push(s.i); }
      taken.clear(); seed0 = Math.random() * 50; sheetT = 0; stonesWas = 0; wakeT = 0; breakT = -1; launched = 0; flow = 0;
      nova.on = false; novaT = -1;
      phase = 'wind'; held = 0; age = 0; since = 0; turn = 0; vol = 0; Rs = R = ORB; pack = LOOSE; heat = 0; stones = 0; debt = 0; pits = 0; ring = 9; flare = 0; struck = false;
      tipAt.copy(tip); C.copy(tip); goal.copy(tip); vel.set(0, 0, 0); G.set(C.x, world.ground(C.x, C.z), C.z); feet.copy(eye); lastDig.set(0, -999, 0);
      for (const r of rib) r.t = 9;
      say('lodeWind', { x: C.x, y: C.y, z: C.z });
    },
    /** Where it is led: along the way they look, as far as what that meets, and no nearer them than it may come. */
    lead(tip, eye, dir, hit, at) {
      tipAt.copy(tip); feet.copy(at);
      goal.copy(eye).addScaledVector(dir, Math.min(hit.dist, FAR));
      const dx = goal.x - at.x, dz = goal.z - at.z, d = Math.hypot(dx, dz), least = NEAR + R;
      if (d < least) { const fl = Math.hypot(dir.x, dir.z) || 1, ux = d > 0.5 ? dx / d : dir.x / fl, uz = d > 0.5 ? dz / d : dir.z / fl; goal.x = at.x + ux * least; goal.z = at.z + uz * least; }
      goal.y = Math.max(goal.y, surfaceAt(world, goal.x, goal.z) + 0.35 * R + 0.8);
    },
    /** Held a little longer. Says when it can be held no more. */
    hold(dt) { if (phase !== 'wind' && phase !== 'out') return true; held += dt; return held >= LAST; },
    /** Let go: it is crushed, and bursts. */
    release() {
      if (phase === 'wind') { api.clear(); return; }
      if (phase === 'out') { phase = 'crush'; since = 0; say('lodeCrush', { x: C.x, y: C.y, z: C.z }); }
    },
    /** Everything it made is taken away (the meadow is being put back). */
    clear() {
      if ((phase === 'out' || phase === 'crush') && stones > 0) ruin?.moonBurst(C, 0);
      if (phase !== 'idle') say('lodeClear', {});
      phase = 'idle'; for (const s of pool) if (s?.on) s.on = false;
      for (const d of dust) d.on = false; dust_(0); taken.clear();
      free.length = 0; for (let i = POOL - 1; i >= 0; i--) free.push(i);
      for (let i = 0; i < used; i++) shards.setMatrixAt(i, M.makeScale(0, 0, 0));
      shards.instanceMatrix.needsUpdate = true; used = 0; shards.count = lines.count = 0; stones = 0;
      heart.visible = star.visible = rays.visible = ribbons.visible = false; dark = shake = tremble = fov = ink = flare = on = 0; pace = 1; stop = 0; ring = 9; light.power = 0; nova.on = false; novaT = -1;
      if (fx.attract === pull) { fx.attract = null; U.uHole.value.w = 0; U.uPush.value[3].w = 0; }
      if (world.dugLater) world.dugLater.length = 0;
    },
    /** The programs it draws with are built before it is first cast (a frame of them, out of sight). */
    warm(p) {
      C.copy(p); for (const m of [heart, star, rays, ribbons]) { m.visible = true; m.position.copy(p); m.scale.setScalar(0.01); } ribbons.position.set(0, 0, 0); ribbons.scale.setScalar(1);
      star.material.uniforms.uOn.value = 0.02; rays.material.uniforms.uOn.value = 0.02; rA.setXYZW(0, p.x, p.y, p.z, 0.01); rB.setXYZW(0, 0, 1, 0, 0); rC.setXYZW(0, 1, 0.01, 0.02, 0); rA.needsUpdate = rB.needsUpdate = rC.needsUpdate = true;
      shards.count = lines.count = 1; kindA.setXYZ(0, 0, 0, 0); kindA.needsUpdate = true; shards.setMatrixAt(0, M.makeScale(0.001, 0.001, 0.001).setPosition(p)); shards.instanceMatrix.needsUpdate = true; warming = 3;
      dustM.visible = true; d0A.setXYZW(0, p.x, p.y, p.z, 0.01); d1A.setXYZW(0, 0.5, 0, 0, 1); d0A.needsUpdate = d1A.needsUpdate = true;
    },

    update(dt, realDt, camera) {
      const eye = camera.position;
      if (warming > 0) { if (--warming === 0) { heart.visible = star.visible = rays.visible = ribbons.visible = false; rC.setZ(0, 0); rC.needsUpdate = true; shards.count = lines.count = used; if (!used) shards.setMatrixAt(0, M.makeScale(0, 0, 0)); dustM.visible = false; d1A.setX(0, 0); d1A.needsUpdate = true; } return; }
      clock += dt; pace = 1; thud = 0; light.power = 0; ink = 0; eyeAt.copy(eye);
      if (phase === 'idle' && dustLive) dust_(dt);
      inkT += realDt; stop = Math.max(0, stop - realDt); if (stop > 0) pace = 0.04;
      if (novaT >= 0) {
        const f = Math.floor(novaT * 30); novaT += realDt;
        if (f < seq.length) {
          nova.on = true; nova.frame = f + (seq === LEAVES ? 20 : 0); nova.mode = seq[f]; nova.k = nova.mode === 5 ? (f === seq.length - 1 ? 0.7 : 0.3) : f / (seq.length - 1); pace = 0.02;
          tA.copy(C).project(camera); if (tA.z < 1 && tA.z > -1) nova.at.set(tA.x * 0.5 + 0.5, tA.y * 0.5 + 0.5); else nova.at.set(0.5, 0.45);
          nova.r = Math.min(0.26, Math.max(0.05, (Math.max(R, 2) * (seq === LEAVES ? 0.45 : 0.9)) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(eye.distanceTo(C), 1))));
        } else { nova.on = false; novaT = -1; if (seq === LEAVES) dark = 0.975; }
      }
      // (the ink of an instant: so many drawings of it, a twenty-fourth of a second each, dark and light by turns)
      { const f = Math.floor(inkT * 24); ink = f < inkN ? (f % 2 === 0 ? -1 : 1) : 0; }
      flare = Math.max(0, flare - realDt * 3);
      if (phase === 'idle') {
        if (dark + shake + fov > 0.001) { const k = Math.min(1, realDt * 4); dark -= dark * k; shake -= shake * k; fov -= fov * k; } else dark = shake = fov = 0;
        tremble = 0; return;
      }
      let wantDark = 0, wantFov = 0, wantShake = 0, wantOn = 0;
      const far = Math.max(0, 1 - Math.hypot(C.x - eye.x, C.z - eye.z) / 120);
      if (phase === 'wind') {
        age += dt; C.copy(tipAt); G.set(C.x, world.ground(C.x, C.z), C.z); lowNow = 0;
        const k = Math.min(1, age / WIND);
        wantOn = 1; wantDark = 0.97; tremble = 0.4 * k; wantFov = -3 * k; wantShake = 0.04 * k;
        light.x = C.x; light.y = C.y; light.z = C.z; light.r = 16; light.power = 0.9 * k;
        // (the air goes in to the staff's head: streaks of it, and specks of light in the dark)
        const ns = (40 + 80 * k) * dt;
        for (let q = Math.floor(ns) + (Math.random() < ns % 1 ? 1 : 0); q > 0; q--) { tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const d0 = 1.5 + 3 * Math.random(), sp = 9 + 10 * Math.random(); fx.spawn({ kind: 5, x: C.x + tA.x * d0, y: C.y + tA.y * d0, z: C.z + tA.z * d0, vx: -tA.x * sp, vy: -tA.y * sp, vz: -tA.z * sp, life: Math.min(0.4, d0 / sp), size: [0.025, 0.012], colour: [0.75, 0.95, 1], alpha: 0.5, rot: 14 + 10 * Math.random() }); }
        if (age >= WIND) {
          // (it leaves the staff: a few drawings of ink, and it is on its way)
          phase = 'out'; age = 0; inkN = 0; novaT = 0; seq = LEAVES; stop = LEAVES.length / 30; flare = 1;
          tA.subVectors(goal, C); const l = tA.length() || 1; vel.copy(tA).multiplyScalar(Math.min(60, 26 + l * 1.5) / l);
          for (const r of rib) r.t = 9;
          say('lodeOut', { x: C.x, y: C.y, z: C.z });
        }
      } else if (phase === 'out' || phase === 'crush') {
        age += dt;
        const crush = phase === 'crush', ck = crush ? Math.min(1, (since += realDt) / CRUSH) : 0;
        // ---- it goes to where it is led, fast, as a thing with weight goes: overshooting a little ----
        if (!crush) {
          const W = 4.6; tA.subVectors(goal, C).multiplyScalar(W * W).addScaledVector(vel, -2 * W * 0.82); vel.addScaledVector(tA, dt);
          const sp = vel.length(); if (sp > 60) vel.multiplyScalar(60 / sp);
        } else vel.multiplyScalar(Math.exp(-dt * 12));
        C.addScaledVector(vel, dt);
        const gy = surfaceAt(world, C.x, C.z);
        if (C.y < gy + 0.35 * R + 0.5) { C.y = gy + 0.35 * R + 0.5; if (vel.y < 0) vel.y = 0; }
        G.set(C.x, gy, C.z);
        const speed = vel.length();
        // the ball packed tight is as big as what has reached it; led about it hangs looser than that, and crushed it is tighter
        Rs += (radiusOf() - Rs) * Math.min(1, dt * 6);
        pack = crush ? LOOSE + (TIGHT - LOOSE) * ck * ck * ck : LOOSE; R = out(Rs);
        heat = (Rs - ORB) / (most - ORB);
        turn += dt * (1.2 + 1.6 * heat) * (1 + 6 * ck); Qm.setFromAxisAngle(axis, turn); Qi.copy(Qm).invert();
        // (how much of its pull reaches the ground: all of it low down, none when it is led high over the meadow)
        const reach = 13 + 17 * heat, low = 1 - sstep(reach * 0.55, reach * 1.25, C.y - gy);
        lowNow = low;
        // ---- the ground breaks under it, all round, at once; and goes on breaking wherever it is led ----
        let dugNow = false;
        if (!crush && low > 0.02) {
          if (!struck && age > 0.12) {
            // (the first of it: thirty plates and more in the same instant, the nearest first; a hollow where it struck; a ring through the grass)
            struck = true; debt += 10; flare = Math.max(flare, 0.7); ring = 0; say('lodeStrike', { x: G.x, y: G.y, z: G.z });
            if (gy > waterLevel(world, C.x, C.z) + 0.25) { crack(G.x, G.z, 9.5, 1.15, 0.06); dugNow = true; lastDig.copy(C); sheetT = 0.3; breakT = 0.42; }
          }
          // (and goes on breaking, a patch at a time, beside what is broken: of six places tried, the nearest that is whole)
          sheetT -= dt * (0.7 + 0.9 * heat + speed * 0.05) * low * (Rs >= most - 0.05 ? 0.4 : 1);
          if (struck && sheetT <= 0 && !dugNow) {
            sheetT = 0.24; let bx = 0, bz = 0, bd = 1e9;
            for (let n = 0; n < 6; n++) {
              const a = Math.random() * 6.283, d = 4 + (reach * 0.85 - 4) * Math.sqrt(Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d;
              if (d >= bd || Math.hypot(x - feet.x, z - feet.z) < 8 || mapDistance(world, x, z) < 10 || world.ground(x, z) < waterLevel(world, x, z) + 0.25 || (world.dugAt?.(x, z) ?? 0) < -0.25) continue;
              bd = d; bx = x; bz = z;
            }
            if (bd < 1e9 && crack(bx, bz, 4.2 + 1.8 * Math.random(), 0.8 + 0.5 * Math.random(), 0.06)) { dugNow = true; say('lodeCrack', { x: bx, y: gy, z: bz }); }
          }
          debt += (20 + 22 * heat + speed * 1.2) * low * (Rs >= most - 0.05 ? 0.4 : 1) * dt;
          let tries = 0;
          while (debt >= 1 && tries++ < 14) {
            debt -= 1;
            // (one in six comes from about their own feet, and passes them on its way)
            if (Math.random() < 0.22 && Math.hypot(C.x - feet.x, C.z - feet.z) < 50) {
              const a = Math.random() * 6.283, d = 2.4 + 5 * Math.random(), x = feet.x + Math.cos(a) * d, z = feet.z + Math.sin(a) * d;
              if (world.ground(x, z) > waterLevel(world, x, z) + 0.2) tear(x, z, 0.14 + 0.5 * Math.random(), Math.random() < 0.3 ? 2 : 1, 0.05 + 0.2 * Math.random(), true);
              continue;
            }
            const p = site(reach, tB);
            if (!p) break;
            const wood = built(p.x, p.z), pick = Math.random(), shape = wood ? (pick < 0.7 ? 2 : 1) : pick < 0.72 ? 1 : 2;
            const size = shape === 1 ? (Math.random() < 0.55 ? 0.14 + 0.32 * Math.random() : (0.5 + 0.22 * Rs) * (0.5 + Math.random())) : 0.9 + 1.4 * Math.random();
            let dug = false;
            if (world.digs) dug = (world.dugAt?.(p.x, p.z) ?? 0) < -0.3;
            if (!tear(p.x, p.z, size, shape, 0.1 + p.y / 55 + 0.14 * Math.random(), dug)) { debt = 0; break; }
            // (pale dust where it breaks)
          }
          // ---- and the ground it goes low over is ploughed: a trench, as wide as it is ----
          if (world.digs && !dugNow && age > 0.3 && C.y - gy < R * 0.9 + 1.8 && gy > waterLevel(world, C.x, C.z) + 0.25 && Math.hypot(C.x - lastDig.x, C.z - lastDig.z) > Math.max(2, R * 0.7) && mapDistance(world, C.x, C.z) > 8 && Math.hypot(C.x - feet.x, C.z - feet.z) > R + 5) {
            const deep = Math.min(3.2, 1 + R * 0.45);
            if ((world.dugAt?.(C.x, C.z) ?? 0) > -deep * 1.1) { crack(C.x, C.z, Math.min(8, R * 0.8 + 1.8), deep, 0.02, true); dugNow = true; say('lodeCrack', { x: C.x, y: gy, z: C.z }); }
            lastDig.copy(C);
          }
        }
        if (breakT > 0 && (breakT -= dt) <= 0) say('lodeBreak', { x: G.x, y: G.y, z: G.z });
        flow += (Math.min(1, launched / Math.max(dt, 0.004) / 40) - flow) * Math.min(1, dt * 4); launched = 0;
        // (dust stands up from the ground under it, and trails it when it goes fast)
        wakeT -= dt * low * Math.max(0, speed - 4) * 0.12;
        if (!crush && wakeT <= 0 && C.y - gy < reach) {
          wakeT = 0.11; const a = Math.random() * 6.283, d = (R + 4) * Math.sqrt(Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, s1 = 1.2 + 1.4 * Math.random() + 0.6 * heat;
          puff(x, surfaceAt(world, x, z) + 0.6, z, -vel.x * 0.12 + rnd(2), 1 + 2 * Math.random(), -vel.z * 0.12 + rnd(2), 0.8, s1, 0.8 + 0.8 * Math.random(), Math.random(), 0.35);
        }
        // (the physics is told of the holes one at a time, every other frame)
        // (not all of a hole in one frame: that was 8 to 18 ms at once on a small laptop, several times a cast. The ruin lays it a little a frame)
        if ((tick++ % 2) === 0) { const t = now(); world.tellDug?.(1, 2, true); cost.tell += now() - t; }
        // ---- the stones of what is built, and the trees: a share of what is within reach of it each second ----
        const tS = now(); if (ruin) stones = ruin.moon(C, Rs * 0.8, [axis.x, axis.y, axis.z, turn], C, reach + 6, crush ? 0 : 3 + 5 * heat, dt, crush ? 6 : 4, pack, ORB, 420); cost.stones += now() - tS;
        { let got = Math.min(5, stones - stonesWas); stonesWas = stones; if (got >= 2 && !crush) say('lodeCrash', { x: C.x, y: C.y, z: C.z }); if (!crush) while (got-- > 0) if (Math.random() < 0.55) { tA.set(rnd(1), rnd(0.7), rnd(1)).normalize(); const d = R * 1.2 + 2 + 7 * Math.random(); stick(C.x + tA.x * d, Math.max(gy + 0.6, C.y + tA.y * d), C.z + tA.z * d); } }
        // ---- the air goes in to it: wedges of white, specks, chips, and what lies loose on the ground ----
        const ns = crush ? 0 : (40 + 70 * heat) * dt;
        for (let q = Math.floor(ns) + (Math.random() < ns % 1 ? 1 : 0); q > 0; q--) {
          tA.set(rnd(1), rnd(1), rnd(1)).normalize(); const d0 = R * (1.8 + 3.5 * Math.random()) + 4, sp = 40 + 50 * Math.random();
          fx.spawn({ kind: 5, x: C.x + tA.x * d0, y: C.y + tA.y * d0, z: C.z + tA.z * d0, vx: -tA.x * sp + vel.x, vy: -tA.y * sp + vel.y, vz: -tA.z * sp + vel.z, life: Math.min(0.45, (d0 - R * 0.5) / sp), size: [0.09 + 0.1 * heat, 0.01], colour: [0.85, 0.97, 1], alpha: 0.6, rot: 30 + 30 * Math.random() });
          if (Math.random() < 0.5) { const d1 = R + 3 + 22 * Math.random(); tB.set(rnd(1), rnd(0.6), rnd(1)).normalize(); fx.spawn({ kind: 3, x: C.x + tB.x * d1, y: Math.max(gy + 0.3, C.y + tB.y * d1), z: C.z + tB.z * d1, vx: -tB.x * 3, vy: -tB.y * 3, vz: -tB.z * 3, life: 0.8 + 0.8 * Math.random(), size: [0.12, 0.03], colour: [0.8, 0.95, 1], alpha: 0.9 }); }
        }
        const n = crush ? 0 : (40 + 90 * heat) * Math.max(low, 0.15) * dt;
        for (let q = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); q > 0; q--) {
          const a = Math.random() * 6.283, d = reach * 1.3 * Math.sqrt(Math.random()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d, y = surfaceAt(world, x, z), p = Math.random();
          if (p < 0.3) { if (world.grassAt(x, z) > 0.3) fx.spawn({ kind: 4, x, y: y + 0.3, z, vx: rnd(1), vy: 3 + 5 * Math.random(), vz: rnd(1), life: 1.6 + 1.2 * Math.random(), size: [0.09, 0.09], colour: [0.3 + 0.2 * Math.random(), 0.6, 0.14], rot: Math.random() * 6.283, spin: rnd(9) }); }
          // (chips of stone and earth, some pale and some dark, of every size)
          else fx.spawn({ kind: 4, x, y: y + 0.2 + 3 * Math.random() * Math.random(), z, vx: rnd(2), vy: 3 + 6 * Math.random(), vz: rnd(2), life: 1.4 + 1.4 * Math.random(), size: [0.1 + 0.3 * Math.random() * Math.random(), 0.08 + 0.16 * Math.random()], colour: p < 0.6 ? [0.72, 0.76, 0.85] : p < 0.85 ? [0.2, 0.15, 0.1] : [0.08, 0.09, 0.14], rot: Math.random() * 6.283, spin: rnd(14) });
        }
        Object.assign(pull, { x: C.x, y: C.y, z: C.z, pull: crush ? 120 : 40 + 60 * heat, kill: R * 0.6 + 0.4, range: reach * 2 + 14 });
        fx.attract = pull;
        U.uHole.value.set(C.x, C.y, C.z, Math.min(1.3, (0.5 + 0.8 * heat) * (0.3 + 0.7 * low)));
        // (the grass leans to the place under it; and a ring goes out through it from where it first struck)
        U.uPush.value[3].set(G.x, G.z, reach * 1.4, -0.8 * low);
        ring += dt; if (ring < 0.5) U.uShock.value.set(G.x, G.z, 3 + 80 * ring, 1.6 * (1 - ring / 0.5)); else if (ring < 0.6) U.uShock.value.w = 0;
        for (const tree of nearbyTrees(world, G.x, G.z, reach + 14)) { if (!tree) continue; const d = Math.hypot(tree.x - G.x, tree.z - G.z); if (d < reach + 14 && tree.clumps.length) { tree.shake = Math.max(tree.shake ?? 0, 0.9 * (1 - d / (reach + 14))); world.treeChanged(tree); } }
        light.x = C.x; light.y = C.y; light.z = C.z; light.r = 42 + 36 * heat; light.power = 2.0 + 0.9 * heat + 1.5 * flare + ck;
        wantOn = 1; wantDark = 0.975; wantFov = 3 + 5 * heat + Math.min(4, speed * 0.1) - 7 * ck;
        wantShake = (0.06 + 0.16 * heat + 0.2 * thud + 0.5 * flare + 0.3 * ck + Math.min(0.12, speed * 0.003)) * Math.max(0.3, far);
        tremble = 0.3 + 0.5 * heat + 0.5 * ck;
        if (crush) { flare = Math.max(flare, ck); if (ck >= 1) burst(); }
      } else if (phase === 'after') {
        since += dt; ring += dt; lowNow = 0;
        if (ring < 0.7) U.uShock.value.set(G.x, G.z, 4 + 80 * ring, 2.2 * (1 - ring / 0.7)); else if (ring < 0.8) U.uShock.value.w = 0;
        light.x = C.x; light.y = C.y; light.z = C.z; light.r = 45; light.power = 2 * Math.max(0, 1 - since / 0.4);
        wantDark = 0; wantShake = 0.5 * Math.max(0, 1 - since / 0.6) * Math.max(0.3, far);
        if (since < 0.2) world.tellDug?.(Infinity, 2, true); else if ((tick++ % 2) === 0) world.tellDug?.(1, 2, true);
        if (since > 8 || (since > 1.5 && !pool.some((s) => s && s.on && (s.mode === 'debris' || s.mode === 'dust')))) { phase = 'idle'; for (const s of pool) if (s && s.on && s.mode === 'debris') { s.mode = 'rest'; s.born = clock; } }
      }
      on += (wantOn - on) * Math.min(1, realDt * (wantOn > on ? 14 : 20));
      dark += (wantDark - dark) * Math.min(1, realDt * (wantDark > dark ? 16 : 3.5)); if (nova.on) dark = 0; fov += (wantFov - fov) * Math.min(1, realDt * 5); shake += (wantShake - shake) * Math.min(1, realDt * 10);
      const t0 = now(); draw(dt, phase === 'crush'); const t1 = now(); dust_(dt); const t2 = now();
      air_(dt, phase === 'wind' || phase === 'out'); const t3 = now();
      show(camera); cost.draw += t1 - t0; cost.dust += t2 - t1; cost.air += t3 - t2; cost.show += now() - t3;
    },
  };
  return api;
}
