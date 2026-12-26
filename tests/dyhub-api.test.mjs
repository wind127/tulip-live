import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { startServer } from '../server.mjs';

async function setup(t) {
  const hub = createServer((req, res) => res.writeHead(503).end());
  hub.listen(0, '127.0.0.1');
  await once(hub, 'listening');
  const dyhubPort = hub.address().port;
  const dataDir = mkdtempSync(join(tmpdir(), 'tulip-bridge-'));
  const app = await startServer({ port: 0, samples: 0, dataDir, dyhubPort });
  t.after(async () => {
    await app.close();
    hub.close();
    hub.closeAllConnections();
  });
  const url = app.url + '/api/dyhub';
  return {
    dataDir,
    get: async () => (await fetch(url)).json(),
    post: (data, headers = {}) =>
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(data),
      }),
  };
}

test('接入默认关闭，拒绝跨站请求、错误类型、任意地址和无效房间号', async (t) => {
  const { get, post } = await setup(t);
  const input = { action: 'connect', roomId: 'offline-test' };
  assert.equal((await get()).status, 'idle');
  assert.equal((await post(input, { Origin: 'https://example.invalid' })).status, 403);
  assert.equal((await post(input, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await post({ action: 'clear' })).status, 400);
  for (const id of [
    0,
    '0',
    '',
    null,
    'live.douyin.com/1',
    'ws://localhost',
    'x&types=gift',
    'x'.repeat(65),
  ]) {
    assert.equal((await post({ ...input, roomId: id })).status, 400);
  }
  assert.equal((await get()).roomId, '');
});

test('本机礼物配置错误时拒绝开始，不返回配置正文或机器路径', async (t) => {
  const { get, post, dataDir } = await setup(t);
  for (const bad of ['{"abc":', '{"abc":"invalid-code"}']) {
    writeFileSync(join(dataDir, 'dyhub-gifts.json'), bad);
    const res = await post({ action: 'connect', roomId: 'offline-test' });
    assert.equal(res.status, 400);
    const result = await res.json();
    assert.match(result.error, /dyhub-gifts/);
    assert.ok(!result.error.includes(dataDir) && !result.error.includes('abc'));
  }
  assert.equal((await get()).status, 'idle');
});

test('本机连接失败时重试，禁止覆盖订阅，停止后取消重试', async (t) => {
  const { get, post } = await setup(t);
  const start = await post({ action: 'connect', roomId: 'offline-test' });
  assert.equal(start.status, 200);
  assert.equal((await start.json()).roomId, 'offline-test');
  assert.equal((await post({ action: 'connect', roomId: 'other' })).status, 409);
  for (let i = 0; i < 50 && (await get()).status !== 'reconnecting'; i++) await delay(30);
  assert.equal((await get()).status, 'reconnecting');
  await post({ action: 'disconnect' });
  await delay(1200);
  const s = await get();
  assert.equal(s.roomId, '');
  assert.equal(s.status, 'idle');
  assert.equal(s.lastError, '');
});
