// The original Meadow has one pond. Bellwater's rivers, ponds and dry
// fissures can differ in height even within a single spell footprint.
export function waterLevel(world, x, z) {
  return world.waterAt?.(x, z) ?? world.water ?? -99;
}

export function surfaceAt(world, x, z) {
  return Math.max(world.ground(x, z), waterLevel(world, x, z));
}

// Terrain edits use the square height map including the apron around the
// playable rectangle. On Meadow this remains the original 256 m texture.
export function mapDistance(world, x, z) {
  const b = world.bounds;
  // The valley is a rectangle, so measure to its nearest edge.
  if (b) return Math.min(b.x1 - x, x - b.x0, b.z1 - z, z - b.z0);
  return 128 - Math.max(Math.abs(x), Math.abs(z));
}

// Guided spells stay inside the playable region, keeping their original
// buffers. Negative margins allow a small overshoot, up to the texture edge.
export function clampAim(world, p, margin) {
  const b = world.bounds;
  if (b) {
    // Keep the final sample inside the last texel even when overshooting.
    const lowX = b.x0 + .001, highX = b.x1 - .001, lowZ = b.z0 + .001, highZ = b.z1 - .001;
    p.x = Math.min(highX, b.x1 - margin, Math.max(lowX, b.x0 + margin, p.x));
    p.z = Math.min(highZ, b.z1 - margin, Math.max(lowZ, b.z0 + margin, p.z));
  } else {
    const dx = p.x - world.home[0], dz = p.z - world.home[1];
    const e = Math.hypot(dx, dz), most = world.edge - margin;
    if (e > most) { p.x = world.home[0] + (dx / e) * most; p.z = world.home[1] + (dz / e) * most; }
  }
}

// Bellwater returns a short-lived spatial query. Consume it in place and
// preserve Meadow's null tree at index zero when falling back to the list.
export function nearbyTrees(world, x, z, radius, direct) {
  const trees = world.nearTrees?.(x, z, radius);
  return trees && (!direct || trees.includes(direct)) ? trees : world.trees;
}

// Feet and planted staves need the same foundations, bridge decks and
// wading depth as the walker. A cinematic camera stays above the water.
export function walkFloor(world, x, z, y) {
  return world.bounds && world.walk ? world.walk(x, z, y) : world.ground(x, z);
}

export function cameraFloor(world, x, z) {
  return world.waterAt ? surfaceAt(world, x, z) : world.ground(x, z);
}
