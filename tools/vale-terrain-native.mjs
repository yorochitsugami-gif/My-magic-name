// CPU only. Run node tools/vale-terrain-native.mjs. Add --large for a full
// 95 m Cleave and five unrelated blasts over on the other side of the map.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as T from 'three';

globalThis.location = new URL('http://localhost/?sandbox');
const { createAir, MAP } = await import('../src/air.js');
const { gradeNamed } = await import('../src/quality.js');
assert.equal(MAP.size, 896);

const bytes = array => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const large = process.argv.includes('--large');

// Exercise the real camera path against independent, uncached patch packing.
// This fixture has no building/vegetation layer, hence all patches can grow.
async function checkPatches(world, scene, air, camera) {
  location.searchParams.set('grassrange', '0');
  const { createGrass, createFlowers } = await import('../src/grass.js?uncached');
  location.searchParams.delete('grassrange');
  const reference = [
    createGrass(air, { count: 300000, tile: 30, segs: 4, fade: [10, 15, 6, -100], size: [.016, .345, .012], seed: 11 }),
    createGrass(air, { count: 420000, tile: 104, segs: 2, fade: [34, 52, 14, 9], size: [.03, .38, .022], seed: 23 }),
    createFlowers(air, { count: 110000, tile: 84, fade: [32, 42, 8, -100], seed: 37 }),
  ];
  const live = [], layers = [reference[0], reference[1], ...reference[2].children];
  scene.traverse(o => { if (o.geometry?.attributes.lawnPatch) live.push(o); });
  assert.equal(live.length, layers.length);
  const gpu = live.map(m => new Float32Array(m.geometry.attributes.lawnPatch.array.length));
  const clip = new T.Frustum(), matrix = new T.Matrix4();
  const wear = air.uniforms.tValeWear.value.userData;
  let written = 0, full = 0;
  for (const tier of ['high', 'low', 'medium', 'high']) {
    const grade = gradeNamed(tier);
    world.less(grade);
    for (const o of reference) o.userData.less(grade.grass, grade.grassWide, tier);
    for (let j = 0; j < 40; j++) {
      const t = Math.sin(j * .064);
      const x = j === 13 ? 319.2 : j === 27 ? -319.2 : -10.8 + t;
      camera.position.set(x, 6.25, 20.84 + t * .78);
      camera.lookAt(x + 3.2, 6, 17 + t);
      wear.doorPatch = j >= 22 ? cx => cx < -10 : null;
      world.prepareView(camera);
      clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const o of reference) o.userData.cull(camera.position, clip, world.ground, () => true);
      // Keep pending writes through a second camera update before submission.
      if (j % 8 === 2) continue;
      let triangles = 0;
      for (let k = 0; k < layers.length; k++) {
        const g = live[k].geometry, other = layers[k].geometry;
        assert.equal(g.instanceCount, other.instanceCount);
        triangles += g.instanceCount * g.index.count / 3;
        const a = g.attributes.lawnPatch;
        if (k === 3) { assert.equal(a, live[2].geometry.attributes.lawnPatch); continue; }
        for (const { start, count } of a.updateRanges) {
          gpu[k].set(a.array.subarray(start, start + count), start);
          written += count;
        }
        const n = 4 * g.instanceCount;
        full += n;
        assert.ok(bytes(gpu[k].subarray(0, n)).equals(bytes(other.attributes.lawnPatch.array.subarray(0, n))));
        a.clearUpdateRanges();
      }
      assert.equal(triangles, world.valeStats().lawnTriangles);
    }
  }
  delete wear.doorPatch;
  assert.ok(written < full);
  console.log('Matched patch bytes across 160 camera updates, submitted', Math.round(written / full * 100) + '%');
}

