// Render the README animation from the actual stage, with a race-day title card.
// Optional authoring step. Supply FFMPEG for GIF export, or use --still for a single PNG.
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { session } from './browser-kit.mjs';
import { LiveRoom } from '../src/engine.mjs';

const still = process.argv.includes('--still');
const frames = 40;
const dir = 'artifacts/home';
mkdirSync(dir, { recursive: true });
mkdirSync('docs/home', { recursive: true });
const room = new LiveRoom({ clock: () => 0 });
room.dispatch({ type: 'gift', gift: 'love', actor: room.s.people[0] });
await session(async ({ web, url }) => {
  const page = await web.newPage();
  await page.goto(url + '/stage');
  await page.evaluate(
    async ({ state, frames }) => {
      const { loadArt } = await import('/js/gifts.js');
      const { createRenderer } = await import('/js/render.js');
      const { bear } = await import('/js/bear.js');
      const { path, line, rect, star, heart } = await import('/js/paint.js');
      const art = await loadArt();
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = 480;
      const c = canvas.getContext('2d');
      c.lineJoin = c.lineCap = 'round';
      c.imageSmoothingQuality = 'high';
      const stage = document.createElement('canvas');
      const render = createRenderer(stage, art);
      const cream = '#fff8de',
        sunny = '#ffdd69',
        pine = '#104c40',
        ink = '#102f29';
      const label = (copy, x, y, size, fill, weight = 900, stroke = 0) => {
        c.font = weight + ' ' + size + 'px "Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif';
        c.textBaseline = 'middle';
        c.fillStyle = fill;
        if (stroke) {
          c.strokeStyle = fill;
          c.lineWidth = stroke;
          c.strokeText(copy, x, y);
        }
        c.fillText(copy, x, y);
      };
      window.cover = (i) => {
        // Four dance beats in one loop. Keep the same on-screen name in all frames.
        const t = i / frames;
        const cycle = (t + 0.075) * 2 * Math.PI;
        const now = (3460 * Math.PI) / 2 + (cycle - Math.PI * 1.15) * 128 * 4;
        render({ ...state, log: [{ ...state.log[0], at: now - 600 }] }, now);
        c.fillStyle = pine;
        c.fillRect(0, 0, 1200, 480);
        c.drawImage(stage, 0, 840, 1080, 836, 580, 0, 620, 480);
        const arc = 'M633 0Q540 261 645 482';
        path(c, arc + 'H0V0Z', pine);
        path(c, arc, null, cream, 12);
        c.drawImage(art.logo, 54, 29, 62, 53);
        label('团团放送局', 127, 57, 29, cream);
        label('Tulip Live', 290, 57, 26, '#bdebd5', 750);
        label('发一句', 51, 161, 79, cream, 950, 1.8);
        c.save();
        c.translate(403, 156);
        c.rotate(-0.054);
        rect(c, -100, -49, 200, 100, 28, ink);
        rect(c, -100, -55, 200, 100, 28, sunny);
        path(c, 'M-49 38L-54 59Q-54 62 -49 60L-12 40', sunny);
        label('加入', -76, -4, 75, ink, 950, 1.4);
        c.restore();
        label('小熊就上场！', 50, 272, 84, cream, 950, 2);
        for (const [x, y, k] of [
          [537, 105, 15],
          [515, 83, 7],
          [38, 208, 6],
        ])
          star(c, x, y, k, sunny, 0.18);
        heart(c, 547, 302, 16, '#ff8596', 0.25);
        c.save();
        c.beginPath();
        c.clip(new Path2D(arc + 'H0V0Z'));
        const baseline = 'M-5 432Q310 443 660 366';
        path(c, baseline + 'V485H-5Z', '#ed947a');
        for (const dy of [0, 37, 74]) {
          c.save();
          c.translate(0, dy);
          path(c, baseline, null, cream, dy ? 2.4 : 4);
          c.restore();
        }
        for (let j = 0; j < 6; j++) {
          const x = 51 + j * 92 + Math.sin(cycle + j) * 3;
          const y = 447 - 0.000176 * x * x;
          line(c, x - 44, y - 30, x - 34, y - 31, '#fff3bed4', 3);
          line(c, x - 51, y - 23, x - 38, y - 24, '#fff3bed4', 2);
          bear(c, x, y, 69, {
            seed: j,
            clock: now,
            phase: cycle * 6 + j * 1.8,
            outfit: 1,
            mode: 'run',
            look: 0.8,
            lead: j === 5,
            skin: j % 2 ? 'cocoa' : 'milk',
          });
        }
        c.restore();
        return canvas.toDataURL().split(',')[1];
      };
    },
    { state: room.snapshot(), frames },
  );
  for (let i = 0; i < (still ? 1 : frames); i++) {
    const png = await page.evaluate((frame) => window.cover(frame), i);
    const data = Buffer.from(png, 'base64');
    writeFileSync(dir + '/cover-' + i + '.png', data);
    if (!still && i === 0) writeFileSync('docs/home/cover.png', data);
  }
});
if (!still) {
  const out = 'docs/home/cover.gif';
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    '12.5',
    '-i',
    dir + '/cover-%d.png',
    '-filter_complex',
    '[0:v]split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-frames:v',
    String(frames),
    '-loop',
    '0',
    out,
  ];
  const run = spawnSync(process.env.FFMPEG || 'ffmpeg', args, { windowsHide: true, stdio: 'inherit' });
  if (run.status !== 0) throw run.error || Error('无法导出动图');
  console.log(out, statSync(out).size, 'bytes');
}
