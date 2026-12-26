// Windows smoke test for a locally built joint bundle. Never subscribe to a real room.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve, sep } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { browser } from './browser-kit.mjs';
import { once } from 'node:events';

assert.equal(process.platform, 'win32', '请在 Windows 上测试免安装包');
assert.ok(process.argv[2], '用法：node tools/live-package-smoke.mjs path/to.zip');
const archive = readFileSync(process.argv[2]);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts, { recursive: true });
const work = mkdtempSync(join(artifacts, '联动 免安装-'));
const root = join(work, 'Tulip-Live');
const desk = join(root, 'tulip-live');
const runtime = join(root, 'runtime', 'node.exe');
const stateFile = join(desk, '.local', 'live.json');

function extract() {
  const entries = unzipSync(archive);
  const manifest = 'Tulip-Live/MANIFEST.sha256';
  assert.ok(entries[manifest], '缺少文件清单');
  const hashes = new Map();
  for (const line of Buffer.from(entries[manifest]).toString('utf8').trimEnd().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    assert.ok(match, '清单行格式无效');
    const name = 'Tulip-Live/' + match[2];
    assert.ok(!hashes.has(name), '清单中有重名文件');
    hashes.set(name, match[1]);
  }
  const count = hashes.size;
  for (const [name, data] of Object.entries(entries)) {
    assert.ok(name.startsWith('Tulip-Live/'));
    assert.doesNotMatch(name, /[\\:\x00-\x1f]|[. ](?:\/|$)/);
    assert.doesNotMatch(name, /\/(?:\.git|\.local|\.tmp|\.env[^/]*|browser-profile)(?:\/|$)|\.log$/i);
    assert.doesNotMatch(name, /^Tulip-Live\/(?:dyhub\/|tulip-live\/)?data\//i);
    assert.doesNotMatch(name, /\.lnk$/i, '禁止打包含本机路径的快捷方式');
    if (name.endsWith('/')) continue;
    const dest = resolve(work, name);
    assert.ok(dest.startsWith(root + sep));
    if (name !== manifest) {
      assert.equal(sha256(data), hashes.get(name), '清单缺失或摘要不符 ' + name);
      hashes.delete(name);
    }
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, data, { flag: 'wx' });
  }
  assert.equal(hashes.size, 0, '清单中的文件未全部打包');
  for (const file of [
    'Start.cmd',
    'Stop.cmd',
    'runtime/node.exe',
    'tulip-live/tools/live.mjs',
    'dyhub/dist/index.js',
    'dyhub/node_modules/ws/package.json',
    'dyhub/node_modules/playwright-core/package.json',
  ]) {
    assert.ok(existsSync(join(root, file)), '缺少 ' + file);
  }
  return count;
}

async function until(label, ready, timeout = 30000) {
  const deadline = performance.now() + timeout;
  do {
    if (await ready()) return;
    await wait(100);
  } while (performance.now() < deadline);
  assert.fail('等待超时：' + label);
}

async function reservePorts() {
  const servers = [createServer(), createServer()];
  try {
    for (const server of servers) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
    return servers.map((server) => server.address().port);
  } finally {
    for (const server of servers) server.close();
  }
}

const checked = extract();
const [port, dyhubPort] = await reservePorts();
const system = join(process.env.SystemRoot, 'System32');
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/^(path$|node_|tulip_|dyhub_|npm_|playwright_|electron_)/i.test(key)) delete env[key];
}
Object.assign(env, {
  PATH: system,
  TEMP: work,
  TMP: work,
  PORT: String(port),
  DYHUB_PORT: String(dyhubPort),
});
if (process.env.DYHUB_CHROME) env.DYHUB_CHROME = process.env.DYHUB_CHROME;

function launch(name, option = '--headless') {
  const test = name === 'test-dyhub.mjs';
  const exe = test ? runtime : join(system, 'cmd.exe');
  const args = test ? [join(desk, 'tools', name)] : ['/d', '/c', name, option];
  const fd = openSync(join(work, name + '.log'), 'a');
  try {
    const child = spawn(exe, args, { cwd: root, env, windowsHide: true, stdio: ['ignore', fd, fd] });
    child.on('error', (error) => {
      child.failure = error;
    });
    child.unref();
    return child;
  } finally {
    closeSync(fd);
  }
}

async function exited(child, label) {
  await until(label, () => child.failure || child.exitCode !== null || child.signalCode !== null);
  if (child.failure) throw child.failure;
  assert.equal(child.exitCode, 0, label + ' 异常退出，请检查本次测试目录中的日志');
}

