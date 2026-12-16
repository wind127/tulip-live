// Separate the real service heap from the Playwright client and browser instrumentation.
// Forced collections are confined to an isolated diagnostic Node.js child.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { startServer } from '../server.mjs';
import { demoActor, GIFTS } from '../public/js/catalog.js';
import { fingerprint } from './manifest.mjs';

const round = (v) => Number(v.toFixed(3));
const size = (bytes) => round(bytes / 1048576);
if (process.argv.includes('--child')) {
  mkdirSync('artifacts', { recursive: true });
  const dataDir = mkdtempSync(resolve('artifacts', 'retention-'));
  const app = await startServer({ dataDir, port: 0, samples: 72 });
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await app.close();
    if (process.connected) process.disconnect();
  };
  process.on('disconnect', close);
  process.on('message', async (req) => {
    if (req === 'end') {
      await close();
      return;
    }
    assert.equal(req, 'measure');
    // No client requests are in flight during collection. Take two measurements
    // on separate event loop turns to let pending response wrappers retire.
    await nextTurn();
    global.gc();
    await nextTurn();
    global.gc();
    const m = process.memoryUsage(),
      s = app.room.s;
    process.send({
      heapMiB: size(m.heapUsed),
      rssMiB: size(m.rss),
      externalMiB: size(m.external),
      receipts: app.room.receipts.size,
      actors: s.people.length,
      log: s.log.length,
      effects: s.effects.length,
      likes: s.total,
    });
  });
  process.send({ url: app.url });
} else {
  const child = fork(fileURLToPath(import.meta.url), ['--child'], {
    execArgv: ['--expose-gc'],
    windowsHide: true,
  });
  const closed = once(child, 'close');
  const signal = new AbortController();
  const data = {
    node: process.version,
    platform: process.platform + ' ' + process.arch,
    fingerprint: fingerprint(),
    start: new Date().toISOString(),
    concurrency: 8,
    streams: 2,
    batch: 4096,
    total: 24576,
    afterCapBudgetMiB: 8,
    samples: [],
    success: false,
  };
  const read = async () => {
    const [msg] = await Promise.race([
      once(child, 'message'),
      closed.then(() => {
        throw Error('独立服务提前退出');
      }),
    ]);
    return msg;
  };
  const streams = [];
  try {
    const { url } = await read();
    for (let i = 0; i < data.streams; i++) {
      const response = await fetch(url + '/api/stream', { signal: signal.signal });
      assert.equal(response.status, 200);
      streams.push(
        (async () => {
          let bytes = 0;
          try {
            for await (const b of response.body) bytes += b.byteLength;
          } catch (e) {
            if (!signal.signal.aborted) throw e;
          }
          return bytes;
        })(),
      );
    }
    let completed = 0,
      expected = 0;
    const post = async (index) => {
      const actor = demoActor(index % 72);
      const req = { id: 'retain-' + index, actor };
      if (index % 3 === 0) {
        req.type = 'gift';
        req.gift = GIFTS[(index / 3) % GIFTS.length].id;
      } else {
        req.type = 'like';
        req.count = 1;
        expected++;
      }
      const reply = await fetch(url + '/api/event', {
        method: 'POST',
        body: JSON.stringify(req),
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      assert.equal(reply.status, 200);
      const result = await reply.json();
      assert.ok(result.ok && !result.duplicate);
    };
    for (let n = 0; n <= data.total; n += data.batch) {
      await Promise.all(
        Array.from({ length: data.concurrency }, async () => {
          while (completed < n) await post(completed++);
        }),
      );
      const measurement = read();
      child.send('measure');
      const s = await measurement;
      assert.equal(s.likes, expected);
      assert.equal(s.receipts, Math.min(completed, 8192));
      assert.ok(s.actors === 72 && s.log <= 50 && s.effects <= 24);
      data.samples.push({ requests: completed, ...s });
      console.log(completed, 'events', s.heapMiB, 'MiB heap', s.receipts, 'receipt IDs');
    }
    const retained = data.samples.filter((s) => s.receipts === 8192).map((s) => s.heapMiB);
    data.afterCapSpreadMiB = round(Math.max(...retained) - Math.min(...retained));
    assert.ok(data.afterCapSpreadMiB <= data.afterCapBudgetMiB, '缓存达到上限后，服务堆波动超过诊断门槛');
    data.success = true;
  } finally {
    signal.abort();
    if (child.connected) child.send('end');
    const timer = setTimeout(() => child.kill(), 10000);
    try {
      const status = await closed;
      assert.equal(status[0], 0);
      data.streamBytes = await Promise.all(streams);
      assert.ok(data.streamBytes.length === 2 && data.streamBytes.every((n) => n > 1000));
    } finally {
      clearTimeout(timer);
    }
    data.finish = new Date().toISOString();
    writeFileSync('artifacts/retention.json', JSON.stringify(data, null, 2) + '\n');
  }
}
