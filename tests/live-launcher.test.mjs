import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

// Only a local mock of DyHub is used. No browser, account, or upstream connection is opened.
function fixture(t) {
  const base = resolve('artifacts');
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(join(base, 'live-'));
  const desk = join(dir, 'tulip-live');
  const data = join(desk, '.local');
  const stateFile = join(data, 'live.json');
  const dist = join(dir, 'dyhub/dist');
  for (const sub of ['src', 'tools', 'public/js']) mkdirSync(join(desk, sub), { recursive: true });
  for (const file of [
    'server.mjs',
    'tools/live.mjs',
    'src/dyhub.mjs',
    'src/dyhub-events.mjs',
    'src/engine.mjs',
    'src/library.mjs',
    'src/inputs.mjs',
    'public/js/catalog.js',
  ])
    copyFileSync(new URL('../' + file, import.meta.url), join(desk, file));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  mkdirSync(join(dist, 'collector'), { recursive: true });
  mkdirSync(join(dist, 'ui'), { recursive: true });
  writeFileSync(join(dist, 'ui/dashboard.html'), 'test');
  writeFileSync(join(dist, 'collector/accountStore.js'), 'export const getDefaultAccountId = () => "test";');
  writeFileSync(
    join(dist, 'index.js'),
    [
      'import { createServer } from "node:http";',
      'const { DYHUB_HOST:host, DYHUB_PORT:port, DYHUB_HEADED, DYHUB_COOKIE } = process.env;',
      'if (host !== "127.0.0.1" || DYHUB_HEADED !== "0" || DYHUB_COOKIE) process.exit(1);',
      'const s = createServer((req, res) => {',
      '  if (req.url !== "/api/stats") return res.writeHead(404).end();',
      '  res.end(JSON.stringify({ wsClients: 0, rooms: [] }));',
      '});',
      's.listen(+port, host, () => console.log("[dyhub] 管理台就绪: http://" + host + ":" + port));',
      'process.on("SIGTERM", () => s.close());',
    ].join('\n'),
  );

  function launch(args = [], port = 0, dyhubPort = 0, directory = data) {
    const child = spawn(process.execPath, [join(desk, 'tools/live.mjs'), '--headless', ...args], {
      cwd: dir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        PORT: String(port),
        DYHUB_PORT: String(dyhubPort),
        DYHUB_COOKIE: 'must-not-be-passed',
        DYHUB_HEADED: '1',
        TULIP_DATA_DIR: directory,
      },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', (text) => (output += text));
    }
    const done = once(child, 'close').then(([code]) => ({ code, output }));
    t.after(async () => {
      if (child.exitCode === null && !child.signalCode) child.kill();
      await done;
    });
    const ready = async () => {
      for (let i = 0; i < 200; i++) {
        if (existsSync(stateFile)) return JSON.parse(readFileSync(stateFile, 'utf8'));
        if (child.exitCode !== null) break;
        await wait(50);
      }
      assert.fail('联动启动失败 ' + output);
    };
    return { ready, done };
  }

  async function stop() {
    const result = await launch(['--stop']).done;
    assert.equal(result.code, 0, result.output);
    assert.ok(!existsSync(stateFile));
  }
  return { launch, stop, data };
}

test(
  '联动同时启动只开一套，端口冲突自动避让，按安装目录停止且其他场次不变',
  { timeout: 40000 },
  async (t) => {
    const a = fixture(t);
    const b = fixture(t);
    const first = a.launch();
    const second = a.launch();
    const state = await Promise.race([first.ready(), second.ready()]);
    const reused = await Promise.race([first.done, second.done]);
    assert.equal(reused.code, 0, reused.output);
    const desk = 'http://127.0.0.1:' + state.port;
    assert.ok(reused.output.includes('已在运行 ' + desk), reused.output);
    assert.ok(reused.output.includes('http://127.0.0.1:' + state.dyhubPort));
    const bridge = await (await fetch(desk + '/api/dyhub')).json();
    assert.equal(bridge.port, state.dyhubPort);
    assert.equal(bridge.status, 'idle');
    const response = await fetch(desk + '/api/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'like', actor: { id: 'guest', name: '测试' }, count: 10 }),
    });
    assert.equal((await response.json()).ok, true);
    await b.stop();
    const foreignStop = await b.launch(['--stop'], 0, 0, a.data).done;
    assert.equal(foreignStop.code, 1, foreignStop.output);
    assert.match(foreignStop.output, /另一份联动程序/);
    const other = b.launch([], state.port, state.dyhubPort);
    const another = await other.ready();
    assert.notEqual(another.port, state.port);
    assert.notEqual(another.dyhubPort, state.dyhubPort);
    assert.notEqual(another.instance, state.instance);
    await b.stop();
    assert.equal((await other.done).code, 0);
    assert.equal((await (await fetch(desk + '/api/health')).json()).instance, state.instance);
    assert.equal((await (await fetch(desk + '/api/state')).json()).total, 10);
    await a.stop();
    assert.equal((await first.done).code, 0);
    assert.equal((await second.done).code, 0);
  },
);
