import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withDuration } from '../public/js/webm.js';

test('仅补写浏览器无时长 WebM 的时长，保留媒体数据且二次写入无副作用', async () => {
  const prefix = '1a45dfa3801853806701ffffffffffffff1549a966872ad7b1830f4240';
  const src = new Blob([Buffer.from(prefix + '1654ae6bffe701', 'hex')], { type: 'video/webm' });
  const fixed = await withDuration(src, 2350);
  assert.equal(fixed.size, src.size + 11);
  const data = Buffer.from(await fixed.arrayBuffer());
  assert.equal(data.readDoubleBE(prefix.length / 2 + 3), 2350);
  assert.equal(data.subarray(-7).toString('hex'), '1654ae6bffe701');
  assert.equal(await withDuration(fixed, 4800), fixed);
});
test('未识别容器格式和有 SeekHead 索引的录像原样返回', async () => {
  for (const str of ['', 'ff', '1a45dfa3801853806701ffffffffffffff114d9b7480']) {
    const clip = new Blob([Buffer.from(str, 'hex')]);
    assert.equal(await withDuration(clip, 1000), clip);
  }
});
