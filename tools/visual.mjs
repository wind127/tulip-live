import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { session } from './browser-kit.mjs';
import { demoActor } from '../public/js/catalog.js';
import { LiveRoom } from '../src/engine.mjs';

const spec = JSON.parse(readFileSync('tools/reference.json', 'utf8'));
const width = 540,
  height = 960;
const ratios = (x, y) => [
  x / spec.screen.width,
  (y - spec.screen.top) / (spec.screen.bottom - spec.screen.top),
];
const two = (v) => +v.toFixed(2);
function color(png, x, y) {
  const [fx, fy] = ratios(x, y),
    rgb = [0, 0, 0];
  const cx = Math.round(fx * width),
    cy = Math.round(fy * height);
  for (let j = cy - 7; j <= cy + 7; j++)
    for (let i = cx - 7; i <= cx + 7; i++) {
      for (let k = 0; k < 3; k++) rgb[k] += png.data[4 * (j * width + i) + k] / 225;
    }
  return rgb.map(Math.round);
}
export function scenes() {
  let now = 0;
  const room = new LiveRoom({ clock: () => now });
  const frames = {};
  function record(label, elapsed) {
    now += elapsed;
    frames[label] = room.snapshot();
  }
  record('room', 1930);
  const gift = (gift, i = 0) => room.dispatch({ type: 'gift', gift, actor: demoActor(i) });
  const ctrl = (action) => room.dispatch({ type: 'control', action });
  gift('love');
  record('duet', 1900);
  record('dance-motion', 270);
  gift('hook', 2);
  record('hanger', 1650);
  ctrl('crowd');
  ctrl('start');
  record('run', 141000);
  record('run-motion', 650);
  gift('lead', 1);
  gift('outfit', 7);
  gift('magic', 0);
  record('outfits', 1200);
  gift('banana', 5);
  record('slip', 1800);
  gift('solo', 7);
  record('solo', 980);
  ctrl('finish');
  record('finish', 1200);
  record('back', 4800);
  const actor = demoActor(0);
  const say = (text) => room.dispatch({ type: 'comment', actor, text });
  const settings = (changes) => room.dispatch({ type: 'settings', changes });
  say('一起去看郁金香');
  record('chat-off', 440);
  settings({ chat: true });
  record('chat-on', 180);
  settings({ tags: false, chat: false, ticket: false });
  say('点歌 午后阳台');
  record('anonymous', 1500);
  ctrl('start');
  gift('hook', 3);
  gift('save', 1);
  record('track-hanger', 1100);
  gift('banana', 2);
  record('anonymous-slip', 1400);
  ctrl('finish');
  record('anonymous-finish', 600);
  return frames;
}
async function take(page, s) {
  return page.evaluate(async (state) => {
    const texts = [];
    const { loadArt } = await import('/js/gifts.js');
    const { createRenderer } = await import('/js/render.js');
    const canvas = document.createElement('canvas');
    if (!window.imageSet) window.imageSet = await loadArt();
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, limit) {
      const width = Math.min(Number(limit) || Infinity, this.measureText(text).width);
      const center = this.textAlign === 'center' ? x : x + width * (this.textAlign === 'right' ? -0.5 : 0.5);
      const p = this.getTransform().transformPoint({ x: center, y });
      texts.push({ text: String(text), x: p.x / 2, y: p.y / 2 });
      return draw.apply(this, arguments);
    };
    try {
      createRenderer(canvas, window.imageSet)(state, state.now);
      const small = document.createElement('canvas');
      small.width = 540;
      small.height = 960;
      small.getContext('2d').drawImage(canvas, 0, 0, 540, 960);
      return { texts, png: small.toDataURL('image/png').split(',')[1] };
    } finally {
      CanvasRenderingContext2D.prototype.fillText = draw;
    }
  }, s);
}
function ratio(a, b) {
  return (
    pixelmatch(a.data, b.data, null, width, height, { threshold: 0.16, includeAA: false }) / (width * height)
  );
}
export async function visual() {
  mkdirSync('artifacts/evidence', { recursive: true });
  const result = { anchors: [], colors: [], ownBaseline: [], motion: [], labels: [], overlays: [] };
  const captures = {};
  await session(async ({ web, url }) => {
    const page = await web.newPage({ viewport: { width, height } });
    await page.goto(url + '/stage');
    await page.waitForSelector('canvas[data-rev]');
    const states = scenes();
    for (const [name, s] of Object.entries(states)) {
      const { texts, png } = await take(page, s),
        buffer = Buffer.from(png, 'base64');
      const image = PNG.sync.read(buffer);
      captures[name] = image;
      writeFileSync('artifacts/evidence/' + name + '.png', buffer);
      if (name.startsWith('chat-')) {
        const has = texts.some((t) => t.text.includes('一起去看郁金香'));
        result.overlays.push({
          name,
          label: name === 'chat-on' ? '允许普通弹幕上屏' : '默认隐藏普通弹幕',
          ok: has === (name === 'chat-on'),
        });
      }
      if (name.startsWith('anonymous')) {
        const visible = s.people.some((p) => texts.some((t) => t.text.includes(p.name)));
        const place = { anonymous: '客厅点歌', 'anonymous-slip': '香蕉皮互动', 'anonymous-finish': '合影' };
        result.overlays.push({ name, label: place[name] + '隐藏昵称', ok: !visible && texts.length > 0 });
      }
      if (name === 'track-hanger') {
        result.overlays.push({
          name,
          label: '操场衣架解救后剩 9 秒',
          ok: texts.some((t) => t.text === '衣架挑战 · 9 秒'),
        });
      }
      const baseline = 'docs/evidence/' + name + '.png';
      if (['room', 'run', 'duet', 'finish'].includes(name)) {
        const change = existsSync(baseline) ? ratio(image, PNG.sync.read(readFileSync(baseline))) : null;
        result.ownBaseline.push({
          name,
          percent: change === null ? null : two(100 * change),
          ok: change !== null && change <= spec.maxOwnBaselineDifference,
        });
      }
      if (!spec.anchors[name]) continue;
      for (const [label, x, y] of spec.anchors[name]) {
        const sample = texts.find((t) => t.text === label);
        if (!sample) {
          result.anchors.push({ name, label, ok: false, error: 'missing' });
          continue;
        }
        const [fx, fy] = ratios(x, y);
        const dx = Math.abs(sample.x / width - fx),
          dy = Math.abs(sample.y / height - fy);
        result.anchors.push({
          name,
          label,
          xPct: two(100 * dx),
          yPct: two(100 * dy),
          ok: Math.max(dx, dy) <= spec.maxAxisError,
        });
      }
      for (const [label, x, y, ...target] of spec.swatches[name]) {
        const rgb = color(image, x, y),
          err = Math.max(...rgb.map((v, i) => Math.abs(v - target[i])));
        result.colors.push({ name, label, rgb, target, err, ok: err <= spec.maxChannelError });
      }
      const count = s.people.filter((p) =>
        texts.some((t) => t.text === p.name && t.x >= 0 && t.x <= width && t.y >= 0 && t.y <= height),
      ).length;
      result.labels.push({ name, count, expected: s.people.length, ok: count === s.people.length });
    }
    for (const [first, second] of [
      ['duet', 'dance-motion'],
      ['run', 'run-motion'],
    ]) {
      const value = ratio(captures[first], captures[second]);
      result.motion.push({ name: first, percent: two(100 * value), ok: value > 0.001 && value < 0.35 });
    }
  });
  writeFileSync('artifacts/visual.json', JSON.stringify(result, null, 2));
  return result;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const result = await visual();
  for (const [area, rows] of Object.entries(result))
    console.log(
      area,
      rows.length,
      '检查',
      rows.filter((r) => !r.ok),
    );
  if (
    Object.values(result)
      .flat()
      .some((t) => !t.ok)
  )
    process.exitCode = 1;
}
