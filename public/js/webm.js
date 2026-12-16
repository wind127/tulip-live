// Chromium MediaRecorder writes an unbounded WebM Segment with no Duration.
// Patch ONLY that layout. Do not rewrite indexed files or move existing seek offsets.
function size(data, at) {
  let mask = 128,
    n = 1;
  while (mask && !(data[at] & mask)) {
    mask >>= 1;
    n++;
  }
  if (!mask || at + n > data.length) return null;
  let value = data[at] & (mask - 1),
    unknown = value === mask - 1;
  for (let i = 1; i < n; i++) {
    value = value * 256 + data[at + i];
    if (data[at + i] !== 255) unknown = false;
  }
  return { n, value, unknown, end: at + n };
}
function match(bytes, i, signature) {
  return signature.every((byte, j) => bytes[i + j] === byte);
}
const EBML = [0x1a, 0x45, 0xdf, 0xa3],
  SEGMENT = [0x18, 0x53, 0x80, 0x67],
  INFO = [0x15, 0x49, 0xa9, 0x66];

export async function withDuration(blob, ms) {
  if (!(ms > 0 && Number.isFinite(ms))) return blob;
  const h = new Uint8Array(await blob.slice(0, 4096).arrayBuffer());
  if (!match(h, 0, EBML)) return blob;
  const header = size(h, 4);
  if (!header || header.unknown) return blob;
  const start = header.end + header.value;
  if (!match(h, start, SEGMENT)) return blob;
  const segment = size(h, start + 4);
  if (!segment?.unknown || !match(h, segment.end, INFO)) return blob;
  const at = segment.end + 4;
  const info = size(h, at);
  if (!info || info.n !== 1 || info.value + 11 >= 127 || info.end + info.value > h.length) return blob;
  const tail = info.end + info.value;
  let nanos = 1000000;
  for (let p = info.end; p < tail; ) {
    if (match(h, p, [0x44, 0x89])) return blob;
    const scale = match(h, p, [0x2a, 0xd7, 0xb1]);
    if (!scale && !match(h, p, [0x4d, 0x80]) && !match(h, p, [0x57, 0x41])) return blob;
    const item = size(h, p + (scale ? 3 : 2));
    if (!item || item.unknown || item.end + item.value > tail) return blob;
    if (scale) {
      nanos = 0;
      for (let i = 0; i < item.value; i++) nanos = nanos * 256 + h[item.end + i];
      if (nanos === 0) return blob;
    }
    p = item.end + item.value;
  }
  const addition = new Uint8Array(11);
  addition.set([0x44, 0x89, 0x88]);
  new DataView(addition.buffer).setFloat64(3, (ms * 1e6) / nanos, false);
  const prefix = h.subarray(0, tail);
  prefix[at] = 0x80 + info.value + addition.length;
  return new Blob([prefix, addition, blob.slice(tail)], { type: blob.type });
}
