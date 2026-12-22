// Redraw Bellwater's travel chart after a layout change. Run after node build.mjs.
// Only the final print ships. No canvas drawing, terrain sampling or rendering
// the valley a second time when a player opens the chart.
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { guard } from './no-pointer-lock.mjs';
import { localServer } from './serve.mjs';
import { RIVER, BROOK, COAST, ROADS, CROSSINGS, SITES, BOUNDS } from '../src/vale/layout.js';

guard(chromium);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const server = localServer();
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const p = await browser.newPage({ serviceWorkers: 'block' });
  await p.route('**/*', (r) =>
    r.request().url().startsWith(base) || /^(blob|data):/.test(r.request().url()) ? r.continue() : r.abort(),
  );
  await p.routeWebSocket('**/*', (ws) => ws.close());
  await p.goto(base + '?sandbox&nosound&nopad');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 90000 });
  const terrain = await p.evaluate(({ x0, x1, z0, z1 }) => {
    const { world } = window.lab;
    const heights = [];
    for (let z = z0; z <= z1; z += 2)
      for (let x = x0; x <= x1; x += 2) heights.push(Math.round(world.ground(x, z) * 100));
    return { heights, trees: world.trees.filter(Boolean).map(({ x, z, r, h, kind }) => ({ x, z, r, h, kind })) };
  }, BOUNDS);
  await p.goto('about:blank');
  const print = await p.evaluate(engrave, { ...terrain, RIVER, BROOK, COAST, ROADS, CROSSINGS, SITES, BOUNDS });
  writeFileSync(new URL('../public/vale/map.webp', import.meta.url), Buffer.from(print.split(',')[1], 'base64'));
} finally {
  server.close();
  await browser.close();
}

