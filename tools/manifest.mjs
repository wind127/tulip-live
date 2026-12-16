import { readFileSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

export function runtimeFiles() {
  const result = ['server.mjs', 'Start.cmd', 'package.json', 'THIRD-PARTY-LUCIDE.txt'];
  for (const name of ['public', 'src']) {
    for (const f of readdirSync(name, { recursive: true })) {
      const path = name + '/' + f.replaceAll('\\', '/');
      if (!statSync(path).isFile()) continue;
      assert.match(
        path,
        /^(?:public|src)\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.(?:js|mjs|png|css|svg|html|woff2)$/,
        '意外的文件 ' + path,
      );
      result.push(path);
    }
  }
  return result.sort();
}

export function fingerprint() {
  const hash = createHash('sha256');
  for (const path of runtimeFiles()) {
    const data = path.endsWith('.png')
      ? readFileSync(path)
      : Buffer.from(readFileSync(path, 'utf8').replace(/\r\n/g, '\n'));
    const digest = createHash('sha256').update(data).digest('hex');
    hash.update(digest + '  ' + path + '\n');
  }
  return hash.digest('hex');
}