async function trial(enabled) {
  // Isolate the module-level flag, leaving all other settings identical.
  location.searchParams.set('capbounds', enabled ? '1' : '0');
  const { createWorld } = await import('../src/meadow/world.js?bounds=' + +enabled);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 16 / 9, .12, 4500);
  const air = createAir(), u = air.uniforms;
  air.rift = true;
  const copies = new Map();
  let uploads = 0, previousCalled = false;
  scene.onBeforeRender = () => { previousCalled = true; };
  const renderer = {
    // Apply the public copyTextureToTexture rectangle to a separate CPU
    // image. Catch stale cells, overlapping damage and off-by-one edges.
    copyTextureToTexture(source, dest, { min, max }, position) {
      const { data, width, height } = source.image;
      assert.equal(source.image.data, dest.image.data);
      assert.notEqual(source, dest);
      assert.ok(position.equals(min));
      assert.ok(min.x >= 0 && min.y >= 0 && max.x <= width && max.y <= height);
      for (let j = min.y; j < max.y; j++) {
        const start = (j * width + min.x) * 4;
        copies.get(dest).set(data.subarray(start, (j * width + max.x) * 4), start);
      }
      uploads++;
    },
  };
  const world = await createWorld({ air, scene, renderer: enabled ? renderer : null,
    say() {}, turn: async () => {}, quality: 'low', farMagic: true });
  world.less(gradeNamed('low'));
  const maps = [u.tHeight.value, u.tKind.value, u.tState.value];
  const hash = createHash('sha256');
  const digest = () => {
    const h = createHash('sha256');
    for (const t of maps) h.update(bytes(t.image.data));
    return h.digest('hex');
  };
  const start = digest();
  function frame(label) {
    scene.updateMatrixWorld();
    scene.onBeforeRender(renderer, scene, camera);
    assert.ok(previousCalled);
    if (!enabled) return;
    for (const t of maps) {
      if (t.userData.uploaded !== t.version) {
        copies.set(t, t.image.data.slice());
        t.onUpdate();
      }
      assert.ok(bytes(copies.get(t)).equals(bytes(t.image.data)), 'incomplete upload at ' + label);
    }
  }
  const tmp = new T.Vector3(), sphere = new T.Sphere();
  function blocks(changing = false) {
    frame('cut');
    const objects = [];
    scene.traverse(mesh => {
      const g = mesh.geometry;
      if (!g?.attributes.aThick) return;
      objects.push(mesh);
      assert.equal(mesh.frustumCulled, enabled && !changing);
      if (enabled) {
        sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          tmp.fromBufferAttribute(pos, i);
          assert.ok(g.boundingBox.containsPoint(tmp));
          assert.ok(sphere.containsPoint(tmp.applyMatrix4(mesh.matrixWorld)));
        }
      }
      for (const attribute of [...Object.values(g.attributes), g.index]) hash.update(bytes(attribute.array));
    });
    return objects;
  }
  function step(n, dt) {
    for (let i = 0; i < n; i++) {
      world.slide(dt, dt);
      hash.update(JSON.stringify(world.capState()));
    }
  }
  frame('initial');
  if (enabled && !large) await checkPatches(world, scene, air, camera);
  world.bare(-319.8, 5, 1.5);
  world.bare(319.8, 5, 1.5);
  world.mark(14, 8, 3, 1, 1);
  frame('edges');
  world.state.data.fill(0);
  world.state.touch();
  world.dig(12, 15, 7, 3);
  frame('blast');
  world.scour(30, 26, 4, 10.75, 80);
  world.gash([[0,1], [4,3], [6,5]], 1.8, 1.5);
  frame('scour');
  const p = new T.Vector3(22, 14, 5), v = new T.Vector3(.6, 0, .8);
  world.fault(world.planFault(p, v));
  frame('rift');
  world.unbare(3);
  frame('partial rewind');
  world.unbare(0);
  frame('rewind');
  assert.equal(digest(), start);
  assert.equal(u.uRiftCount.value, 0);

  const x = large ? 155 : 152, z = large ? -116 : -181, theta = large ? 2.1 : 1.68;
  const a = Math.PI - theta / 2;
  const eye = new T.Vector3(x, world.ground(x, z) + 1.62, z);
  const args = { eye, n: new T.Vector3(0, 1, 0), theta, reach: large ? 95 : 43,
    e1: new T.Vector3(Math.sin(a), 0, Math.cos(a)), e2: new T.Vector3(Math.cos(a), 0, -Math.sin(a)),
    slide: new T.Vector3(Math.sin(Math.PI), 0, -1) };
  const cut = world.cap(args);
  assert.ok(cut.cells > 100);
  const meshes = blocks();
  assert.equal(meshes.length, cut.blocks);
  camera.position.set(0, 10, 0);
  camera.lookAt(0, 10, 200);
  camera.updateMatrixWorld();
  const f = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const visible = meshes.filter(m => !m.frustumCulled || f.intersectsObject(m));
  assert.equal(visible.length, enabled ? 0 : meshes.length);
  for (const [uniform, channel] of [[u.uFold, 'w'], [u.uRiftPhase, 'z']]) {
    uniform.value[channel] = 1;
    blocks(true);
    uniform.value[channel] = 0;
  }
  step(61, 1/60);
  const costs = [];
  for (let i = 0; i < 5; i++) {
    const begin = performance.now();
    world.dig(-100, -39 + i, 1.3, 1);
    costs.push(Math.round((performance.now() - begin) * 100) / 100);
  }
  assert.equal(world.cap({ ...args, eye: new T.Vector3(-210, 150, 100) }), false);
  if (!large) {
    world.cap({ ...args, eye: eye.clone().add(new T.Vector3(0, 1.58, 0)) });
    assert.ok(world.capState().some(s => s.cut === 2));
    blocks();
    world.dig(x, z - 22, 4, 2);
    blocks();
    step(95, 1/45);
  } else step(8, 1/60);
  blocks();
  hash.update(digest());
  world.unbare(0);
  assert.equal(blocks().length, 0);
  assert.equal(digest(), start);
  assert.equal(world.capState().length, 0);
  if (enabled) assert.ok(uploads > 0);
  console.log({ enabled, cells: cut.cells, drawsAway: visible.length, remoteDigMs: costs, uploads });
  return hash.digest('hex');
}
const initialRandom = Math.random;
try {
  let seed = 17;
  Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
  const reference = await trial(false);
  seed = 17;
  assert.equal(await trial(true), reference, 'cap geometry, motion or terrain changed');
  console.log('Matching geometry, motion and terrain', reference.slice(0, 16));
} finally {
  Math.random = initialRandom;
}
