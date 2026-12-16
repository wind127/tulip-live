// A real PCM WAV for upload/seek/decode checks. No external audio or microphones.
export function wav(seconds = 4, hz = 370) {
  const rate = 16000,
    length = rate * seconds;
  const b = Buffer.alloc(44 + length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + 2 * length, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(2 * rate, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++)
    b.writeInt16LE(
      Math.round(1800 * Math.sin((i / rate) * hz * Math.PI * 2) * Math.sin((i / length) * Math.PI)),
      44 + 2 * i,
    );
  return b;
}
