// Rebuild DyHub in a fresh directory. Never package a working installation or a browser profile.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { zipSync } from 'fflate';
import { runtimeFiles } from './manifest.mjs';

const pin = '441276b6cd11262092c1a31868566c8fa4c74a23';
const nodeVersion = '22.24.0';
const runtime = resolve(process.env.NODE_WINDOWS_DIR || '../toolchain');
const hub = resolve('../dyhub');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { version } = readJSON('package.json');
const archive = 'Tulip-Live-v' + version + '-win-x64.zip';
const options = { cwd: hub, windowsHide: true, encoding: 'utf8' };
assert.equal(process.platform + '-' + process.arch, 'win32-x64');
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], options).trim(), pin, '请使用指定版本的 DyHub');
assert.equal(
  execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], options).trim(),
  '',
  '请使用干净的 DyHub 源码',
);
assert.ok(process.env.npm_execpath, '请运行 npm run package:live');

const files = Object.create(null);
function add(path, bytes, level = 5) {
  assert.doesNotMatch(path, /[\\:\x00-\x1f]|(^|\/)\.|[. ](\/|$)|\.log$/i);
  assert.ok(!Object.hasOwn(files, path), path);
  assert.ok(path.length < 190, 'Windows 文件路径过长 ' + path);
  files[path] = [Buffer.from(bytes), { level, mtime: new Date(2026, 0, 1) }];
}
function addFile(path, source) {
  assert.ok(lstatSync(source).isFile(), source);
  add(path, readFileSync(source), path.endsWith('.png') ? 0 : 5);
}
for (const [file, hash] of [
  ['node.exe', 'f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825'],
  ['LICENSE', '8cc9bb466b19fc7e7cc99d03e9df1132021fda8b01eea2624c58bb372dbef576'],
]) {
  const content = readFileSync(join(runtime, file));
  assert.equal(sha256(content), hash, '请使用 Node.js ' + nodeVersion + ' Windows x64 原版文件');
  add('runtime/' + file, content);
}
addFile('Tulip-Live.ico', 'tools/portable/Tulip-Live.ico');
for (const file of ['Start.cmd', 'Stop.cmd', 'Create-Desktop-Shortcut.cmd', 'README.txt']) {
  const text = readFileSync('tools/portable/' + file, 'utf8').replace(/\r?\n/g, '\r\n');
  add(file, (file.endsWith('.txt') ? '\ufeff' : '') + text);
}
const tulipFiles = runtimeFiles().filter((p) => !['Start.cmd', 'package.json'].includes(p));
for (const file of [...tulipFiles, 'tools/live.mjs', 'LICENSE']) {
  execFileSync('git', ['ls-files', '--error-unmatch', file], { windowsHide: true });
  addFile('tulip-live/' + file, file);
}
add(
  'tulip-live/package.json',
  JSON.stringify({ name: 'tulip-live', version, type: 'module', private: true }),
);

mkdirSync('.tmp', { recursive: true });
const build = mkdtempSync(resolve('.tmp/portable-'));
for (const f of ['package.json', 'package-lock.json']) copyFileSync(join(hub, f), join(build, f));
const npmArgs = [
  'ci',
  '--ignore-scripts',
  '--omit=dev',
  '--omit=optional',
  '--no-bin-links',
  '--no-audit',
  '--no-fund',
  '--prefer-offline',
  '--registry=https://registry.npmjs.org',
  '--replace-registry-host=always',
];
execFileSync(process.execPath, [process.env.npm_execpath, ...npmArgs], {
  cwd: build,
  windowsHide: true,
  stdio: 'inherit',
});
execFileSync(
  process.execPath,
  [
    'node_modules/typescript/bin/tsc',
    '-p',
    'tsconfig.json',
    '--outDir',
    join(build, 'dist'),
    '--sourceMap',
    'false',
  ],
  { ...options, stdio: 'inherit' },
);

const dy = readJSON(join(build, 'package.json'));
add(
  'dyhub/package.json',
  JSON.stringify({ name: dy.name, version: dy.version, type: 'module', license: dy.license, private: true }),
);
addFile('dyhub/LICENSE', join(hub, 'LICENSE'));
const listFiles = (dir) =>
  readdirSync(dir, { recursive: true })
    .map((p) => p.replaceAll('\\', '/'))
    .sort()
    .filter((p) => lstatSync(join(dir, p)).isFile());
