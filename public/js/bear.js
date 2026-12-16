import { ellipse as oval, path, line, rect, heart, star, paw, tint, shadow } from './paint.js';

// All joints are drawn around the feet (0, 0). 128 units is a standing bear.
// The near arm and far leg move in opposition, with head follow-through and a planted foot.
const ink = '#38221e',
  eye = '#281917',
  milk = '#fffbf4',
  cocoa = '#d59f7c';
const uniform = ['#83c7bd', '#ec7f73', '#659fe8', '#f5ba42', '#c297d6'];
function bow(c, x, y, k = 1, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(k, k);
  path(c, 'M0 -2Q-13 -15 -14 -7Q-17 2 -12 8Q-7 10 1 3Q14 14 14 6Q18 -14 7 -7Z', '#ff7f92', ink, 2);
  line(c, -8, -2, -3, 0, '#c4455a', 1.5);
  line(c, 8, -2, 3, 0, '#c4455a', 1.5);
  oval(c, 0, 0, 4, 4.3, '#ffbfd2', ink, 1.9);
  c.restore();
}
function crown(c) {
  path(c, 'M-19 -37L-22 -54L-9 -47L-2 -62L7 -47L19 -56L17 -37Q-1 -43 -19 -37Z', '#ffcf4c', ink, 2.35);
  for (const [x, y] of [
    [-21, -54],
    [-2, -62],
    [19, -56],
  ])
    oval(c, x, y, 2.9, 2.9, '#ffe58b', ink, 1.6);
  star(c, -2, -48, 5, '#ee5a4e');
}
function ears(c, form, base, edge, inside, w) {
  for (const d of [-1, 1]) {
    c.save();
    c.scale(d, 1);
    if (form === 1) {
      oval(c, 17, -37, 11, 22, base, ink, w, 0.19);
      oval(c, 17, -40, 5.2, 13, '#f5bbae', null, 0, 0.19);
    } else if (form === 2) {
      path(c, 'M12 -31Q25 -52 31 -48Q38 -44 36 -15', base, ink, w);
      path(c, 'M22 -32L29 -41Q32 -40 31 -24', '#ebaa98');
    } else {
      oval(c, 28, -29, 11.5, 11.7, edge, ink, w);
      oval(c, 28, -29, 6.4, 6.8, inside);
    }
    c.restore();
  }
}
function glasses(c) {
  path(
    c,
    'M-35 -6L-28 -4Q-20 -8 -4 -4Q0 -2 4 -4Q16 -8 28 -4L35 -6M-29 -4Q-29 15 -16 14Q-4 14 -4 -4M4 -4Q4 15 16 14Q29 15 29 -4',
    '#332d3e',
    ink,
    2.7,
  );
  path(c, 'M-29 -4Q-16 -8 -4 -4L-4 2Q-23 -1 -27 6M4 -4Q17 -8 29 -4L27 6Q19 0 4 2', '#49485b');
  path(c, 'M-23 4L-17 -1M-18 6L-13 1M10 4L16 -1M15 6L20 1', null, '#d2dcea', 1.7);
}
function face(c, o, base, edge, inner, w, phase, tilt) {
  const { form = 0, mode, look = 0, clock = 0, seed = 0, outfit, ribbon, lead, shades } = o;
  c.save();
  c.translate(look * 2.6, -82);
  c.rotate(tilt);
  ears(c, form, base, edge, inner, w);
  const snow = base === milk;
  const fill = o.small
    ? base
    : tint(c, -39, 36, snow ? '#fffef9' : '#e0ad8b', base, snow ? '#f9eee7' : '#ce9270');
  path(
    c,
    'M-43 4C-44 -22 -26 -40 -1 -40C25 -40 43 -22 43 3C44 24 33 34 9 36Q0 37 -10 36C-32 35 -44 26 -43 4Z',
    fill,
    ink,
    w,
  );
  if (form === 2) {
    for (const d of [-1, 1])
      for (const j of [0, 1]) line(c, d * 32, 13 + j * 4, d * 46, 11 + j * 8, ink, 1.6);
  }
  if (!snow && !lead && form === 0) {
    path(c, 'M-8 -38Q0 -42 -3 -49Q6 -48 7 -41Q7 -38 2 -35', '#5d3929', ink, w * 0.72);
  }
  if (outfit === 1) {
    path(c, 'M-41 -15Q-9 -31 41 -16L39 -25Q2 -42 -39 -25Z', uniform[seed % 5], ink, w * 0.75);
    line(c, -12, -27, 10, -27, '#fffbeb', 2.3);
  }
  c.save();
  c.translate(look * 12, Math.abs(look) * 1.6);
  c.scale(1 - Math.abs(look) * 0.21, 1);
  const blink = (clock + seed * 431) % 3820 < 115;
  const happy = ['dance', 'laugh', 'cheer', 'wave', 'party'].includes(mode);
  for (const dir of [-1, 1]) {
    c.save();
    c.scale(dir, 1);
    oval(c, 24, 14, 7.5, 5.8, snow ? '#ffb7ad' : '#f1c386');
    if (mode === 'slip') {
      path(c, 'M14 -1L20 5L14 9', null, eye, 3);
    } else if (mode === 'sleep' || blink) {
      path(c, 'M12 4Q17 8 22 4', null, eye, 2.9);
    } else if (happy) {
      path(c, 'M12 5Q17 -4 22 5', null, eye, 3);
    } else {
      oval(c, 17, 3, 3.35, 4.6, eye);
      if (!o.small) oval(c, 16, 1.1, 0.82, 0.94, '#fff8eb');
    }
    c.restore();
  }
  if (shades || mode === 'cool') glasses(c);
  if (happy || mode === 'sing') {
    const open = mode === 'sing' ? 5 + 4 * Math.sin(phase) : 7;
    oval(c, 0, 14, 5.35, open, '#672d30', ink, 1.7);
    oval(c, 0, 14 + open * 0.52, 3.7, open * 0.36, '#fb9694');
  } else if (mode === 'slip' || mode === 'hang') {
    oval(c, 0, 15, 4.5, 4.7, '#813943', ink, 1.9);
  } else {
    path(c, 'M0 11L0 14Q-4 19 -7 14M0 14Q4 19 7 14', null, ink, 2.1);
  }
  path(c, 'M-4 8Q-4 6 0 6Q5 6 4 9Q1 14 -2 11Q-4 10 -4 8Z', eye);
  c.restore();
  if (ribbon) bow(c, -29, -27, 0.78, -0.37);
  if (lead) crown(c);
  if (mode === 'hang' || mode === 'slip') {
    path(c, 'M34 -10Q24 5 34 7Q45 6 34 -10Z', '#86d9ff', ink, 1.7);
    line(c, 34, -2, 33, 1, 'white', 1.3);
  }
  c.restore();
}
function foot(c, base, x, y, angle, w, shoe) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  oval(c, 0, 0, 8.3, 10.2, shoe || base, ink, w);
  if (shoe) line(c, -3, 2, 4, 2, '#fffcec', 2.1);
  c.restore();
}
function arm(c, base, d, x, y, angle, w, raised) {
  c.save();
  c.translate(x, y);
  c.scale(d, 1);
  c.rotate(angle);
  path(c, 'M-5 0Q-7 12 -2 20C2 28 13 24 11 16Q10 5 5 -1', base, ink, w);
  if (raised) paw(c, 3, 16, 4.9, '#e99988');
  c.restore();
}
function scooter(c, variant) {
  for (const x of [-23, 23]) {
    oval(c, x, 0, 7, 7, '#523d40', ink, 2);
    oval(c, x, 0, 3.2, 3.2, '#ffdfa4');
  }
  rect(c, -32, -10, 65, 8, 4, variant, ink, 2.3);
  line(c, 25, -11, 32, -45, ink, 6);
  line(c, 25, -11, 32, -45, variant, 3);
  rect(c, 22, -48, 20, 6, 3, variant, ink, 2.2);
  oval(c, 35, -53, 3.7, 3.7, '#ffd057', ink, 1.6);
}
export function bear(c, x, y, height, o = {}) {
  const {
    seed = 0,
    skin = 'cocoa',
    clock = 0,
    mode = 'idle',
    outfit = 0,
    flip = false,
    offset = 0,
    angle = 0,
  } = o;
  const snow = skin === 'milk',
    base = snow ? milk : cocoa;
  const edge = snow ? '#463430' : '#b77f61',
    inner = snow ? '#785546' : '#e8ab89';
  const active = ['run', 'dance', 'cool', 'cheer', 'party', 'wave', 'sing'].includes(mode);
  const runs = mode === 'run' || mode === 'walk';
  const phase =
    o.phase ?? clock / (mode === 'run' ? 78 : mode === 'walk' ? 132 : active ? 128 : 475) + seed * 1.9;
  const f = Math.sin(phase),
    g = Math.cos(phase);
  const step = runs ? f : 0;
  const lift = mode === 'run' ? 8 : mode === 'walk' ? 4 : 0;
  const color = uniform[seed % 5];
  const w = o.small ? 3.55 : 2.5;
  let bob = runs ? -(0.5 + 0.5 * Math.cos(phase * 2)) * lift : active ? -Math.abs(g) * 5 : f * 1.28;
  let roll = step * 0.04,
    tilt = step * 0.055 + g * 0.018;
  let a = -0.12 + step * 1.23,
    b = -0.12 - step * 1.23;
  if (mode === 'dance' || mode === 'party' || mode === 'cheer') {
    roll = f * 0.13;
    tilt = g * 0.13;
    a = -1.75 + 0.92 * f;
    b = -1.75 - 0.92 * f;
    bob *= 1.9;
  } else if (mode === 'cool') {
    roll = f * 0.22;
    tilt = -f * 0.17;
    a = -2.32 + g * 0.35;
    b = 0.5;
  } else if (mode === 'wave') {
    a = -2.42 + f * 0.51;
    b = 0.36;
    tilt = 0.14;
  } else if (mode === 'laugh') {
    a = 0.91;
    b = 0.91;
    roll = Math.sin(phase * 7) * 0.065;
    tilt = -0.07;
    bob = Math.sin(phase * 12) * 2;
  } else if (mode === 'hang') {
    a = -2.48;
    b = -2.48;
    roll = 0.18 * f;
  } else if (mode === 'slip') {
    a = -1.42 + g * 0.7;
    b = -1.33 - g * 0.7;
    tilt = 0.16;
  } else if (mode === 'ride') {
    b = -0.94;
    a = 0.6;
    bob -= 9;
    roll = 0.06;
  } else if (mode === 'sing') {
    a = 0.78;
    b = -2.22 + g * 0.4;
    tilt = f * 0.15;
  }
  const k = height / 128;
  c.save();
  c.translate(x, y);
  if (!o.noShadow && mode !== 'hang') shadow(c, 0, 1, 33 * k, 6 * k, 0.16);
  c.scale(flip ? -k : k, k);
  if (mode === 'ride') scooter(c, color);
  c.translate(0, -29 + bob + offset);
  c.rotate(roll + angle);
  c.translate(0, 29);
  const kick = mode === 'dance' || mode === 'party' ? g : step;
  const boot = outfit === 1 ? color : null;
  foot(c, base, -10 + kick * 7, -10 - Math.max(kick, 0) * 13, -kick * 0.72, w, boot);
  foot(c, base, 10 - kick * 7, -10 - Math.max(-kick, 0) * 13, kick * 0.72, w, boot);
  oval(c, -20, -18, 9, 8.2, base, ink, w);
  if (runs) arm(c, base, -1, -17, -47, a, w, false);
  const shirt = outfit === 1 || outfit === 3;
  path(
    c,
    'M-19 -58Q-29 -40 -23 -21Q-17 -7 0 -8Q20 -7 24 -25Q27 -43 17 -57Z',
    shirt ? (outfit === 1 ? color : '#fcf1d7') : base,
    ink,
    w,
  );
  if (outfit === 3) {
    path(c, 'M-22 -34Q0 -30 22 -34Q28 -8 0 -8Q-26 -9 -22 -34Z', '#6b99be', ink, 2.1);
    for (const d of [-1, 1]) {
      line(c, d * 13, -47, d * 11, -30, '#527aa4', 5);
      oval(c, d * 11, -32, 2.6, 2.6, '#fdd278', ink, 1.1);
    }
  } else if (outfit === 2) {
    path(c, 'M-12 -48L-38 -42L-49 -45L-45 -35Q-33 -31 -12 -42', color, ink, 2);
    rect(c, -23, -51, 47, 11, 4, color, ink, 2);
  } else if (outfit === 1) paw(c, 0, -27, 8, '#fff6dd');
  else oval(c, 1, -24, 12, 10, snow ? '#fff4ef' : '#e6b692');
  if (!runs) arm(c, base, -1, -18, -47, a, w, a < -1.42);
  arm(c, base, 1, 18, -47, b, w, b < -1.42);
  face(c, o, base, edge, inner, w, phase, tilt);
  if (mode === 'sing') {
    line(c, -22, -18, -9, -44, ink, 6.2);
    oval(c, -8, -44, 7, 7, '#8aa1ab', ink, 2.5);
  }
  if (mode === 'party') heart(c, 0, -28, 9, '#f06c79');
  c.restore();
}