async function get(port, path) {
  const res = await fetch('http://127.0.0.1:' + port + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(2000),
  });
  assert.equal(res.status, 200, path);
  return res;
}
const json = async (port, path) => (await get(port, path)).json();
const health = () => json(port, '/api/health');
const record = () => JSON.parse(readFileSync(stateFile, 'utf8'));
// The original v1.1.0 archive predates the shortcut tool. Always keep test links off the desktop.
const shortcutTool = 'Create-Desktop-Shortcut.cmd';
const hasTool = existsSync(join(root, shortcutTool));
assert.equal(hasTool, existsSync(join(root, 'Tulip-Live.ico')));
if (hasTool) {
  await exited(launch(shortcutTool, '--local'), '创建快捷方式');
  await exited(launch(shortcutTool, '--local'), '复用快捷方式');
  const links = readdirSync(root).filter((name) => /\.lnk$/i.test(name));
  assert.deepEqual(links, ['Tulip Live + DyHub.lnk']);
  assert.ok(!existsSync(stateFile), '创建快捷方式不应启动直播');
}
const first = launch('Start.cmd');
try {
  await until(
    '启动两个本机服务',
    async () => {
      if (first.failure) throw first.failure;
      if (first.exitCode !== null) assert.equal(first.exitCode, 0, 'Start.cmd 提前失败');
      return (
        existsSync(stateFile) &&
        (await Promise.all([health(), json(dyhubPort, '/api/stats')]).catch(() => false))
      );
    },
    60000,
  );
  const { instance, app, ok } = await health();
  assert.ok(ok && app === 'tulip-live' && instance);
  const saved = record();
  assert.equal(saved.instance, instance);
  assert.equal(saved.port, port);
  assert.equal(saved.dyhubPort, dyhubPort);
  const bridge = await json(port, '/api/dyhub');
  assert.equal(bridge.port, dyhubPort);
  assert.equal(bridge.status, 'idle');
  assert.equal(bridge.roomId, '');
  assert.equal((await json(port, '/api/state')).people.length, 0);
  const stats = await json(dyhubPort, '/api/stats');
  assert.equal(stats.rooms.length, 0);
  assert.equal(stats.wsClients, 0);
  const { accounts } = await json(dyhubPort, '/api/accounts');
  assert.ok(accounts.length === 1 && accounts[0].hasLogin === false && accounts[0].hasCookie === false);
  for (const [service, path] of [
    [port, '/'],
    [port, '/stage'],
    [dyhubPort, '/'],
  ]) {
    assert.match(await (await get(service, path)).text(), /<html/i);
  }
  // The real launch URL should expose the room field immediately but never initiate capture.
  const web = await browser();
  try {
    const page = await web.newPage({ viewport: { width: 1366, height: 828 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const base = 'http://127.0.0.1:' + port;
    await page.goto(base + '/?live');
    await page.waitForSelector('#dyhub-dialog[open] #dyhub-status[data-status=idle]');
    assert.equal(await page.locator('#dyhub-room').inputValue(), '');
    assert.equal(new URL(await page.locator('#dyhub-link').getAttribute('href')).port, String(dyhubPort));
    // Intercept submission inside this isolated browser before it can reach the actual collector.
    let payload;
    await page.route('**/api/dyhub', (route) => {
      if (route.request().method() === 'POST') {
        payload = route.request().postDataJSON();
        return route.fulfill({ json: { ...bridge, roomId: payload.roomId, status: 'connecting' } });
      }
      return route.continue();
    });
    await page.fill('#dyhub-room', 'https://live.douyin.com/１２３４５６?from=offline');
    await page.press('#dyhub-room', 'Enter');
    await page.waitForSelector('#dyhub-disconnect:visible');
    assert.deepEqual(payload, { action: 'connect', roomId: '123456' });
    assert.equal((await json(dyhubPort, '/api/stats')).rooms.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    await web.close();
  }
  await exited(launch('Start.cmd'), '复用服务');
  assert.equal((await health()).instance, instance);
  assert.equal(record().pid, saved.pid);
  assert.ok((await json(dyhubPort, '/api/stats')).uptimeSec >= stats.uptimeSec);
} finally {
  await exited(launch('Stop.cmd'), '停止服务');
  await exited(first, '首次启动进程');
  await until('关闭服务端口', async () => {
    const results = await Promise.allSettled([health(), json(dyhubPort, '/api/stats')]);
    return results.every((r) => r.status === 'rejected' && r.reason.cause?.code === 'ECONNREFUSED');
  });
}

// Test the extracted modules in place, using the bundled runtime. The ZIP stays untouched.
const harness = new URL('./test-dyhub.mjs', import.meta.url);
writeFileSync(join(desk, 'tools/test-dyhub.mjs'), readFileSync(harness), { flag: 'wx' });
await exited(launch('test-dyhub.mjs'), '包内离线事件联调');
console.log('Windows 联动免安装包验收通过', { checked, sha256: sha256(archive) });
