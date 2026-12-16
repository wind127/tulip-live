import { readFileSync, readdirSync, existsSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { GIFTS, ORIGINALS } from '../public/js/catalog.js';
import { giftSrc } from '../public/js/gifts.js';
import { SHEETS } from '../public/js/score.js';

export function check() {
  const files = ['server.mjs'];
  for (const root of ['src', 'public', 'tools', 'tests']) {
    for (const entry of readdirSync(root, { recursive: true })) {
      const f = root + '/' + entry;
      if (lstatSync(f).isFile()) files.push(f);
    }
  }
  let modules = 0;
  for (const file of files.filter((f) => /\.[mc]?js$/.test(f))) {
    const run = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(run.status, 0, file + ' ' + run.stderr);
    modules++;
  }
  const pkg = JSON.parse(readFileSync('package.json'));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0);
  assert.deepEqual(new Set(ORIGINALS.map((t) => t.id)), new Set(Object.keys(SHEETS)));
  assert.deepEqual(new Set(GIFTS.map((t) => t.id)), new Set(Object.keys(giftSrc)));
  const svg = readFileSync('public/art/controls.svg', 'utf8');
  for (const file of files.filter((f) => f.startsWith('public/') && /\.(html|css|js)$/.test(f))) {
    const content = readFileSync(file, 'utf8');
    assert.ok(
      !/(?:src|href)=["']https?:|url\(["']?https?:|(?:fetch|WebSocket)\(["']https?:/i.test(content),
      '非本地资源 ' + file,
    );
    for (const [, key] of content.matchAll(/data-icon="([^"]+)"/g))
      assert.ok(svg.includes('id="' + key + '"'), '图标缺失 ' + key);
    for (const [, path] of content.matchAll(/(?:src|href)="(\/[^"?]+\.[a-z]+)"/g)) {
      assert.ok(existsSync('public' + path), '本地文件缺失 ' + path);
    }
  }
  const result = {
    files: files.length,
    modules,
    runtimeDependencies: 0,
    gifts: GIFTS.length,
    songs: ORIGINALS.length,
  };
  console.log('Static', result);
  return result;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) check();
