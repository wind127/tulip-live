import { bear } from './bear.js';
import { GIFTS } from './catalog.js';
import { giftSrc } from './gifts.js';

export const $ = (s) => document.querySelector(s);
export const $$ = (s) => Array.from(document.querySelectorAll(s));
export function tag(type, cls = '', value) {
  const el = document.createElement(type);
  if (cls) el.className = cls;
  if (value !== undefined) el.textContent = value;
  return el;
}
export function icon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '/art/controls.svg#' + key);
  svg.append(use);
  return svg;
}
export function setIcon(target, key, label) {
  const el = typeof target === 'string' ? $(target) : target;
  if (el.dataset.symbol === key && el.dataset.label === String(label)) return;
  el.dataset.symbol = key;
  el.dataset.label = String(label);
  el.replaceChildren(icon(key));
  if (label) el.append(label);
}
export function button(cls, title, handler) {
  const result = tag('button', cls);
  result.type = 'button';
  result.title = title;
  result.setAttribute('aria-label', title);
  result.addEventListener('click', handler);
  return result;
}
export function img(src, cls = '') {
  const o = tag('img', cls);
  o.src = src;
  o.alt = '';
  o.draggable = false;
  return o;
}
const cache = new Map();
export function avatar(p) {
  const key = [p.skin, p.ribbon, p.form].join('/');
  if (!cache.has(key)) {
    const c = tag('canvas');
    c.width = c.height = 96;
    const ctx = c.getContext('2d');
    ctx.lineCap = ctx.lineJoin = 'round';
    bear(ctx, 48, 125, 116, {
      skin: p.skin,
      form: p.form,
      ribbon: p.ribbon,
      clock: 500,
      seed: 3,
      small: true,
      noShadow: true,
    });
    if (cache.size < 64) cache.set(key, c.toDataURL());
  }
  return img(cache.get(key), 'face ' + p.skin);
}
export function selectRole(id, guest) {
  $(id).replaceChildren(avatar(guest));
}
export function fillTray(onGift) {
  for (const g of GIFTS) {
    const item = button('gift', g.name + ' · ' + g.help, async () => {
      item.classList.remove('active');
      requestAnimationFrame(() => item.classList.add('active'));
      setTimeout(() => item.classList.remove('active'), 420);
      await onGift(g.id);
    });
    item.dataset.gift = g.id;
    item.append(img(giftSrc[g.id]), tag('strong', '', g.action), tag('small', '', g.name));
    $('#gifts').append(item);
  }
}
let noticeTimer;
export function notify(msg, error = false) {
  const el = $('#notice');
  el.classList.toggle('error', error);
  el.hidden = false;
  el.textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (el.hidden = true), error ? 4000 : 2200);
}
export function monitor(client) {
  $$('[data-icon]').forEach((p) => p.replaceWith(icon(p.dataset.icon)));
  client.addEventListener('connection', () => {
    const state = $('#status');
    state.classList.toggle('up', client.connected);
    state.textContent = client.connected ? '本机已连接' : '正在重连';
    if (!client.connected) notify('连接中断，正在自动重连', true);
  });
}
export function messenger(client) {
  return async (req) => {
    if (!client.connected) {
      notify('本机服务尚未连接', true);
      return null;
    }
    try {
      return await client.send(req);
    } catch (e) {
      notify(e.message, true);
      return null;
    }
  };
}
export function bindComment(send, english = false) {
  const input = $('#comment');
  $('#comment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if (await send(text)) {
      if (input.value.trim() === text) input.value = '';
    }
  });
  $$('[data-say]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const text = btn.dataset.say;
      if (text === '点歌') {
        input.value = '点歌 ';
        input.focus();
        notify(english ? 'Add a song title or choose from the list.' : '输入歌名后发送，或从歌单选择');
      } else send(text);
    }),
  );
}
export function download(file, url) {
  const a = tag('a');
  a.href = url;
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
}
