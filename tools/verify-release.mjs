// Final local consistency check for the fully documented, media-bearing release.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { archive, demo, version, sha256 } from './package.mjs';
import { fingerprint } from './manifest.mjs';
import { summary } from './summary.mjs';

const load = (key) => JSON.parse(readFileSync('docs/' + key + '.json', 'utf8'));
const retention = load('retention');
assert.ok(
  retention.success &&
    retention.fingerprint === fingerprint() &&
    retention.afterCapSpreadMiB <= retention.afterCapBudgetMiB,
);
const r = load('results'),
  s = load('soak'),
  b = load('build'),
  m = load('movie'),
  a = load('audio'),
  p = load('portable'),
  color = load('contrast');
for (const report of [r, s, m, a, p, color, r.dom]) assert.equal(report.success, true);
for (const d of [b, a, r, s, color, r.dom])
  assert.equal(d.fingerprint, fingerprint(), '运行代码与受测版本不同');
assert.ok(version === r.version && version === b.version && version === p.version);
assert.ok(r.node === b.node && b.node === p.runtime && r.node === s.node);
assert.ok(
  r.passed === r.total &&
    r.total >= 23 &&
    r.unit.ok === r.unit.total &&
    r.unit.ok >= 34 &&
    r.browser.steps.length >= 16,
);
assert.ok(r.checks.every((c) => c.pass) && r.browser.steps.every((step) => step.ok));
assert.ok(b.checked === r.finish && b.soakEnd === s.end && b.soakSeconds === s.seconds);
assert.ok(s.summary.actors === 72 && s.errors.length === 0 && s.summary.rounds >= Math.floor(s.seconds / 50));
assert.equal(a.items.length, 5);
assert.ok(a.items.every((t) => t.playing && t.peak > 0.01));
assert.equal(m.videoFrames, 1200);
assert.equal(m.sampledFrames, 50);
assert.equal(m.file, demo);
assert.equal(p.archive, archive);
const sums = readFileSync('dist/SHA256SUMS', 'utf8').trim().split(/\r?\n/);
for (const [name, data] of [
  [archive, p],
  [demo, m],
]) {
  const bytes = readFileSync('dist/' + name);
  assert.equal(bytes.length, data.bytes);
  assert.equal(sha256(bytes), data.sha256, name + ' 和核验证据不一致');
  assert.ok(sums.includes(data.sha256 + '  ' + name));
}
assert.equal(readFileSync('docs/RESULTS.md', 'utf8'), summary(r, s));
const html = readFileSync('docs/report.html', 'utf8');
assert.ok(
  html.includes('id="soak"') &&
    html.includes('href="soak.json"') &&
    html.includes(r.passed + ' / ' + r.total + ' 项通过'),
);
assert.ok(!/\b(?:undefined|NaN)\b/.test(html));
const docs = [
  'README.md',
  ...readdirSync('docs')
    .filter((f) => f.endsWith('.md'))
    .map((f) => join('docs', f)),
];
for (const path of docs) {
  const content = readFileSync(path, 'utf8');
  for (const [, ref] of content.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^https?:|^#/.test(ref)) continue;
    assert.ok(existsSync(resolve(dirname(path), ref.split('#')[0])), path + ' 存在断链 ' + ref);
  }
}
console.log('Release verified', {
  version,
  checks: r.total,
  unit: r.unit.total,
  flows: r.browser.steps.length,
  elapsed: s.elapsedSeconds,
  portable: p.sha256,
  movie: m.sha256,
});
