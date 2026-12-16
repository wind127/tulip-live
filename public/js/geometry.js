// The stage uses 540 × 960 logical units. Each lane is offset toward the field.
export const W = 540,
  H = 960;
export const TRACK = Object.freeze({ x: 5, y: 121, width: 530, height: 715, radius: 128, pitch: 34 });
export const mod = (n, d) => ((n % d) + d) % d;
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export function laneSpec(lane) {
  const g = TRACK,
    inset = lane * g.pitch;
  const r = g.radius - inset,
    w = g.width - 2 * g.radius,
    h = g.height - 2 * g.radius;
  return {
    x: g.x + inset,
    y: g.y + inset,
    width: g.width - 2 * inset,
    height: g.height - 2 * inset,
    r,
    w,
    h,
    length: 2 * (w + h) + 2 * Math.PI * r,
  };
}
// Arc length controls speed. Mirror the reference path for clockwise travel.
function westbound(lane, t) {
  const { x, y, width, height, r, w, h, length } = laneSpec(lane);
  const cx = x + width / 2,
    bx = x + width,
    by = y + height,
    quarter = (r * Math.PI) / 2;
  let d = mod(t, 1) * length;
  function turn(ix, iy, a) {
    const phi = a - d / r;
    return { x: ix + r * Math.cos(phi), y: iy + r * Math.sin(phi), dx: Math.sin(phi), dy: -Math.cos(phi) };
  }
  if (d < w / 2) return { x: cx - d, y, dx: -1, dy: 0 };
  d -= w / 2;
  if (d < quarter) return turn(x + r, y + r, -Math.PI / 2);
  d -= quarter;
  if (d < h) return { x, y: y + r + d, dx: 0, dy: 1 };
  d -= h;
  if (d < quarter) return turn(x + r, by - r, Math.PI);
  d -= quarter;
  if (d < w) return { x: x + r + d, y: by, dx: 1, dy: 0 };
  d -= w;
  if (d < quarter) return turn(bx - r, by - r, Math.PI / 2);
  d -= quarter;
  if (d < h) return { x: bx, y: by - r - d, dx: 0, dy: -1 };
  d -= h;
  if (d < quarter) return turn(bx - r, y + r, 0);
  d -= quarter;
  return { x: bx - r - d, y, dx: -1, dy: 0 };
}
export function pointAt(lane, t) {
  const p = westbound(lane, t);
  return { ...p, x: W - p.x, dx: -p.dx };
}
export function slots(n, fraction) {
  const rows = Math.ceil(n / 3);
  const separation = Math.min(0.038, 1 / Math.max(1, rows));
  return Array.from({ length: n }, (_, i) => {
    const lane = i % 3,
      row = Math.floor(i / 3);
    // Stagger adjacent lanes by 1.4% of a lap to clear nameplates on tight bends.
    const t = fraction - row * separation - lane * 0.014;
    const pose = pointAt(lane + 0.5, t);
    return { ...pose, t, lane, row, size: 22.4 + 13.6 * pose.dy ** 2 };
  });
}
export function groupOrder(state) {
  if (!state.leader) return state.people;
  const leader = state.people.find((p) => p.id === state.leader);
  if (!leader) return state.people;
  return [leader, ...state.people.filter((p) => p !== leader)];
}
export function roomGroup(s, now) {
  const all = groupOrder(s);
  const size = 14;
  if (all.length <= size) return all;
  const recent = s.effects
    .slice()
    .reverse()
    .find((e) => e.end > now && e.actor && e.kind !== 'like');
  const startAt = recent ? all.findIndex((p) => p.id === recent.actor) : -1;
  const start = startAt >= 0 ? Math.floor(startAt / size) * size : Math.floor(now / 8500) * size;
  return Array.from({ length: size }, (_, i) => all[(start + i) % all.length]);
}
