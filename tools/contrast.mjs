// Review remaining color-contrast candidates in a real Chromium rendering.
// Move clipped content into view, hide only the glyphs, then sample the background.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import { session } from './browser-kit.mjs';
import { audit } from './a11y.mjs';
import { fingerprint } from './manifest.mjs';
const lum = (rgb) =>
  rgb.slice(0, 3).reduce((sum, v, k) => {
    const x = v / 255;
    return sum + [0.2126, 0.7152, 0.0722][k] * (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  }, 0);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const data = { fingerprint: fingerprint(), items: [], success: false };
await session(async ({ web, url, room }) => {
  room.dispatch({ type: 'control', action: 'pause' });
  const page = await web.newPage({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  });
  await page.goto(url);
  await page.waitForSelector('#status.up');
  await page.frameLocator('iframe').locator('canvas[data-rev]').waitFor();
  data.browser = web.version();
  const report = await audit(page);
  const review = report.review.filter((r) => r.id === 'color-contrast').flatMap((r) => r.targets);
  const other = report.review.filter((r) => r.id !== 'color-contrast');
  assert.deepEqual(other, []);
  assert.deepEqual(report.violations, []);
  for (const selectors of review) {
    assert.equal(selectors.length, 1);
    const selector = selectors[0];
    const el = page.locator(selector).first();
    await el.evaluate((n) => n.scrollIntoView({ block: 'center', inline: 'nearest' }));
    const style = await el.evaluate((n) => {
      const computed = getComputedStyle(n);
      // Measure the text run itself, not adjacent live dots or icon pixels.
      const box = n.getBoundingClientRect();
      const rects = [...n.childNodes]
        .filter((t) => t.nodeType === Node.TEXT_NODE && t.textContent.trim())
        .flatMap((t) => {
          const range = document.createRange();
          range.selectNodeContents(t);
          return [...range.getClientRects()].map((r) => [
            r.left - box.left,
            r.top - box.top,
            r.right - box.left,
            r.bottom - box.top,
          ]);
        });
      const current = { color: computed.color, original: n.getAttribute('style'), rects };
      n.style.setProperty('color', 'transparent', 'important');
      return current;
    });
    let pixels;
    try {
      pixels = PNG.sync.read(await el.screenshot({ animations: 'disabled' }));
    } finally {
      await el.evaluate(
        (n, str) => (str === null ? n.removeAttribute('style') : n.setAttribute('style', str)),
        style.original,
      );
    }
    const fg = style.color.match(/[\d.]+/g).map(Number);
    const alpha = fg[3] ?? 1;
    let minimum = Infinity;
    const edge = 1;
    for (let y = edge; y < pixels.height - edge; y++)
      for (let x = edge; x < pixels.width - edge; x++) {
        if (!style.rects.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) continue;
        const i = (y * pixels.width + x) * 4;
        const bg = [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
        const paint = bg.map((v, j) => fg[j] * alpha + v * (1 - alpha));
        minimum = Math.min(minimum, contrast(lum(paint), lum(bg)));
      }
    data.items.push({
      selector,
      color: style.color,
      minRatio: +minimum.toFixed(2),
      ok: Number.isFinite(minimum) && minimum >= 4.5,
    });
  }
  data.success = data.items.every((e) => e.ok);
});
data.at = new Date().toISOString();
writeFileSync('artifacts/contrast.json', JSON.stringify(data, null, 2) + '\n');
console.log(
  'Supplementary text contrast check',
  data.items.length,
  'nodes, failed',
  data.items.filter((e) => !e.ok).slice(0, 5),
);
if (!data.success) process.exitCode = 1;
