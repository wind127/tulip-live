import { session, event } from './browser-kit.mjs';
import { writeFileSync } from 'node:fs';
import { fingerprint } from './manifest.mjs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

export async function domCheck() {
  const result = { fingerprint: fingerprint(), node: process.version, messagesPerView: 80, success: false };
  await session(async ({ web, url, room }) => {
    result.browser = web.version();
    room.dispatch({ type: 'control', action: 'pause' });
    room.dispatch({ type: 'settings', changes: { target: 1000000 } });
    room.dispatch({ type: 'control', action: 'crowd', count: 72 });
    for (let i = 0; i < 50; i++)
      room.dispatch({ type: 'comment', text: '暖场 ' + i, actor: { id: 'sample-0', name: '麦芽糖' } });
    const page = await web.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url);
    await page.waitForSelector('#status.up');
    await page.waitForSelector('#feed .log:nth-child(50)', { state: 'attached' });
    const run = async (view, score) =>
      page.evaluate(
        async ({ view, score, n }) => {
          const panel = document.querySelector('#feed');
          let added = 0,
            removed = 0;
          const observe = new MutationObserver((records) => {
            for (const r of records) {
              added += r.addedNodes.length;
              removed += r.removedNodes.length;
            }
          });
          observe.observe(panel, { childList: true });
          const focused = panel.querySelector('.person:nth-child(3)');
          if (focused) focused.focus();
          const start = performance.now();
          for (let i = 1; i <= n; i++) {
            const req = { type: 'like', actor: { id: 'sample-0', name: '麦芽糖' }, count: i };
            const response = await fetch('/api/event', {
              method: 'POST',
              body: JSON.stringify(req),
              headers: { 'Content-Type': 'application/json' },
            });
            if (!(await response.json()).ok) throw Error('互动失败');
            score += i;
            const t = performance.now();
            for (;;) {
              const first = panel.firstElementChild;
              if (view === 'log' && first.querySelector('.log-text')?.textContent === '点赞 +' + i) break;
              if (view === 'people' && first.querySelector('.caption')?.textContent.startsWith(score + ' 赞'))
                break;
              if (performance.now() - t > 5000) throw Error('没有更新 ' + view + ' ' + i);
              await new Promise((done) => requestAnimationFrame(done));
            }
          }
          await new Promise((done) => requestAnimationFrame(done));
          observe.disconnect();
          return {
            rows: panel.children.length,
            added,
            removed,
            focused: focused ? document.activeElement === focused : null,
            elapsedMs: Math.round(performance.now() - start),
          };
        },
        { view, score, n: result.messagesPerView },
      );
    result.log = await run('log', 0);
    await page.click('[data-feed="people"]');
    await page.waitForSelector('#feed .person:nth-child(72)', { state: 'attached' });
    result.people = await run('people', room.s.people[0].score);
    const key = room.s.people[40].id;
    const original = room.s.people[40].name;
    await event(url, { type: 'gift', gift: 'lead', actor: { id: key, name: original } });
    await page.waitForFunction(
      (name) => document.querySelector('.person .name').textContent === name,
      original,
    );
    await event(url, { type: 'control', action: 'focus', target: 'sample-0' });
    await page.click('.person');
    await page.waitForFunction(async (id) => (await (await fetch('/api/state')).json()).focus === id, key);
    assert.equal(room.s.focus, key);
    result.reordered = true;
    await page.click('[data-feed="log"]');
    await event(url, { type: 'control', action: 'clear' });
    await page.waitForFunction(() => document.querySelectorAll('#feed .log').length === 1);
    result.reset = true;
  });
  result.completed = new Date().toISOString();
  result.success =
    result.log.rows === 50 &&
    result.log.added <= 80 &&
    result.people.rows === 72 &&
    result.people.added <= 1 &&
    result.people.focused &&
    result.reordered &&
    result.reset;
  writeFileSync('artifacts/dom.json', JSON.stringify(result, null, 2) + '\n');
  return result;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const result = await domCheck();
  console.log(result);
  if (!result.success) process.exitCode = 1;
}
