import { RoomClient, id } from './client.js';
import { SCENES } from './catalog.js';
import { $, monitor, messenger, notify, avatar, tag, bindComment, fillTray } from './ui.js';

const requested = new URLSearchParams(location.search).get('lang');
const english = requested === 'en' || (requested !== 'zh' && /^en\b/i.test(navigator.language));
const scenes = english ? { room: 'Living room', run: 'Tulip run', finish: 'Team photo' } : SCENES;
if (english) {
  document.documentElement.lang = 'en';
  document.title = 'Tulip Live · Audience';
  $('iframe').title = 'Stage preview';
  $('.viewer').setAttribute('aria-label', 'Audience controls');
  $('.brand').lastChild.textContent = 'Audience';
  $('#heart').lastChild.textContent = 'Like +10';
  $('#name').placeholder = 'Nickname';
  $('#name').setAttribute('aria-label', 'Nickname');
  $('#skin').setAttribute('aria-label', 'Bear');
  $('#comment').placeholder = 'Say something…';
  $('#comment').setAttribute('aria-label', 'Comment');
  $('#songs').setAttribute('aria-label', 'Choose a song');
  const labels = {
    '#status': 'Connecting…',
    '#info': 'Waiting for the show',
    '#join button': 'Join',
    '#skin [value=cocoa]': 'Brown',
    '#skin [value=milk]': 'White',
    '#rename': 'Rename',
    '#comment-form button': 'Send',
    '#request': 'Request',
    '.tray-heading h2': 'Practice gifts',
    '.tray-heading .caption': 'Local only · No payments',
    '#latest': 'Enter a nickname and join to see your bear on stage.',
  };
  for (const [selector, text] of Object.entries(labels)) $(selector).textContent = text;
  // Translate the labels only. The event parser still expects the original commands.
  const shortcuts = { 加油: 'Cheer', 跳舞: 'Dance', 领跑: 'Lead', 点歌: 'Song' };
  for (const button of document.querySelectorAll('[data-say]')) {
    button.title = button.dataset.say;
    button.textContent = shortcuts[button.dataset.say] ?? button.dataset.say;
  }
}
const room = new RoomClient();
monitor(room);
if (english) {
  room.addEventListener('connection', () => {
    $('#status').textContent = room.connected ? 'Connected' : 'Reconnecting…';
  });
}
const send = messenger(room);
const uid = sessionStorage.getItem('tulip-person') || 'seat-' + id();
sessionStorage.setItem('tulip-person', uid);
let actor = null,
  editing = false,
  joined = false;
function me() {
  return room.state?.people.find((p) => p.id === uid);
}
function input() {
  const name = $('#name').value.trim();
  if (!name) {
    $('#name').focus();
    notify(english ? 'Enter a nickname first.' : '先输入你的昵称', true);
    return null;
  }
  return { id: uid, name, skin: $('#skin').value };
}
function setMe(p) {
  actor = { id: uid, name: p.name, skin: p.skin };
  editing = false;
  joined = true;
  $('#name').value = p.name;
  $('#skin').value = p.skin;
  $('#name-label').textContent = p.name;
  $('#head').replaceChildren(avatar(p));
  $('#join').hidden = true;
  $('#me').hidden = false;
}
async function interact(type, data = {}) {
  const who = actor && !editing ? actor : input();
  if (!who) return;
  const result = await send({ type, actor: who, ...data });
  if (result) {
    $('#latest').textContent = result.text;
    if (type !== 'like' && type !== 'comment') setMe(who);
  }
  return result;
}
$('#join').onsubmit = (e) => {
  e.preventDefault();
  interact('join');
};
$('#heart').onclick = () => interact('like', { count: 10 });
$('#rename').onclick = () => {
  editing = true;
  $('#me').hidden = true;
  $('#join').hidden = false;
  $('#name').focus();
  $('#skin').disabled = true;
  $('#join button').textContent = english ? 'Save' : '保存';
};
bindComment((text) => interact('comment', { text }), english);
$('[data-say="点歌"]').addEventListener('click', () => {
  $('#pick-song').hidden = false;
});
$('#request').onclick = async () => {
  if (await interact('comment', { text: '点歌 ' + $('#songs').value })) {
    $('#pick-song').hidden = true;
    $('#comment').value = '';
  }
};
fillTray(async (gift) => {
  if (await interact('gift', { gift })) {
    if (gift === 'ticket') $('#pick-song').hidden = false;
  }
});
if (english) {
  const actions = {
    love: 'Duet', shades: 'Groove', ticket: 'Song pass', belly: 'Giggle',
    swap: 'Restyle', magic: 'Transform', banana: 'Slip', outfit: 'Dress up',
    solo: 'Solo', lead: 'Lead', hook: 'Hanger', save: 'Rescue',
  };
  for (const gift of document.querySelectorAll('[data-gift]')) {
    const action = actions[gift.dataset.gift];
    if (!action) continue;
    gift.querySelector('strong').textContent = action;
    gift.setAttribute('aria-label', action + ' · ' + gift.querySelector('small').textContent);
  }
}
room.addEventListener('update', () => {
  const s = room.state,
    p = me();
  if (p && !editing) setMe(p);
  if (!p && joined) {
    joined = false;
    editing = false;
    actor = null;
    $('#me').hidden = true;
    $('#join').hidden = false;
    $('#skin').disabled = false;
    $('#join button').textContent = english ? 'Join' : '加入';
    $('#latest').textContent = english ? 'A new show has started. Join again.' : '新场次已开始，可以重新加入';
  }
  $('#info').textContent = scenes[s.scene] + ' · ' + s.people.length + (english ? ' on stage' : ' 人');
  $('#tickets').textContent = s.settings.ticket
    ? (english ? 'Passes × ' : '点歌票 × ') + (p?.tickets ?? 0)
    : english ? 'Free requests' : '自由点歌';
  const songs = $('#songs');
  if (songs.options.length !== s.library.length)
    songs.replaceChildren(...s.library.map((t) => tag('option', '', t.title)));
});
