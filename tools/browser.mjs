import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { session, event } from './browser-kit.mjs';
import { wav } from '../tests/fixtures.mjs';
import { GIFTS } from '../public/js/catalog.js';
import { audit } from './a11y.mjs';
import { setTimeout as wait } from 'node:timers/promises';

export async function waitUntil(predicate, message, timeout = 6500) {
  const until = performance.now() + timeout;
  while (performance.now() <= until) {
    if (await predicate()) return;
    await wait(45);
  }
  throw new Error(message);
}
async function stageReady(page) {
  await page.locator('canvas[data-rev]').waitFor({ timeout: 18000 });
}
export async function browserTest() {
  const steps = [],
    errors = [],
    requests = new Set(),
    dimensions = [],
    a11y = [];
  const results = { steps, errors, requests: [], dimensions, a11y };
  mkdirSync('artifacts/evidence', { recursive: true });
  const save = () => {
    results.requests = Array.from(requests);
    writeFileSync('artifacts/browser.json', JSON.stringify(results, null, 2));
  };
  const run = async (name, fn) => {
    const t = performance.now();
    try {
      await fn();
      steps.push({ name, ok: true, ms: Math.round(performance.now() - t) });
      console.log('✓ ' + name);
    } catch (e) {
      steps.push({ name, ok: false, error: e.message.slice(0, 350) });
      throw e;
    } finally {
      save();
    }
  };
  try {
    await session(async ({ web, url, room, restart }) => {
      results.version = web.version();
      let testingOutage = false;
      const ctx = await web.newContext({
        viewport: { width: 1440, height: 900 },
        locale: 'zh-CN',
        reducedMotion: 'reduce',
        acceptDownloads: true,
      });
      ctx.setDefaultTimeout(9000);
      ctx.setDefaultNavigationTimeout(18000);
      // Edge opens its internal edge://downloads-hub on export. Only transport URLs leave the browser.
      ctx.on('request', (r) => {
        if (/^(?:https?|wss?|ftp):/.test(r.url()) && !r.url().startsWith(url + '/')) requests.add(r.url());
      });
      ctx.on('page', (p) => {
        p.on('pageerror', (e) => errors.push(e.message));
        p.on('console', (m) => {
          if (m.type() !== 'error') return;
          if (
            testingOutage &&
            m.location().url === url + '/api/stream' &&
            /ERR_CONNECTION|ERR_INCOMPLETE|ERR_NETWORK/.test(m.text())
          )
            return;
          errors.push(m.text().slice(0, 190));
        });
      });
      await ctx.addInitScript(() => {
        const start = AudioBufferSourceNode.prototype.start;
        window.played = [];
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.played.push({ size: this.buffer?.length, rate: this.buffer?.sampleRate });
          return start.apply(this, args);
        };
      });
      const desk = await ctx.newPage();
      let stage, audience;
      const action = (path, more = {}) => event(url, { type: 'control', action: path, ...more });
      const snap = (p, name) =>
        p.screenshot({ path: 'artifacts/evidence/' + name + '.png', fullPage: true, animations: 'disabled' });
      const synced = async () => {
        const rev = room.s.rev;
        await stage.waitForFunction((r) => Number(document.querySelector('canvas').dataset.rev) >= r, rev);
      };
      try {
        await run('控制台、独立竖屏和模拟观众端从真实入口打开', async () => {
          await desk.goto(url);
          await desk.locator('#status.up').waitFor();
          await desk.frameLocator('iframe').locator('canvas[data-rev]').waitFor();
          assert.equal(await desk.locator('.gift').count(), 12);
          assert.equal(await desk.locator('#sound').getAttribute('aria-pressed'), 'false');
          await snap(desk, 'control');
          [stage] = await Promise.all([ctx.waitForEvent('page'), desk.locator('.stage-link').click()]);
          await stage.setViewportSize({ width: 540, height: 960 });
          await stageReady(stage);
          assert.deepEqual(
            await stage.locator('canvas').evaluate((c) => [c.width, c.height, c.clientWidth, c.clientHeight]),
            [1080, 1920, 540, 960],
          );
          assert.equal(await stage.locator('button,input,a').count(), 0);
          [audience] = await Promise.all([
            ctx.waitForEvent('page'),
            desk.locator('a[href="/audience"]').click(),
          ]);
          await audience.setViewportSize({ width: 1050, height: 820 });
          await audience.locator('#status.up').waitFor();
          await audience.frameLocator('iframe').locator('canvas[data-rev]').waitFor();
        });
        await run('加入、改名、同名新观众与跨窗口同步', async () => {
          await audience.fill('#name', '小绒球');
          await audience.selectOption('#skin', 'milk');
          await audience.click('#join button');
          await synced();
          await stage.waitForSelector('canvas[data-count="10"]');
          await audience.click('#rename');
          await audience.fill('#name', '小棉花');
          await audience.click('#join button');
          await waitUntil(() => room.s.people.at(-1).name === '小棉花', '改名未生效');
          await snap(audience, 'audience');
          await desk.click('#identity');
          await desk.fill('#new-name', '小棉花');
          await desk.click('#new-guest button');
          await stage.waitForSelector('canvas[data-count="11"]');
          assert.equal(room.s.people.filter((p) => p.name === '小棉花').length, 2);
          await desk.click('[data-feed="people"]');
          await desk.locator('.person').first().click();
          await waitUntil(() => room.s.focus === 'sample-0', '观众聚焦失败');
          await desk.click('[data-feed="log"]');
        });
        await run('模拟礼物逐个触发、日志布局与弹幕安全显示', async () => {
          for (const gift of GIFTS) {
            const rev = room.s.rev;
            await desk.click('[data-gift="' + gift.id + '"]');
            await waitUntil(
              () => room.s.rev > rev && room.s.log[0].gift === gift.id,
              '礼物 ' + gift.id + ' 未生效',
            );
            await synced();
          }
          await desk.locator('#feed .log-gift').first().waitFor();
          assert.ok(
            await desk
              .locator('#feed .log-gift')
              .first()
              .evaluate((el) => el.clientHeight <= 56),
          );
          const comment = '<img src=x onerror=alert(1)>';
          await desk.fill('#comment', comment);
          await desk.press('#comment', 'Enter');
          await desk.getByText(comment, { exact: true }).waitFor();
          assert.equal(await desk.locator('.log-text img').count(), 0);
        });
        await run('人气票点播、合成出声、暂停恢复、待播移除与切歌', async () => {
          await desk.click('#sound');
          await desk.waitForSelector('#sound[aria-pressed="true"]');
          await desk.click('[data-gift="ticket"]');
          await desk.waitForFunction(() => document.querySelector('#comment').value === '点歌 ');
          await desk.locator('.song button').first().click();
          await waitUntil(() => room.s.music.current?.id === 'tulips', '点歌失败');
          await desk.waitForFunction(() => window.played.some((e) => e.size > 1000000 && e.rate === 24000));
          await desk.click('#play');
          await waitUntil(() => room.s.music.paused, '歌曲没有暂停');
          await desk.waitForSelector('#play[aria-label="播放歌曲"]');
          await desk.click('#play');
          await waitUntil(() => !room.s.music.paused, '歌曲没有恢复');
          await desk.locator('.song button').nth(1).click();
          await desk.locator('.song button').nth(2).click();
          await waitUntil(() => room.s.music.queue.length === 2, '没有入队');
          await desk.click('[data-list="queue"]');
          await desk.getByRole('button', { name: '下一首播放 一口云朵' }).click();
          await waitUntil(() => room.s.music.queue[0].id === 'cloud', '未按要求调整播放顺序');
          await desk.getByRole('button', { name: '移除 午后阳台' }).click();
          await waitUntil(() => room.s.music.queue.length === 1, '未移除');
          await desk.click('#skip');
          await waitUntil(() => room.s.music.current?.id === 'cloud', '切歌失败');
          await desk.click('#skip');
          await waitUntil(() => !room.s.music.current, '歌单未结束');
          await desk.click('[data-list="library"]');
        });
        await run('录制带音轨的直播画面并解码检查 1080 × 1920 视频', async () => {
          await desk.click('#play');
          await waitUntil(() => !!room.s.music.current, '录制前未播放');
          const armedAt = performance.now();
          await desk.click('#record');
          await desk.waitForSelector('#record[aria-pressed="true"]:enabled', { timeout: 18000 });
          const startupMs = Math.round(performance.now() - armedAt);
          await desk.click('[data-gift="love"]');
          await wait(2550);
          const [clip] = await Promise.all([
            desk.waitForEvent('download', { timeout: 18000 }),
            desk.click('#record'),
          ]);
          const path = resolve('artifacts/capture.webm');
          await clip.saveAs(path);
          await desk.evaluate(() => {
            const forCheck = document.createElement('input');
            forCheck.type = 'file';
            forCheck.id = 'verify-recording';
            forCheck.hidden = true;
            document.body.append(forCheck);
          });
          await desk.setInputFiles('#verify-recording', path);
          results.recording = await desk.evaluate(async () => {
            const input = document.getElementById('verify-recording'),
              file = input.files[0];
            const video = document.createElement('video'),
              src = URL.createObjectURL(file);
            await new Promise((done, fail) => {
              const t = setTimeout(() => fail(Error('录像解码超时')), 8000);
              video.onloadeddata = () => {
                clearTimeout(t);
                done();
              };
              video.onerror = () => {
                clearTimeout(t);
                fail(Error('无法解码录像'));
              };
              video.muted = true;
              video.src = src;
              video.load();
            });
            const audio = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(
              await file.arrayBuffer(),
            );
            const peak = audio.getChannelData(0).reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);
            const data = {
              width: video.videoWidth,
              height: video.videoHeight,
              seconds: +video.duration.toFixed(2),
              bytes: file.size,
              peak: +peak.toFixed(4),
              audioFrames: audio.length,
            };
            URL.revokeObjectURL(src);
            input.remove();
            return data;
          });
          results.recording.startupMs = startupMs;
          assert.equal(results.recording.width, 1080);
          assert.equal(results.recording.height, 1920);
          assert.ok(Number.isFinite(results.recording.seconds) && results.recording.seconds >= 2.45);
          assert.ok(results.recording.peak > 0.001 && results.recording.audioFrames > 48000);
          await desk.click('#skip');
          await waitUntil(() => !room.s.music.current, '录制后未停止');
        });
        await run('本地 WAV 文件真实导入、搜索、解码与播放定位', async () => {
          await desk.setInputFiles('#file', { name: '湖边小调.wav', mimeType: 'audio/wav', buffer: wav(18) });
          await desk.waitForSelector('#song-count:text-is("13")');
          await desk.click('#searchBtn');
          await desk.fill('#search', '湖边');
          assert.equal(await desk.locator('.song').count(), 1);
          await desk.locator('.song button').first().click();
          await waitUntil(() => room.s.music.current?.id.startsWith('local-'), '没有播放导入歌曲');
          await desk.waitForFunction(() =>
            performance.getEntriesByType('resource').some((r) => r.name.includes('/music/local-')),
          );
          assert.ok(!((await desk.locator('#notice').textContent()) || '').includes('失败'));
          await desk.click('#searchBtn');
          await desk.click('#skip');
          await desk.click('#sound');
        });
        await run('设置落盘、33 人集合、目标触发跑操、暂停和手动回场', async () => {
          await desk.click('#settings');
          await desk.fill('[name=target]', '500');
          await desk.fill('[name=duration]', '45');
          await desk.fill('[name=laps]', '2');
          await desk.click('#pref-form button[type=submit]');
          await waitUntil(() => room.s.settings.duration === 45, '设置失败');
          await desk.click('#crowd');
          await stage.waitForSelector('canvas[data-count="33"]');
          await desk.click('[data-like="500"]');
          await stage.waitForSelector('canvas[data-scene="run"]');
          assert.equal(room.s.race.laps, 2);
          await desk.click('#pause');
          await waitUntil(() => room.s.paused, '未暂停');
          const time = room.s.now;
          await wait(300);
          assert.equal(room.s.now, time);
          await desk.click('#pause');
          await waitUntil(() => !room.s.paused, '未恢复');
          await desk.click('#switch');
          await stage.waitForSelector('canvas[data-scene="finish"]');
          await desk.click('#switch');
          await stage.waitForSelector('canvas[data-scene="room"]');
        });
        await run('画面截图与本场记录可导出，分辨率正确', async () => {
          await desk.evaluate(() => {
            const original = HTMLCanvasElement.prototype.toBlob;
            HTMLCanvasElement.prototype.toBlob = function (callback) {
              HTMLCanvasElement.prototype.toBlob = original;
              callback(null);
            };
          });
          await desk.click('#save');
          await desk.getByText('截图失败，请重试或使用纯净画面截图').waitFor();
          const [image] = await Promise.all([desk.waitForEvent('download'), desk.click('#save')]);
          const { readFileSync } = await import('node:fs');
          const png = readFileSync(await image.path());
          assert.equal(png.readUInt32BE(16), 1080);
          assert.equal(png.readUInt32BE(20), 1920);
          const [data] = await Promise.all([desk.waitForEvent('download'), desk.click('#export')]);
          assert.equal(JSON.parse(readFileSync(await data.path(), 'utf8')).people.length, 33);
        });
        await run('清场确认与观众窗口重新加入', async () => {
          await desk.click('#settings');
          await desk.click('#clear-all');
          await desk.click('#confirm [value=cancel]');
          assert.equal(room.s.people.length, 33);
          await desk.click('#clear-all');
          await desk.click('#confirm [value=ok]');
          await stage.waitForSelector('canvas[data-count="0"]');
          await audience.click('#join button');
          await stage.waitForSelector('canvas[data-count="1"]');
          await desk.click('#tour');
          await stage.waitForSelector('canvas[data-count="33"]');
          await desk.waitForFunction(() => document.querySelector('#tour').textContent.includes('结束'));
          await desk.click('#tour');
          await waitUntil(() => !room.s.tour, '演示没有停止');
        });
        await run('七个采集页同时连接，写指令后都能更新', async () => {
          await action('pause');
          const extra = await Promise.all(
            Array.from({ length: 6 }, async () => {
              const p = await ctx.newPage();
              await p.setViewportSize({ width: 270, height: 480 });
              await p.goto(url + '/stage');
              await stageReady(p);
              return p;
            }),
          );
          const { rev } = await action('crowd', { count: 42 });
          await Promise.all(
            [...extra, stage].map((p) =>
              p.waitForFunction((rev) => Number(document.querySelector('canvas').dataset.rev) >= rev, rev),
            ),
          );
          await Promise.all(extra.map((p) => p.close()));
          await action('resume');
        });
        await run('关掉采集窗口再打开会恢复真实状态', async () => {
          await stage.reload();
          await stageReady(stage);
          await synced();
          assert.equal(await stage.locator('canvas').getAttribute('data-count'), '42');
        });
        await run('桌面、平板和手机宽度无横向溢出，关键面板内容未被裁剪', async () => {
          for (const [width, height] of [
            [1440, 900],
            [1280, 720],
            [1130, 768],
            [1024, 790],
            [800, 850],
            [390, 844],
            [320, 690],
          ]) {
            await desk.setViewportSize({ width, height });
            await wait(100);
            const stats = await desk.evaluate(() => ({
              excess: document.documentElement.scrollWidth - innerWidth,
              clipping: Array.from(
                document.querySelectorAll('.monitor,.panel,.tray,.topbar,.scene-actions,.gift'),
              )
                .filter((el) => el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2)
                .map((el) => el.className),
              totalHeight: document.documentElement.scrollHeight,
            }));
            dimensions.push({ width, height, ...stats });
            if (width === 390) await snap(desk, 'mobile');
          }
          assert.ok(
            dimensions.every((d) => d.excess <= 0 && !d.clipping.length),
            JSON.stringify(dimensions.filter((d) => d.excess || d.clipping.length)),
          );
          await desk.setViewportSize({ width: 1440, height: 900 });
        });
        await run('歌单能用键盘聚焦，设置与选人弹窗关闭时恢复原焦点', async () => {
          const list = desk.getByRole('region', { name: '歌曲', exact: true });
          await list.focus();
          assert.equal(await desk.evaluate(() => document.activeElement.id), 'songs');
          for (const [button, dialog, key] of [
            ['settings', 'preferences', 'Enter'],
            ['identity', 'picker', 'Space'],
            ['dyhub-open', 'dyhub-dialog', 'Enter'],
          ]) {
            await desk.focus('#' + button);
            await desk.keyboard.press(key);
            await desk.waitForSelector('#' + dialog + '[open]');
            assert.equal(await desk.evaluate(() => document.activeElement.closest('dialog')?.id), dialog);
            await desk.keyboard.press('Escape');
            assert.equal(await desk.evaluate(() => document.activeElement.id), button);
          }
        });
        await run('控制台、观众和采集页自动无障碍规则检查', async () => {
          for (const [name, p] of [
            ['desk', desk],
            ['stage', stage],
            ['audience', audience],
          ]) {
            a11y.push({ name, ...(await audit(p)) });
          }
          assert.ok(
            a11y.every((r) => r.violations.length === 0),
            JSON.stringify(a11y.flatMap((a) => a.violations)).slice(0, 800),
          );
        });
        await run('服务真实关停后原窗口自动重连，偏好与导入曲目恢复', async () => {
          testingOutage = true;
          const newServer = await restart(async () => {
            await stage.waitForSelector('canvas[data-connected="false"]');
            await desk.waitForSelector('#status:not(.up)');
            // Stay offline through the built-in SSE reconnect interval.
            await wait(1900);
          });
          const t = performance.now();
          await Promise.all([
            stage.waitForSelector('canvas[data-connected="true"][data-count="9"]', { timeout: 13500 }),
            desk.waitForSelector('#status.up', { timeout: 13500 }),
            audience.waitForSelector('#status.up', { timeout: 13500 }),
          ]);
          testingOutage = false;
          results.reconnectMs = Math.round(performance.now() - t);
          assert.equal(newServer.room.s.library[0].title, '湖边小调');
          assert.equal(newServer.room.s.settings.target, 500);
          await desk.click('[data-like="500"]');
          await stage.waitForSelector('canvas[data-scene="run"]');
          await audience.waitForFunction(() =>
            document.querySelector('#info').textContent.includes('郁金香跑操'),
          );
          assert.equal(newServer.room.s.total, 500);
        });
        await run('浏览器没有访问外网，没有未处理异常', async () => {
          assert.deepEqual([...requests], []);
          assert.deepEqual(errors, []);
        });
      } catch (e) {
        await snap(desk, 'failed').catch(() => {});
        throw e;
      } finally {
        await ctx.close();
      }
    });
  } finally {
    save();
  }
  return results;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await browserTest();
