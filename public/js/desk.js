import { RoomClient, id } from './client.js';
import { OPTIONS, SCENES, mmss, raceStatus, elapsedOf } from './catalog.js';
import { giftSrc } from './gifts.js';
import { Sound, uploadSong } from './sound.js';
import { bindRecorder } from './recorder.js';
import { bindDyHub } from './dyhub.js';
import {
  $,
  $$,
  tag,
  img,
  avatar,
  icon,
  setIcon,
  button,
  fillTray,
  notify,
  monitor,
  messenger,
  bindComment,
  download,
} from './ui.js';

const client = new RoomClient();
const sound = new Sound(client, (msg) => notify(msg, true));
bindRecorder(sound);
monitor(client);
bindDyHub(client);
const send = messenger(client);
const control = (action, more = {}) => send({ type: 'control', action, ...more });
const music = (action, more = {}) => send({ type: 'music', action, ...more });
const fallback = () => ({ id: 'local-' + id(), name: '小饼干', skin: 'cocoa' });
let selected = fallback(),
  list = 'library',
  feed = 'log',
  currentActor = '',
  listStamp = '',
  feedStamp = '',
  wasCleared = false;
const state = () => client.state;
function actor() {
  const p = state()?.people.find((p) => p.id === selected.id) || selected;
  return { id: p.id, name: p.name, skin: p.skin };
}
function comment(text) {
  return send({ type: 'comment', actor: actor(), text });
}
function select(p) {
  selected = p;
  drawIdentity();
}
function drawIdentity() {
  const p = state()?.people.find((p) => p.id === selected.id) || selected;
  const sig = [p.id, p.name, p.skin, p.ribbon, p.form].join('|');
  if (sig !== currentActor) {
    $('#avatar').replaceChildren(avatar(p));
    $('#who').textContent = p.name;
    $('#identity').title = p.name + ' · 切换观众';
    currentActor = sig;
  }
  const n = state()?.people.find((v) => v.id === p.id)?.tickets || 0;
  $('#ticket-count').textContent = (n ? '点歌票 × ' + n + ' · ' : '') + '模拟礼物，无需付款';
}
fillTray(async (gift) => {
  const result = await send({ type: 'gift', actor: actor(), gift });
  if (gift === 'ticket' && result) {
    $('#comment').value = '点歌 ';
    $('#comment').focus();
    notify('已获得点歌票，输入歌名或在歌单中选歌');
  }
});
bindComment(comment);
$$('[data-like]').forEach(
  (b) => (b.onclick = () => send({ type: 'like', count: +b.dataset.like, actor: actor() })),
);
$('#crowd').onclick = () => control('crowd');
$('#tour').onclick = async () => {
  const starting = !state()?.tour;
  if ((await control(starting ? 'tour' : 'stopTour')) && starting && !sound.enabled)
    notify('演示已开始，点击「开启声音」可听见音乐和音效');
};
$('#pause').onclick = () => control(state()?.paused ? 'resume' : 'pause');
$('#switch').onclick = () =>
  control(state()?.scene === 'room' ? 'start' : state()?.scene === 'run' ? 'finish' : 'home');

function drawPicker() {
  const guestGrid = $('#guest-grid');
  guestGrid.replaceChildren();
  for (const p of state().people) {
    const b = button('guest-choice', p.name, () => {
      select(p);
      $('#picker').close();
    });
    b.setAttribute('aria-pressed', selected.id === p.id);
    b.append(avatar(p), tag('span', '', p.name));
    guestGrid.append(b);
  }
}
$('#identity').onclick = () => {
  if (state()) {
    drawPicker();
    $('#picker').showModal();
  }
};
$('#new-guest').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('#new-name').value.trim();
  if (!name) return;
  const p = { id: 'local-' + id(), name, skin: $('#new-skin').value };
  if (await send({ type: 'join', actor: p })) {
    select(p);
    $('#picker').close();
    $('#new-name').value = '';
  }
};
$$('[data-close]').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
$('#settings').onclick = () => {
  if (!state()) return;
  for (const [key, value] of Object.entries(state().settings)) {
    const field = $('#pref-form').elements.namedItem(key);
    if (typeof value === 'boolean') field.checked = value;
    else field.value = value;
  }
  $('#preferences').showModal();
};
$('#pref-form').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const changes = {};
  for (const [key, value] of Object.entries(OPTIONS)) {
    const input = form.elements.namedItem(key);
    changes[key] = typeof value === 'boolean' ? input.checked : input.valueAsNumber;
  }
  if (await send({ type: 'settings', changes })) {
    $('#preferences').close();
    notify('场景设置已保存');
  }
};
$('#clear-likes').onclick = async () => {
  if (await control('clearLikes')) $('#preferences').close();
};
$('#clear-all').onclick = () => {
  $('#confirm').returnValue = 'cancel';
  $('#confirm').showModal();
};
$('#confirm').addEventListener('close', async () => {
  if ($('#confirm').returnValue !== 'ok') return;
  if (await control('clear')) {
    wasCleared = true;
    select(fallback());
    $('#comment').value = '';
    $('#preferences').close();
    notify('已开始新场次');
  }
});

