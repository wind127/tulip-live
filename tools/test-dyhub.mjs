// Offline integration test. Only DyHub's event bus and WebSocket dispatcher are loaded.
// Its collector is replaced in full, so subscribing never opens a Douyin page.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { startServer } from '../server.mjs';

async function until(label, check) {
  const deadline = performance.now() + 10000;
  do {
    if (await check()) return;
    await delay(25);
  } while (performance.now() < deadline);
  assert.fail('等待超时：' + label);
}

test('DyHub 离线联调 · 房间隔离、弹幕、礼物连击、点赞、重连与停止', async () => {
  const dist = new URL('../../dyhub/dist/', import.meta.url);
  assert.ok(existsSync(new URL('dispatch/wsServer.js', dist)), '请先构建项目同级的 dyhub 目录');
  const { EventBus } = await import(new URL('pipeline/eventBus.js', dist));
  const { WsDispatcher } = await import(new URL('dispatch/wsServer.js', dist));
  const roomId = 'fixture123';
  const bus = new EventBus();
  const http = createServer((req, res) => res.writeHead(404).end());
  const clients = new Set();
  let upgrades = 0;
  http.on('upgrade', (req, socket) => {
    upgrades++;
    clients.add(socket);
    socket.once('close', () => clients.delete(socket));
  });
  const hub = new WsDispatcher(http, bus, {
    getRoomInfo: () => undefined,
    async connect(id) {
      assert.equal(id, roomId);
      return { roomId, status: 'live' };
    },
  });
  const drop = () => {
    for (const socket of clients) socket.destroy();
  };
  let app;
  try {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const dyhubPort = http.address().port;
    const dataDir = join('artifacts', 'dyhub-' + randomUUID());
    app = await startServer({ port: 0, samples: 0, dataDir, dyhubPort });
    async function request(path, body) {
      const res = await fetch(app.url + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
      });
      assert.equal(res.status, 200, path);
      return res.json();
    }
    const status = () => request('/api/dyhub');
    const state = () => request('/api/state');
    const initial = await status();
    assert.equal(initial.port, dyhubPort, '只允许连接临时测试服务');
    assert.equal(initial.status, 'idle');
    assert.equal(upgrades, 0);
    await request('/api/dyhub', { action: 'connect', roomId });
    await until('建立订阅', async () => (await status()).status === 'live');

    function emit(id, type, data, room = roomId) {
      const ts = Date.now();
      const user = { id: '9007199254740993', nickname: '测试观众' };
      bus.publish({ id, type, data, roomId: room, ts, receivedAt: ts, user, platform: 'douyin' });
    }
    const gift = { giftName: '人气票', giftId: '101', groupId: '123', combo: true };
    emit('1', 'like', { count: 1000, total: 1000 }, 'other');
    emit('2', 'chat', { content: '加入' });
    emit('3', 'gift', { ...gift, repeatCount: 1 });
    emit('4', 'gift', { ...gift, repeatCount: 2 });
    emit('5', 'gift', { ...gift, repeatCount: 2, repeatEnd: true });
    emit('6', 'like', { count: 17, total: 9000 });
    await until('收到点赞', async () => (await status()).counts.like === 1);
    const first = await state();
    assert.equal(first.scene, 'room');
    assert.equal(first.likes, 17);
    assert.equal(first.people.length, 1);
    assert.equal(first.people[0].name, '测试观众');
    assert.equal(first.people[0].tickets, 1);

    drop();
    await until('断线后重新订阅', async () => upgrades >= 2 && (await status()).status === 'live');
    emit('6', 'like', { count: 17, total: 9000 });
    emit('7', 'gift', { ...gift, repeatCount: 2, repeatEnd: true });
    emit('8', 'chat', { content: '点歌 郁金香跑操' });
    emit('9', 'like', { count: 1983, total: 10983 });
    await until('点赞达标后转场', async () => (await state()).scene === 'run');
    const second = await state();
    assert.equal(second.total, 2000);
    assert.equal(second.people[0].tickets, 0);
    assert.equal(second.music.current?.id, 'tulips');
    const { counts } = await status();
    assert.equal(counts.chat, 2);
    assert.equal(counts.like, 2);
    assert.equal(counts.gift, 1);
    assert.equal(counts.failed, 0);

    await request('/api/dyhub', { action: 'disconnect' });
    await until('停止接收', () => hub.clientCount() === 0);
    assert.equal((await status()).roomId, '');
    emit('10', 'like', { count: 1, total: 10984 });
    assert.equal((await state()).total, 2000);

    await request('/api/dyhub', { action: 'connect', roomId });
    await until('重新订阅', async () => (await status()).status === 'live');
    emit('11', 'roomStatus', { status: 'stopped' });
    await until(
      'DyHub 主动停采后取消订阅',
      async () => hub.clientCount() === 0 && (await status()).status === 'stopped',
    );
    assert.equal((await status()).roomId, '');
  } finally {
    await app?.close();
    drop();
    hub.close();
    http.close();
  }
});
