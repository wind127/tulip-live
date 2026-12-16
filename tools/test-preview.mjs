// Verify the same single-file artifact that a visitor downloads. Run after tools/preview.mjs.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import { browser, scratch } from './browser-kit.mjs';
import { audit } from './a11y.mjs';

const root = scratch('preview');
const sample = join(root, '独立 试玩.html');
copyFileSync(process.argv[2] || 'dist/Tulip-Live-preview.html', sample);
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const readme = read('README.md');
const deployment = read('DEPLOY.md');
const prompt = readme.match(/```text\n([^\n]+\n[^\n]+)\n```/)?.[1];
assert.ok(prompt && prompt.length <= 70 && deployment.includes('\n' + prompt + '\n'));
assert.ok(prompt.startsWith('github.com/wind127/tulip-live\n') && prompt.includes('DEPLOY.md'));
const release = JSON.parse(read('docs/portable.json'));
assert.ok(deployment.includes(release.sha256));
for (const file of ['README.md', 'DEPLOY.md', 'docs/GUIDE.md']) {
  for (const [, ref] of read(file).matchAll(/(?:\]\(|\b(?:src|srcset|href)=")([^)"]+)/g)) {
    if (ref.startsWith('#') || /^https?:/.test(ref)) continue;
    assert.ok(existsSync(join(dirname(file), ref.split('#')[0])), file + ' -> ' + ref);
  }
}
const cover = readFileSync('docs/home/cover.gif');
assert.equal(cover.subarray(0, 6).toString(), 'GIF89a');
assert.ok(cover.length < 2 * 1024 * 1024 && cover.includes('NETSCAPE2.0'));
assert.deepEqual([cover.readUInt16LE(6), cover.readUInt16LE(8)], [1200, 480]);
const still = PNG.sync.read(readFileSync('docs/home/cover.png'));
assert.deepEqual([still.width, still.height], [1200, 480]);

