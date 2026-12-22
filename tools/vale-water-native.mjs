// CPU-only regression checks. Run with node tools/vale-water-native.mjs.
// Assemble all shader variants without opening a renderer or a browser.
import assert from 'node:assert/strict';
import * as T from 'three';

globalThis.location = new URL('http://localhost/?sandbox');
const { createAir, MAP } = await import('../src/air.js');
const { createWater } = await import('../src/vale/water.js');
const { createRoomSun } = await import('../src/vale/room-sun.js');
const { height, waterAt } = await import('../src/vale/terrain.js');
const { kit } = await import('../src/vale/buildings-kit.js');
const { mill } = await import('../src/vale/buildings-mill.js');
const { WATER_BED, WATER_FRONT } = await import('../src/vale/water-spells.js');
assert.equal(MAP.size, 896);
const x = -15, z = 276;
const sea = waterAt(x, z);
assert.ok(sea - height(x, z) > 1.3, 'deep boil case');
const scene = new T.Scene(), camera = new T.PerspectiveCamera(52, 16/9, .1, 1000);
camera.position.set(x, 1, z - 4);
const parts = new Map();
const destruction = {
  parts, broken: 0, revision: 0, nativeRevision: 0, ray: () => null,
  add(p) { parts.set(p.id, p); return p.id; },
  intact(id) { return !parts.get(id)?.broken; },
};
let boiled = false;
const world = {
  ground: height, water: -.14, boilTex: new T.Texture(),
  // At the edge of a spell, the moving actor can have a dry neighbour.
  waterAt(px, pz) { return pz === z && (px > x || boiled) ? -1000 : waterAt(px, pz); },
};
const wheel = mill(kit({ scene, world, destruction }, {
  id: 'mill', x: -188.5, z: -177, y: 21, w: 14, d: 14, doors: [], loot: [], yaw: 0,
}));
const rim = parts.get(wheel.axle), roof = parts.get(wheel.chute.roof);
// Rendering descriptors are not the collision model. Keep only the test
// owners and supply one native piling and a hull under the same authority.
parts.clear();
for (const p of [rim, roof]) parts.set(p.id, { ...p, quaternion: p.quaternion.toArray(), role: 'prop' });
const pile = { id: 'pier', role: 'pillar', x, z, px: .2, py: 2, pz: .2, top: 2, bottom: -2 };
parts.set(pile.id, pile);
const walker = { feet: new T.Vector3(x, sea - 1.1, z), grounded: true, speed: 0 };
const actor = { id: 0, hp: 200, w: walker, model: { body: { visible: true } } };
const guest = { id: 1, hp: 200, w: { feet: walker.feet.clone(), speed: 3 } };
const ctx = {
  camera, scene, world, walker, players: [actor, guest], air: createAir(), quality: 'low', destruction,
  buildings: { wheel, waterline: [{ a: { x, z }, b: { x, z: z + 3 }, id: pile.id }] },
};
const water = createWater(ctx);
const material = name => water.group.getObjectByName(name).material;
function step() { wheel.update(1/60); water.update(.21); }
const eddies = water.group.getObjectByName('Bellwater · eddies');
const { aPier, aSlope } = eddies.geometry.attributes;
const stream = material('Copper Falls · spillway').uniforms.uStream;
const wake = material('Bellwater surface').uniforms.uWake.value;
step();
assert.equal(wake.z, 1);
assert.equal(stream.value, 1);
assert.equal(water.stats().wakes, 1);
assert.equal(aPier.getX(2), x);
assert.ok(Math.abs(aSlope.getX(2)) < .01, 'a dry neighbour must not tilt the wake');
for (const [obj, key, value] of [[walker.feet, 'y', sea + .02], [actor, 'hp', 0], [actor.model.body, 'visible', false]]) {
  const before = obj[key];
  obj[key] = value; step(); assert.equal(wake.z, 0);
  obj[key] = before; step(); assert.equal(wake.z, 1);
}
boiled = true; step();
assert.equal(water.stats().wakes, 0);
assert.equal(wake.z, 0);
boiled = false;
guest.w.feet.x = x - 1; step();
assert.equal(aPier.getX(2), x - 1);
delete guest.w.speed;
step(); assert.equal(water.stats().wakes, 0);
guest.w.feet.x -= .6;
step(); assert.equal(water.stats().wakes, 1);
guest.w.feet.x -= 10;
step(); assert.equal(water.stats().wakes, 0);