for (const file of listFiles(join(build, 'dist'))) {
  if (file === 'collector/lightweightSession.js') continue;
  assert.match(file, /^[A-Za-z0-9/.-]+\.js$/);
  addFile('dyhub/dist/' + file, join(build, 'dist', file));
}
for (const file of ['dashboard.html', 'favicon.png', 'logo.png']) {
  addFile('dyhub/dist/ui/' + file, join(hub, 'src/ui', file));
}
// Omit upstream signed CDN URLs. DyHub already falls back to the original bracketed text.
add('dyhub/dist/ui/emoji.js', 'window.DOUYIN_EMOJI = {};\n');

const notices = [
  'Tulip Live ' + version + ' (MIT) | https://github.com/wind127/tulip-live',
  'DyHub ' + dy.version + ' (MIT) | https://github.com/ymstar/dyhub/tree/' + pin,
  'Browser mode only. This distribution omits the lightweight collector and its signing assets.',
  'The optional static emoji URL table is replaced with an empty mapping for text fallback.',
  'Node.js ' + nodeVersion + ' | https://nodejs.org/dist/v' + nodeVersion + '/ | see runtime/LICENSE',
  'See tulip-live/LICENSE, tulip-live/THIRD-PARTY-LUCIDE.txt, dyhub/LICENSE and each dependency directory.',
  '',
  'DyHub runtime dependencies',
];
const lock = readJSON(join(build, 'package-lock.json')).packages;
for (const [path, pkg] of Object.entries(lock)) {
  if (!path || pkg.dev || pkg.optional) continue;
  const dir = join(build, path);
  const metadata = readJSON(join(dir, 'package.json'));
  assert.equal(metadata.version, pkg.version);
  assert.ok(pkg.integrity?.startsWith('sha512-'), path);
  notices.push(metadata.name + '@' + pkg.version + '  ' + pkg.license + '  dyhub/' + path);
  let license = false;
  for (const file of listFiles(dir)) {
    if (
      /(^|\/)(node_modules|tests?|__tests__|fixtures?|examples?|docs?|benchmarks?|coverage|bin|scripts|\.([\w.-]+))\//i.test(
        file,
      )
    )
      continue;
    const notice = /(^|\/)(licen[cs]e|copying|copyright|notice|thirdpartynotices)(\.[\w.-]+)?$/i.test(file);
    if (
      !notice &&
      (!/\.(c?js|mjs|json|css|html|svg|ttf|png|ico|wasm|proto|bnf|webmanifest)$/i.test(file) ||
        /(^|[./-])(test|spec|bench)\.[cm]?js$/i.test(file) ||
        /(^|\/)\./.test(file))
    )
      continue;
    if (notice) license = true;
    addFile('dyhub/' + path + '/' + file, join(dir, file));
  }
  if (metadata.name === 'abstract-logging') {
    // This package declares MIT and links to the author's license from its README.
    addFile('dyhub/' + path + '/Readme.md', join(dir, 'Readme.md'));
    add(
      'dyhub/' + path + '/LICENSE',
      readFileSync('LICENSE', 'utf8').replace(/^Copyright.*$/m, 'Copyright (c) James Sumners'),
    );
    license = true;
  }
  if (metadata.name === 'pako') {
    const text = readJSON(join(dir, 'dist/pako.mjs.map')).sourcesContent;
    const headers = new Set(
      text.map((s) => s?.match(/^\/\/ \(C\)[\s\S]*?source distribution\./)?.[0]).filter(Boolean),
    );
    assert.ok(headers.size);
    add('dyhub/' + path + '/ZLIB-NOTICE.txt', [...headers].join('\n\n'));
  }
  assert.ok(license, '缺少许可 ' + path);
}
add('THIRD-PARTY.txt', notices.join('\r\n') + '\r\n');
const manifest = Object.keys(files)
  .sort()
  .map((path) => sha256(files[path][0]) + '  ' + path);
add('MANIFEST.sha256', manifest.join('\n') + '\n');
const entries = Object.fromEntries(
  Object.keys(files)
    .sort()
    .map((path) => ['Tulip-Live/' + path, files[path]]),
);
const zip = zipSync(entries);
mkdirSync('dist', { recursive: true });
writeFileSync(join('dist', archive), zip);
const sum = sha256(zip) + '  ' + archive;
writeFileSync('dist/SHA256SUMS', sum + '\n');
console.log(sum, zip.length + ' bytes', manifest.length + ' files verified');
