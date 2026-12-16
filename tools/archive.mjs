import { readFileSync, writeFileSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { report } from './report.mjs';
import { summary as markdown } from './summary.mjs';
import { fingerprint } from './manifest.mjs';

const read = (name) => JSON.parse(readFileSync(name, 'utf8'));
const run = read('artifacts/results.json');
const version = read('package.json').version;
const digest = fingerprint();
const seconds = Number(process.argv.find((t) => t.startsWith('--soak='))?.split('=')[1] ?? 1800);
assert.ok(Number.isSafeInteger(seconds) && seconds >= 0);
const soak = seconds > 0 ? read('artifacts/soak-' + seconds + 's.json') : null;
const retention = existsSync('artifacts/retention.json') ? read('artifacts/retention.json') : null;
if (retention)
  assert.ok(
    retention.success && retention.node === run.node && retention.platform === run.platform,
    '独立服务诊断未通过或环境不同',
  );
assert.ok(
  run.success &&
    run.total >= 23 &&
    run.passed === run.total &&
    run.version === version &&
    run.node === process.version,
  '综合评测未通过，或版本和运行时不同',
);
if (soak)
  assert.ok(
    soak.success &&
      soak.seconds === seconds &&
      soak.node === run.node &&
      soak.platform === run.platform &&
      soak.browser === run.browser.version,
    '持续运行结果未通过或环境不同',
  );
for (const r of [run, soak, retention].filter(Boolean)) {
  assert.equal(r.fingerprint, digest, '评测后运行代码发生变化，请复测');
}
for (const name of ['room', 'duet', 'run', 'finish']) {
  assert.ok(existsSync('docs/evidence/' + name + '.png'), '须先人工检查并保存四张基准图');
}
mkdirSync('docs/evidence', { recursive: true });
for (const name of ['control', 'mobile', 'audience', 'hanger', 'slip', 'solo', 'chat-on']) {
  copyFileSync('artifacts/evidence/' + name + '.png', 'docs/evidence/' + name + '.png');
}
const summary = {
  version,
  node: run.node,
  fingerprint: digest,
  checked: run.finish,
  soakSeconds: seconds,
  soakEnd: soak?.end ?? null,
  retentionEnd: retention?.finish ?? null,
};
writeFileSync('docs/build.json', JSON.stringify(summary, null, 2) + '\n');
copyFileSync('artifacts/results.json', 'docs/results.json');
if (soak) copyFileSync('artifacts/soak-' + seconds + 's.json', 'docs/soak.json');
if (retention) copyFileSync('artifacts/retention.json', 'docs/retention.json');
report(run, 'docs', soak, retention);
writeFileSync('docs/RESULTS.md', markdown(run, soak));
console.log('已归档核验通过的版本', summary);