function engrave({ heights, trees, RIVER, BROOK, COAST, ROADS, CROSSINGS, SITES, BOUNDS }) {
  const { x0, z0, x1, z1 } = BOUNDS,
    W = x1 - x0,
    H = z1 - z0,
    scale = 4;
  const paper = document.createElement('canvas');
  paper.width = W * scale;
  paper.height = H * scale;
  const c = paper.getContext('2d', { alpha: false, willReadFrequently: true });
  c.scale(scale, scale);
  c.translate(-x0, -z0);
  c.lineJoin = c.lineCap = 'round';
  let seed = 2182;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const jitter = (r) => r * (2 * rand() - 1),
    pick = (a) => a[Math.floor(rand() * a.length)];
  const ink = '#422e26',
    cream = '#fff1c2';
  function paint(p, fill, edge, width = 0.8) {
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = width;
      c.stroke(p);
    }
    return p;
  }
  const draw = (d, ...a) => paint(new Path2D(d), ...a);
  function path(points, smooth = false) {
    const p = new Path2D();
    p.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i],
        next = points[i + 1];
      if (smooth && next) p.quadraticCurveTo(x, y, (x + next[0]) / 2, (y + next[1]) / 2);
      else p.lineTo(x, y);
    }
    return p;
  }
  const line = (pts, color = ink, w = 0.55) => paint(path(pts), null, color, w);
  const oval = (x, y, w, h, ...a) => {
    const p = new Path2D();
    p.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    return paint(p, ...a);
  };
  function at(x, y, s, fn, angle = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(s, s);
    fn();
    c.restore();
  }
  // Transparent washes over relief. Sample the same ground the player walks on.
  const wash = c.createImageData(W * 2, H * 2),
    data = wash.data,
    stride = W / 2 + 1;
  function sample(a, row, x, y) {
    const i = Math.floor(x) + Math.floor(y) * row,
      u = x % 1,
      v = y % 1;
    return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + row] * (1 - u) + a[i + row + 1] * u) * v;
  }
  const grain = Float32Array.from({ length: 512 * 512 }, () => jitter(1));
  const noise = (x, y) => sample(grain, 512, x, y);
  const height = (x, y) =>
    sample(
      heights,
      stride,
      Math.max(0, Math.min(W / 2 - 0.001, x / 2)),
      Math.max(0, Math.min(H / 2 - 0.001, y / 2)),
    ) / 100;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  for (let j = 0; j < H * 2; j++)
    for (let i = 0; i < W * 2; i++) {
      const x = i / 2,
        y = j / 2,
        h = height(x, y),
        k = (j * W * 2 + i) * 4;
      const n = noise(x / 35, y / 35) * 22 + noise(x / 8, y / 8) * 10 + noise(x / 1.6, y / 1.6) * 7;
      const slope = height(x + 3, y + 3) - height(x - 3, y - 3);
      const light = Math.min(36, Math.max(-63, slope * 10)) + n + jitter(5);
      const green = clamp((h - 7) / 25 + n / 120);
      // Same field as before the expansion: its offset is measured from the old corner (-320, -288).
      const wheat = clamp(1 - Math.hypot(x - 240, y - 602) / 146 + n / 90);
      const contour = h > 10 && h % 5 < 0.15 + Math.abs(slope) * 0.06 ? 17 : 0;
      data[k] = 218 - green * 102 + light + wheat * 33 - contour;
      data[k + 1] = 205 - green * 60 + light * 0.86 - wheat * 12 - contour;
      data[k + 2] = 145 - green * 26 + light * 0.7 - wheat * 48 - contour;
      data[k + 3] = 255;
    }
  const layer = document.createElement('canvas');
  layer.width = wash.width;
  layer.height = wash.height;
  layer.getContext('2d').putImageData(wash, 0, 0);
  c.drawImage(layer, x0, z0, W, H);
  for (let i = 0; i < 12500; i++) {
    const x = jitter(x1),
      y = jitter(z1);
    line(
      [
        [x, y],
        [x + rand() * 3, y - 0.6],
      ],
      pick(['#fff5c963', '#78431e4a', '#726c364a']),
      0.4,
    );
  }
  // Orchard terraces, furrows and dry stone walls.
  const plots = [];
  function field(pts, color, angle) {
    c.save();
    const p = paint(path([...pts, pts[0]]), color, '#684624a6', 0.8);
    plots.push(p);
    c.clip(p);
    c.translate(...pts[0]);
    c.rotate(angle);
    for (let x = -90; x < 90; x += 3.3) {
      line(
        [
          [x, -100],
          [x + jitter(1), 100],
        ],
        '#7c48278f',
        0.7,
      );
      line(
        [
          [x + 1, -100],
          [x + 1, 100],
        ],
        '#ffe999b0',
        1.2,
      );
    }
    c.restore();
  }
  field(
    [
      [-264, 25],
      [-249, 22],
      [-247, 38],
      [-254, 49],
    ],
    '#d59741',
    0.36,
  );
  field(
    [
      [-246, 20],
      [-238, 17],
      [-237, 35],
      [-244, 39],
    ],
    '#b67f41',
    -0.26,
  );
  field(
    [
      [-243, 80],
      [-221, 80],
      [-205, 92],
      [-225, 100],
    ],
    '#e3a841',
    -0.64,
  );
  field(
    [
      [-219, 104],
      [-191, 97],
      [-175, 108],
      [-203, 121],
    ],
    '#c4923f',
    0.58,
  );
  field(
    [
      [-162, 37],
      [-122, 26],
      [-113, 52],
      [-155, 68],
    ],
    '#d7a350',
    0.84,
  );
  field(
    [
      [-168, 84],
      [-156, 70],
      [-136, 92],
      [-153, 100],
    ],
    '#af9d42',
    -0.55,
  );
  // Each ridge silhouettes against the next one, with wash fading into
  // the valley. Clip snow and rock hatching to its own skyline.
  function peak() {
    const ridge = 'M-35 5L-24 -4L-19 -6L-12 -17L-10 -16L-2 -28Q0 -31 2 -28L9 -18L11 -19L20 -7L25 -5L34 5';
    function pigment(colour) {
      const g = c.createLinearGradient(0, -12, 0, 5);
      g.addColorStop(0, colour);
      g.addColorStop(1, colour + '00');
      return g;
    }
    const canopy = draw(ridge + 'Z', pigment('#b29775'));
    c.save();
    c.clip(canopy);
    draw('M0 -30L34 -20L34 6L20 0L15 -3L16 2L10 -1L6 4L3 -6L-1 -10L1 -11L-3 -15L1 -18Z', pigment('#506062'));
    draw('M-27 0L-13 -16L-16 -6L-4 -16L-13 -3L-14 -5L-19 2Z', pigment('#dfc18a'));
    for (let x = 1; x < 18; x += 2) {
      const y = x - 19;
      line(
        [
          [x, y],
          [x + 5, y + 7],
        ],
        pigment('#384b51'),
        0.62,
      );
    }
    draw('M-22 -10L-11 -32L11 -32L22 -9L11 -15L12 -10L4 -17L6 -10L0 -19L-3 -14L-4 -17L-11 -9L-10 -13Z', '#fff4d7');
    draw('M0 -30L12 -16L12 -10L4 -17L6 -10L0 -19L2 -21Z', '#a6b6b4');
    c.restore();
    draw(ridge, null, pigment('#4a4339'), 0.85);
  }
  // Staggered passes leave room for the source of the river and the dome.
  for (const [x, y, s] of [
    [-308, -250, 1.65],
    [-243, -255, 1.27],
    [-197, -261, 0.95],
    [-135, -257, 1.23],
    [-76, -251, 1.53],
    [-17, -256, 1.3],
    [44, -257, 1.55],
    [105, -269, 1.35],
    [155, -272, 0.92],
    [203, -263, 1.45],
    [259, -255, 1.3],
    [318, -258, 1.41],
    [-337, -222, 1.4],
    [-278, -222, 1.66],
    [-223, -228, 1.3],
    [-114, -224, 1.6],
    [-55, -241, 0.91],
    [70, -251, 1.16],
    [228, -230, 1.11],
    [291, -225, 1.73],
    [330, -212, 0.94],
  ])
    at(x, y, s, peak);
  // Water and the receding, engraved tide lines.
  const coast = path(COAST, true);
  coast.lineTo(-410, 360);
  coast.lineTo(440, 360);
  coast.closePath();
  const sea = c.createLinearGradient(0, 120, 0, 294);
  sea.addColorStop(0, '#599f97');
  sea.addColorStop(1, '#16556a');
  paint(coast, sea, '#99754a', 7);
  paint(coast, sea, '#ffdf9c', 5.7);
  c.save();
  c.clip(coast);
  for (const d of [40, 31, 23, 16, 10, 5]) paint(coast, null, '#a8e1ba35', d);
  for (const d of [26, 18, 11, 6, 3]) {
    c.setLineDash([d * 1.5, 2, 4, 2]);
    paint(coast, null, '#fff2c899', d === 3 ? 1.4 : 0.7);
  }
  c.setLineDash([]);
  for (let i = 0; i < 4200; i++) {
    at(jitter(320), rand() * 300, 0.32 + rand(), () =>
      draw('M-6 0 Q-3 1 0 -1 Q2 .7 6 0', null, rand() > 0.4 ? '#b9ebe68c' : '#17364577', 0.55),
    );
  }
  c.restore();
  c.save();
  const land = new Path2D(coast);
  land.rect(x0, z0, W, H);
  c.clip(land, 'evenodd');
  for (const pts of [RIVER, BROOK]) {
    const w = pts === RIVER ? 12 : 5,
      p = path(pts, true);
    for (const [extra, color] of [
      [4, '#64714e'],
      [2, '#fee6a6'],
      [1, '#3a544d'],
      [0, '#44878a'],
      [-2, '#87c6b4'],
      [-4, '#5aa8a3'],
    ])
      paint(p, null, color, w + extra);
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i],
        [a, b] = pts[i - 1];
      for (let k = 0; k < 8; k++) {
        const t = rand();
        at(
          x + (a - x) * t + jitter(w * 0.2),
          y + (b - y) * t + jitter(w * 0.2),
          0.4 + rand(),
          () => {
            draw('M-3 0 Q-1 .6 2 0', null, '#fffee8b0', 0.7);
          },
          Math.atan2(b - y, a - x),
        );
      }
    }
  }
  c.restore();
  // Keep the road network readable at thumbnail size. The ink outlines run
  // underneath the entire network so there are no bars across junctions.
  const routes = ROADS.map((pts) => path(pts, true));
  c.setLineDash([1.6, 3.4]);
  for (const p of routes.slice(8)) paint(p, null, '#824521cb', 1.6);
  c.setLineDash([]);
  for (const [w, colour] of [
    [4.25, '#805332'],
    [2.94, '#ffe4a3'],
    [1.15, '#ffefc1'],
  ]) {
    for (const p of routes.slice(0, 8)) paint(p, null, colour, w);
  }
  for (const { x, z, dx, dz, brook, id } of CROSSINGS) {
    if (id === 'market' || id === 'copper') continue; // their own bridges below
    at(
      x,
      z,
      brook ? 0.64 : 1,
      () => {
        draw('M-10 3Q0 1 10 3V-3Q0 -5 -10 -3Z', '#b98047', ink, 1);
        for (let i = -8; i <= 8; i += 2)
          line(
            [
              [i, -3 + i * i * 0.01],
              [i, 2 + i * i * 0.01],
            ],
            '#734028',
            0.61,
          );
        draw('M-10 -2.3Q0 -4.3 10 -2.3M-10 2Q0 0 10 2', null, '#ffdc8b', 1);
      },
      Math.atan2(dz, dx),
    );
  }
  function pine() {
    draw(
      'M0 -17 -3 -10 -1.5 -10.5 -5 -6 -3 -6.5 -6 -1 -1 -2 0 1 1 -2 6 -1 3 -6 5 -5 1.8 -10 3 -9Z',
      pick(['#254d41', '#2f5c4d', '#3c6552']),
      '#273932',
      0.8,
    );
    draw(
      'M0 -16 -2.5 -10 -1 -11 -4 -7 -2 -8 -4 -4 0 -6 -1 -7 .5 -10 -.5 -10Z',
      pick(['#9ab365', '#78995b', '#bcc475']),
    );
    line(
      [
        [1, -3],
        [3, -2.5],
      ],
      '#829349',
      0.6,
    );
  }
  function oak(color) {
    draw('M-.3 1 -1 -4 -3 -7 0 -5 3 -8 1 -4 .6 1Z', ink);
    draw(
      'M-5 -5 Q-9 -6 -6 -10 Q-6 -14 -3 -13 Q0 -17 3 -13 Q7 -13 6 -10 Q10 -6 5 -5 Q2 -2 0 -5 Q-3 -3 -5 -5Z',
      color,
      '#45462b',
      0.85,
    );
    draw('M-5 -6 Q-8 -9 -5 -10 Q-5 -14 -2 -12 Q0 -16 3 -12 L1 -11 Q0 -9 -3 -10Z', '#fff3a887');
    draw('M-2 -5 Q1 -5 1 -8 Q5 -7 6 -11 Q9 -7 5 -5 Q3 -3 1 -5Z', '#18291482');
    line(
      [
        [-3, -7],
        [-1, -8],
        [1, -7],
      ],
      '#465329',
      0.7,
    );
  }
  // Reserve quiet space around the painted skylines and their captions.
  // Trunks are sampled in map metres, but canopies extend north of them.
  const reserves = Object.values(SITES).map(({ id, x, z }) => {
    const [rx, rise] = {
      cider: [46, 58],
      copper: [45, 48],
      hushwood: [44, 47],
      academy: [45, 61],
      saltwind: [44, 53],
      bellbridge: [52, 66],
      star: [36, 44],
      inn: [40, 43],
    }[id];
    return (u, v) => Math.abs(u - x) < rx && v > z - rise && v < z + 36;
  });
  const nearTrail = (u, v) =>
    [...ROADS, RIVER, BROOK].some((pts) =>
      pts.some(([x, y], i) => {
        if (!i) return false;
        const [a, b] = pts[i - 1],
          dx = x - a,
          dy = y - b;
        const t = clamp(((u - a) * dx + (v - b) * dy) / (dx * dx + dy * dy));
        return Math.hypot(a + t * dx - u, b + t * dy - v) < (pts === RIVER ? 11 : pts === BROOK ? 7 : 5.1);
      }),
    );
  for (const { x, z, h, kind } of trees.sort((a, b) => a.z - b.z)) {
    if (z < -221 && (x < -108 || x > 192)) continue;
    const s = Math.min(1.18, Math.max(0.43, h / 14)) * 0.86;
    const y = z - 6 * s;
    if (reserves.some((test) => test(x, y)) || nearTrail(x, y)) continue;
    if (plots.some((p) => c.isPointInPath(p, (x - x0) * scale, (y - z0) * scale))) continue;
    oval(x + 1.8 * s, z - s, 6 * s, 2 * s, '#32291738');
    if (kind === 'pine') at(x, z, s, pine);
    else
      at(x, z, s * 0.86, () =>
        oak(
          pick(x < -170 && z > 0 ? ['#c06521', '#cc9227', '#9b9722'] : ['#99a246', '#869643', '#60814c', '#818e3b']),
        ),
      );
  }
  // A small palette shared by the eight landmark illustrations.
  const brick = '#b24a29',
    garnet = '#762f22',
    slate = '#345071',
    gold = '#e2a841',
    stone = '#f9dc9e',
    umber = '#ac693b',
    timber = '#643a26',
    glass = '#2c3541';
  const washAcross = (x1, x2, ...tones) => {
    const g = c.createLinearGradient(x1, 0, x2, 0);
    tones.forEach((v, i) => g.addColorStop(i / (tones.length - 1), v));
    return g;
  };
  // Dry-brushed colour puddles, with no hard elliptical shadow outlines.
  function pool(x, y, w, h, colour) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const tint = c.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    tint.addColorStop(0, colour);
    tint.addColorStop(0.58, colour + 'c5');
    tint.addColorStop(1, colour + '00');
    oval(0, 0, 1, 1, tint);
    c.restore();
  }
  function place(id, span, fn) {
    const { x, z } = SITES[id];
    at(x, z, 1, () => {
      pool(0, -12, span * 1.36, 33, '#f7df9f');
      if (id === 'star') pool(0, -25, span * 1.45, 35, '#dae2a9');
      if (id === 'cider') pool(-14, -32, 35, 32, '#fae1a3');
      pool(0, 0, span * 1.18, 6.8, '#9c9943');
      c.globalAlpha = 0.6;
      pool(2, 1, span, 3.7, '#633921');
      c.globalAlpha = 1;
      fn();
    });
  }
  const detail = (d, col = timber, w = 0.66) => draw(d, null, col, w);
  function bush(x, y, s) {
    at(x, y, s, () => {
      draw('M-6 0Q-8 -4 -4 -4C-5 -10 3 -10 3 -6Q8 -6 6 -1L3 0Z', '#596931', '#444128', 0.85);
      draw('M-6 -1Q-7 -4 -3 -4Q-4 -9 2 -7Q-1 -6 0 -4Q-4 -4 -6 -1Z', '#b2bf55');
      detail('M0 -2l2 -1 1 1', '#9ca746');
    });
  }
  function arch(x, y, size, fill = glass) {
    at(x, y, size, () => {
      draw('M-2 0V-5Q-2 -7 0 -8Q2 -7 2 -5V0Z', fill, ink, 0.7);
      if (fill === glass) draw('M-.95 -.8V-5L0 -6.5L.95 -5V-.8Z', '#f7bd57');
      else oval(1, -3, 0.47, 0.47, gold);
    });
  }
  function pennant(x, y) {
    at(x, y, 1, () => {
      detail('M0 2V-11', ink, 1);
      draw('M0 -10C5 -12 8 -7 13 -9Q10 -5 6 -5L8 -3Q4 -3 0 -5Z', '#b93621', ink, 0.84);
      detail('M1 -9Q4 -10 7 -8', '#ffd487');
      oval(0, -11, 1, 1, gold, ink, 0.5);
    });
  }
  function cottage(x, y, s, red = true) {
    at(x, y, s, () => {
      draw('M-12 0V-14L-4 -24L12 -13V0Z', stone, ink, 1.2);
      draw('M3 0V-12H12V0Z', '#bd7948', ink, 0.9);
      draw('M-11 -10V-13L-4 -22L3 -13V-10L-4 -18Z', '#b5733d');
      draw('M-14 -12L-4 -26H6L14 -12H2L-4 -22L-12 -12Z', red ? brick : slate, ink, 1.2);
      draw('M-4 -25H5L11 -15H3Z', red ? '#d76b32' : '#587191');
      detail('M-2 -22H6M0 -19H8M2 -16H10', red ? garnet : '#273a56', 0.58);
      detail('M-12 -13L-4 -24H5', '#ffc467', 0.96);
      detail('M-11 -9H3V0M-10 -8V0M1 -8V0M4 -2H11', timber, 1);
      arch(-4, 0, 0.93, timber);
      draw('M-5.3 -11V-15H-2.7V-11ZM5 -5V-10H7V-5ZM9 -5V-10H11V-5Z', ink);
      detail('M-5 -13H-3M5 -8H7M9 -8H11', gold, 0.65);
    });
  }
  function spire(x, y, s, blue = false) {
    at(x, y, s, () => {
      draw('M-6.5 0V-24H6.5V0Z', washAcross(-6, 6, cream, stone, '#b07146'), ink, 1.2);
      draw('M-7 -22H7V-19H-7Z', umber, ink, 0.92);
      arch(-2.5, -8, 0.86);
      arch(2.5, -8, 0.86);
      detail('M-6 -5H6M-6 -17H6');
      draw('M-8 -23Q-3 -28 0 -44Q3 -28 8 -23Z', blue ? slate : brick, ink, 1.23);
      draw('M0 -40Q-2 -30 -6 -24H-2Z', blue ? '#7891ac' : '#ef8940');
      detail('M-5 -26H5M-3 -31H3', blue ? '#233a57' : garnet);
      detail('M-7 -22H7', gold, 1.2);
      oval(0, -44, 1.35, 1.35, gold, ink, 0.8);
    });
  }
  // Cider Hill. The sails turn in open sky, clear of the farmhouse.
  place('cider', 40, () => {
    at(-14, 0, 1, () => {
      draw('M-12 0L-7 -29H7L12 0Z', washAcross(-12, 12, '#ffd78d', '#fff1c2', '#f0c27b', '#b07540'), ink, 1.25);
      draw('M-8 -28Q-7 -38 0 -40Q7 -38 8 -28Z', brick, ink, 1.25);
      draw('M-6 -30Q-5 -37 0 -38L-2 -30Z', '#e98137');
      draw('M-9 -30H9V-27H-9Z', timber, ink, 0.85);
      detail('M-8 -29H8', '#dd9450');
      draw('M-11 -4H11L12 0H-12Z', umber, ink, 0.75);
      arch(0, 0, 1.16, timber);
      arch(0, -14, 0.78);
      detail('M-8 -8H-5M6 -11H8M-6 -22H-3M4 -20H6', '#ad7545', 0.83);
      for (let i = 0; i < 4; i++)
        at(
          0,
          -31,
          1,
          () => {
            draw('M0 -5V-20L5 -18L4 -6Z', cream, ink, 0.97);
            detail('M0 0V-20', timber, 1.38);
            detail('M.5 -9L4 -10M.5 -13L4 -14M.5 -17L4.4 -17.5', '#af7546', 0.73);
          },
          0.53 + (i * Math.PI) / 2,
        );
      oval(0, -31, 3.12, 3.12, gold, ink, 1.18);
      oval(0, -31, 1.13, 1.13, ink);
    });
    cottage(19, 0, 0.89);
    at(36, 0, 0.86, () => oak('#879238'));
    bush(-28, 1, 0.8);
    bush(4, 1, 0.68);
    bush(34, 1, 0.6);
    detail('M-37 -1V-7M-33 -1V-6M-38 -5L-30 -4', timber, 1.24);
  });

  // Copper Falls. A single stepped cascade meets the millrace at the wheel.
  place('copper', 37, () => {
    draw('M-4 -18L4 -39L11 -40L15 -32L20 -30L22 -18L12 -11Z', '#896345', ink, 1);
    draw('M4 -38L11 -39L14 -33L10 -31L7 -34L4 -30Z', '#a2a255');
    draw('M9 -31L15 -32L20 -28L18 -23L11 -22L13 -25L9 -26Z', '#c99c64');
    detail('M8 -30L12 -27L11 -22L16 -20M10 -36L8 -31M15 -31L14 -28', '#503d32', 0.86);
    bush(11, -36, 0.74);
    draw('M-6 -44Q-7 -31 6 -30Q3 -15 17 -8Q21 -5 24 -5L14 0H5L-8 -29Z', '#70bebb');
    detail('M-5 -40Q-4 -32 5 -30Q3 -17 15 -10M2 -28Q1 -21 4 -16M-2 -31L-1 -24', '#fff9cd', 1.16);
    at(23, -4, 0.81, pine);
    at(30, -6, 1.4, pine);
    pool(14, 2, 26, 6.7, '#5da29c');
    detail('M-8 2Q-4 1 1 2M6 5Q13 4 18 6M16 -1Q18 -4 21 -1L25 0M14 2Q17 1 24 3', cream, 1.24);
    cottage(-17, 0, 1.23);
    at(6, -9, 1, () => {
      oval(0, 0, 11, 11, '#4e3829', ink, 1.25);
      oval(0, 0, 9.15, 9.15, '#325557', '#d5944b', 1.48);
      for (let n = 0; n < 10; n++)
        at(
          0,
          0,
          1,
          () => {
            detail('M0 -1V-9', '#f4b258', 1.11);
            draw('M-1 -12H1V-10H-1Z', umber, ink, 0.51);
          },
          (n * Math.PI) / 5,
        );
      oval(0, 0, 2.5, 2.5, gold, ink, 1.1);
    });
    bush(-32, 1, 0.93);
  });

  // The bell hangs in an open belfry above a three-span stone bridge.
  place('bellbridge', 47, () => {
    cottage(-28, -6, 1.04);
    cottage(28, -6, 1.04);
    draw('M-10 -6V-34H10V-6Z', stone, ink, 1.2);
    draw('M5 -6V-33H9V-6Z', '#c7804b');
    draw('M-12 -34L0 -52L12 -34Z', brick, ink, 1.2);
    draw('M-9 -35L0 -49L-3 -35Z', '#ee893b');
    detail('M-12 -33H12M-11 -18H11', ink, 2.3);
    detail('M-12 -33H12M-11 -18H11', gold, 0.93);
    draw('M-6 -20V-25A6 6 0 0 1 6 -25V-20Z', glass, ink, 0.9);
    draw('M-4 -22Q-2 -23 -2.5 -26Q0 -32 2.5 -26Q2 -23 4 -22Z', gold, cream, 0.55);
    oval(0, -21, 0.82, 0.8, cream);
    detail('M-9 -14H9', umber, 1);
    pool(2, 4, 38, 9.2, '#4d999a');
    draw('M-11 4A11 11 0 0 1 11 4ZM-31 4A8 8 0 0 1 -15 4ZM15 4A8 8 0 0 1 31 4Z', '#4d999a');
    detail('M-27 5Q-24 4 -19 5M-8 4Q0 2 7 4M-16 8Q-11 6 -4 8M6 8H17M19 5Q23 4 26 5', '#fffbce', 1.05);
    draw('M-36 5V-7Q0 -17 36 -7V5H31A8 8 0 0 0 15 5H11A11 11 0 0 0 -11 5H-15A8 8 0 0 0 -31 5Z', stone, ink, 1.35);
    detail('M-36 -4Q0 -14 36 -4M-34 2Q-23 -15 -13 1M13 1Q23 -15 34 2', umber, 0.99);
    detail('M-36 -7Q0 -17 36 -7', ink, 1.2);
    for (const x of [-34, -13, 13, 34]) oval(x, 1, 1.45, 1.45, umber);
    bush(-40, 3, 0.9);
    bush(39, 3, 0.8);
  });
  // Academy. Two slate spires, a rose window and a cloister.
  place('academy', 40, () => {
    draw('M-29 -3V-19L-21 -27H21L29 -19V-3Z', stone, ink, 1.1);
    draw('M-30 -18L-22 -28H22L30 -18Z', slate, ink, 1);
    detail('M-27 -19H27M-23 -26H23', '#8eacc7', 0.9);
    for (const x of [-20, -15, 15, 20]) arch(x, -5, 0.85);
    for (const x of [-29, 29]) spire(x, -3, 0.88, true);
    draw('M-11 -2V-28L0 -44L11 -28V-2Z', washAcross(-11, 11, stone, cream, '#cf8850'), ink, 1.25);
    draw('M-14 -26L0 -49L14 -26H10L0 -42L-10 -26Z', slate, ink, 1.12);
    detail('M-11 -27L0 -45L11 -27', gold, 0.8);
    oval(0, -26, 5.2, 5.2, slate, ink, 1.12);
    draw('M0 -31L1 -27L4 -26L1 -25L0 -21L-1 -25L-4 -26L-1 -27Z', cream);
    detail('M-10 -18H10M-8 -3V-16M8 -3V-16');
    arch(0, -2, 1.75);
    draw('M-34 -3H34V0H-34Z', umber, ink, 0.92);
    detail('M-11 -3H11M-13 0H13M-15 3H15', cream, 1.35);
    pennant(0, -47);
    bush(-34, 1, 0.75);
    bush(34, 1, 0.72);
  });
  // The orchard observatory faces the eastern sky.
  place('star', 32, () => {
    at(-22, 0, 0.83, () => oak('#b78528'));
    at(23, 0, 0.78, () => oak('#cb8429'));
    draw('M-16 0V-15H16V0Z', washAcross(-16, 16, '#f1ad5a', cream, '#bc7844'), ink, 1.1);
    draw('M-17 -16A17 17 0 0 1 17 -16Z', washAcross(-17, 17, '#9c4629', '#f7963c', '#ac4323', garnet), ink, 1.18);
    detail('M-10 -16Q-10 -30 0 -33Q10 -30 10 -16M0 -16V-33', garnet, 0.86);
    detail('M-15 -18Q-14 -29 -5 -31', '#ffcc78', 0.95);
    draw('M-18 -17H18V-14H-18Z', gold, ink, 0.93);
    for (const x of [-11, 11]) arch(x, -5, 0.84);
    arch(0, 0, 1.36, timber);
    at(
      6,
      -25,
      1,
      () => {
        draw('M0 -2L19 -4V4L0 2Z', gold, ink, 1.15);
        draw('M14 -4H19V4H14ZM4 -3H7V3H4Z', slate, ink, 0.7);
        detail('M8 -1.5H13', cream, 1);
        oval(19, 0, 1.65, 4.5, '#84b5b8', ink, 1.05);
      },
      -0.58,
    );
    draw('M-18 -40L-16 -34L-11 -32L-16 -31L-18 -25L-20 -31L-25 -32L-20 -34Z', cream, ink, 0.73);
    bush(-19, 1, 0.7);
    bush(18, 1, 0.68);
  });
  place('hushwood', 38, () => {
    for (const [x, s] of [
      [-30, 1.5],
      [-22, 2.18],
      [26, 1.86],
      [33, 1.21],
    ])
      at(x, -2, s, pine);
    draw('M-4 -21H1V-34H-4Z', umber, ink, 0.95);
    detail('M-2 -36C-6 -39 5 -39 1 -44', '#fff6da', 1.45);
    pool(0, 2, 39, 5, '#85953e');
    cottage(-8, 0, 1.18);
    cottage(18, 0, 0.75);

    for (const x of [-27, -22, -17, -12, 8, 13, 18, 23]) detail('M' + x + ' 6v-6', timber, 1.4);
    detail('M-29 2H-10M6 2H25', timber, 1.15);
    bush(-31, 4, 0.83);
    bush(28, 4, 0.92);
  });
  place('inn', 36, () => {
    at(-11, -16, 1.6, () => oak('#73812e'));
    draw('M12 -11V-30H18V-11Z', umber, ink, 1.02);
    detail('M11 -30H19', ink, 2.1);
    draw('M-32 0Q-24 -20 -6 -19C12 -21 24 -18 32 0Z', '#6e852e', ink, 1.13);
    draw('M-28 -4Q-15 -25 19 -14C13 -12 8 -17 3 -14Q-5 -17 -28 -4Z', '#acc646');
    draw('M-23 0Q-18 -15 0 -15Q18 -15 23 0Z', stone, ink, 1.04);
    for (const x of [-14, 14]) {
      oval(x, -5, 3.32, 3.32, timber, ink, 0.85);
      detail('M' + (x - 2) + ' -5h4M' + x + ' -7v4', '#ffcf66', 1);
    }
    oval(0, -6, 8.14, 8.14, '#d28c41', ink, 1.03);
    oval(0, -6, 6.35, 6.35, '#944121', ink, 0.8);
    detail('M-3 -11V-1M0 -12V0M3 -11V-1M-6 -7H-4M-6 -4H-4', timber, 0.82);
    oval(3, -5, 1.18, 1.18, cream, ink, 0.64);
    detail('M-7 1H7M-9 3H9', '#a46736', 1.55);
    bush(-23, 1, 0.86);
    bush(-29, 2, 0.66);
    bush(22, 1, 0.74);
    bush(27, 2, 0.68);
    for (const x of [-24, -21, 22, 26]) oval(x, -2, 0.99, 0.99, '#ffd37b');
  });
  // Two fortified quays and a harbour gate. Keep the docks inside the
  // vignette rather than running timber down through the caption.
  place('saltwind', 40, () => {
    pool(0, 4, 40, 10, '#398f91');
    draw('M-28 -7V-20H28V-7Z', stone, ink, 1.17);
    draw('M-29 -17L-22 -25H22L29 -17Z', brick, ink, 1.15);
    detail('M-23 -22H23', '#ed9045', 0.88);
    for (const x of [-25, 25]) spire(x, -5, 0.81);
    draw('M-18 -5V-14H18V-5Z', stone, ink, 1);
    for (const x of [-15, -11, 11, 15]) arch(x, -7, 0.62);
    draw('M-9 -3V-31H9V-3Z', washAcross(-9, 9, cream, stone, umber), ink, 1.15);
    draw('M-10 -29V-36H-6V-33H-2V-36H2V-33H6V-36H10V-29Z', stone, ink, 1.16);
    detail('M-9 -27H9', umber, 1.22);
    pennant(0, -36);
    for (const x of [-4, 0, 4]) arch(x, -18, 0.64);
    arch(0, -3, 1.65, timber);

    detail('M-14 2H-6M5 3H12M-10 6H7M-31 4H-25M25 3H30M8 9H14M-6 10H1', cream, 1.15);
    for (const x of [-20, 20])
      at(x, -5, 1, () => {
        draw('M-11 0H11V3H4V12H-3V3H-11Z', umber, ink, 1);
        detail('M-2 4H3M-2 7H3M-2 10H3M-10 1H10', '#efb961', 0.77);
        for (const u of [-3, 4]) oval(u, 11, 1.22, 1.22, stone, ink, 0.66);
      });
    bush(-33, -3, 0.75);
    bush(32, -3, 0.67);
  });
  function ship() {
    line(
      [
        [0, -25],
        [0, 0],
      ],
      ink,
      1.6,
    );
    draw('M-14 -3Q1 -8 -2 -23Z M2 -20 12 -5 2 -4Z', cream, ink);
    draw('M-17 -2Q-3 2 16 -3L10 3H-10Z', '#9f4225', ink);
    draw('M0 -26 10 -24 0 -22Z', brick, ink);
    draw('M-22 4Q-12 3 2 5T21 3', null, cream, 1.1);
  }
  at(276, 105, 0.91, ship);
  at(133, 224, 1.1, ship);
  at(170, 238, 0.62, ship);
  for (let i = 0; i < 19; i++) {
    at(215 + jitter(105), 239 + jitter(33), 0.7 + rand() * 0.65, () =>
      draw('M-5 0Q-2 -1 0 2Q2 -1 5 0', null, cream, 0.9),
    );
  }
  // The dark burnished edge belongs to the print, avoiding fractional
  // translucent CSS layers on top of the whole chart.
  const band = c.createLinearGradient(0, z0, 0, z1);
  for (const [t, v] of [
    [0, 0.85],
    [0.06, 0.56],
    [0.15, 0],
    [0.84, 0],
    [1, 0.83],
  ])
    band.addColorStop(t, 'rgba(18,18,36,' + v + ')');
  c.fillStyle = band;
  c.fillRect(x0, z0, W, H);
  for (let i = 0; i < 14; i++) {
    c.strokeStyle = '#180e211c';
    c.lineWidth = (i + 1) * 2;
    c.strokeRect(x0, z0, W, H);
  }
  // Paper tooth across the whole plate, including the ink.
  const pix = c.getImageData(0, 0, paper.width, paper.height);
  for (let i = 0; i < pix.data.length; i += 4) {
    const v = jitter(4);
    for (let j = 0; j < 3; j++) pix.data[i + j] += v;
  }
  c.putImageData(pix, 0, 0);
  return paper.toDataURL('image/webp', 0.88);
}
