import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMapper } from '../src/dyhub-events.mjs';
import { LiveRoom } from '../src/engine.mjs';
import { GIFTS } from '../public/js/catalog.js';
import { validate } from '../src/inputs.mjs';

const roomId = '10001';
const user = { id: '9007199254740992', nickname: '测试观众', avatar: 'ignored', secUid: 'private' };
const event = (id, type, data, extra = {}) => ({
  platform: 'douyin',
  roomId,
  id,
  type,
  data,
  user,
  ...extra,
});
const chat = event('9007199254740993', 'chat', { content: '加入' });
const ticket = { giftName: '人气票', giftId: '12' };

test('DyHub 指令、票和本次点赞数驱动同一场次，重试不重复记账', () => {
  const map = createMapper({ roomId });
  const room = new LiveRoom({ samples: 0, clock: () => 0 });
  const send = (e) => room.dispatch(JSON.parse(JSON.stringify(map(e))));
  send(chat);
  const gift = map(event('g1', 'gift', ticket));
  room.dispatch(gift);
  assert.equal(room.dispatch(gift).duplicate, true);
  assert.equal(room.s.people[0].tickets, 1);
  send(event('c1', 'chat', { content: '点歌 郁金香跑操' }));
  assert.equal(room.s.music.current.id, 'tulips');
  assert.equal(room.s.people[0].tickets, 0);
  send(event('l1', 'like', { count: 7, total: 9999 }));
  assert.equal(room.s.total, 7);
  assert.equal(room.s.scene, 'room');
  send(event('l2', 'like', { count: 1993, total: 11992 }));
  assert.equal(room.s.scene, 'run');
  assert.equal(room.s.people.length, 1);
  assert.equal(room.s.people[0].score, 2000);
});

test('严格限制房间、平台、消息种类和身份，观众数据不能注入场控指令', () => {
  const map = createMapper({ roomId });
  const invalid = [
    null,
    [],
    {},
    { ...chat, roomId: 10001 },
    { ...chat, roomId: '100010' },
    { ...chat, platform: undefined },
    { ...chat, platform: 'other' },
    { ...chat, id: '' },
    { ...chat, id: 9007199254740992 },
    { ...chat, data: null },
    ...[undefined, {}, { id: '0' }, { id: 12 }, { id: ' ' }].map((user) => ({ ...chat, user })),
    ...['control', 'music', 'settings', 'member', 'join', 'room', 'follow', '__hello'].map((type) => ({
      ...chat,
      type,
      action: 'clear',
    })),
  ];
  for (const item of invalid) assert.equal(map(item), null);
  const e = map({ ...chat, action: 'clear', data: { ...chat.data, type: 'control', action: 'clear' } });
  assert.deepEqual(Object.keys(e).sort(), ['actor', 'id', 'text', 'type']);
  assert.equal(e.type, 'comment');
  assert.equal(e.text, '加入');
  assert.equal(map(chat), null);
});

test('保留大整数 ID 的精度，散列按房间隔离，消息与身份分离，不转发个人资料', () => {
  const map = createMapper({ roomId });
  const first = map(chat);
  const next = map({ ...chat, id: user.id, user: { ...user, nickname: '新名字' } });
  const other = map(event('c3', 'chat', chat.data, { user: { ...user, id: chat.id } }));
  const elsewhere = createMapper({ roomId: '10002' })({ ...chat, roomId: '10002' });
  assert.deepEqual(createMapper({ roomId })(chat), first);
  assert.notEqual(first.id, next.id);
  assert.notEqual(next.id, next.actor.id);
  assert.equal(first.actor.id, next.actor.id);
  assert.notEqual(first.actor.id, other.actor.id);
  assert.notEqual(first.id, elsewhere.id);
  assert.notEqual(first.actor.id, elsewhere.actor.id);
  assert.deepEqual(Object.keys(first.actor).sort(), ['id', 'name']);
  for (const raw of [user.id, chat.id, user.secUid, user.avatar])
    assert.ok(!JSON.stringify(first).includes(raw));
});

