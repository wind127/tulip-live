import { ORIGINALS } from './catalog.js';

// Scale degrees at eighth-note resolution. Every four bars carries its own motif.
// [tonic, chords, melody, brightness, percussion]. Zero is a rest.
export const SHEETS = {
  tulips: [
    60,
    '14516345',
    '33505650 21302120 45506780 76503210 33506560 78807650 46405320 12302100',
    0.75,
    1,
  ],
  porch: [62, '16452541', '50302320 60105320 40503650 20503200 23040560 70503120 40205320 10203000', 0.25, 0],
  cloud: [
    65,
    '15644351',
    '30550870 60503520 10306550 43502300 50807560 30502130 23506420 30805000',
    0.57,
    0.5,
  ],
  soda: [
    60,
    '41652541',
    '60806530 50302350 10503650 75302500 68058760 35325650 40450620 32101000',
    0.85,
    0.85,
  ],
  swing: [
    63,
    '16254521',
    '35036050 10230510 35046080 70532000 46068060 30530750 23046040 30210500',
    0.56,
    0.85,
  ],
  cake: [
    62,
    '14516541',
    '12305320 40508650 72035020 30102000 35106580 70502350 60404320 10503000',
    0.71,
    0.5,
  ],
  rain: [60, '64253641', '60306530 40203120 20504650 50702000 30205320 60108530 40302130 50102000', 0.18, 0],
  party: [64, '15413625', '50807650 75702350 46408640 50302100 30506750 86106530 42504260 20705200', 0.94, 1],
  night: [59, '16435241', '30800705 60300201 40500605 30200100 20300507 40200302 10600502 30100000', 0.13, 0],
  sun: [
    62,
    '41635421',
    '40563010 35050320 60103560 50302500 78907530 45606430 20205320 10508000',
    0.69,
    0.52,
  ],
  river: [
    65,
    '16254151',
    '30500235 60100356 42030504 20507000 80406540 30503210 50703520 10301000',
    0.39,
    0.18,
  ],
  picnic: [
    60,
    '14513651',
    '15302350 46504680 72035750 83052100 35708530 60130560 23050720 13502100',
    0.78,
    0.78,
  ],
};
const scale = [0, 2, 4, 5, 7, 9, 11];
const degree = (n) => scale[(n - 1) % 7] + 12 * Math.floor((n - 1) / 7);
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const tau = 2 * Math.PI;

export function makeScore(id, rate = 24000) {
  const [key, chords, line, color, drums] = SHEETS[id];
  const track = ORIGINALS.find((t) => t.id === id);
  const seconds = track.duration / 1000,
    half = 30 / track.bpm,
    pattern = line.replaceAll(' ', '');
  const pcm = new Float32Array(Math.round(seconds * rate));
  const table = new Map();
  function add(at, voice, amp) {
    const start = Math.round(at * rate),
      len = Math.min(pcm.length - start, voice.length);
    for (let i = 0; i < len; i++) pcm[i + start] += voice[i] * amp;
  }
  function instrument(note, type) {
    const signature = type + ':' + note;
    if (table.has(signature)) return table.get(signature);
    const len = type === 'bell' ? 1.65 : type === 'pad' ? half * 8 + 0.2 : type === 'bass' ? half * 2 : 0.85;
    const data = new Float32Array(Math.floor(len * rate)),
      freq = hz(note);
    for (let i = 0; i < data.length; i++) {
      const t = i / rate,
        ph = t * tau * freq,
        cut = Math.min(1, (len - t) * 18);
      let sample;
      if (type === 'pad')
        sample = (Math.sin(ph) + 0.25 * Math.sin(ph * 1.002)) * Math.min(1, t * 5, (len - t) * 2.5);
      else if (type === 'bass')
        sample = (Math.sin(ph) + 0.18 * Math.sin(2 * ph)) * Math.exp(-t * 3) * Math.min(1, t * 65);
      else if (type === 'pluck')
        sample =
          (Math.sin(ph) + 0.36 * Math.sin(2 * ph) + 0.19 * Math.sin(3 * ph)) *
          Math.exp(-t * 6) *
          Math.min(1, t * 130);
      else
        sample =
          (Math.sin(ph) +
            (0.18 + 0.27 * color) * Math.sin(ph * 2.001) * Math.exp(-t * 3) +
            0.2 * color * Math.sin(ph * 4.009) * Math.exp(-t * 6)) *
          Math.exp(-t * (2.6 + 1.6 * color)) *
          Math.min(1, t * 130);
      data[i] = sample * cut;
    }
    table.set(signature, data);
    return data;
  }
  const kick = new Float32Array(Math.floor(rate * 0.24)),
    hat = new Float32Array(Math.floor(rate * 0.09));
  let state = 78317,
    prev = 0;
  for (let i = 0; i < kick.length; i++) {
    const t = i / rate;
    kick[i] =
      Math.sin(tau * (50 * t + 1.6 * (1 - Math.exp(-t * 39)))) * Math.exp(-t * 19) * Math.min(1, 420 * t);
    if (i < hat.length) {
      state = (state * 16807) % 2147483647;
      const noise = state / 2147483647 - 0.5;
      hat[i] = (noise - prev) * Math.exp(-t * 53);
      prev = noise;
    }
  }
  for (let bar = 0; bar < 32; bar++) {
    const root = bar === 31 ? 1 : Number(chords[bar % 8]);
    const start = bar * 8 * half;
    for (const n of [root, root + 2, root + 4]) add(start, instrument(key - 12 + degree(n), 'pad'), 0.039);
    for (let i = 0; i < 8; i++) {
      const at = start + i * half + (i % 2 && id === 'swing' ? 0.24 * half : 0);
      const pick = Number(pattern[(bar % 8) * 8 + i]);
      const note = bar === 31 ? [1, 0, 3, 5, 1, 0, 0, 0][i] : pick;
      if (note) {
        const accent = (i % 2 ? 0.88 : 1) * (bar > 15 && bar < 24 ? 0.87 : 1);
        add(at, instrument(key + degree(note), 'bell'), 0.235 * accent);
        if ((bar >= 8 && bar < 16) || bar >= 24) add(at, instrument(key + 12 + degree(note), 'bell'), 0.06);
      }
      if (i === 0 || i === 4)
        add(at, instrument(key - 24 + degree(i === 0 ? root : root + 4), 'bass'), i === 0 ? 0.193 : 0.12);
      if (i % 2 || (bar >= 16 && bar < 24)) {
        const n = [0, 2, 4, 2, 7, 4, 2, 4][i];
        add(at, instrument(key - 12 + degree(root + n), 'pluck'), i === 3 || i === 7 ? 0.06 : 0.088);
      }
      if (drums && bar !== 31) {
        if (i % 4 === 0) add(at, kick, drums * 0.155);
        if (i % 2 || i % 4 === 2) add(at, hat, drums * (i % 2 ? 0.027 : 0.05));
      }
    }
  }
  const delay = Math.floor(half * 1.5 * rate);
  for (let i = 0; i < pcm.length; i++) {
    const fade = Math.min(1, i / (rate * 0.028), (pcm.length - 1 - i) / (rate * 1.05));
    pcm[i] = Math.tanh((pcm[i] + (i >= delay ? pcm[i - delay] * 0.115 : 0)) * 1.19) * fade;
  }
  return pcm;
}
