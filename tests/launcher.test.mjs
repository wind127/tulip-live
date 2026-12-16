import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { resolve } from 'node:path';

function launch(t, port) {
  mkdirSync('artifacts', { recursive: true });
  const path = mkdtempSync(resolve('artifacts', 'server-'));
  const server = fileURLToPath(new URL('../server.mjs', import.meta.url));
  const child = spawn(process.execPath, [server], {
    cwd: path,
    windowsHide: true,
    env: { ...process.env, TULIP_DATA_DIR: path, TULIP_QUIT_ON_EOF: '1', PORT: String(port) },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let output = '';
  for (const pipe of [child.stdout, child.stderr]) {
    pipe.setEncoding('utf8');
    pipe.on('data', (s) => (output += s));
  }
  const done = once(child, 'close').then(([status]) => ({ status, output }));
  t.after(async () => {
    if (child.exitCode === null) {
      child.stdin.end();
      const timer = setTimeout(() => child.kill(), 8000);
      try {
        await done;
      } finally {
        clearTimeout(timer);
      }
    }
  });
  return {
    async address() {
      for (let i = 0; i < 250; i++) {
        const url = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (url) return url;
        if (child.exitCode !== null) break;
        await wait(60);
      }
      throw Error('获取启动地址失败 ' + output);
    },
    async exit() {
      const timer = setTimeout(() => child.kill(), 15000);
      try {
        return await done;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

test('从其他工作目录启动仍能找到画面，重复启动识别已有场次并保留互动', async (t) => {
  const initial = launch(t, 0);
  const url = await initial.address();
  const stage = await fetch(url + '/stage');
  assert.match(await stage.text(), /stage.js/);
  const status = await (await fetch(url + '/api/health')).json();
  const write = await fetch(url + '/api/event', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'like', actor: { id: 'test', name: '小苗' }, count: 80 }),
  });
  assert.equal(write.status, 200);
  await write.json();
  const second = launch(t, new URL(url).port);
  const result = await second.exit();
  assert.equal(result.status, 0);
  assert.ok(result.output.includes('已在运行 ' + url), result.output);
  assert.equal((await (await fetch(url + '/api/health')).json()).instance, status.instance);
  assert.equal((await (await fetch(url + '/api/state')).json()).likes, 80);
});

test('默认端口被其他本机服务占用时另选空闲端口，不影响原服务', async (t) => {
  const other = createServer((req, res) => {
    res.writeHead(404);
    res.end('other');
  });
  other.listen(0, '127.0.0.1');
  await once(other, 'listening');
  t.after(() => new Promise((done) => other.close(done)));
  const port = other.address().port;
  const app = launch(t, port);
  const url = await app.address();
  assert.notEqual(Number(new URL(url).port), port);
  assert.equal((await (await fetch(url + '/api/health')).json()).app, 'tulip-live');
  assert.equal(await (await fetch('http://127.0.0.1:' + port)).text(), 'other');
});
test('无效启动端口返回非零退出码和可操作的提示', async (t) => {
  const bad = await launch(t, 'invalid').exit();
  assert.equal(bad.status, 1);
  assert.match(bad.output, /PORT/);
});
