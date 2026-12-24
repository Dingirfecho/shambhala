// Finding a way across the tiles.
const WET = new Set(['river', 'stream', 'lake']);
const JUMP = 1.05; // how much height a walker can climb or drop between tiles

export const open = (t) => !!t && !t.c && !t.block && !t.spot && !WET.has(t.terrain);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Shortest path between tiles, as a list without the first one. near: stop beside the goal. */
export function route(world, from, to, near = false) {
  const start = world.key(from.x, from.z), back = new Map([[start, null]]), queue = [from];
  const done = (t) => (near ? Math.abs(t.x - to.x) + Math.abs(t.z - to.z) === 1 && Math.abs(t.h - to.h) <= 2 : t === to);
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i];
    if (done(t)) {
      const path = [];
      for (let k = world.key(t.x, t.z); k !== start; k = back.get(k)) path.unshift(world.tiles.get(k));
      return path;
    }
    for (const [dx, dz] of SIDES) {
      const n = world.tile(t.x + dx, t.z + dz), k = world.key(t.x + dx, t.z + dz);
      if (back.has(k) || !open(n) || Math.abs(n.h - t.h) > JUMP) continue;
      back.set(k, world.key(t.x, t.z));
      queue.push(n);
    }
  }
  return null;
}

/** Every tile that can be reached. */
export function reach(world, from) {
  const seen = new Set([from]);
  for (const t of seen) for (const [dx, dz] of SIDES) { const n = world.tile(t.x + dx, t.z + dz); if (open(n) && Math.abs(n.h - t.h) <= JUMP) seen.add(n); }
  return seen;
}

export function nearestOpen(world, x, z, among) {
  let best = null, far = Infinity;
  for (const t of among || world.tiles.values()) { if (!open(t)) continue; const d = Math.hypot(t.x - x, t.z - z); if (d < far) { far = d; best = t; } }
  return best;
}