test('昵称和弹幕按码点清理，异常弹幕、点赞及礼物数据不消耗消息 ID', () => {
  const map = createMapper({ roomId });
  for (const content of [null, 42, '\u200b', {}, '熊'.repeat(97)])
    assert.equal(map(event('x', 'chat', { content })), null);
  for (const count of [undefined, null, 0, -1, 0.5, '2', 1000001, NaN])
    assert.equal(map(event('x', 'like', { count, total: 42 })), null);
  for (const data of [{ giftName: '其他' }, { ...ticket, repeatCount: {} }, { ...ticket, repeatEnd: 'false' }])
    assert.equal(map(event('x', 'gift', data)), null);
  const longName = { ...user, nickname: '🐻'.repeat(32) };
  const e = map(event('x', 'chat', { content: ' Ａ\u0000   Ｂ ' }, { user: longName }));
  assert.equal(e.text, 'A B');
  assert.equal(Array.from(e.actor.name).length, 20);
  assert.equal(validate(e).actor.name, e.actor.name);
  assert.equal(map({ ...chat, user: { id: 'new' } }).actor.name, '观众');
});

test('默认礼物按目录名称匹配，自定义 ID 优先，非法配置及未知名称不触发', () => {
  const map = createMapper({ roomId, gifts: { 12: 'love' } });
  for (const { name, id } of GIFTS) {
    const e = map(event(id, 'gift', { giftName: name, giftId: '777' }));
    assert.equal(validate(e).gift, id);
  }
  assert.equal(map(event('override', 'gift', ticket)).gift, 'love');
  assert.equal(map(event('unknown', 'gift', { giftName: 'constructor' })), null);
  assert.throws(() => createMapper({ roomId: '' }), TypeError);
  for (const gifts of [[], null, { 1: 'constructor' }, { 1: 'control' }, { 1: ['love'] }])
    assert.throws(() => createMapper({ roomId, gifts }), TypeError);
});

test('每个礼物组只触发一次，进度和收尾去重，不合并其他用户、礼物或组', () => {
  const map = createMapper({ roomId });
  const group = { ...ticket, groupId: '34', repeatCount: 1 };
  const first = map(event('a', 'gift', group));
  const end = event('c', 'gift', { ...group, repeatCount: 3, repeatEnd: true });
  assert.equal(map(event('b', 'gift', { ...group, repeatCount: 3 })), null);
  assert.equal(map(end), null);
  assert.equal(createMapper({ roomId })(end).id, first.id);
  assert.ok(map(event('d', 'gift', { ...group, groupId: '35' })));
  assert.ok(map(event('e', 'gift', { ...group, giftId: '13', giftName: '玫瑰' })));
  assert.ok(map(event('f', 'gift', group, { user: { id: 'other' } })));
});

test('缺少有效分组时按消息 ID 区分独立单送，跳过无组的追加和收尾', () => {
  for (const groupId of [undefined, null, 0, '0', '000', ' ', {}, 9007199254740992]) {
    const map = createMapper({ roomId });
    const data = { ...ticket, groupId };
    const one = event('m1', 'gift', data);
    assert.ok(map(one));
    assert.equal(map(one), null);
    assert.ok(map(event('m2', 'gift', data)));
    for (const more of [{ repeatEnd: true }, { repeatCount: 2 }, { comboCount: 5 }])
      assert.equal(map(event('m3', 'gift', { ...data, ...more })), null);
  }
});

test('消息缓存有界，密集点赞不挤掉礼物组', () => {
  const map = createMapper({ roomId });
  const gift = event('first', 'gift', { ...ticket, groupId: '45' });
  map(gift);
  const first = map(chat);
  for (let i = 1; i <= 8192; i++) map(event(String(i), 'like', { count: 1 }));
  assert.equal(map({ ...gift, id: 'last' }), null);
  assert.deepEqual(map(chat), first);
});