const web = await browser();
const results = {
  browser: web.version(),
  layouts: [],
  requests: [],
  errors: [],
  incomplete: [],
  success: false,
};
try {
  const page = await web.newPage({ locale: 'zh-CN', reducedMotion: 'reduce', acceptDownloads: true });
  page.setDefaultTimeout(12000);
  page.on('request', (req) => {
    if (req.url() !== pathToFileURL(sample).href && !req.url().startsWith('data:'))
      results.requests.push(req.url().slice(0, 130));
  });
  page.on('pageerror', (e) => results.errors.push(e.message.slice(0, 180)));
  page.on('console', (m) => {
    if (m.type() === 'error') results.errors.push(m.text().slice(0, 180));
  });
  // Keep the operator's real clipboard intact, including the blocked-clipboard path.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(text) {
          if (window.blockCopy) throw new Error('denied');
          window.copied = text;
        },
      },
    });
    document.execCommand = () => false;
    // Sample the real Web Audio graph without opening a microphone or sending
    // test playback to the system speakers.
    const connect = AudioNode.prototype.connect;
    window.audioPeaks = [];
    AudioNode.prototype.connect = function (target, ...args) {
      if (!(target instanceof AudioDestinationNode)) return connect.call(this, target, ...args);
      const meter = this.context.createAnalyser();
      const mute = this.context.createGain();
      mute.gain.value = 0;
      connect.call(this, meter);
      connect.call(meter, mute);
      connect.call(mute, target);
      const data = new Float32Array(meter.fftSize);
      window.listen = () => {
        meter.getFloatTimeDomainData(data);
        const peak = Math.max(...data);
        window.audioPeaks.push(peak);
        return peak;
      };
      return target;
    };
  });
  await page.goto(pathToFileURL(sample).href);
  await page.waitForSelector('#join:enabled');
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.textContent('#prompt'), prompt);
  assert.equal((await page.textContent('#motion')).trim(), '播放');
  assert.ok(
    await page.evaluate(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0)),
  );
  for (const [width, height] of [
    [320, 640],
    [360, 800],
    [390, 844],
    [430, 915],
    [640, 920],
    [681, 760],
    [768, 1024],
    [1024, 768],
    [1280, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const bad = Array.from(
        document.querySelectorAll('button:not(.dismiss),input,header a,h1,#prompt,footer a'),
      )
        .filter((node) => {
          const box = node.getBoundingClientRect();
          return (
            box.width &&
            (box.x < -1 ||
              box.right > innerWidth + 1 ||
              (node.tagName !== 'INPUT' && node.scrollWidth > node.clientWidth + 2 && node.clientWidth > 0))
          );
        })
        .map((n) => n.id || n.textContent.trim());
      return {
        width: innerWidth,
        height: innerHeight,
        excess: document.documentElement.scrollWidth - innerWidth,
        bad,
        controlsBottom: Math.round(document.querySelector('.actions').getBoundingClientRect().bottom),
      };
    });
    assert.deepEqual(layout.bad, [], JSON.stringify(layout));
    assert.equal(layout.excess, 0);
    assert.ok(layout.controlsBottom <= height, JSON.stringify(layout));
    if ([390, 1440].includes(width)) {
      await page.screenshot({ path: join(root, 'preview-' + width + '.png'), fullPage: true });
      const report = await audit(page);
      assert.deepEqual(report.violations, []);
      results.incomplete.push({ width, checks: report.review.map((e) => e.id) });
    }
    results.layouts.push(layout);
  }
  const scene = async () => page.textContent('#scene');
  const label = async () => page.getAttribute('#stage', 'aria-label');
  const frame = async () => (await page.locator('#stage').screenshot()).toString('base64');
  const initial = await frame();
  await page.fill('#name', '  ');
  await page.press('#name', 'Enter');
  assert.equal(await page.getAttribute('#name', 'aria-invalid'), 'true');
  await page.fill('#name', '<b>春风</b>');
  await page.press('#name', 'Enter');
  assert.equal(await page.locator('#notice b').count(), 0);
  assert.match(await page.textContent('#notice'), /<b>春风<\/b>/);
  await page.fill('#name', '芝士');
  await page.click('#join');
  assert.match(await label(), /芝士.*10 人/);
  assert.equal(await page.evaluate(() => typeof window.listen), 'undefined', '不应提前开启扬声器');
  await page.click('#song');
  assert.match(await page.textContent('#notice'), /芝士.*郁金香跑操/);
  await page.waitForFunction(() => window.listen() > 0.005);
  results.audioPeak = await page.evaluate(() => Math.max(...window.audioPeaks));
  await page.click('#dance');
  assert.equal(await scene(), '双熊客厅');
  assert.ok((await frame()) !== initial);
  await page.click('#lead');
  assert.equal(await scene(), '郁金香跑操');
  assert.match(await label(), /芝士.*33 人/);
  assert.equal((await page.textContent('#song')).trim(), '停歌');
  await page.waitForFunction(() => window.listen() > 0.005);
  await page.click('#song');
  assert.equal((await page.textContent('#song')).trim(), '点歌');
  await page.waitForFunction(() => window.listen() === 0);
  const first = await frame();
  await page.click('#lead');
  assert.ok((await frame()) !== first);
  await page.screenshot({ path: join(root, 'run.png') });
  await page.click('#larger');
  assert.equal(await page.locator('dialog[open] canvas').count(), 1);
  await page.keyboard.press('Escape');
  await page.waitForSelector('.glass canvas');
  await page.click('#finish');
  assert.equal(await scene(), '跑操合影');
  assert.match(await page.textContent('#notice'), /芝士.*保存合影/);
  await page.fill('#name', '青柠');
  await page.click('#finish');
  assert.match(await page.textContent('#notice'), /青柠.*保存合影/);
  const downloading = page.waitForEvent('download');
  await page.click('#notice a');
  const photo = await downloading;
  const saved = join(root, 'photo.png');
  await photo.saveAs(saved);
  const png = PNG.sync.read(readFileSync(saved));
  assert.deepEqual([png.width, png.height], [1080, 1920]);
  assert.equal(
    await page.locator('#stage').evaluate((c) => c.toDataURL().split(',')[1]),
    readFileSync(saved).toString('base64'),
  );
  await page.click('#motion');
  await page.waitForFunction(() => document.querySelector('#scene').textContent === '双熊客厅');
  assert.equal(await page.locator('#notice a').count(), 1);
  await page.click('#motion');
  await page.click('#inspect');
  assert.ok(await page.locator('dialog img').isVisible());
  await page.keyboard.press('Escape');
  await page.click('#copy-prompt');
  assert.equal(await page.evaluate(() => window.copied), prompt);
  await page.evaluate(() => {
    window.blockCopy = true;
  });
  await page.click('#copy-prompt');
  assert.match(await page.textContent('#copy-status'), /已选中/);
  assert.equal(await page.evaluate(() => getSelection().toString()), prompt);
  const links = await page.locator('a[href^="https://"]').evaluateAll((nodes) => nodes.map((n) => n.href));
  assert.ok(links.every((u) => u.startsWith('https://github.com/wind127/tulip-live')));
  assert.ok(links.some((u) => u.endsWith('/' + release.archive)));
  assert.ok(links.some((u) => u.endsWith('/Tulip-Live-demo.mp4')));
  assert.deepEqual(results.requests, []);
  assert.deepEqual(results.errors, []);
  results.success = true;
} finally {
  await web.close();
  writeFileSync(join(root, 'preview.json'), JSON.stringify(results, null, 2) + '\n');
  console.log('Preview', root, results);
}
