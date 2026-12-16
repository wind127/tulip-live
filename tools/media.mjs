// Validate the published demonstration using an independent full decode.
// The binary and intermediate audio stay on the build machine.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { PNG } from 'pngjs';
import { demo, sha256 } from './package.mjs';

const executable = process.env.FFMPEG || 'ffmpeg';
const input = join('dist', demo);
function decode(args) {
  const result = spawnSync(
    executable,
    ['-nostdin', '-hide_banner', '-xerror', '-threads', '2', '-i', input, ...args],
    { windowsHide: true, timeout: 240000, maxBuffer: 8 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  const log = result.stderr.toString();
  assert.equal(result.status, 0, log);
  return { log, bytes: result.stdout };
}
const { log, bytes } = decode([
  '-nostats',
  '-map',
  '0:v:0',
  '-map',
  '0:a:0',
  '-af',
  'volumedetect',
  '-progress',
  'pipe:1',
  '-f',
  'null',
  '-',
]);
assert.match(log, /Video: h264[^\n]*1080x1920[^\n]*24 fps/);
assert.match(log, /Audio: aac[^\n]*48000 Hz/);
const field = Array.from(bytes.toString().matchAll(/^frame=\s*(\d+)/gm), (m) => Number(m[1]));
const videoFrames = field.at(-1);
assert.equal(videoFrames, 1200);
const [, mins, seconds] = log.match(/Duration: 00:(\d+):(\d+\.\d+)/) || [];
const duration = Number(mins) * 60 + Number(seconds);
assert.ok(Math.abs(duration - 50) < 0.15);
const peakDb = Number(log.match(/max_volume: ([-\d.]+) dB/)?.[1]);
const meanDb = Number(log.match(/mean_volume: ([-\d.]+) dB/)?.[1]);
assert.ok(peakDb > -40 && peakDb <= 0 && meanDb > -60);
const w = 108,
  h = 192,
  step = w * h * 3;
const raw = decode([
  '-an',
  '-vf',
  'fps=1,scale=' + w + ':' + h,
  '-pix_fmt',
  'rgb24',
  '-f',
  'rawvideo',
  'pipe:1',
]).bytes;
const count = raw.length / step;
assert.equal(count, 50);
const hashes = new Set();
const strip = new PNG({ width: w * 10, height: h * 5 });
for (let i = 0; i < count; i++) {
  const frame = raw.subarray(i * step, (i + 1) * step);
  hashes.add(sha256(frame));
  for (let y = 0; y < h; y++) {
    const at = ((Math.floor(i / 10) * h + y) * strip.width + (i % 10) * w) * 4;
    for (let x = 0; x < w; x++) {
      const pos = at + x * 4;
      for (let k = 0; k < 3; k++) strip.data[pos + k] = frame[(y * w + x) * 3 + k];
      strip.data[pos + 3] = 255;
    }
  }
}
assert.equal(hashes.size, count, '视频存在逐秒抽样重复画面');
const movie = readFileSync(input);
const result = {
  file: demo,
  sha256: sha256(movie),
  bytes: movie.length,
  duration,
  videoFrames,
  codec: 'H.264',
  width: 1080,
  height: 1920,
  fps: 24,
  audio: 'AAC',
  sampleRate: 48000,
  peakDb,
  meanDb,
  sampledFrames: count,
  differentFrames: hashes.size,
  success: true,
};
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/movie-contact.png', PNG.sync.write(strip));
writeFileSync('artifacts/movie.json', JSON.stringify(result, null, 2) + '\n');
console.log('Demo decoded', result);
