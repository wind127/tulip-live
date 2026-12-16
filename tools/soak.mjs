// A wall-clock rehearsal. Unlike load.mjs this never injects or advances the room clock.
import { writeFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { demoActor, GIFTS, ORIGINALS } from '../public/js/catalog.js';
import { session, event } from './browser-kit.mjs';
import { percentile, round } from './perf.mjs';
import assert from 'node:assert/strict';
import { fingerprint } from './manifest.mjs';

const seconds = Number(process.argv.find((t) => t.startsWith('--seconds='))?.split('=')[1] ?? 120);
assert.ok(Number.isSafeInteger(seconds) && seconds >= 60 && seconds <= 43200, '--seconds 取 60 至 43200');
const file = 'artifacts/soak-' + seconds + 's.json';
const result = {
  seconds,
  fingerprint: fingerprint(),
  platform: process.platform + ' ' + process.arch,
  node: process.version,
  errors: [],
  samples: [],
  success: false,
};
const save = () => writeFileSync(file, JSON.stringify(result, null, 2) + '\n');

await session(
  async ({ url, web, room }) => {
    const ctx = await web.newContext({ viewport: { width: 1366, height: 800 }, locale: 'zh-CN' });
    result.browser = web.version();
    const addError = (message) => {
      if (result.errors.length < 20) result.errors.push(message.slice(0, 180));
    };
    ctx.on('page', (p) => {
      p.on('pageerror', (e) => addError(e.message));
      p.on('crash', () => addError('页面异常退出'));
    });
    ctx.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(url + '/')) addError('应用请求外站');
    });
    await event(url, {
      type: 'settings',
      changes: { target: 300, duration: 37, laps: 2, ticket: false, chat: true },
    });
    await event(url, { type: 'control', action: 'crowd', count: 72 });
    const desk = await ctx.newPage();
    await desk.goto(url);
    await desk.waitForSelector('#status.up');
    const preview = desk.frameLocator('iframe').locator('canvas[data-rev]');
    await preview.waitFor();
    const stage = await ctx.newPage();
    await stage.setViewportSize({ width: 540, height: 960 });
    await stage.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      let last = 0;
      window.obs = { frames: 0, slow: 0, maxGap: 0 };
      CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
        if (
          this.canvas.isConnected &&
          img instanceof HTMLCanvasElement &&
          args[2] === 540 &&
          args[3] === 960
        ) {
          const t = performance.now();
          if (last) {
            window.obs.maxGap = Math.max(window.obs.maxGap, t - last);
            if (t - last >= 100) window.obs.slow++;
          }
          last = t;
          window.obs.frames++;
        }
        return draw.call(this, img, ...args);
      };
    });
    await stage.goto(url + '/stage');
    await stage.waitForSelector('canvas[data-count="72"]');
    const probes = await Promise.all(
      [desk, stage].map(async (p) => {
        const c = await ctx.newCDPSession(p);
        await c.send('Performance.enable');
        return c;
      }),
    );
    const memory = async () => {
      const heaps = [];
      for (const p of probes) {
        const m = await p.send('Performance.getMetrics');
        const metric = (name) => m.metrics.find((o) => o.name === name)?.value || 0;
        heaps.push(round(metric('JSHeapUsedSize') / 1048576));
      }
      return {
        nodeMiB: round(process.memoryUsage().heapUsed / 1048576),
        deskMiB: heaps[0],
        stageMiB: heaps[1],
      };
    };
    const ticks = [],
      lags = [];
    let seq = 0,
      received = 0,
      duplicates = 0,
      expectedLikes = 0,
      giftCount = 0,
      sentSongs = 0;
    async function post(data) {
      const t = performance.now();
      const receipt = await event(url, data);
      received++;
      ticks.push(performance.now() - t);
      return receipt;
    }
    const sample = async () => {
      const rev = room.s.rev;
      const t = performance.now();
      await stage.waitForFunction((v) => +document.querySelector('canvas').dataset.rev >= v, rev, {
        timeout: 10000,
      });
      await desk.waitForFunction(
        (v) => +document.querySelector('iframe').contentDocument.querySelector('canvas').dataset.rev >= v,
        rev,
        { timeout: 10000 },
      );
      lags.push(performance.now() - t);
      const { frames, slow, maxGap } = await stage.evaluate(() => window.obs);
      const s = room.s;
      const at = round((performance.now() - start) / 1000);
      const row = {
        at,
        scene: s.scene,
        rev: s.rev,
        rounds: s.completed,
        frames,
        slow,
        maxGapMs: round(maxGap),
        participants: s.people.length,
        log: s.log.length,
        effects: s.effects.length,
        receipts: room.receipts.size,
        ...(await memory()),
      };
      const last = result.samples.at(-1);
      if (last) {
        row.meanFps = round((frames - last.frames) / (at - last.at));
        assert.ok(frames > last.frames, '画面没有更新');
        assert.ok(row.rev > last.rev, '状态未推进');
      }
      result.samples.push(row);
      save();
      assert.equal(s.people.length, 72);
      assert.equal(new Set(s.people.map((p) => p.id)).size, 72);
      assert.equal(s.total, expectedLikes);
      assert.ok(s.log.length <= 50 && s.effects.length <= 24 && room.receipts.size <= 8192);
      if (!last || Math.floor(at / 60) > Math.floor(last.at / 60)) {
        console.log(
          Math.floor(at) + 's',
          s.completed + ' rounds',
          frames + ' frames',
          row.meanFps,
          'FPS',
          result.errors.length + ' errors',
        );
      }
    };
    result.start = new Date().toISOString();
    const start = performance.now();
    await sample();
    try {
      while (performance.now() - start < seconds * 1000) {
        const actor = demoActor(seq % 72);
        const data = { actor, id: 'soak-' + seq };
        if (room.s.scene === 'room' || seq % 7 === 0) {
          data.type = 'like';
          data.count = 100;
          expectedLikes += 100;
        } else if (seq % 6 === 0) {
          data.type = 'comment';
          data.text = seq % 12 === 0 ? '加油' : '大家一起跑一圈';
        } else {
          data.type = 'gift';
          data.gift = GIFTS[giftCount++ % GIFTS.length].id;
        }
        const first = await post(data);
        if (seq % 17 === 0) {
          const copy = await post(data);
          assert.equal(copy.key, first.key);
          assert.equal(copy.duplicate, true);
          duplicates++;
        }
        if (!room.s.music.current) {
          const song = ORIGINALS[sentSongs++ % ORIGINALS.length];
          await post({ type: 'comment', id: 'soak-song-' + seq, actor, text: '点歌 ' + song.title });
        }
        seq++;
        if (performance.now() - start - result.samples.at(-1).at * 1000 >= 9990) await sample();
        await wait(Math.min(1000, Math.max(5, start + seq * 1000 - performance.now())));
      }
      if (
        performance.now() - start - result.samples.at(-1).at * 1000 > 900 &&
        room.s.rev > result.samples.at(-1).rev
      )
        await sample();
      const last = result.samples.at(-1);
      result.elapsedSeconds = round((performance.now() - start) / 1000);
      result.summary = {
        received,
        duplicates,
        likes: room.s.total,
        actors: room.s.people.length,
        rounds: room.s.completed,
        shots: result.samples.length,
        sentSongs,
        giftCount,
        frames: last.frames - result.samples[0].frames,
        over100Ms: last.slow,
        meanFps: round((last.frames - result.samples[0].frames) / (last.at - result.samples[0].at)),
        httpP95: round(percentile(ticks, 0.95)),
        bothPaintedCheckP95: round(percentile(lags, 0.95)),
        maxGapMs: last.maxGapMs,
      };
      assert.ok(result.elapsedSeconds >= seconds - 0.05);
      assert.ok(result.summary.rounds >= Math.floor(seconds / 50), '真实时间内完成的轮次不足');
      assert.ok(result.summary.meanFps >= 20, '实时间采集平均帧率低于 20');
      assert.equal(expectedLikes, room.s.total);
      assert.deepEqual(result.errors, []);
      result.success = true;
      console.log('Soak passed', result.summary);
    } catch (e) {
      addError(e.message);
      throw e;
    } finally {
      result.end = new Date().toISOString();
      save();
      await ctx.close();
    }
  },
  { samples: 0 },
);
