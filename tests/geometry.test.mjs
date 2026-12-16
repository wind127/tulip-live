import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laneSpec, pointAt, slots, roomGroup, W } from '../public/js/geometry.js';

test('跑道闭合，内外三道在直道与弯道等弧长前进', () => {
  for (const lane of [0.5, 1.5, 2.5]) {
    const start = pointAt(lane, 0),
      end = pointAt(lane, 1),
      length = laneSpec(lane).length;
    assert.deepEqual(start, end);
    assert.equal(start.x, W / 2);
    assert.ok(start.dx > 0);
    for (let j = 0; j < 1500; j++) {
      const a = pointAt(lane, j / 1500),
        b = pointAt(lane, (j + 1) / 1500);
      const ratio = (1500 * Math.hypot(a.x - b.x, a.y - b.y)) / length;
      assert.ok(Math.abs(ratio - 1) < 0.0001);
      assert.ok(Math.abs(Math.hypot(a.dx, a.dy) - 1) < 0.00001);
    }
  }
});
test('满场 72 人全圈采样 600 帧，名牌不相交且避开邻近角色主体', () => {
  let overlap = 0,
    names = 0;
  for (let frame = 0; frame < 600; frame++) {
    const poses = slots(72, frame / 600);
    for (let j = 0; j < poses.length; j++) {
      const a = poses[j];
      const z = a.size;
      assert.ok(a.x >= 16 && a.x <= 524);
      assert.ok(a.y + z * 0.58 < 850 && a.y - z * 0.42 - 11.4 >= 105);
      for (let i = 0; i < j; i++) {
        const b = poses[i],
          dx = Math.abs(b.x - a.x);
        if (dx >= 32) continue;
        const other = b.size;
        const tagA = a.y - 0.42 * z,
          tagB = b.y - 0.42 * other;
        if (Math.abs(tagA - tagB) < 11) names++;
        const low = a.y > b.y ? a : b,
          hi = low === a ? b : a;
        const uh = hi === a ? z : other,
          dh = hi === a ? other : z;
        if (dx < 16 + 0.26 * uh && low.y - hi.y < 0.42 * dh + 11.4 + 0.58 * uh) overlap++;
      }
    }
  }
  assert.equal(names, 0, '名牌之间');
  assert.equal(overlap, 0, '名牌与其他队员主体');
});
test('循环到每位观众，并优先展示刚互动的观众', () => {
  const s = { people: Array.from({ length: 72 }, (_, id) => ({ id })), effects: [] };
  const seen = new Set();
  for (let i = 0; i < 6; i++) for (const p of roomGroup(s, i * 8500)) seen.add(p.id);
  assert.equal(seen.size, 72);
  s.effects.push({ actor: 50, end: 3400, kind: 'love' });
  assert.ok(roomGroup(s, 1).some((p) => p.id === 50));
});
