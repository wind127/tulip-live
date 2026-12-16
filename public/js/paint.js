const cachedPaths = new Map();
export const COCOA = '#38211b',
  PAPER = '#fffaf0',
  MOSS = '#245b44';
export const font =
  '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Hiragino Sans GB",system-ui,sans-serif';
export const tau = Math.PI * 2;
export function path(c, d, fill, stroke, weight = 1) {
  let p = d;
  if (typeof d === 'string') {
    p = cachedPaths.get(d);
    if (!p) {
      p = new Path2D(d);
      if (cachedPaths.size < 400) cachedPaths.set(d, p);
    }
  }
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke && weight) {
    c.strokeStyle = stroke;
    c.lineWidth = weight;
    c.stroke(p);
  }
}
export function ellipse(c, x, y, rx, ry, fill, stroke, weight = 1, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.abs(rx), Math.abs(ry), angle, 0, tau);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke && weight) {
    c.strokeStyle = stroke;
    c.lineWidth = weight;
    c.stroke();
  }
}
export function rect(c, x, y, w, h, r, fill, stroke, weight = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke && weight) {
    c.strokeStyle = stroke;
    c.lineWidth = weight;
    c.stroke();
  }
}
export function line(c, x, y, a, b, color, width = 1) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
export function text(c, value, x, y, size, color = COCOA, align = 'center', weight = 700, limit) {
  c.font = weight + ' ' + size + 'px ' + font;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  if (limit) c.fillText(String(value), x, y, limit);
  else c.fillText(String(value), x, y);
}
export function star(c, x, y, r, color = '#ffce57', angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r, r);
  path(c, 'M0 -1Q.14 -.16 .87 0Q.14 .16 0 1Q-.14 .16 -.87 0Q-.14 -.16 0 -1', color);
  c.restore();
}
export function heart(c, x, y, r, color = '#ef6581', angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r / 10, r / 10);
  path(c, 'M0 -4C2 -12 14 -9 9 -1Q7 4 0 9Q-10 2 -10 -3C-10 -10 -3 -11 0 -4Z', color);
  path(c, 'M-7 -3Q-7 -6 -4 -6', null, 'rgba(255,255,255,.85)', 1.8);
  c.restore();
}
export function paw(c, x, y, r, color = COCOA) {
  c.save();
  c.translate(x, y);
  c.scale(r / 12, r / 12);
  for (let i = 0; i < 4; i++)
    ellipse(c, -9 + i * 6, Math.abs(i - 1.5) === 1.5 ? -3 : -8, 2.4, 3.7, color, null, 0, (i - 1.5) * 0.36);
  path(c, 'M0 0C4 -1 12 9 6 10Q2 9 0 9Q-7 12 -8 8Q-9 5 -3 1Q-2 0 0 0Z', color);
  c.restore();
}
export function layer(width = 1080, height = 1920, scale = 2) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.lineJoin = ctx.lineCap = 'round';
  return ctx;
}
export function tint(c, y, end, ...colors) {
  const gradient = c.createLinearGradient(0, y, 0, end);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}
export function shadow(c, x, y, w, h, alpha = 0.15) {
  ellipse(c, x, y, w, h, 'rgba(87,46,19,' + alpha + ')');
}
export function sheet(c, x, y, w, h, r = 12, fill = '#fffaf0ed', ink = '#73452f', line = 1.2) {
  rect(c, x, y + 3, w, h, r, 'rgba(111,65,19,.16)');
  rect(c, x, y, w, h, r, fill, ink, line);
}
