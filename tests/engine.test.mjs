import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LiveRoom } from '../src/engine.mjs';
import { GIFT, ORIGINALS, elapsedOf, raceStatus, demoActor } from '../public/js/catalog.js';

function kit(config = {}) {
  let t = 0;
  const room = new LiveRoom({ clock: () => t, samples: 0, ...config });
  const actor = { id: 'usr', name: '苹果' };
  const send = (type, more = {}) => room.dispatch({ actor, type, ...more });
  const gift = (gift, who = actor) => send('gift', { gift, actor: who });
  const ctrl = (action, rest = {}) => send('control', { action, ...rest });
  const song = (action, song = 'tulips') => send('music', { action, song });
  const jump = (ms) => {
    t += ms;
    return room.advance();
  };
  const snap = () => room.snapshot();
  return { room, actor, send, gift, ctrl, song, jump, snap };
}
test('同名可入队，重复加入不重复生成，按 ID 改名', () => {
  const { send, snap } = kit();
  send('join');
  send('join');
  send('join', { actor: { id: 'two', name: '苹果' } });
  send('join', { actor: { id: 'usr', name: '苹果汁' } });
  assert.deepEqual(
    snap().people.map((p) => p.name),
    ['苹果汁', '苹果'],
  );
});
test('幂等重试，消息 ID 冲突被拒绝', () => {
  const { send, snap } = kit();
  const e = { id: 'gift-1', gift: 'ticket' };
  const a = send('gift', e),
    b = send('gift', e);
  assert.equal(a.key, b.key);
  assert.equal(b.duplicate, true);
  assert.equal(snap().people[0].tickets, 1);
  assert.throws(() => send('gift', { ...e, gift: 'solo' }), /消息 ID/);
  assert.equal(snap().people[0].tickets, 1);
});
test('点赞计数独立，一次越过阈值只开一轮，结束 6 秒后回到客厅', () => {
  const { send, jump, ctrl, snap } = kit();
  ctrl('crowd');
  send('like', { count: 1999 });
  assert.equal(snap().scene, 'room');
  send('like', { count: 6 });
  assert.equal(snap().scene, 'run');
  assert.equal(snap().people.length, 33);
  send('like', { count: 5000 });
  const at99 = jump(141000);
  assert.deepEqual(raceStatus(at99), { fraction: 0.5875, percent: 58, lap: 1, left: 99000 });
  assert.equal(jump(99000).scene, 'finish');
  assert.equal(jump(5999).scene, 'finish');
  const s = jump(1);
  assert.equal(s.scene, 'room');
  assert.equal(s.likes, 0);
  assert.equal(s.total, 7005);
  assert.equal(s.completed, 1);
  assert.equal(s.lastRound.count, 33);
});
test('暂停不吃剩余时间，改时长与圈数仅影响下一轮', () => {
  const { ctrl, jump, send, snap } = kit({ settings: { duration: 20, laps: 2 } });
  ctrl('start');
  jump(11000);
  ctrl('pause');
  send('settings', { changes: { duration: 60, laps: 5 } });
  assert.equal(raceStatus(jump(600000)).left, 9000);
  assert.equal(raceStatus(snap()).lap, 2);
  ctrl('resume');
  assert.equal(jump(15000).scene, 'room');
  ctrl('start');
  assert.equal(raceStatus(snap()).left, 60000);
});
test('礼物自动入场、造型变换与前排身份保留', () => {
  const { gift, ctrl, snap } = kit();
  gift('swap');
  gift('magic');
  gift('lead');
  gift('outfit');
  ctrl('start');
  ctrl('crowd');
  const s = snap();
  assert.equal(s.leader, 'usr');
  assert.equal(s.people[0].form, 1);
  assert.equal(s.people[0].ribbon, true);
  assert.equal(s.outfit, 1);
  assert.equal(s.people.length, 33);
  gift('magic');
  gift('magic');
  assert.equal(snap().people[0].form, 0);
});
test('每种礼物均触发具名动作和可见日志，香蕉皮绑定下一个队员', () => {
  const { gift, snap } = kit({ samples: 2 });
  for (const key of Object.keys(GIFT)) {
    gift(key);
    const state = snap();
    assert.equal(state.effects.at(-1).kind, key);
    assert.equal(state.log[0].gift, key);
  }
  assert.equal(snap().effects.find((e) => e.kind === 'banana').target, demoActor(0).id);
});
test('挂衣架、减时、倒计时到点与重复解救', () => {
  const { gift, snap, jump } = kit();
  gift('hook');
  gift('save');
  assert.equal(snap().hanger.end, 10000);
  assert.ok(jump(9999).hanger);
  assert.equal(jump(1).hanger, null);
  gift('hook');
  gift('save');
  gift('save');
  assert.equal(snap().hanger, null);
});
test('按歌名校验、扣票和入队是一次操作，错误时保留票据', () => {
  const { send, gift, snap } = kit();
  const text = '点歌+郁金香跑操';
  assert.throws(() => send('comment', { text }), /人气票/);
  assert.equal(snap().people.length, 0);
  gift('ticket');
  assert.throws(() => send('comment', { text: '点歌 不在列表' }), /没有/);
  assert.equal(snap().people[0].tickets, 1);
  send('comment', { text });
  const s = snap();
  assert.equal(s.people[0].tickets, 0);
  assert.equal(s.music.current.id, 'tulips');
  assert.throws(() => send('comment', { text }), /人气票/);
});
test('待播上限、失败不扣票、按稳定 key 移除及插播', () => {
  const { song, gift, send, snap } = kit();
  for (let i = 0; i < 13; i++) song('add');
  gift('ticket');
  assert.throws(() => send('comment', { text: '点歌 草莓蛋糕' }), /队列已满/);
  assert.equal(snap().people[0].tickets, 1);
  send('music', { action: 'remove', key: snap().music.queue[4].key });
  song('next', 'cloud');
  song('skip');
  assert.equal(snap().music.current.id, 'cloud');
  song('clear');
  assert.equal(snap().music.queue.length, 0);
});
test('独立音乐暂停、恢复、跨曲快进和曲终', () => {
  const { song, jump, snap } = kit();
  song('add');
  song('add', 'rain');
  song('add', 'cloud');
  jump(2700);
  song('pause');
  jump(100000);
  assert.equal(elapsedOf(snap().music, snap().now), 2700);
  song('play');
  const s = jump(ORIGINALS[0].duration - 2600);
  assert.equal(s.music.current.id, 'rain');
  assert.equal(elapsedOf(s.music, s.now), 100);
  assert.equal(jump(500000).music.current, null);
});
test('自由点歌、弹幕互动与未知评论不触发指令', () => {
  const { send, snap } = kit();
  send('settings', { changes: { ticket: false } });
  send('comment', { text: '点歌 午后阳台' });
  send('comment', { text: '换装' });
  send('comment', { text: '加油' });
  send('comment', { text: '<img onerror=foo>' });
  const s = snap();
  assert.equal(s.music.current.id, 'porch');
  assert.equal(s.outfit, 1);
  assert.equal(s.people[0].cheers, 1);
  assert.equal(s.log[0].kind, 'comment');
});
test('拒绝非法输入且不污染状态', () => {
  const { send, snap } = kit();
  const initial = snap();
  for (const event of [
    { type: 'bad' },
    { type: 'gift', gift: '__proto__' },
    { type: 'like', count: -1 },
    { type: 'like', count: 1.3 },
    { type: 'join', actor: { id: 'bad id', name: 'bad' } },
    { type: 'join', actor: { id: 'a', name: '  ' } },
    { type: 'settings', changes: { target: 42, laps: 20 } },
    { type: 'settings', changes: { file: '../' } },
    { type: 'control', action: 'finish' },
    { type: 'music', action: 'play' },
  ]) {
    assert.throws(() => send(event.type, event));
  }
  assert.deepEqual(snap(), initial);
});
test('72 人上限、事件缓存和日志均有边界', () => {
  const { send, ctrl, snap } = kit();
  ctrl('crowd', { count: 72 });
  assert.throws(() => send('join'), /本场已满/);
  for (let i = 0; i < 100; i++) send('like');
  const s = snap();
  assert.equal(s.log.length, 50);
  assert.equal(s.effects.length, 24);
  assert.equal(s.people.length, 72);
});
test('自动演示按确定时序触发并完整回场，清场保留偏好', () => {
  const { ctrl, send, jump, snap } = kit();
  ctrl('tour');
  assert.equal(jump(8500).scene, 'run');
  assert.equal(jump(30000).scene, 'finish');
  const s = jump(6000);
  assert.equal(s.people.length, 33);
  assert.equal(s.tour, false);
  assert.equal(s.scene, 'room');
  assert.equal(s.music.current.id, 'tulips');
  send('settings', { changes: { target: 30 } });
  ctrl('clear');
  assert.equal(snap().settings.target, 30);
  assert.equal(snap().people.length, 0);
  assert.equal(snap().total, 0);
});
test('同曲目多人排队时按条目置顶，点歌人、票与原播放进度不变', () => {
  const { send, gift, song, jump, snap } = kit({ samples: 2 });
  song('add');
  jump(1500);
  for (const index of [0, 1]) {
    const actor = demoActor(index);
    gift('ticket', actor);
    send('comment', { actor, text: '点歌 草莓蛋糕' });
  }
  const before = snap(),
    [first, second] = before.music.queue;
  const req = { id: 'move-2', action: 'promote', key: second.key };
  send('music', req);
  send('music', req);
  const after = snap();
  assert.deepEqual(after.music.queue, [second, first]);
  assert.deepEqual(after.people, before.people);
  assert.equal(elapsedOf(after.music, after.now), 1500);
  song('skip');
  assert.equal(snap().music.current.name, demoActor(1).name);
  assert.throws(() => send('music', { action: 'promote', key: second.key }), /找不到待播/);
});
test('操场衣架挑战减时后按时收起，切场不遗留挑战', () => {
  const { ctrl, gift, jump } = kit();
  ctrl('start');
  gift('hook');
  jump(5000);
  gift('save');
  assert.equal(jump(4999).hanger.end, 10000);
  const saved = jump(1);
  assert.equal(saved.hanger, null);
  assert.ok(!saved.effects.some((e) => e.kind === 'hook'));
  gift('hook');
  ctrl('finish');
  assert.equal(jump(0).hanger, null);
});
test('演示中途改名不会被已排定的模拟动作覆盖', () => {
  const { ctrl, send, jump } = kit();
  ctrl('tour');
  jump(1500);
  send('join', { actor: { ...demoActor(2), name: '新名字' } });
  const state = jump(5200);
  assert.equal(state.people[2].name, '新名字');
  assert.equal(state.music.current.name, '新名字');
});
test('普通弹幕默认不上屏，文字不能伪装成系统提示', () => {
  const { send, snap } = kit();
  send('comment', { text: '为全队加油' });
  assert.equal(snap().settings.chat, false);
  assert.equal(snap().log[0].chat, true);
  send('comment', { text: '加油' });
  assert.ok(!snap().log[0].chat);
  assert.equal(snap().people[0].cheers, 1);
});
