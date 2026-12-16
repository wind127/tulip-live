import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveRoom } from '../src/engine.mjs';
import { InputError } from '../src/inputs.mjs';
import {
  CAPACITY,
  QUEUE_LIMIT,
  GIFTS,
  ORIGINALS,
  demoActor,
  elapsedOf,
  raceStatus,
} from '../public/js/catalog.js';

function random(seed) {
  return (top) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 0x100000000) * top);
  };
}
function check(s) {
  assert.ok(s.people.length <= CAPACITY);
  assert.equal(new Set(s.people.map((p) => p.id)).size, s.people.length);
  assert.ok(s.people.every((p, i) => p.order === i && p.tickets >= 0 && p.tickets <= 99));
  assert.ok(!s.leader || s.people.some((p) => p.id === s.leader));
  assert.ok(!s.focus || s.people.some((p) => p.id === s.focus));
  assert.ok(s.log.length <= 50 && s.effects.length <= 24);
  assert.ok(s.log.every((row, i) => row.at <= s.now && (!i || row.key < s.log[i - 1].key)));
  assert.ok(s.likes >= 0 && s.likes < s.settings.target && s.total >= s.likes);
  assert.equal(s.scene === 'room', s.race === null);
  if (s.race) {
    const v = raceStatus(s);
    assert.ok(v.lap >= 1 && v.lap <= s.race.laps && v.fraction >= 0 && v.fraction <= 1);
    if (s.scene === 'finish') assert.ok(s.race.leave > s.now && v.fraction === 1);
    else assert.ok(s.race.end > s.now);
  }
  const m = s.music;
  assert.ok(m.queue.length <= QUEUE_LIMIT);
  assert.equal(new Set(m.queue.map((t) => t.key)).size, m.queue.length);
  if (m.current) {
    const song = s.library.find((t) => t.id === m.current.id);
    assert.ok(song && elapsedOf(m, s.now) < song.duration);
  } else assert.equal(m.queue.length, 0);
}
function apply(room, req) {
  try {
    return room.dispatch(req);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return { status: error.status, error: error.message };
  }
}

test('固定种子 4,000 次混合事件，密集刷新与稀疏刷新得到相同的时序、回执和最终状态', () => {
  const rng = random(17091),
    choose = (list) => list[rng(list.length)];
  const config = { settings: { duration: 17, laps: 2, target: 1200 }, samples: 9 };
  let t = 0,
    tick = 0,
    dupes = 0,
    accepted = 0;
  const quiet = new LiveRoom({ ...config, clock: () => t });
  const active = new LiveRoom({ ...config, clock: () => tick });
  for (let i = 0; i < 4000; i++) {
    t += i % 71 === 0 ? 80000 : rng(2000);
    for (const part of [0.25, 0.4, 0.6, 0.8]) {
      tick += Math.floor((t - tick) * part);
      active.advance();
    }
    tick = t;
    const id = 'mix-' + i,
      actor = demoActor(rng(78));
    const song = choose(ORIGINALS);
    const req = choose([
      { actor, type: 'gift', gift: choose(GIFTS).id },
      { actor, type: 'gift', gift: choose(GIFTS).id },
      { actor, type: 'join' },
      { actor, type: 'like', count: rng(1500) + 1 },
      {
        actor,
        type: 'comment',
        text: choose(['跑操', '加油', '出列', '来啦', '领跑', '上衣架', '点歌 ' + song.title]),
      },
      { type: 'music', action: choose(['skip', 'pause', 'play', 'add', 'add', 'next']), song: song.id },
      {
        type: 'control',
        action: choose(['pause', 'resume', 'resume', 'tour', 'home', 'start', 'finish', 'crowd', 'resume']),
      },
      {
        type: 'settings',
        changes: { ticket: Boolean(rng(2)), duration: 15 + rng(120), target: 1 + rng(2500) },
      },
    ]);
    req.id = id;
    if (i % 463 === 462) {
      req.type = 'control';
      req.action = 'clear';
    }
    const a = apply(quiet, req),
      b = apply(active, req);
    assert.deepEqual(a, b, '消息回执 ' + id);
    if (a.ok) accepted++;
    if (a.ok && i % 19 === 0) {
      const copy = apply(active, req);
      assert.deepEqual(copy, { ...a, duplicate: true });
      dupes++;
    }
    check(active.s);
    check(quiet.s);
    if (i % 37 === 0) assert.deepEqual(active.snapshot(), quiet.snapshot(), '状态 ' + id);
  }
  assert.equal(quiet.s.rev, active.s.rev);
  assert.deepEqual(quiet.snapshot(), active.snapshot());
  assert.ok(dupes > 100 && accepted > 2600);
});
