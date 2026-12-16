import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { check } from './check.mjs';
import { browserTest } from './browser.mjs';
import { domCheck } from './dom-check.mjs';
import { loadTest } from './load.mjs';
import { visual } from './visual.mjs';
import { evaluatePerf } from './perf.mjs';
import { report } from './report.mjs';
import { fingerprint } from './manifest.mjs';

const dir = resolve('artifacts');
mkdirSync(dir, { recursive: true });
const run = {
  start: new Date().toISOString(),
  fingerprint: fingerprint(),
  node: process.version,
  platform: process.platform + ' ' + process.arch,
  version: JSON.parse(readFileSync('package.json')).version,
  checks: [],
  problems: [],
};
function gate(group, name, ok, value, requirement) {
  run.checks.push({ group, name, pass: Boolean(ok), value: String(value), requirement });
}
async function suite(name, fn) {
  console.log('\n── ' + name + ' ──');
  try {
    await fn();
  } catch (error) {
    gate(name, '评测脚本', false, '执行失败', '执行完成');
    run.problems.push({
      name,
      error: error.message.split('\n')[0].replaceAll(process.cwd(), '.').slice(0, 300),
    });
    console.error(error);
  }
}
await suite('项目完整性', () => {
  run.static = check();
  gate('工程', '脚本与静态资源', true, run.static.modules + ' 个模块', '全部可解析，引用有效');
  gate(
    '工程',
    '交付运行依赖',
    run.static.runtimeDependencies === 0,
    run.static.runtimeDependencies,
    '无外部运行依赖',
  );
});
await suite('业务规则与本机接口', () => {
  const tests = readdirSync('tests')
    .filter((f) => f.endsWith('.test.mjs'))
    .map((f) => 'tests/' + f);
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-concurrency=1', '--test-reporter=tap', ...tests],
    { encoding: 'utf8', windowsHide: true, timeout: 120000 },
  );
  const log = (result.stdout ?? '') + (result.stderr ?? '');
  writeFileSync(dir + '/unit.tap', log);
  const ok = Number(log.match(/^# pass (\d+)/m)?.[1] || 0);
  const total = Number(log.match(/^# tests (\d+)/m)?.[1] || 0);
  run.unit = { ok, total, names: Array.from(log.matchAll(/^ok \d+ - (.+)$/gm), (x) => x[1]) };
  gate(
    '功能',
    '规则、接口、几何、音频及录像测试',
    result.status === 0 && total >= 34 && ok === total,
    ok + ' / ' + total,
    '至少 34 项，全部通过',
  );
  if (result.status !== 0) {
    console.error(log);
    throw Error('请查看 artifacts/unit.tap');
  }
  run.music = JSON.parse(readFileSync(dir + '/music.json', 'utf8'));
  gate(
    '功能',
    '合成音乐时长、峰值与不重复性',
    run.music.length === 12,
    run.music.length + ' 首',
    '12 首均通过波形检查',
  );
  console.log('Tests', ok, '/', total);
});
await suite('浏览器联调', async () => {
  let b;
  try {
    b = await browserTest();
  } catch (error) {
    if (existsSync(dir + '/browser.json'))
      run.browser = JSON.parse(readFileSync(dir + '/browser.json', 'utf8'));
    throw error;
  }
  run.browser = b;
  gate(
    '浏览器',
    '控制台、采集页与观众端',
    b.steps.length >= 16 && b.steps.every((t) => t.ok),
    b.steps.length + ' 个流程',
    '至少 16 个，全部通过',
  );
  gate(
    '浏览器',
    '服务恢复后三窗口自动重连',
    b.reconnectMs < 13500,
    b.reconnectMs + ' ms',
    '无需刷新，13.5 秒内重新连上',
  );
  gate(
    '浏览器',
    '纯净画面录像与音轨',
    b.recording.width === 1080 && b.recording.height === 1920 && b.recording.peak > 0.001,
    b.recording.width + ' × ' + b.recording.height + ' · ' + b.recording.seconds + ' s',
    '解码成功，包含非静音音轨',
  );
  gate(
    '浏览器',
    '多尺寸布局',
    b.dimensions.every((d) => !d.clipping.length && !d.excess),
    b.dimensions.length + ' 种',
    '横向溢出与面板裁剪均为 0',
  );
  gate(
    '浏览器',
    '自动无障碍规则',
    b.a11y.every((a) => !a.violations.length),
    b.a11y.reduce((t, a) => t + a.violations.length, 0) + ' 处违规',
    'axe 规则违规为 0',
  );
  gate(
    '浏览器',
    '外网请求与未处理异常',
    !b.errors.length && !b.requests.length,
    b.requests.length + ' / ' + b.errors.length,
    '均为 0',
  );
});
await suite('滚动列表与键盘焦点', async () => {
  const d = await domCheck();
  run.dom = d;
  gate(
    '浏览器',
    '80 次入站更新与键盘焦点',
    d.success,
    '记录新增 ' + d.log.added + ' 行，观众新增 ' + d.people.added + ' 行',
    '记录 ≤ 80 行，观众 ≤ 1 行，焦点保留，正确重排及清场',
  );
  console.log('Live list', d.log, d.people);
});
await suite('画面对照', async () => {
  const v = await visual();
  run.visual = v;
  const groups = {
    anchors: ['参考图布局', '18 处文字中心，横纵偏差各不超过 6%'],
    colors: ['参考图配色', '6 个区域，RGB 最大单通道差不超过 50'],
    ownBaseline: ['固定帧回归', '4 帧与本项目基准的差异像素占比不超过 7%'],
    labels: ['姓名牌', '客厅 9 名，跑操 33 名，均可定位'],
    motion: ['可见运动', '跳舞、跑操两组帧差在 0.1% 至 35%'],
    overlays: ['弹幕与昵称保护', '普通弹幕、隐藏昵称及跑操补充提示均符合状态'],
  };
  const expected = { anchors: 18, colors: 6, ownBaseline: 4, labels: 2, motion: 2, overlays: 6 };
  for (const [key, [label, requirement]] of Object.entries(groups)) {
    const list = v[key];
    gate(
      '画面',
      label,
      list.length === expected[key] && list.every((c) => c.ok),
      list.filter((c) => c.ok).length + ' / ' + expected[key],
      requirement,
    );
  }
  console.log(
    'Visual',
    Object.values(v)
      .flat()
      .filter((i) => !i.ok),
  );
});
await suite('吞吐与长轮次', async () => {
  const result = await loadTest();
  run.load = result;
  const { http: h, simulation: s } = result;
  gate(
    '负载',
    '并发消息处理',
    !h.failed && h.acknowledged === 1392 && h.duplicates === 120 && h.likes === 960 && h.participants === 72,
    h.acknowledged + ' / ' + h.requests,
    '12 并发，含 120 次重发，零重复计数',
  );
  gate(
    '负载',
    '模拟时钟长轮次',
    s.rounds === 1000 && !s.wrong && s.receiptCount <= 8192 && s.maxLog <= 50,
    s.rounds + ' 场 · ' + s.wrong + ' 次异常',
    '1,000 场按时结束，缓存不超限',
  );
  console.log(result);
});
await suite('绘制与延迟', async () => {
  const f = await evaluatePerf();
  run.perf = f;
  gate('性能', '33 人跑操平均绘制帧率', f.run.meanFps >= 24, f.run.meanFps + ' FPS', '≥ 24 FPS');
  gate('性能', '33 人跑操中位绘制帧率', f.run.medianFps >= 24, f.run.medianFps + ' FPS', '≥ 24 FPS');
  gate(
    '性能',
    '指令至画面更新 P95',
    f.latency.p95 < 250 && f.latency.samples >= 40,
    f.latency.p95 + ' ms',
    '40 次，低于 250 ms',
  );
  gate(
    '性能',
    '同开控制台和 33 人采集页',
    f.withDesk.meanFps >= 20 && f.errors.length === 0,
    f.withDesk.meanFps + ' FPS',
    '平均 ≥ 20 FPS，脚本错误为 0',
  );
  console.log(f);
});
run.finish = new Date().toISOString();
run.passed = run.checks.filter((t) => t.pass).length;
run.total = run.checks.length;
run.success = run.passed === run.total && run.problems.length === 0;
writeFileSync(dir + '/results.json', JSON.stringify(run, null, 2) + '\n');
report(run, dir);
console.log('\n' + run.passed + '/' + run.total + ' · artifacts/report.html');
if (!run.success) process.exitCode = 1;
