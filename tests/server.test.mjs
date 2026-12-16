import { test } from 'node:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../server.mjs';
import { wav } from './fixtures.mjs';

function folder() {
  mkdirSync('artifacts', { recursive: true });
  return mkdtempSync(resolve('artifacts', 'test-'));
}
async function service(t, dir = folder()) {
  const app = await startServer({ dataDir: dir, port: 0, samples: 0 });
  t.after(() => app.close());
  const call = (path, init = {}) => fetch(app.url + path, init);
  const event = (data, headers = {}) =>
    call('/api/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(data),
    });
  const sendAudio = (raw = wav(), title = '示例音频', ext = 'wav') =>
    call('/api/music?' + new URLSearchParams({ title, ext, duration: 4000 }), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: raw,
    });
  return { app, call, event, sendAudio, dir };
}
test('页面可独立打开，静态资源仅限 public 目录，响应拒绝外站嵌套', async (t) => {
  const { call } = await service(t);
  for (const target of ['/', '/stage', '/audience', '/art/field.png', '/art/room.png', '/js/catalog.js']) {
    const res = await call(target);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    assert.ok((await res.arrayBuffer()).byteLength > 100);
  }
  for (const path of [
    '/package.json',
    '/server.mjs',
    '/.local/settings.json',
    '/../.env',
    '/art/..%5C..%5Cserver.mjs',
    '/api/unknown',
  ])
    assert.equal((await call(path)).status, 404);
});
test('拒绝其他站点、无效参数和过大请求体', async (t) => {
  const { call, event } = await service(t);
  const req = { type: 'control', action: 'crowd' };
  assert.equal((await event(req, { Origin: 'https://other.invalid' })).status, 403);
  assert.equal((await event(req, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await event({ type: 'wat' })).status, 400);
  assert.equal((await event({ input: 'x'.repeat(17000) })).status, 413);
  assert.equal(
    (
      await call('/api/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{bad json',
      })
    ).status,
    400,
  );
  const s = await (await call('/api/state')).json();
  assert.equal(s.people.length, 0);
});
test('SSE 新连接获得完整状态，写入后所有窗口读到相同版本，重连恢复', async (t) => {
  const { call, event } = await service(t);
  async function subscribe() {
    const r = await call('/api/stream', { signal: AbortSignal.timeout(6000) });
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    const read = async () => {
      let line = '';
      while (!line.includes('\n\n')) {
        const next = await reader.read();
        if (next.done) throw Error('SSE closed unexpectedly');
        line += next.value;
      }
      return JSON.parse(
        line
          .split('\n')
          .find((s) => s.startsWith('data: '))
          .slice(6),
      );
    };
    const until = async (rev) => {
      for (;;) {
        const state = await read();
        if (state.rev >= rev) return state;
      }
    };
    return { read, until, cancel: () => reader.cancel() };
  }
  const a = await subscribe(),
    b = await subscribe();
  assert.equal((await a.read()).rev, (await b.read()).rev);
  const { rev } = await (await event({ type: 'control', action: 'crowd' })).json();
  const [s1, s2] = await Promise.all([a.until(rev), b.until(rev)]);
  assert.equal(s1.people.length, 33);
  assert.deepEqual(s1.people, s2.people);
  await a.cancel();
  await b.cancel();
  const c = await subscribe();
  assert.equal((await c.read()).rev, rev);
  await c.cancel();
});
test('导入真实音频、限制重复内容，支持 Range 与跨重启保留', async (t) => {
  const { sendAudio, call, dir } = await service(t);
  const file = wav();
  const result = await sendAudio(file);
  assert.equal(result.status, 201);
  const { track } = await result.json();
  assert.match(track.id, /^local-[a-f0-9]{24}$/);
  assert.equal((await sendAudio(file)).status, 409);
  assert.equal((await sendAudio(wav(4, 380))).status, 409);
  const path = '/music/' + track.id;
  const r = await call(path, { headers: { Range: 'bytes=0-7' } });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 0-7/' + file.length);
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), file.subarray(0, 8));
  assert.equal((await call(path, { headers: { Range: 'bytes=999999-' } })).status, 416);
  const reloaded = await service(t, dir);
  const s = await (await reloaded.call('/api/state')).json();
  assert.equal(s.library[0].id, track.id);
  assert.deepEqual(Buffer.from(await (await reloaded.call(path)).arrayBuffer()), file);
});
test('拒绝伪音频和越界扩展名，损坏的本地配置有回退', async (t) => {
  const dir = folder();
  writeFileSync(resolve(dir, 'settings.json'), '{"target":"BAD"}');
  writeFileSync(resolve(dir, 'tracks.json'), '[{"id":"../../secrets","title":"test"}]');
  const { sendAudio, call } = await service(t, dir);
  assert.equal((await sendAudio(Buffer.from('<html>HELLO</html>'))).status, 400);
  assert.equal((await sendAudio(wav(), 'X', '../../x')).status, 400);
  const s = await (await call('/api/state')).json();
  assert.equal(s.library.length, 12);
  assert.equal(s.settings.target, 2000);
  assert.equal(s.log.length, 3);
});
test('有效偏好跨重启持久化，无效设置和重试冲突不会覆盖偏好', async (t) => {
  const { event, dir } = await service(t);
  assert.equal((await event({ type: 'settings', changes: { duration: 25 }, id: 'id1' })).status, 200);
  assert.equal((await event({ type: 'settings', changes: { duration: 44 }, id: 'id1' })).status, 409);
  assert.equal((await event({ type: 'settings', changes: { duration: 0 } })).status, 400);
  const again = await service(t, dir);
  const s = await (await again.call('/api/state')).json();
  assert.equal(s.settings.duration, 25);
});
