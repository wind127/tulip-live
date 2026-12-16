import { session, event } from './browser-kit.mjs';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const round = (v) => +v.toFixed(2);
export function percentile(values, p) {
  if (!values.length) throw new Error('No timing samples');
  return values.slice().sort((a, b) => a - b)[Math.max(0, Math.ceil(p * values.length) - 1)];
}
function framesFor(times) {
  const gaps = times.slice(1).map((x, i) => x - times[i]);
  return {
    frames: times.length,
    ms: round(times.at(-1) - times[0]),
    meanFps: round((1000 * gaps.length) / (times.at(-1) - times[0])),
    medianFps: round(1000 / percentile(gaps, 0.5)),
    gapP95: round(percentile(gaps, 0.95)),
    worst: round(Math.max(...gaps)),
    over100: gaps.filter((x) => x > 100).length,
  };
}
export async function evaluatePerf() {
  return await session(async ({ url, web }) => {
    const page = await web.newPage({ viewport: { width: 540, height: 960 } });
    const failures = [];
    page.on('pageerror', (e) => failures.push(e.message));
    // A real frame always begins by drawing the room or field layer to the visible canvas.
    await page.addInitScript(() => {
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      window.sampleFrames = [];
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
        if (
          source instanceof HTMLCanvasElement &&
          this.canvas.isConnected &&
          args[2] === 540 &&
          args[3] === 960
        )
          window.sampleFrames.push(performance.now());
        return draw.call(this, source, ...args);
      };
    });
    await page.goto(url + '/stage');
    await page.waitForSelector('canvas[data-rev]', { timeout: 20000 });
    const sample = async (seconds = 3) => {
      await page.waitForTimeout(750);
      await page.evaluate(() => (window.sampleFrames = []));
      await page.waitForTimeout(seconds * 1000);
      return framesFor(await page.evaluate(() => window.sampleFrames.slice()));
    };
    const room = await sample();
    await event(url, { type: 'control', action: 'crowd' });
    await event(url, { type: 'control', action: 'start' });
    await page.waitForSelector('canvas[data-scene="run"][data-count="33"]');
    const run = await sample(5);
    const delay = await page.evaluate(async () => {
      const canvas = document.querySelector('canvas'),
        all = [];
      for (let i = 0; i < 40; i++) {
        const start = performance.now();
        const r = await fetch('/api/event', {
          method: 'POST',
          headers: { 'Content-type': 'application/json' },
          body: JSON.stringify({ type: 'like', actor: { id: 'sample-0', name: '麦芽糖' }, count: i + 1 }),
        });
        const { rev } = await r.json();
        await new Promise((resolve, reject) => {
          function painted() {
            if (Number(canvas.dataset.rev) >= rev) requestAnimationFrame(resolve);
            else if (performance.now() - start > 4000) reject(new Error('画面未响应事件'));
            else requestAnimationFrame(painted);
          }
          painted();
        });
        all.push(performance.now() - start);
      }
      return all;
    });
    const desk = await web.newPage({ viewport: { width: 1366, height: 768 } });
    await desk.goto(url);
    await desk.frameLocator('iframe').locator('canvas[data-rev]').waitFor();
    const withDesk = await sample();
    await event(url, { type: 'control', action: 'crowd', count: 72 });
    const full = await sample();
    return {
      browser: web.version(),
      errors: failures,
      room,
      run,
      withDesk,
      full,
      latency: {
        samples: delay.length,
        median: round(percentile(delay, 0.5)),
        p95: round(percentile(delay, 0.95)),
        worst: round(Math.max(...delay)),
      },
    };
  });
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const report = await evaluatePerf();
  writeFileSync('artifacts/perf.json', JSON.stringify(report, null, 2));
  console.log(report);
}
