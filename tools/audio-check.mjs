// Optional real-codec matrix. No copyrighted samples or user's music are read.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { session, scratch } from './browser-kit.mjs';
import { AUDIO_TYPE } from '../src/library.mjs';
import { fingerprint } from './manifest.mjs';

const generator = process.env.FFMPEG || 'ffmpeg';
const dir = scratch('generated-audio');
const specs = [
  ['wav', 'pcm_s16le', 330],
  ['mp3', 'libmp3lame', 392],
  ['m4a', 'aac', 440],
  ['ogg', 'libvorbis', 494],
  ['flac', 'flac', 523],
];
const samples = specs.map(([ext, codec, hz]) => {
  const source = join(dir, 'clip.' + ext);
  const result = spawnSync(
    generator,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-threads',
      '1',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=' + hz + ':sample_rate=44100:duration=12',
      '-ac',
      '1',
      '-c:a',
      codec,
      source,
    ],
    { windowsHide: true, encoding: 'utf8', timeout: 30000 },
  );
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return {
    name: '测试 ' + ext.toUpperCase() + '.' + ext,
    mimeType: AUDIO_TYPE[ext],
    buffer: readFileSync(source),
  };
});
const result = {
  node: process.version,
  platform: process.platform + ' ' + process.arch,
  fingerprint: fingerprint(),
  items: [],
  success: false,
};
try {
  await session(
    async ({ web, room, url }) => {
      result.browser = web.version();
      const desk = await web.newPage({ viewport: { width: 1280, height: 780 }, locale: 'zh-CN' });
      const errors = [];
      desk.on('pageerror', (e) => errors.push(e.message));
      await desk.addInitScript(() => {
        const original = AudioContext.prototype.createMediaElementSource;
        AudioContext.prototype.createMediaElementSource = function (media) {
          const source = original.call(this, media);
          const tap = this.createAnalyser();
          tap.fftSize = 4096;
          source.connect(tap);
          const data = new Float32Array(tap.fftSize);
          // This is the same media element source that is routed into the desk mixer.
          window.readImportedPeak = () => {
            tap.getFloatTimeDomainData(data);
            const peak = data.reduce((v, sample) => Math.max(v, Math.abs(sample)), 0);
            return {
              track: media.currentSrc.split('/').at(-1),
              ready: media.readyState,
              position: media.currentTime,
              playing: !media.paused,
              peak,
            };
          };
          return source;
        };
      });
      await desk.goto(url);
      await desk.waitForSelector('#status.up');
      await desk.click('#sound');
      await desk.waitForSelector('#sound[aria-pressed="true"]');
      for (const [i, sample] of samples.entries()) {
        const [ext, codec, toneHz] = specs[i];
        await desk.setInputFiles('#file', sample);
        await desk.waitForFunction(
          () =>
            !document.querySelector('#upload').disabled &&
            document.querySelector('#notice').textContent.includes('导入'),
          null,
          { timeout: 15000 },
        );
        const song = room.s.library.find(
          (t) => t.title === sample.name.slice(0, sample.name.lastIndexOf('.')),
        );
        assert.ok(song, ext + ' 导入失败 ' + (await desk.locator('#notice').textContent()));
        await desk.getByRole('button', { name: '点播 ' + song.title, exact: true }).click();
        const signal = await desk.waitForFunction(
          (id) => {
            const a = window.readImportedPeak?.();
            return a && a.track === id && a.ready >= 2 && a.playing && a.position > 0.23 && a.peak > 0.01
              ? a
              : null;
          },
          song.id,
          { timeout: 15000 },
        );
        const measured = await signal.jsonValue();
        const item = {
          ext,
          codec,
          toneHz,
          bytes: sample.buffer.length,
          durationMs: song.duration,
          peak: Number(measured.peak.toFixed(4)),
          playing: true,
        };
        result.items.push(item);
        assert.ok(Math.abs(item.durationMs - 12000) < 300);
        console.log(ext, 'decoded', item.durationMs + ' ms, peak', item.peak);
        await desk.click('#skip');
        await desk.waitForSelector('#skip:disabled');
      }
      assert.deepEqual(errors, []);
      assert.equal(result.items.length, Object.keys(AUDIO_TYPE).length);
      result.success = true;
    },
    { samples: 0 },
  );
} finally {
  result.completed = new Date().toISOString();
  writeFileSync('artifacts/audio.json', JSON.stringify(result, null, 2) + '\n');
}
