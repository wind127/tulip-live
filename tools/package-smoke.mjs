import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { resolve, dirname, join, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import { browser, event, scratch } from './browser-kit.mjs';
import { archive, sha256, version } from './package.mjs';

function extract() {
  const data = readFileSync(join('dist', archive));
  const hash = sha256(data);
  const checksums = readFileSync('dist/SHA256SUMS', 'utf8').trim().split(/\r?\n/);
  assert.ok(checksums.includes(hash + '  ' + archive));
  for (const item of checksums) {
    const [digest, name] = item.split('  ');
    assert.ok(/^[a-zA-Z0-9_.-]+$/.test(name));
    assert.equal(sha256(readFileSync('dist/' + name)), digest);
  }
  const files = unzipSync(data);
  // Deliberately exercise spaces and Chinese characters in the install path.
  const base = realpathSync(scratch('portable-'));
  const root = join(base, '本机 免安装', 'Tulip-Live');
  for (const [name, content] of Object.entries(files)) {
    assert.match(name, /^Tulip-Live\/(?:[A-Za-z0-9-]+\/)*[A-Za-z0-9-]+\.[a-z0-9]+$/i);
    assert.doesNotMatch(name, /\.local|node_modules|artifacts|\.env|attachment|\.git|\.tmp|\.wav|\.mp3/i);
    const dest = resolve(root, name.slice('Tulip-Live/'.length));
    assert.ok(dest.startsWith(root + sep));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, content, { flag: 'wx' });
  }
  const manifest = readFileSync(join(root, 'MANIFEST.sha256'), 'utf8').trim().split('\n');
  assert.equal(manifest.length, Object.keys(files).length - 1);
  for (const row of manifest) {
    const [digest, name] = row.split('  ');
    assert.ok(files['Tulip-Live/' + name]);
    assert.equal(sha256(readFileSync(join(root, name))), digest);
  }
  assert.equal(
    sha256(readFileSync(join(root, 'runtime', 'node.exe'))),
    sha256(readFileSync(process.execPath)),
  );
  const result = JSON.parse(readFileSync(join(root, 'Evaluation', 'results.json'), 'utf8'));
  assert.ok(result.success && result.version === version);
  assert.ok(!existsSync(join(root, '.local')));
  return { root, hash, entries: Object.keys(files).length, bytes: data.length };
}
const { root, hash, entries, bytes } = extract();
const info = { version, archive, sha256: hash, entries, bytes, runtime: process.version, steps: [] };
info.steps.push('解压至含中文和空格的新目录，核对压缩包与内部清单、运行时字节、评测版本和发布文件');
const cmd = join(process.env.SystemRoot, 'System32', 'cmd.exe');
const proc = spawn(cmd, ['/d', '/c', 'Start.cmd', '--headless'], {
  cwd: root,
  windowsHide: true,
  stdio: ['pipe', 'pipe', 'pipe'],
  env: {
    ...process.env,
    PATH: dirname(cmd),
    PORT: '0',
    TULIP_DATA_DIR: '',
    TULIP_QUIT_ON_EOF: '1',
    NODE_OPTIONS: '',
    NODE_PATH: '',
  },
});
const done = once(proc, 'close');
let output = '',
  web;
proc.stdout.setEncoding('utf8');
proc.stderr.setEncoding('utf8');
proc.stdout.on('data', (s) => (output += s));
proc.stderr.on('data', (s) => (output += s));
try {
  let base;
  for (let i = 0; i < 250; i++) {
    if (proc.exitCode !== null) throw Error('Start.cmd 提前退出 ' + output);
    base = output.match(/http:\/\/127\.0\.0\.1:[0-9]+/)?.[0];
    if (base) break;
    await wait(80);
  }
  assert.ok(base, '未取得启动地址 ' + output);
  assert.equal((await (await fetch(base + '/api/health')).json()).app, 'tulip-live');
  info.steps.push('只在 PATH 中保留 Windows 系统工具，用 Start.cmd 启动内置 Node.js 并通过健康检查');
  web = await browser();
  info.browser = web.version();
  const ctx = await web.newContext({ viewport: { width: 1366, height: 800 }, locale: 'zh-CN' });
  const issues = [],
    external = [];
  ctx.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(base + '/')) external.push(r.url());
  });
  ctx.on('page', (p) => p.on('pageerror', (e) => issues.push(e.message)));
  const desk = await ctx.newPage();
  await desk.goto(base);
  await desk.waitForSelector('#status.up');
  await desk.frameLocator('iframe').locator('canvas[data-rev]').waitFor();
  const stage = await ctx.newPage();
  await stage.goto(base + '/stage');
  await stage.waitForSelector('canvas[data-count="9"]');
  const au = await ctx.newPage();
  await au.goto(base + '/audience');
  await au.waitForSelector('#status.up');
  await au.fill('#name', '解压体验');
  await au.click('#join button');
  await stage.waitForSelector('canvas[data-count="10"]');
  await au.click('[data-gift="ticket"]');
  await au.waitForSelector('#pick-song:not([hidden])');
  await au.click('#request');
  await desk.waitForSelector('#playing:text-is("郁金香跑操")');
  info.steps.push('控制台、纯净画面和观众端共享身份，观众领取点歌票并点播内置曲目');
  await desk.click('#crowd');
  await stage.waitForSelector('canvas[data-count="33"]');
  for (let i = 0; i < 4; i++) await desk.click('[data-like="500"]');
  await stage.waitForSelector('canvas[data-scene="run"]');
  const actor = { id: 'release-demo', name: '随队测试' };
  const { rev } = await event(base, { type: 'gift', gift: 'lead', actor });
  await stage.waitForFunction((r) => Number(document.querySelector('canvas').dataset.rev) >= r, rev);
  const state = await (await fetch(base + '/api/state')).json();
  assert.equal(state.leader, actor.id);
  assert.equal(state.total, 2000);
  assert.equal(state.people.length, 34);
  await desk.click('#switch');
  await stage.waitForSelector('canvas[data-scene="finish"]');
  await stage.waitForSelector('canvas[data-scene="room"]', { timeout: 14000 });
  info.steps.push('33 人集合、四次 500 赞达标、跑途中第 34 人送礼领跑、合影并自动回场');
  const localReport = await ctx.newPage();
  const { pathToFileURL } = await import('node:url');
  await localReport.goto(pathToFileURL(join(root, 'Evaluation', 'report.html')).href);
  assert.equal(await localReport.locator('.gallery img').count(), 4);
  assert.ok(await localReport.evaluate(() => [...document.images].every((i) => i.naturalWidth === 540)));
  for (const width of [1440, 390]) {
    await localReport.setViewportSize({ width, height: 840 });
    assert.ok(await localReport.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  assert.deepEqual(issues, []);
  assert.deepEqual(external, []);
  info.steps.push('离线报告四张基准图完整，桌面及窄屏可读，应用页面无外网请求、无脚本异常');
  await ctx.close();
} finally {
  await web?.close();
  proc.stdin.end();
  const timeout = AbortSignal.timeout(10000);
  const outcome = await Promise.race([
    done,
    new Promise((res) => timeout.addEventListener('abort', () => res(null), { once: true })),
  ]);
  assert.ok(outcome, '便携程序未按预期退出');
  assert.equal(outcome[0], 0, output);
}
info.steps.push('关闭启动管道后应用与启动脚本正常退出');
info.success = true;
info.completed = new Date().toISOString();
writeFileSync('artifacts/portable.json', JSON.stringify(info, null, 2) + '\n');
console.log('Portable smoke OK', info);
