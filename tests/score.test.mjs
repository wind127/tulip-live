import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeScore, SHEETS } from '../public/js/score.js';
import { ORIGINALS } from '../public/js/catalog.js';
import { writeFileSync, mkdirSync } from 'node:fs';

test('12 首内置曲目各有完整波形，时长、首尾淡化、有效音量与峰值合格', () => {
  const fingerprints = new Set(),
    results = [];
  for (const track of ORIGINALS) {
    const notes = SHEETS[track.id][2].replaceAll(' ', '');
    assert.equal(notes.length, 64);
    assert.match(notes, /^[0-9]+$/);
    const data = makeScore(track.id);
    assert.equal(data.length, Math.round((track.duration / 1000) * 24000));
    const fp = createHash('sha256').update(new Uint8Array(data.buffer)).digest('hex');
    fingerprints.add(fp);
    let power = 0,
      peak = 0;
    for (const v of data) {
      power += v * v;
      peak = Math.max(Math.abs(v), peak);
    }
    const rms = Math.sqrt(power / data.length);
    assert.ok(peak <= 0.99 && peak > 0.1, track.title + ' peak ' + peak);
    assert.ok(rms > 0.02 && rms < 0.25, track.title + ' rms ' + rms);
    assert.ok(Math.abs(data[0]) + Math.abs(data.at(-1)) < 0.001);
    results.push({
      title: track.title,
      durationMs: track.duration,
      rms: +rms.toFixed(4),
      peak: +peak.toFixed(4),
    });
  }
  assert.equal(fingerprints.size, 12);
  mkdirSync('artifacts', { recursive: true });
  writeFileSync('artifacts/music.json', JSON.stringify(results, null, 2));
});
