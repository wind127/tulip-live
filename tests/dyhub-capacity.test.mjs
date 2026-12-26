import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveRoom } from '../src/engine.mjs';
import { createMapper } from '../src/dyhub-events.mjs';
import { CAPACITY, demoActor } from '../public/js/catalog.js';

const live = { live: true };
const actor = (id) => ({ id, name: '观众' + id });
const join = (id) => ({ type: 'comment', text: '加入', actor: actor(id) });
const gift = (id, gift) => ({ type: 'gift', gift, actor: actor(id) });
const ids = (room) => room.s.people.map((p) => p.id);
const full = { status: 409 };

test('只有可信实时入口可替补，正常入队并保留原始广播字段', () => {
  const room = new LiveRoom({ samples: CAPACITY, clock: () => 0 });
  const map = createMapper({ roomId: '12' });
  const next = map({
    id: '9007199254740993',
    roomId: '12',
    platform: 'douyin',
    user: { id: '9007199254740995', nickname: '春天' },
    type: 'chat',
    data: { content: '加入' },
  });
  const before = room.snapshot();
  assert.throws(() => room.dispatch({ ...next, live: true }), full);
  assert.throws(() => room.dispatch(next, { live: 'true' }), full);
  assert.deepEqual(room.snapshot(), before);
  room.dispatch(next, live);
  const after = room.snapshot();
  assert.equal(after.people.length, CAPACITY);
  assert.deepEqual(Object.keys(after), Object.keys(before));
  assert.deepEqual(Object.keys(after.people.at(-1)), Object.keys(before.people[0]));
  assert.equal(after.people.at(-1).id, next.actor.id);
  assert.equal(after.focus, next.actor.id);
  assert.equal(after.effects.at(-1).kind, 'join');
  assert.equal(room.find(demoActor(0).id), undefined);
  assert.equal(room.dispatch(next, live).duplicate, true);
  assert.deepEqual(room.snapshot(), after);
});

test('聊天和点赞不占席，成功互动更新顺序，重发及失败点歌不影响替补', () => {
  const room = new LiveRoom({ samples: 0, clock: () => 0 });
  for (let i = 0; i < CAPACITY; i++) room.dispatch({ ...join('u' + i), id: 'join' + i }, live);
  const before = ids(room);
  for (const id of ['u0', 'outsider']) room.dispatch({ ...join(id), text: '你好' }, live);
  for (const id of ['u1', 'outsider']) room.dispatch({ type: 'like', actor: actor(id), count: 2 }, live);
  assert.equal(room.dispatch({ ...join('u2'), id: 'join2' }, live).duplicate, true);
  assert.throws(() => room.dispatch({ ...join('u2'), text: '点歌 郁金香跑操' }, live), full);
  assert.throws(() => room.dispatch({ ...join('outsider'), text: '点歌 郁金香跑操' }, live), full);
  assert.deepEqual(ids(room), before);
  room.dispatch(gift('fresh', 'ticket'), live);
  assert.equal(room.find('u2'), undefined);
  assert.equal(room.find('fresh').tickets, 1);
  assert.equal(room.find('u1').score, 2);
  assert.equal(room.s.total, 4);
  assert.equal(room.s.people.length, CAPACITY);
  assert.ok(room.s.people.every((p, index) => p.order === index));
  assert.ok(room.s.effects.every((e) => e.actor !== 'u2' && e.target !== 'u2'));
  room.dispatch(gift('u1', 'banana'), live);
  assert.equal(room.s.effects.at(-1).target, 'u3');
  room.dispatch(gift('fresh', 'banana'), live);
  assert.equal(room.s.effects.at(-1).target, 'u0');
});

test('保护手动观众、持票者、领队和挑战者，全部受保护时原样返回 409', () => {
  const room = new LiveRoom({ samples: 0, clock: () => 0 });
  room.dispatch(join('sample-0'));
  room.dispatch(join('dy_manual'));
  room.dispatch(gift('ticketed', 'ticket'), live);
  room.dispatch(gift('leader', 'lead'), live);
  room.dispatch(gift('hanging', 'hook'), live);
  room.dispatch(join('idle'), live);
  for (let i = 6; i < CAPACITY; i++) room.dispatch(join('manual' + i));
  room.dispatch(gift('new', 'ticket'), live);
  assert.equal(room.find('idle'), undefined);
  assert.equal(room.find('ticketed').tickets, 1);
  assert.equal(room.s.leader, 'leader');
  assert.equal(room.s.hanger.actor, 'hanging');
  assert.ok(room.find('sample-0') && room.find('dy_manual'));
  const before = room.snapshot();
  assert.throws(() => room.dispatch(gift('more', 'love'), live), full);
  assert.deepEqual(room.snapshot(), before);
  room.dispatch({ ...join('ticketed'), text: '点歌 郁金香跑操' }, live);
  room.dispatch(gift('more', 'love'), live);
  assert.equal(room.find('ticketed'), undefined);
  assert.equal(room.s.effects.at(-1).kind, 'love');
  assert.equal(room.s.music.current.id, 'tulips');
});

test('整个演示期间不替换角色，演示结束恢复替补，清场清理旧的替补名单', () => {
  let now = 0;
  const room = new LiveRoom({ samples: CAPACITY, clock: () => now });
  const before = ids(room);
  room.dispatch({ type: 'control', action: 'tour' });
  for (now of [1, 9000, 39000]) {
    assert.throws(() => room.dispatch(join('new'), live), full);
    assert.deepEqual(ids(room), before);
  }
  now = 45000;
  room.dispatch(join('new'), live);
  assert.ok(room.find('new'));
  room.dispatch({ type: 'control', action: 'clear' });
  for (const id of before) room.dispatch(join(id));
  assert.throws(() => room.dispatch(join('new'), live), full);
  assert.deepEqual(ids(room), before);
});