$('#copy').onclick = async () => {
  const url = location.origin + '/stage';
  try {
    await navigator.clipboard.writeText(url);
    notify('已复制纯净画面地址');
  } catch {
    notify('采集地址　' + url);
  }
};
$('#expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('.viewport').requestFullscreen();
  } catch {
    notify('当前浏览器不支持全屏，请使用纯净画面', true);
  }
};
$('#save').onclick = async () => {
  const snapshot = state();
  if (!snapshot) return;
  const time = client.now();
  const button = $('#save');
  button.disabled = true;
  try {
    const [{ loadArt }, { createRenderer }] = await Promise.all([import('./gifts.js'), import('./render.js')]);
    const c = tag('canvas'),
      render = createRenderer(c, await loadArt());
    render(snapshot, time);
    const blob = await new Promise((resolve) => c.toBlob(resolve));
    if (!blob) throw new Error('PNG encoding failed');
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    download('团团放送局-' + Date.now() + '.png', url);
  } catch {
    notify('截图失败，请重试或使用纯净画面截图', true);
  } finally {
    button.disabled = false;
  }
};
$('#export').onclick = () => {
  if (!state()) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(state(), null, 2)], { type: 'application/json' }));
  download('放送记录-' + Date.now() + '.json', url);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
$('#sound').onclick = async () => {
  try {
    const on = await sound.toggle();
    const button = $('#sound');
    button.setAttribute('aria-pressed', on);
    button.setAttribute('aria-label', on ? '关闭声音' : '开启声音');
    button.replaceChildren(
      icon(on ? 'volume-2' : 'volume-x'),
      tag('span', 'desktop', on ? '声音已开' : '开启声音'),
    );
    $('#volume').hidden = !on;
  } catch {
    notify('请允许当前页面播放声音', true);
  }
};
$('#volume').oninput = (e) => sound.setVolume(e.target.valueAsNumber / 100);
$('#upload').onclick = () => $('#file').click();
$('#file').onchange = async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  $('#upload').disabled = true;
  let ok = 0,
    issues = [];
  for (const file of files) {
    try {
      await uploadSong(file);
      ok++;
    } catch (error) {
      issues.push(error.message);
    }
  }
  $('#upload').disabled = false;
  if (issues.length) notify('导入 ' + ok + ' 首。' + issues[0], true);
  else if (ok) notify('已导入 ' + ok + ' 首本地歌曲');
  setList('library');
  $('#songs').scrollTop = 0;
};
$('#play').onclick = () => {
  const m = state()?.music;
  if (!m) return;
  if (!m.current) music('add', { song: state().library[0].id });
  else music(m.paused ? 'play' : 'pause');
};
$('#skip').onclick = () => music('skip');
function setList(key) {
  list = key;
  $$('[data-list]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.list === key));
  $('#searchBtn').hidden = key !== 'library';
  if (key !== 'library') {
    $('#search').hidden = true;
    $('#search').value = '';
  }
  listStamp = '';
  if (state()) drawMusic(state());
}
$$('[data-list]').forEach((b) => (b.onclick = () => setList(b.dataset.list)));
$('#searchBtn').onclick = () => {
  const input = $('#search');
  input.hidden = !input.hidden;
  input.value = '';
  if (!input.hidden) input.focus();
  if (state()) drawMusic(state());
};
$('#search').oninput = () => drawMusic(state());
async function chooseTrack(song) {
  if ($('#comment').value.trim().startsWith('点歌')) {
    if (await comment('点歌 ' + song.title)) $('#comment').value = '';
  } else if ((await music('add', { song: song.id })) && !sound.enabled)
    notify('已加入播放，点击「开启声音」可听见音乐');
}
function drawMusic(s) {
  const m = s.music,
    track = s.library.find((t) => t.id === m.current?.id);
  const playing = !!track && !m.paused;
  $('#disc').classList.toggle('spin', playing && !s.paused);
  $('#playing').textContent = track?.title || '等待点歌';
  $('#requester').textContent = track
    ? m.paused || s.paused
      ? '已暂停'
      : '点播人 · ' + m.current.name
    : '从歌单中添加一首歌';
  setIcon('#play', playing ? 'pause' : 'play');
  $('#play').title = playing ? '暂停歌曲' : '播放歌曲';
  $('#play').setAttribute('aria-label', $('#play').title);
  $('#skip').disabled = !track;
  $('#song-count').textContent = s.library.length;
  $('#queue-count').textContent = m.queue.length;
  const query = $('#search').value.trim().toLowerCase();
  const stamp = JSON.stringify([
    list,
    query,
    s.library.map((t) => t.id),
    m.queue.map((t) => t.key),
    m.current?.key,
  ]);
  if (listStamp === stamp) return;
  listStamp = stamp;
  const songs = $('#songs'),
    old = songs.scrollTop;
  songs.replaceChildren();
  const items = list === 'library' ? s.library.filter((t) => t.title.toLowerCase().includes(query)) : m.queue;
  items.forEach((entry, index) => {
    const isSong = list === 'library';
    const data = isSong ? entry : s.library.find((t) => t.id === entry.id);
    const row = tag('div', 'song');
    const indexText = tag('span', 'rank', String(index + 1).padStart(2, '0'));
    if (isSong && m.current?.id === data.id) indexText.replaceChildren(icon('audio-lines'));
    const trigger = button('plain square', isSong ? '点播 ' + data.title : '移除 ' + data.title, () =>
      isSong ? chooseTrack(data) : music('remove', { key: entry.key }),
    );
    trigger.append(icon(isSong ? 'plus' : 'x'));
    const title = tag('span', 'song-name', data.title);
    title.title = data.title;
    row.append(indexText, title, tag('span', 'list-time', isSong ? mmss(data.duration) : entry.name));
    if (!isSong && index > 0) {
      const promote = button('plain square', '下一首播放 ' + data.title, () =>
        music('promote', { key: entry.key }),
      );
      promote.append(icon('arrow-up-right'));
      row.append(promote);
    }
    row.append(trigger);
    songs.append(row);
  });
  if (!items.length) songs.append(tag('p', 'empty', list === 'queue' ? '还没有待播歌曲' : '没找到这首歌'));
  songs.scrollTop = old;
}
$$('[data-feed]').forEach(
  (btn) =>
    (btn.onclick = () => {
      feed = btn.dataset.feed;
      $$('[data-feed]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.feed === feed));
      feedStamp = '';
      if (state()) drawFeed(state());
    }),
);
const logIcons = {
  song: 'music',
  like: 'heart',
  join: 'user-round-plus',
  comment: 'message-circle',
  scene: 'flag',
  system: 'radio',
};
function logRow(item) {
  const row = tag('div', 'log log-' + item.kind);
  row.dataset.row = 'log-' + item.key;
  const art = item.gift ? img(giftSrc[item.gift]) : tag('span', 'mini');
  if (!item.gift) art.append(icon(logIcons[item.kind] || 'gift'));
  row.append(
    art,
    tag('span', 'log-name', item.name),
    tag('span', 'log-text', item.text),
    tag('span', 'log-time', mmss(Math.floor(item.at / 1000) * 1000)),
  );
  return row;
}
function personRow(row, p, leader) {
  if (!row) {
    const id = p.id;
    row = button('person', '聚焦 ' + p.name, async () => {
      const current = state().people.find((t) => t.id === id);
      if (!current) return;
      select(current);
      await control('focus', { target: id });
    });
    row.dataset.row = 'person-' + id;
  }
  const identity = JSON.stringify([p.name, p.skin, p.form, p.ribbon, leader]);
  if (row.dataset.appearance !== identity) {
    row.dataset.appearance = identity;
    row.title = '聚焦 ' + p.name;
    row.setAttribute('aria-label', row.title);
    row.replaceChildren(avatar(p), tag('span', 'name', p.name));
    if (leader) row.append(icon('crown'));
    row.append(tag('span', 'caption'), icon('eye'));
  }
  const caption = row.querySelector('.caption');
  const next = p.score + ' 赞 · ' + p.cheers + ' 次加油';
  if (caption.textContent !== next) caption.textContent = next;
  return row;
}
// Reuse stable rows so one like does not discard every avatar, listener and keyboard focus.
function drawFeed(s) {
  const count = $('#guest-count');
  if (count.textContent !== String(s.people.length)) count.textContent = String(s.people.length);
  const stamp = feed + '-' + s.rev;
  if (feedStamp === stamp) return;
  feedStamp = stamp;
  const panel = $('#feed'),
    old = panel.scrollTop;
  const switched = panel.dataset.view !== feed;
  if (switched) {
    panel.dataset.view = feed;
    panel.setAttribute('aria-label', feed === 'log' ? '最近的互动记录' : '本场观众');
  }
  const before = [...panel.children],
    current = new Map(before.map((el) => [el.dataset.row, el]));
  const focus = panel.contains(document.activeElement) ? document.activeElement : null;
  const anchor =
    !switched && old > 0 && feed === 'log'
      ? before.find((e) => e.getBoundingClientRect().bottom > panel.getBoundingClientRect().top)
      : null;
  const anchorTop = anchor?.offsetTop;
  let rows;
  if (feed === 'log') rows = s.log.map((item) => current.get('log-' + item.key) ?? logRow(item));
  else {
    const sorted = s.people
      .slice()
      .sort(
        (a, b) =>
          Number(b.id === s.leader) - Number(a.id === s.leader) || b.score - a.score || b.cheers - a.cheers,
      );
    rows = sorted.map((p) => personRow(current.get('person-' + p.id), p, p.id === s.leader));
    if (!rows.length) rows.push(tag('p', 'empty', '发送「加入」让第一位观众上场'));
  }
  const desired = new Set(rows);
  for (const el of before) if (!desired.has(el)) el.remove();
  let next = panel.firstElementChild;
  for (const el of rows) {
    if (el !== next) panel.insertBefore(el, next);
    next = el.nextElementSibling;
  }
  if (focus?.isConnected && document.activeElement !== focus) focus.focus({ preventScroll: true });
  panel.scrollTop = switched ? 0 : anchor?.isConnected ? old + anchor.offsetTop - anchorTop : old;
}
function update() {
  const s = state();
  if (!s) return;
  const room = s.scene === 'room';
  if (!currentActor && s.people.length && !wasCleared) selected = s.people[0];
  drawIdentity();
  $('#scene-title').textContent = SCENES[s.scene];
  const symbol = $('#scene-heading .icon use');
  const shape = '/art/controls.svg#' + (room ? 'house' : s.scene === 'run' ? 'flag' : 'camera');
  if (symbol.getAttribute('href') !== shape) symbol.setAttribute('href', shape);
  $('#headcount').textContent = s.people.length + ' 人';
  $('#crowd').disabled = s.people.length >= 33;
  setIcon('#pause', s.paused ? 'play' : 'pause');
  $('#pause').title = s.paused ? '继续放送' : '暂停放送';
  $('#pause').setAttribute('aria-label', $('#pause').title);
  setIcon('#tour', s.tour ? 'square' : 'play', s.tour ? '结束演示' : '45 秒演示');
  $('#tour').disabled = !room && !s.tour;
  $('#switch').disabled = room && s.tour;
  setIcon(
    '#switch',
    room ? 'flag' : s.scene === 'run' ? 'camera' : 'house',
    room ? '去跑操' : s.scene === 'run' ? '合影回场' : '回客厅',
  );
  $('#progress-label').textContent = room ? '本轮点赞' : s.scene === 'run' ? '跑操进度' : '合影留念';
  $('#progress').setAttribute('aria-label', $('#progress-label').textContent);
  drawMusic(s);
  drawFeed(s);
  sound.sync();
  tick();
}
function tick() {
  const s = state();
  if (!s) return;
  const now = client.now(),
    progress = $('#progress');
  const race = raceStatus(s, now);
  if (s.scene === 'room') {
    progress.max = s.settings.target;
    progress.value = s.likes;
    $('#score').textContent = s.likes.toLocaleString() + ' / ' + s.settings.target.toLocaleString();
  } else {
    progress.max = 1;
    progress.value = race.fraction;
    $('#score').textContent =
      s.scene === 'finish' ? mmss(s.race.leave - now) + ' 后回场' : race.percent + '% · ' + mmss(race.left);
  }
  const track = s.library.find((t) => t.id === s.music.current?.id);
  $('#song-progress').value = track ? Math.min(1, elapsedOf(s.music, now) / track.duration) : 0;
}
client.addEventListener('update', update);
client.addEventListener('connection', () => {
  // A restarted service can reuse the old sequence numbers.
  if (client.connected) $('#feed').replaceChildren();
  listStamp = '';
  feedStamp = '';
  sound.sync();
});
setInterval(tick, 200);
