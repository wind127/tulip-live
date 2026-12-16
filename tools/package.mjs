import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { runtimeFiles, fingerprint } from './manifest.mjs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { zipSync } from 'fflate';
import assert from 'node:assert/strict';

export const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
export const archive = 'Tulip-Live-v' + version + '-win-x64.zip';
export const demo = 'Tulip-Live-demo.mp4';
export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

function getLicense() {
  const paths = [
    process.env.NODE_LICENSE_FILE,
    'licenses/node-' + process.version + '.txt',
    join(dirname(process.execPath), 'LICENSE'),
  ];
  const selected = paths.find((name) => name && existsSync(name));
  assert.ok(selected, '需要与 Node.js ' + process.version + ' 版本一致的许可证，请设置 NODE_LICENSE_FILE。');
  const license = readFileSync(selected);
  assert.match(license.toString('utf8'), /Node\.js/);
  assert.ok(license.length > 10000, '许可证不完整');
  return license;
}
function asWindows(str) {
  return Buffer.from(str.replace(/\r?\n/g, '\r\n'), 'utf8');
}
// An explicit runtime allowlist keeps imported recordings, machine settings,
// development dependencies, user attachments and temporary files outside the build.
export function build() {
  assert.equal(process.platform + '-' + process.arch, 'win32-x64', '请使用 Windows x64 Node.js 生成便携包');
  const files = {};
  function add(name, data, level = 4) {
    const key = 'Tulip-Live/' + name;
    assert.ok(!files[key]);
    files[key] = [
      new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      { level, mtime: new Date(2026, 0, 1) },
    ];
  }
  for (const path of runtimeFiles()) {
    if (path === 'Start.cmd' || path === 'package.json') continue;
    add(path, readFileSync(path), path.endsWith('.png') ? 0 : 5);
  }
  const buildInfo = JSON.parse(readFileSync('docs/build.json', 'utf8'));
  assert.equal(buildInfo.fingerprint, fingerprint(), '项目已变更，请重新评测后运行 node tools/archive.mjs');
  const result = JSON.parse(readFileSync('docs/results.json', 'utf8'));
  assert.equal(buildInfo.checked, result.finish);
  assert.ok(
    result.success && result.version === version && result.node === process.version,
    '请先复核本版本的评测报告、截图和运行时，并将已通过的结果归档到 docs',
  );
  for (const name of [
    'report.html',
    'results.json',
    'build.json',
    ...(buildInfo.soakSeconds ? ['soak.json'] : []),
    ...(buildInfo.retentionEnd ? ['retention.json'] : []),
    ...['room', 'duet', 'run', 'finish'].map((n) => 'evidence/' + n + '.png'),
  ]) {
    add('Evaluation/' + name, readFileSync('docs/' + name), name.endsWith('.png') ? 0 : 5);
  }
  add('Start.cmd', asWindows(readFileSync('Start.cmd', 'utf8')));
  add('README.txt', asWindows('\ufeff' + readFileSync('QUICKSTART.txt', 'utf8')));
  add(
    'package.json',
    Buffer.from(
      JSON.stringify(
        {
          name: 'tulip-live',
          version,
          private: true,
          type: 'module',
          scripts: { start: 'node server.mjs --open' },
        },
        null,
        2,
      ) + '\n',
    ),
  );
  add('runtime/LICENSE.txt', getLicense());
  add('runtime/node.exe', readFileSync(process.execPath));
  const list =
    Object.entries(files)
      .map(([name, [bytes]]) => sha256(bytes) + '  ' + name.slice(11))
      .join('\n') + '\n';
  add('MANIFEST.sha256', Buffer.from(list));
  const zip = zipSync(files);
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/' + archive, zip);
  const hashes = [sha256(zip) + '  ' + archive];
  if (existsSync('dist/' + demo)) hashes.push(sha256(readFileSync('dist/' + demo)) + '  ' + demo);
  writeFileSync('dist/SHA256SUMS', hashes.join('\n') + '\n');
  console.log(archive, zip.length, 'bytes', Object.keys(files).length, 'files');
  console.log(hashes.join('\n'));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
