import { RoomClient, id } from './client.js';
import { SCENES } from './catalog.js';
import { $, monitor, messenger, notify, avatar, tag, bindComment, fillTray } from './ui.js';

const room = new RoomClient();
monitor(room);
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
    notify('先输入你的昵称', true);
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
  $('#join button').textContent = '保存';
};
bindComment((text) => interact('comment', { text }));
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
    $('#join button').textContent = '加入';
    $('#latest').textContent = '新场次已开始，可以重新加入';
  }
  $('#info').textContent = SCENES[s.scene] + ' · ' + s.people.length + ' 人';
  $('#tickets').textContent = s.settings.ticket ? '点歌票 × ' + (p?.tickets ?? 0) : '自由点歌';
  const songs = $('#songs');
  if (songs.options.length !== s.library.length)
    songs.replaceChildren(...s.library.map((t) => tag('option', '', t.title)));
});
