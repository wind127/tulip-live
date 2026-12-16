import { session } from './browser-kit.mjs';
import { demoActor } from '../public/js/catalog.js';

await session(async ({ url, web, room }) => {
  const p = await web.newPage({ viewport: { width: 540, height: 960 } });
  p.on('pageerror', console.error);
  p.on('console', (msg) => {
    if (msg.type() === 'error') console.log(msg.text());
  });
  p.setDefaultTimeout(5000);
  await p.goto(url + '/stage');
  await p.waitForSelector('canvas[data-rev]');
  const snap = async (label, now = room.s.now) => {
    await p.evaluate(
      async ({ s, now }) => {
        const { loadArt } = await import('/js/gifts.js');
        const { createRenderer } = await import('/js/render.js');
        if (!window.paint) {
          const canvas = document.createElement('canvas');
          canvas.style.position = 'fixed';
          document.body.appendChild(canvas);
          window.paint = createRenderer(canvas, await loadArt());
        }
        window.paint(s, now);
      },
      { s: room.s, now },
    );
    await p.screenshot({ path: 'artifacts/' + label + '.png' });
  };
  await snap('room', 1930);
  const actor = demoActor(0);
  const gift = (gift) => room.dispatch({ type: 'gift', actor, gift });
  gift('love');
  await snap('dance', room.s.now + 2100);
  room.dispatch({ type: 'control', action: 'crowd' });
  room.dispatch({ type: 'control', action: 'start' });
  const start = room.s.race.start;
  await snap('run', start + 141000);
  await snap('corner', start + 20000);
  gift('outfit');
  gift('lead');
  gift('magic');
  await snap('team', room.s.now + 1200);
  room.dispatch({ type: 'control', action: 'finish' });
  await snap('finish', room.s.now + 1500);
});
