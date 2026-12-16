import { GIFT, mmss, raceStatus, shortText } from './catalog.js';
import { clamp, mod, roomGroup, slots, groupOrder, W, H } from './geometry.js';
import {
  COCOA,
  PAPER,
  MOSS,
  ellipse as oval,
  line,
  path,
  rect,
  text,
  shadow,
  star,
  heart,
  paw,
  tint,
  sheet,
} from './paint.js';
import { bear } from './bear.js';
import { backdrops, musicPanel, likesPanel, progressMeter, sparkles } from './scenery.js';

const main = { id: 'host', name: '栗栗', skin: 'cocoa', order: 0 };
const pal = { id: 'guest', name: '小糯', skin: 'milk', order: 4, ribbon: true };
const actions = {
  love: 'dance',
  shades: 'cool',
  belly: 'laugh',
  wave: 'wave',
  solo: 'cool',
  cheer: 'cheer',
  ticket: 'wave',
  save: 'party',
  magic: 'party',
  song: 'sing',
};
function activeFx(s, now) {
  return s.effects.filter((e) => e.start <= now && e.end > now);
}
function label(c, p, x, y, style = 'normal', leader = false, focused = false) {
  const lite = style === 'tiny',
    name = shortText(p.name, lite ? 4 : 6);
  const w = lite
    ? Math.min(32, Math.max(19, Array.from(name).length * 8 + 4))
    : Math.min(72, Math.max(36, Array.from(name).length * 11.2 + 14));
  const h = lite ? 10.8 : 18;
  x = clamp(x, w / 2 + 1, W - w / 2 - 1);
  const fill = leader ? '#ffde75' : focused ? '#ffeb9a' : lite ? '#fffef1f5' : '#382622ed';
  const fg = lite || leader || focused ? '#321f15' : '#fffdf7';
  rect(c, x - w / 2, y - h / 2 + 0.9, w, h, h / 2, '#4f311e36');
  rect(c, x - w / 2, y - h / 2, w, h, h / 2, fill, lite ? '#52332032' : '#fff9e6a0', 0.8);
  text(c, name, x, y + 0.15, lite ? 8.6 : 11.5, fg, 'center', 750, w - (lite ? 4 : 7));
}
function banana(c, x, y, k = 1, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  path(
    c,
    'M-3 -5L1 -19L5 -18L4 -6Q9 1 20 2Q15 9 4 5Q0 14 -12 13Q-3 7 -5 4Q-14 9 -22 3Q-10 2 -3 -5Z',
    '#ffe158',
    '#916225',
    1.7,
  );
  line(c, 0, -16, 5, -15, '#85401b', 2.5);
  path(c, 'M-1 0Q1 2 0 6M5 1L13 3', null, '#fff7a1', 2);
  c.restore();
}
function flight(c, e, now, x, y, k) {
  const f = (now - e.start) / (e.end - e.start);
  const step = clamp(f * 3.6),
    side = x > 270 ? -1 : 1;
  c.save();
  c.globalAlpha = clamp((1 - f) * 4);
  banana(c, x + side * (1 - step) * 103, y - (1 - step) * 74 - Math.sin(step * Math.PI) * 63, k, step * 6.28);
  c.restore();
}
function slide(e, now) {
  const f = (now - e.start) / (e.end - e.start);
  if (f < 0.27 || f > 0.9) return 0;
  return clamp((f - 0.27) * 8) * clamp((0.9 - f) * 5);
}
function popHearts(c, now, x, y, width) {
  for (let i = 0; i < 8; i++) {
    const f = mod(now / 1850 + i * 0.211, 1);
    c.save();
    c.globalAlpha = Math.sin(f * Math.PI);
    heart(
      c,
      x + Math.sin(i * 3.64 + f * 1.7) * width,
      y - f * 95,
      5 + f * 6,
      i % 2 ? '#fb7f8f' : '#ed526d',
      i * 0.32 - 0.7,
    );
    c.restore();
  }
}
function intro(c, now, s, fx) {
  const effect = fx.findLast((e) => e.kind === 'like');
  if (!effect) return;
  const f = (now - effect.start) / 1400;
  const x = 490;
  c.save();
  c.globalAlpha = clamp((1 - f) * 3);
  for (let j = 0; j < 7; j++) {
    const a = mod(f + j * 0.12, 1);
    heart(c, x + Math.sin(a * 9 + j * 2) * 19, 907 - a * 157, 4 + a * 8, '#fa5e87', Math.sin(j + a) * 0.4);
  }
  text(c, '+' + effect.count, x, 752 - f * 20, 16, '#9c3645', 'center', 900, 74);
  c.restore();
}
function animationOpts(p, s, clock, rest = {}) {
  return {
    skin: p.skin,
    seed: p.order,
    form: p.form,
    ribbon: p.ribbon,
    outfit: s.outfit,
    lead: s.leader === p.id,
    clock,
    ...rest,
  };
}
function focusFx(s, fx) {
  return fx.findLast((e) => e.actor && !['like', 'hook', 'start', 'finish', 'join'].includes(e.kind));
}
function performers(c, s, now, fx, field = false, focusStage = false) {
  const e = focusFx(s, fx);
  const p = e ? s.people.find((a) => a.id === (e.kind === 'banana' ? e.target : e.actor)) || main : main;
  const running = field && s.scene === 'run';
  const pose = e
    ? (actions[e.kind] ?? (field ? 'run' : 'wave'))
    : running
      ? 'run'
      : s.music.current && !s.music.paused
        ? 'sing'
        : 'idle';
  const duet = pose === 'dance';
  let x = field ? 270 : 247 + Math.sin(now / 3460) * 42;
  const normal = field && s.settings.hints && !focusStage;
  const y = field ? (normal ? 451 : 535) : 705;
  const size = field ? (normal ? 62 : 137) : 178;
  if (!field && s.hanger) {
    const guest = s.people.find((u) => u.id === s.hanger.actor) || main;
    const swing = Math.sin(now / 460) * 5;
    path(c, 'M496 395Q490 384 483 395Q481 400 489 402V408L467 419H510L489 408', null, '#804926', 3);
    bear(c, 488 + swing, 503, 101, animationOpts(guest, s, now, { mode: 'hang', angle: -swing * 0.024 }));
    rect(c, 441, 511, 91, 25, 12, '#5c392be8');
    text(c, '还剩 ' + Math.max(0, Math.ceil((s.hanger.end - now) / 1000)) + ' 秒', 486, 524, 14, '#fff7e7');
    if (!e || e.kind === 'save') {
      bear(
        c,
        255,
        y,
        155,
        animationOpts(guest.skin === 'cocoa' ? pal : main, s, now, {
          mode: e ? 'party' : 'wave',
          look: 0.83,
        }),
      );
      if (e) popHearts(c, now, 255, 556, 88);
      return;
    }
    x = 229;
  }
  if (!field && !e && !s.music.current) {
    const swing = Math.sin(now / 4450);
    const speed = Math.cos(now / 4450);
    x = 261 + swing * 69;
    bear(
      c,
      x,
      y,
      size,
      animationOpts(p, s, now, {
        mode: Math.abs(speed) > 0.35 ? 'walk' : 'idle',
        look: Math.tanh(speed * 3) * 0.78,
      }),
    );
    return;
  }
  const step = e?.kind === 'banana' ? slide(e, now) : 0;
  if (focusStage) {
    const phase = now / 630;
    oval(c, 270, 535, 132, 34, '#7b9b4440');
    oval(c, 270, 531, 126, 33, '#fff8cd99');
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6 + phase * 0.1;
      star(
        c,
        270 + Math.cos(a) * 129,
        459 + Math.sin(a) * 115,
        6 + Math.sin(phase + j) * 3,
        j % 2 ? '#fffdf6' : '#ffcf58',
        a,
      );
    }
    if (s.settings.tags) {
      sheet(c, 181, 574, 178, 37, 18, '#fff7e9f5', '#875231', 1.1);
      text(c, shortText(p.name, 9), 270, 593, 18, COCOA, 'center', 800, 158);
    }
  }
  if (duet) {
    const offset = size * 0.426;
    const partner = p.skin === 'milk' ? main : pal;
    bear(c, x + offset, y, size * 0.94, animationOpts(partner, s, now + 387, { mode: 'dance', look: -0.23 }));
    x -= offset;
  }
  bear(
    c,
    x,
    y + step * size * 0.019,
    size,
    animationOpts(p, s, now, {
      mode: step ? 'slip' : pose,
      angle: -step * 1.18,
      look: duet ? 0.24 : field ? 0.53 : 0,
      shades: pose === 'cool',
    }),
  );
  if (e?.kind === 'banana') flight(c, e, now, x, y, size / 149);
  if (duet || pose === 'laugh' || pose === 'party')
    popHearts(c, now, duet ? x + size * 0.426 : x, y - size * 0.77, field ? 43 : 97);
  if (pose === 'cool' || e?.kind === 'magic' || e?.kind === 'outfit') sparkles(c, now, x, y - size * 0.7, 7);
  if (!field && pose === 'sing') {
    for (let j = 0; j < 3; j++) {
      const a = mod(now / 2600 + j * 0.333, 1);
      c.save();
      c.globalAlpha = Math.sin(a * Math.PI);
      text(c, j === 1 ? '♫' : '♪', x + 90 + Math.sin(a * 10) * 13, y - 100 - a * 126, 23 + a * 9, '#905231');
      c.restore();
    }
  }
}
function guests(c, s, now, fx) {
  const list = roomGroup(s, now);
  const perRow = list.length <= 7 ? list.length : Math.ceil(list.length / 2);
  for (let i = 0; i < list.length; i++) {
    const p = list[i],
      row = i < perRow ? 0 : 1;
    const n = row === 0 ? perRow : list.length - perRow;
    const j = i - row * perRow;
    const spacing = Math.min(98, 520 / n);
    const x =
      270 +
      (j - (n - 1) / 2) * spacing +
      Math.sin(now / 1980 + p.order * 7) * Math.min(8, (spacing - 70) / 2);
    const y = (list.length <= 7 ? 857 : 823) + row * 99 + Math.sin(now / 920 + p.order) * 3;
    const e = fx.findLast((f) => (f.actor === p.id && f.kind !== 'like') || f.target === p.id);
    const trip = fx.findLast((f) => f.target === p.id);
    const tilt = trip ? slide(trip, now) : 0;
    const scale = clamp((now - p.entered) / 400, 0.15, 1);
    const action = tilt
      ? 'slip'
      : e
        ? actions[e.kind] || 'wave'
        : p.order % 5 === 0
          ? 'ride'
          : p.order % 3 === 1
            ? 'walk'
            : 'idle';
    const h = 53 * scale;
    bear(
      c,
      x,
      y,
      h,
      animationOpts(p, s, now, { mode: action, small: true, angle: tilt, flip: j >= n / 2, look: 0.43 }),
    );
    if (s.settings.tags) label(c, p, x, y - 67, 'normal', p.id === s.leader, !!e);
    if (trip) flight(c, trip, now, x, y, 0.64);
  }
}
function fieldInfo(c, s, now) {
  const { percent, lap, left, fraction } = raceStatus(s, now);
  rect(c, 196, 15, 102, 33, 16, '#e2ead8');
  text(c, s.people.length + ' 人同跑', 247, 32, 16.5, '#224437');
  text(c, mmss(left), 482, 32, 23, '#fffbec', 'center', 850, 76);
  text(c, '第 ' + lap + ' 圈', 39, 83, 16.5, '#33361e');
  progressMeter(c, 86, 77, 379, 12, fraction, tint(c, 77, 89, '#488164', '#3a6c54'), true);
  text(c, percent + '%', 504, 83, 17, '#263922', 'center', 800);
}
function runners(c, s, now, fx) {
  const all = groupOrder(s);
  const poses = slots(all.length, raceStatus(s, now).fraction * s.race.laps);
  const solo = focusFx(s, fx);
  for (let i = 0; i < all.length; i++) {
    const p = all[i],
      pos = poses[i];
    if (solo?.kind === 'solo' && solo.actor === p.id) continue;
    const vertical = Math.abs(pos.dy),
      size = pos.size;
    const x = pos.x,
      y = pos.y + size * 0.58;
    const e = fx.findLast((f) => f.actor === p.id && f.kind !== 'like');
    const fall = fx.findLast((f) => f.target === p.id);
    const tilt = fall ? slide(fall, now) : 0;
    const paces = now / 85 + p.order * 1.82;
    bear(
      c,
      x,
      y,
      size,
      animationOpts(p, s, now, {
        mode: tilt ? 'slip' : e?.kind === 'love' ? 'dance' : 'run',
        small: true,
        phase: paces,
        look: 0.89 - 0.44 * vertical,
        flip: pos.dx < -0.1 || (vertical > 0.95 && pos.x > 270),
        angle: tilt * 0.95,
        shades: e?.kind === 'shades',
      }),
    );
    if (s.settings.tags) label(c, p, x, y - size - 6, 'tiny', p.id === s.leader, !!e);
    if (fall) flight(c, fall, now, x, y, 0.51);
  }
}
// Keep the coach and challenge off the running lanes, even with all 72 slots occupied.
function sideline(c, s, now) {
  const p = s.hanger && s.people.find((guest) => guest.id === s.hanger.actor);
  if (p) {
    const remaining = Math.max(0, Math.ceil((s.hanger.end - now) / 1000));
    sheet(c, 143, 631, 254, 80, 18, '#fffbf2ed', '#8d8852', 1.1);
    path(c, 'M191 641Q185 633 181 641Q180 645 186 646V649L167 659H205L186 649', null, '#694428', 2.2);
    const wave = Math.sin(now / 460);
    bear(c, 186 + 3 * wave, 705, 55, animationOpts(p, s, now, { mode: 'hang', angle: -wave * 0.13 }));
    text(c, '衣架挑战 · ' + remaining + ' 秒', 296, 657, 17, COCOA, 'center', 800, 160);
    text(c, '送「心疼」可减 20 秒', 296, 685, 14, '#775339', 'center', 650, 160);
    return;
  }
  if (!s.settings.hints) return;
  const cheering = s.effects.some((e) => e.kind === 'cheer' && e.end > now);
  bear(c, 150, 708, 60, {
    skin: 'milk',
    clock: now,
    seed: 11,
    look: 0.4,
    mode: cheering ? 'cheer' : 'cool',
    shades: true,
  });
  if (cheering) popHearts(c, now, 150, 654, 26);
}
function petals(c, now) {
  for (let i = 0; i < 17; i++) {
    const f = mod(now / (11300 + i * 304) + i * 0.287, 1);
    const x = mod(i * 347 + f * 72 + Math.sin(f * 14 + i) * 26, 551);
    const y = 97 + f * 874;
    c.save();
    c.globalAlpha = Math.sin(f * Math.PI) * 0.78;
    oval(c, x, y, 2.7, 5 + (i % 3), i % 2 ? '#ffecdb' : '#fffde5', null, 0, i + f * 17);
    c.restore();
  }
}
function summary(c, s, now) {
  const last = s.lastRound;
  for (let i = 0; i < 65; i++) {
    const f = mod((now - last.at) / 3200 + i * 0.339, 1);
    const cx = mod(41 * i + Math.sin(f * 10 + i) * 42, 540);
    c.save();
    c.translate(cx, 109 + f * 847);
    c.rotate(i + f * 9);
    rect(c, -3, -5, 6, 10, 1, ['#f89482', '#ffcc58', '#8dbfe1', '#77cba5'][i % 4]);
    c.restore();
  }
  sheet(c, 111, 265, 318, 373, 25, '#fffaebf5', '#604329', 1.7);
  text(c, '跑操合影', 270, 304, 28, MOSS);
  text(
    c,
    '第 ' + last.index + ' 场  ·  ' + last.count + ' 人  ·  ' + mmss(last.time),
    270,
    340,
    17,
    '#644d34',
  );
  const a = s.people.find((p) => p.id === last.leader) || s.people[0] || main;
  bear(c, 207, 517, 127, animationOpts(a, s, now, { mode: 'party', lead: true, look: 0.19 }));
  bear(
    c,
    336,
    517,
    128,
    animationOpts(a.skin === 'milk' ? main : pal, s, now + 430, { mode: 'dance', look: -0.23 }),
  );
  const labelText = last.count
    ? last.leader && s.settings.tags
      ? '本场领队  ' + a.name
      : '大家都跑完啦！'
    : '双熊练习完成';
  text(c, labelText, 270, 550, 21, COCOA, 'center', 750, 265);
  rect(c, 166, 581, 208, 35, 17, '#e7eed9');
  text(c, Math.max(0, Math.ceil((s.race.leave - now) / 1000)) + ' 秒后回到客厅', 270, 599, 16, MOSS);
}
function toast(c, s, now) {
  const item = s.log.find((row) =>
    row.chat
      ? s.settings.chat
      : s.settings.effects &&
        ['gift', 'join', 'comment', 'song'].includes(row.kind) &&
        (row.gift || row.actor),
  );
  if (!item) return;
  const a = now - item.at;
  const ttl = item.chat ? 4300 : 2850;
  if (a > ttl || a < 0) return;
  const y = s.scene === 'room' ? 452 : 269;
  const prefix = s.settings.tags ? shortText(item.name, 7) + '  ' : '';
  const content = !s.settings.tags && item.gift ? GIFT[item.gift].action : item.text;
  const message = prefix + shortText(content, 19);
  c.save();
  c.globalAlpha = Math.min(1, a / 150, (ttl - a) / 350);
  textWidth(c, 15.4);
  const width = clamp(c.measureText(message).width + 41, 138, s.scene === 'room' ? 362 : 298);
  rect(c, 270 - width / 2, y - 17, width, 34, 17, '#39241ede');
  if (item.chat) {
    const x = 285 - width / 2;
    rect(c, x - 7, y - 6, 15, 11, 4, '#fff1c5');
    path(c, 'M' + (x - 4) + ' ' + (y + 4) + 'v5l5 -5Z', '#fff1c5');
    for (const d of [-3, 0, 3]) oval(c, x + d + 0.5, y - 0.5, 0.8, 0.8, '#5b3825');
  } else heart(c, 285 - width / 2, y, 6.8, '#ff96a3');
  text(c, message, 278, y + 0.8, 15.4, '#fff9ea', 'center', 700, width - 35);
  c.restore();
}
function textWidth(c, size) {
  c.font = '700 ' + size + 'px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
}
export function createRenderer(canvas, art, { scale = 2 } = {}) {
  canvas.width = W * scale;
  canvas.height = H * scale;
  const c = canvas.getContext('2d', { alpha: false });
  c.scale(scale, scale);
  c.lineJoin = c.lineCap = 'round';
  const back = backdrops(art);
  return function render(s, now = s.now) {
    const fx = activeFx(s, now);
    const closeUp =
      s.scene === 'run' && ['banana', 'solo', 'love', 'shades', 'belly'].includes(focusFx(s, fx)?.kind);
    back(c, s.scene, s.settings.hints && !closeUp);
    if (s.scene === 'room') {
      musicPanel(c, s, now);
      likesPanel(c, s);
      performers(c, s, now, fx);
      guests(c, s, now, fx);
    } else {
      if (s.settings.effects) petals(c, now);
      fieldInfo(c, s, now);
      runners(c, s, now, fx);
      if (s.scene === 'finish') summary(c, s, now);
      else {
        performers(c, s, now, fx, true, closeUp);
        sideline(c, s, now);
      }
    }
    if (s.scene !== 'finish') {
      if (s.settings.effects) intro(c, now, s, fx);
      if (s.settings.effects || s.settings.chat) toast(c, s, now);
    }
    if (s.paused) {
      rect(c, 183, 18, 174, 34, 17, '#34271de8');
      text(c, 'Ⅱ   放送暂停', 270, 35, 16, PAPER);
    }
  };
}
