import { TRACK, laneSpec, W, H } from './geometry.js';
import {
  COCOA,
  MOSS,
  ellipse as oval,
  line,
  path,
  rect,
  text,
  shadow,
  star,
  paw,
  layer,
  tint,
  sheet,
} from './paint.js';
import { GIFT } from './catalog.js';

export const ROOM_SLOTS = ['love', 'shades', 'ticket', 'belly'];
export const FIELD_SLOTS = ['swap', 'magic', 'banana', 'outfit', 'solo', 'lead'];
export function drawList(c, art, x, y, width, rowHeight, keys, room) {
  const height = (keys.length / 2) * rowHeight;
  sheet(c, x, y, width, height, 15, '#fffaf1f5', room ? '#83593c' : '#838d4b', 1.2);
  keys.forEach((key, i) => {
    const left = x + (i % 2) * (width / 2),
      top = y + Math.floor(i / 2) * rowHeight;
    rect(
      c,
      left + 4,
      top + 4,
      width / 2 - 8,
      rowHeight - 8,
      10,
      ['#fff0e6', '#ebf5f7', '#fff6d8', '#f9eaf0', '#edf1ff', '#ffe9e3'][i],
    );
    const icon = art[key];
    if (room) {
      c.drawImage(icon, left + 7, top + rowHeight / 2 - 15, 30, 30);
      const label = key === 'shades' ? '跟我做动作' : GIFT[key].action;
      text(c, label, left + 40, top + rowHeight / 2 - 10, 14.6, COCOA, 'left', 800, width / 2 - 47);
      text(
        c,
        GIFT[key].name,
        left + 40,
        top + rowHeight / 2 + 10,
        12.5,
        '#805341',
        'left',
        600,
        width / 2 - 45,
      );
    } else {
      c.drawImage(icon, left + width / 4 - 13, top + 3, 26, 26);
      text(
        c,
        GIFT[key].action,
        left + width / 4,
        top + rowHeight - 15,
        16.4,
        '#30231f',
        'center',
        800,
        width / 2 - 14,
      );
    }
  });
}
function wall(c, art) {
  c.save();
  // A light paper wash keeps the sofa from competing with the foreground.
  c.filter = 'saturate(67%) brightness(101%)';
  c.drawImage(art.room, 0, 0, W, H);
  c.restore();
  drawList(c, art, 10, 260, 234, 64, ROOM_SLOTS, true);
}
export function tulip(c, x, y, k) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  path(c, 'M0 6L0 18M0 18Q-13 19 -15 9Q-10 9 0 15Q5 6 15 9Q12 19 0 18', '#448857', '#306840', 1.7);
  path(c, 'M0 7Q-12 5 -11 -12L-4 -7L0 -16L5 -8L11 -12Q12 6 0 7', '#f5717e', '#863c33', 1.5);
  path(c, 'M-11 -12Q-8 -4 0 3Q6 -5 11 -11Q12 5 0 7Q-12 6 -11 -12', '#e64a5b');
  oval(c, -6, -4, 1, 2, '#ffcfbd');
  c.restore();
}
function road(c) {
  const g = TRACK;
  const ring = (lane, color, stroke = 0) => {
    const d = laneSpec(lane);
    rect(c, d.x, d.y, d.width, d.height, d.r, stroke ? null : color, stroke ? color : null, stroke);
  };
  c.save();
  c.shadowColor = '#81914259';
  c.shadowOffsetY = 3;
  c.shadowBlur = 9;
  ring(0, '#fffdf3', 6);
  c.restore();
  c.save();
  const a = laneSpec(0),
    b = laneSpec(3);
  c.beginPath();
  c.roundRect(a.x, a.y, a.width, a.height, a.r);
  c.roundRect(b.x, b.y, b.width, b.height, b.r);
  c.clip('evenodd');
  const grad = tint(c, g.y, g.y + g.height, '#efad90', '#eda488', '#eba182', '#e3997d');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  let seed = 48742;
  function fixed() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  for (let i = 0; i < 12000; i++) {
    c.fillStyle = i % 2 ? '#fff7e927' : '#933f2712';
    c.fillRect(fixed() * W, g.y + fixed() * g.height, fixed() * 1.8, 0.9);
  }
  c.restore();
  for (let j = 0; j < 4; j++) ring(j, '#fffcf0', j === 0 || j === 3 ? 3 : 2);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 18; i++) {
      rect(
        c,
        W / 2 - 8.5 + (j * 17) / 3,
        g.y + (i * 17) / 3,
        5.9,
        5.9,
        0,
        (i + j) % 2 ? '#423430' : '#fffef5',
      );
    }
  }
  for (const j of [-1, 1]) {
    c.save();
    c.translate(W / 2, g.y + (j === 1 ? g.pitch * 3 + 4 : -4));
    c.scale(1, j);
    path(c, 'M0 0L-7 8L7 8Z', '#fffef9');
    c.restore();
  }
}
function field(c, art, hints) {
  c.drawImage(art.field, 0, 0, W, H);
  c.fillStyle = '#fff4d126';
  c.fillRect(0, 0, W, H);
  road(c);
  c.fillStyle = '#fffbefef';
  c.fillRect(0, 0, W, 105);
  line(c, 0, 104, W, 104, '#99a66e', 1.5);
  line(c, 0, 62, W, 62, '#d5d0b6', 1);
  tulip(c, 25, 30, 0.88);
  text(c, '郁金香跑操', 48, 32, 27, '#262c21', 'left', 850);
  rect(c, 411, 10, 118, 42, 21, MOSS);
  oval(c, 434, 32, 9, 9, null, '#fffcea', 2);
  line(c, 434, 19, 434, 22, '#fffcea', 2);
  line(c, 431, 19, 437, 19, '#fffcea', 2);
  line(c, 434, 32, 438, 26, '#fffcea', 2);
  if (hints) {
    sheet(c, 123, 335, 294, 38, 18, '#fffef5f5', '#52653a', 1.4);
    text(c, '发「加入」或送任意礼物跟跑', 270, 354, 19.5, '#212819', 'center', 850, 277);
    drawList(c, art, 165, 457, 210, 54, FIELD_SLOTS, false);
  }
}
export function backdrops(art) {
  const layers = new Map();
  return (c, scene, hints) => {
    const name = scene === 'room' ? 'room' : hints && scene === 'run' ? 'hints' : 'field';
    if (!layers.has(name)) {
      const back = layer();
      if (name === 'room') wall(back, art);
      else field(back, art, name === 'hints');
      layers.set(name, back.canvas);
    }
    c.drawImage(layers.get(name), 0, 0, W, H);
  };
}
export function progressMeter(c, x, y, w, h, percent, shade = MOSS, runner = false) {
  rect(c, x, y, w, h, h / 2, '#e8e5d6', '#c3bba2', 0.9);
  const width = w * Math.min(1, Math.max(0, percent));
  if (width > 0.8) {
    rect(c, x, y, width, h, h / 2, shade);
    if (width > 6) line(c, x + 3, y + 1.4, x + width - 3, y + 1.4, '#ffffff44', 1);
  }
  if (runner) {
    for (let j = 1; j < 4; j++) line(c, x + (w * j) / 4, y + 2, x + (w * j) / 4, y + h - 2, '#7067538c', 1);
    shadow(c, x + width, y + h / 2 + 2, 12, 11, 0.13);
    oval(c, x + width, y + h / 2, 12.8, 12.8, '#fffef6', '#b8baa1', 1);
    paw(c, x + width, y + h / 2, 8.2, '#254231');
  }
}
export function musicPanel(c, s, now) {
  const x = 286,
    y = 74,
    w = 245,
    h = 259;
  const m = s.music,
    item = m.current;
  const current = item ? s.library.find((t) => t.id === item.id) : null;
  const display = s.library;
  const page = Math.floor(now / 9000) % Math.ceil(display.length / 8);
  const list = display.slice(page * 8, page * 8 + 8);
  sheet(c, x, y, w, h, 13, '#fff9ecf5', '#593725', 1.5);
  rect(c, x, y, w, 37, [13, 13, 0, 0], tint(c, y, y + 37, '#714636', '#49291f'));
  rect(c, x + 9, y + 8, 22, 21, 4, '#ffe5ac');
  text(c, '♫', x + 20, y + 19, 16, COCOA);
  text(c, '点歌台', x + 37, y + 19, 18, '#fff7e7', 'left', 800);
  text(c, '待播 ' + m.queue.length + ' / 12', x + w - 12, y + 19, 14, '#ffe7ae', 'right', 650);
  rect(c, x + 1, y + 37, w - 2, 31, 0, '#f2e0c7');
  if (current) {
    for (let j = 0; j < 4; j++) {
      const a = m.paused ? 5 : 7 + (1 + Math.sin(now / 133 + j * 1.4)) * 5;
      rect(c, x + 10 + j * 4.2, y + 52 - a / 2, 2.5, a, 1, '#a46431');
    }
    text(
      c,
      (m.paused ? '已暂停 · ' : '') + current.title,
      x + 33,
      y + 53,
      14.5,
      '#61331e',
      'left',
      750,
      s.settings.tags ? 122 : 194,
    );
    if (s.settings.tags) text(c, item.name, x + w - 10, y + 53, 12, '#976240', 'right', 550, 65);
  } else text(c, '等待点歌', x + 11, y + 53, 14.5, COCOA, 'left');
  text(c, '歌单', x + 10, y + 81, 14, '#583c2e', 'left', 750);
  text(c, page + 1 + ' / ' + Math.ceil(display.length / 8), x + w - 11, y + 81, 12, '#8c6344', 'right', 600);
  line(c, x + 8, y + 92, x + w - 8, y + 92, '#e7d2b8');
  line(c, x + 122, y + 97, x + 122, y + 197, '#e7d2b8');
  for (const [i, song] of list.entries()) {
    const sx = x + 11 + (i % 2) * 120,
      sy = y + 108 + Math.floor(i / 2) * 26;
    text(c, song.title, sx, sy, 14.7, '#342218', 'left', 550, 91);
    text(c, m.queue.some((q) => q.id === song.id) ? '✓' : '+', sx + 98, sy, 14.4, '#775038');
  }
  line(c, x + 1, y + 202, x + w - 1, y + 202, '#dbc09e');
  text(
    c,
    s.settings.ticket ? '送「人气票」后发「点歌+歌名」' : '发「点歌+歌名」加入待播',
    x + 10,
    y + 218,
    13.35,
    COCOA,
    'left',
    750,
    w - 18,
  );
  text(c, '送「心疼」减 20 秒被挂时长', x + 10, y + 242, 13.2, COCOA, 'left', 650, w - 18);
}
export function likesPanel(c, s) {
  const pct = s.likes / s.settings.target,
    x = 253,
    y = 344,
    w = 274;
  sheet(c, x, y, w, 44, 12, '#fffaf0f7', '#785031', 1.2);
  text(c, '点赞到 ' + s.settings.target + ' 去跑操', x + 10, y + 14, 14.6, COCOA, 'left', 800, 165);
  text(c, s.likes + ' / ' + s.settings.target, x + w - 10, y + 14, 14, COCOA, 'right', 800, 84);
  progressMeter(c, x + 9, y + 28, w - 18, 8, pct, '#ed8a68');
}
export function sparkles(c, now, anchor, y, count = 5) {
  for (let i = 0; i < count; i++) {
    const phase = now / 390 + i * 17;
    star(
      c,
      anchor + Math.sin(phase * 0.34 + i) * 68,
      y + Math.cos(phase * 0.4) * 47,
      5 + 3 * Math.cos(phase),
      '#fff6c4',
      phase,
    );
  }
}
