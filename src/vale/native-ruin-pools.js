// Bellwater supplies its own buildings and ground. Keep the sandbox's two
// shelves of reusable spell bodies off the playable 640 m map. The exact
// labels and pillar chain are consumed by ruin.rock / heave / reset.
import { attachTrees } from './vegetation-physics.js';

export function appendRuinPools(plan, ctx) {
  const { builder: b, groundAt } = plan;
  attachTrees(b, ctx, groundAt);

  b.group = 'earth';
  const sods = [
    [1.7, 1.3, 0.42],
    [1.3, 1.1, 0.36],
    [2.1, 1.5, 0.46],
    [1.0, 0.9, 0.32],
    [1.5, 1.0, 0.4],
  ];
  const clods = [
    [0.56, 0.5, 0.4],
    [0.42, 0.4, 0.34],
    [0.34, 0.3, 0.26],
    [0.7, 0.5, 0.36],
  ];
  const shelf = { fixed: true, manual: true, role: 'shelf' };
  const z = -30;
  b.span('ground', [477, -3, z - 2], [481 + 16 * 2.7, 1 + 15 * 2.7, z], shelf);
  for (let i = 0; i < 224; i++) {
    const list = i < 72 ? sods : clods,
      size = list[i % list.length];
    const at = [480 + (i % 16) * 2.7, Math.floor(i / 16) * 2.7, z + size[2] / 2 + 0.003];
    b.box('earth', at, size, { manual: true, role: i < 72 ? 'sod' : 'clod' });
  }

  // Sandbox players have access to Earth as well as the original meadow
  // spellbook. Rock bodies are reserved even outside the arena.
  const count = 420,
    row = 20,
    gap = 3.2;
  b.span('ground', [597, -3, z - 2], [601 + row * gap, Math.ceil(count / row) * gap + 1, z], shelf);
  let prior;
  for (let i = 0; i < count; i++) {
    const at = [600 + (i % row) * gap, Math.floor(i / row) * gap, z + 1.253];
    const id = b.box('stone', at, [2.1, 2.1, 2.5], { manual: true, role: 'pillar' });
    if (i) {
      const p = b.pieces[prior].pos;
      b.weld(prior, id, [(p[0] + at[0]) / 2, (p[1] + at[1]) / 2, at[2]]);
    }
    prior = id;
  }
  return plan;
}
