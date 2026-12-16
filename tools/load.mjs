import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { LiveRoom } from '../src/engine.mjs';
import { startServer } from '../server.mjs';
import { demoActor, GIFTS } from '../public/js/catalog.js';
import { scratch } from './browser-kit.mjs';
import { percentile, round } from './perf.mjs';

export async function loadTest() {
  const app = await startServer({ port: 0, samples: 0, dataDir: scratch('stress') });
  try {
    const concurrency = 12,
      total = 1200;
    const latencies = [];
    const failures = [];
    let seen = 0,
      dupes = 0,
      next = 0,
      joined = 0;
    async function submit(data) {
      const start = performance.now();
      const resp = await fetch(app.url + '/api/event', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(12000),
      });
      const receipt = await resp.json();
      latencies.push(performance.now() - start);
      if (receipt.ok) {
        seen++;
        if (receipt.duplicate) dupes++;
      } else failures.push(receipt.error);
    }
    const t0 = performance.now();
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (joined < 72) {
          const index = joined++;
          await submit({ id: 'join-' + index, type: 'join', actor: demoActor(index) });
        }
      }),
    );
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (next < total) {
          const index = next++;
          const data = { id: 'msg-' + index, actor: demoActor(index % 72) };
          if (index % 5 === 0) {
            data.type = 'gift';
            data.gift = GIFTS[Math.floor(index / 5) % GIFTS.length].id;
          } else {
            data.type = 'like';
            data.count = 1;
          }
          await submit(data);
          if (index % 10 === 0) await submit(data);
        }
      }),
    );
    const elapsed = performance.now() - t0,
      s = app.room.snapshot();
    const http = {
      concurrency,
      requests: latencies.length,
      acknowledged: seen,
      duplicates: dupes,
      failed: failures.length,
      elapsedMs: round(elapsed),
      throughput: round((latencies.length * 1000) / elapsed),
      p95: round(percentile(latencies, 0.95)),
      max: round(Math.max(...latencies)),
      likes: s.total,
      expectedLikes: total * 0.8,
      participants: s.people.length,
    };
    let clock = 0;
    const room = new LiveRoom({ clock: () => clock, settings: { duration: 15, target: 1 }, samples: 72 });
    const longStart = performance.now();
    let wrong = 0;
    for (let i = 0; i < 1000; i++) {
      room.dispatch({ type: 'like', actor: demoActor(i % 72), count: 1, id: 'like-' + i });
      for (let j = 0; j < 10; j++) {
        const key = i * 10 + j;
        room.dispatch({
          type: 'gift',
          actor: demoActor(key % 72),
          gift: GIFTS[key % GIFTS.length].id,
          id: 'gift-' + key,
        });
        clock += 1500;
      }
      room.advance();
      if (room.s.scene !== 'finish') wrong++;
      clock += 6000;
      room.advance();
      if (room.s.scene !== 'room' || room.s.completed !== i + 1) wrong++;
    }
    return {
      http,
      simulation: {
        elapsedMs: round(performance.now() - longStart),
        virtualHours: round(clock / 3600000),
        rounds: room.s.completed,
        wrong,
        participants: room.s.people.length,
        maxLog: room.s.log.length,
        receiptCount: room.receipts.size,
        bytes: Buffer.byteLength(JSON.stringify(room.s)),
      },
    };
  } finally {
    await app.close();
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const result = await loadTest();
  console.log(result);
  writeFileSync('artifacts/load.json', JSON.stringify(result, null, 2));
  const { http: h, simulation: s } = result;
  if (
    h.failed ||
    h.likes !== h.expectedLikes ||
    h.duplicates !== 120 ||
    h.participants !== 72 ||
    s.rounds !== 1000 ||
    s.wrong
  )
    process.exitCode = 1;
}