for (const tier of ['low', 'medium', 'high']) {
  ctx.quality = tier; step();
  for (const m of new Set(water.group.children.map(mesh => mesh.material))) {
    let program = m;
    if (m.isMeshLambertMaterial) {
      program = { ...T.ShaderLib.lambert, uniforms: {} };
      m.onBeforeCompile(program);
    }
    for (const key of ['uRiftCount', 'uFold', 'uAxis', 'uRiftPhase', 'tHeight', 'tState', 'uShock']) {
      assert.ok(ctx.air.uniforms[key], key);
      assert.equal(program.uniforms[key], ctx.air.uniforms[key], key);
    }
    assert.equal(program.uniforms.tBoil.value, world.boilTex);
    assert.ok(program.vertexShader.includes(WATER_FRONT));
    assert.ok((program.vertexShader + program.fragmentShader).includes(WATER_BED));
    for (const source of [program.vertexShader, program.fragmentShader]) {
      assert.equal(source.split('{').length, source.split('}').length);
    }
  }
}
const shader = { ...T.ShaderLib.lambert, uniforms: {} };
material('Bellwater surface').onBeforeCompile(shader);
const banks = shader.uniforms.tBanks.value.image.data;
const pixel = (z - MAP.z0) * MAP.size + x - MAP.x0;
assert.ok(banks[pixel * 4]);
function change(part, property, value) {
  part[property] = value;
  destruction.nativeRevision++;
  step();
}
for (const flag of ['detached', 'clipped', 'broken']) {
  change(pile, flag, true);
  assert.equal(aPier.getW(0) + aPier.getW(1), 0);
  assert.equal(banks[pixel * 4], 0);
  change(pile, flag, false);
  assert.ok(aPier.getW(0) && aPier.getW(1) && banks[pixel * 4]);
}
for (const id of [wheel.axle, wheel.chute.roof]) {
  change(parts.get(id), 'detached', true);
  assert.equal(stream.value, 0);
  if (id === wheel.axle) assert.equal(wheel.active, false);
  change(parts.get(id), 'detached', false);
  assert.equal(stream.value, 1);
}
// A generic box around the wheel would fill its open spokes. Both native
// cut bodies should keep exactly their own side and preserve timber volume.
const owner = parts.get(wheel.axle);
const rotor = scene.getObjectByName('Copper Falls · mill wheel');
const home = rotor.position.clone();
const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), .87);
const rotated = turn.clone().multiply(rim.quaternion).toArray();
owner.liveBody = { x: -193, y: 26, z: -171, quaternion: rotated };
change(owner, 'detached', true);
assert.ok(rotor.visible && !wheel.active);
assert.equal(rotor.position.x, -193);
const matrix = new T.Matrix4();
let initial = 0, total = 0;
for (let i = 0; i < rotor.count; i++) {
  rotor.getMatrixAt(i, matrix);
  initial += matrix.determinant();
}
const normal = new T.Vector3(.38, .42, .95).normalize();
owner.liveBody.planes = [...normal.clone().applyQuaternion(turn).toArray(), .12];
owner.liveHalf = { x: -196, y: 24, z: -175, quaternion: owner.quaternion, planes: [...normal.negate().toArray(), -.12] };
change(owner, 'clipped', true);
const halves = () => scene.getObjectsByProperty('name', 'Copper Falls · cut waterwheel');
const split = halves();
assert.equal(split.length, 2);
assert.equal(rotor.visible, false);
for (const [i, piece] of split.entries()) {
  const proxy = i ? owner.liveHalf : owner.liveBody;
  const n = new T.Vector3().fromArray(proxy.planes);
  const points = piece.geometry.attributes.position;
  const tri = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  assert.ok(piece.position.equals(proxy));
  for (let j = 0; j < points.count; j += 3) {
    for (const [k, v] of tri.entries()) {
      v.fromBufferAttribute(points, j + k).applyQuaternion(piece.quaternion);
      assert.ok(v.dot(n) <= proxy.planes[3] + 1e-5);
    }
    total += tri[0].dot(tri[1].cross(tri[2])) / 6;
  }
}
assert.ok(Math.abs(total / initial - 1) < 1e-5, 'cut timber geometry must be closed');
owner.liveBody.x += 3;
step();
assert.equal(halves()[0], split[0]);
assert.equal(split[0].position.x, -190);
owner.liveBody = owner.liveHalf = null;
owner.clipped = false;
change(owner, 'detached', false);
assert.ok(rotor.position.equals(home) && rotor.visible);
assert.equal(halves().length, 0);
water.reset();
assert.equal(wake.z + wake.w + water.stats().wakes, 0);
water.dispose(); wheel.dispose(); world.boilTex.dispose();

// A native pose change leaves d.revision untouched. It must still remove a
// shaft through the old opening, then allow it again on a restored building.
const hut = { id: 'hut', style: 'farm', x: 0, y: 0, z: 0, yaw: 0, w: 7, d: 6 };
const door = { id: 'hut/ground-front-header', group: hut.id, x: 0, z: 3, w: 2, d: .36, bottom: 2.4 };
parts.clear(); parts.set(door.id, door);
ctx.buildings.lots = [hut];
ctx.air.uniforms.uSun.value.set(0, .8, .6);
camera.position.set(0, 1.6, 0); camera.lookAt(0, 1, 3); camera.updateMatrixWorld();
const sun = createRoomSun(ctx);
for (const detached of [false, true, false]) {
  door.detached = detached; destruction.nativeRevision++;
  sun.update(1/60);
  assert.equal(sun.stats().draws, detached ? 0 : 1);
}
sun.dispose();
assert.equal(scene.children.length, 0);
console.log('Bellwater CPU checks passed: water shader assembly, wake tracking, wet structures, mill and sunlight.');
