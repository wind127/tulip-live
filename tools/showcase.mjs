// Optional offline export of the 45 s guided demo. Requires a local ffmpeg with libx264.
import { mkdirSync, writeFileSync, statSync } from 'node:fs';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { session } from './browser-kit.mjs';
import { LiveRoom } from '../src/engine.mjs';
import { makeScore } from '../public/js/score.js';

const fps = 24,
  seconds = 50,
  delay = 2,
  rate = 24000;
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
const out = resolve('dist/Tulip-Live-demo.mp4');
const audio = resolve('artifacts/demo-audio.f32');
mkdirSync('dist', { recursive: true });
mkdirSync('artifacts', { recursive: true });
const song = makeScore('tulips', rate),
  mix = new Float32Array(rate * seconds);
function play(at, notes) {
  notes.forEach((f, n) => {
    for (let i = 0; i < rate * 0.4; i++) {
      const t = i / rate;
      const sample = 0.11 * Math.sin(2 * Math.PI * t * f) * Math.exp(-t * 11) * Math.min(t * 80, 1);
      mix[Math.round((at + n * 0.08) * rate) + i] += sample;
    }
  });
}
play(0.3, [523, 659, 784, 1046]);
play(2, [659, 784, 988]);
play(4.15, [523, 659, 784]);
play(6, [784, 988]);
play(10.5, [440, 554, 880]);
play(13, [784, 988]);
play(16, [880, 1175]);
play(19, [659, 493, 370]);
play(24, [659, 784, 988]);
play(28, [784, 988]);
play(36, [523, 659, 880]);
play(40.5, [523, 659, 784, 1046]);
for (let j = Math.round((delay + 5.2) * rate); j < mix.length; j++) {
  const i = j - Math.round((delay + 5.2) * rate);
  mix[j] += song[i] * Math.min(1, (mix.length - j) / (rate * 1.35));
}
writeFileSync(audio, Buffer.from(mix.buffer));
await session(async ({ web, url, room }) => {
  room.dispatch({ type: 'control', action: 'pause' });
  const page = await web.newPage({ viewport: { width: 540, height: 960 } });
  await page.goto(url + '/stage');
  await page.waitForSelector('canvas[data-rev]');
  await page.evaluate(async () => {
    const { createRenderer } = await import('/js/render.js');
    const { loadArt } = await import('/js/gifts.js');
    const canvas = document.createElement('canvas');
    const ctx = createRenderer(canvas, await loadArt());
    let state;
    window.frame = ({ now, next }) => {
      if (next) state = next;
      ctx(state, now);
      return canvas.toDataURL('image/jpeg', 0.946).split(',')[1];
    };
  });
  const encoder = spawn(
    ffmpeg,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-threads',
      '2',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      'pipe:0',
      '-f',
      'f32le',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-i',
      audio,
      '-vcodec',
      'libx264',
      '-threads',
      '2',
      '-crf',
      '19',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      '-shortest',
      out,
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] },
  );
  const finished = once(encoder, 'close');
  encoder.stderr.on('data', (d) => process.stderr.write(d));
  let now = 0,
    last = -1;
  const simulated = new LiveRoom({ clock: () => now });
  try {
    for (let i = 0; i < fps * seconds; i++) {
      now = (i * 1000) / fps;
      if (i === delay * fps) simulated.dispatch({ type: 'control', action: 'tour' });
      const s = simulated.advance();
      const next = last === s.rev ? null : s;
      const src = await page.evaluate((options) => window.frame(options), { now, next });
      if (!encoder.stdin.write(Buffer.from(src, 'base64'))) await once(encoder.stdin, 'drain');
      last = s.rev;
      if (i % (fps * 5) === 0) console.log(i / fps + ' s', s.scene, s.people.length);
    }
  } finally {
    encoder.stdin.end();
  }
  const [code] = await finished;
  if (code !== 0) throw Error('ffmpeg exited ' + code);
  console.log('MP4', seconds, 'seconds', fps, 'fps', statSync(out).size, 'bytes');
});
