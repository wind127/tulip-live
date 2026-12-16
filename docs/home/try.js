// This sample lives in the current tab. It never talks to a running local studio.
import { LiveRoom } from '../../src/engine.mjs';
import { clean } from '../../src/inputs.mjs';
import { createRenderer } from '../../public/js/render.js';
import { giftSrc } from '../../public/js/gifts.js';
import { SCENES } from '../../public/js/catalog.js';
import { makeScore } from '../../public/js/score.js';
import { bear } from '../../public/js/bear.js';
import { path, line } from '../../public/js/paint.js';

const el = (id) => document.getElementById(id);
const screen = el('stage');
const nickname = el('name');
const notice = el('notice');
const motion = el('motion');

function say(text, warning = false) {
  notice.classList.toggle('warn', warning);
  notice.textContent = text;
}

function team() {
  const c = el('team').getContext('2d');
  c.scale(2, 2);
  c.lineCap = 'round';
  for (let j = 0; j < 7; j++) {
    const x = 43 + j * 82;
    const y = 92 - 0.00005 * x * x;
    line(c, x - 40, y - 25, x - 31, y - 26, '#ffeab0', 2.5);
    line(c, x - 34, y - 19, x - 28, y - 20, '#ffeab0', 2);
    bear(c, x, y, 62, {
      seed: j,
      clock: 925,
      outfit: 1,
      mode: 'run',
      look: 0.7,
      lead: j === 6,
      skin: j % 2 ? 'cocoa' : 'milk',
    });
  }
  path(c, 'M-5 99Q280 104 600 82', null, '#fff4d0', 3);
}

async function load() {
  const art = { logo: el('logo'), room: el('room'), field: el('field') };
  for (const [id, src] of Object.entries(giftSrc)) {
    const icon = new Image();
    icon.src = src;
    art[id] = icon;
  }
  await Promise.all(Object.values(art).map((img) => img.decode()));
  return art;
}

function start(art) {
  const render = createRenderer(screen, art);
  let now = 0;
  const game = new LiveRoom({ clock: () => now, settings: { duration: 30 } });
  const { s } = game;
  const send = (event) => game.dispatch(event);
  const control = (action) => send({ type: 'control', action });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let lastScene,
    lastTime,
    pending,
    visible = true;
  // Only an explicit song request can create a speaker. The clip is synthesized
  // from the same original score as the desk, with no media URL or autoplay.
  let context, track, voice;
  const music = el('song');
  const stopSong = () => {
    if (!voice) return;
    voice.onended = null;
    voice.stop();
    voice.disconnect();
    voice = null;
    if (s.music.current) send({ type: 'music', action: 'skip' });
    music.classList.remove('playing');
    music.querySelector('span').textContent = '点歌';
    music.title = '点播《郁金香跑操》，点击后有声';
  };
  const playSong = () => {
    context ??= new AudioContext();
    const ready = context.resume();
    if (!track) {
      const data = makeScore('tulips');
      track = context.createBuffer(1, data.length, 24000);
      track.copyToChannel(data, 0);
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0.3;
    source.buffer = track;
    source.connect(gain).connect(context.destination);
    source.onended = () => {
      if (source !== voice) return;
      stopSong();
      show();
    };
    source.start();
    voice = source;
    music.classList.add('playing');
    music.querySelector('span').textContent = '停歌';
    music.title = '停止播放《郁金香跑操》';
    ready.catch(() => {
      if (source === voice) {
        stopSong();
        say('浏览器未允许播放声音，其他互动可以继续。', true);
        show();
      }
    });
  };
  let photoRound = 0;
  const photo = () => {
    photoRound = s.completed;
    const download = document.createElement('a');
    download.href = screen.toDataURL('image/png');
    download.download = '团团放送局-跑操合影.png';
    download.textContent = '保存合影 PNG';
    notice.append('  ', download);
  };

  const show = () => {
    game.advance();
    if (voice && !s.music.current) stopSong();
    const scene = s.scene;
    render(s);
    if (scene === lastScene && (scene !== 'finish' || photoRound === s.completed)) return;
    el('scene').textContent = SCENES[scene];
    screen.setAttribute('aria-label', SCENES[scene] + '，' + s.people.length + ' 人');
    if (scene === 'finish') {
      say((game.find(s.leader)?.name || '大家') + '，冲线啦！');
      photo();
    }
    if (scene === 'room' && lastScene === 'finish' && notice.querySelector('a')) {
      notice.firstChild.textContent = '回到客厅啦！';
    }
    lastScene = scene;
  };

  const loop = (time) => {
    pending = undefined;
    if (paused || document.hidden || !visible) return;
    if (lastTime === undefined) lastTime = time;
    if (time - lastTime >= 1000 / 30 - 1) {
      now += time - lastTime;
      lastTime = time;
      show();
    }
    pending = requestAnimationFrame(loop);
  };
  const schedule = () => {
    if (pending !== undefined) cancelAnimationFrame(pending);
    lastTime = undefined;
    if (!paused && visible && !document.hidden) pending = requestAnimationFrame(loop);
    motion.querySelector('span').textContent = paused ? '播放' : '暂停';
    motion.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
  };
  motion.addEventListener('click', () => {
    paused = !paused;
    if (paused && voice) {
      stopSong();
      show();
    }
    schedule();
  });
  reduce.addEventListener('change', () => {
    paused = reduce.matches;
    schedule();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSong();
    schedule();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(screen);

  function interact(command) {
    if (command === 'song' && voice) {
      stopSong();
      if (!notice.querySelector('a')) say('已停止播放。再点一次「点歌」可重新试听。');
      show();
      return;
    }
    let name;
    try {
      name = clean(nickname.value, 12, '昵称');
      nickname.removeAttribute('aria-invalid');
    } catch (error) {
      say(error.message, true);
      nickname.setAttribute('aria-invalid', 'true');
      nickname.focus();
      return;
    }
    const actor = { id: 'guest', skin: 'milk', name };
    const comment = (text) => send({ type: 'comment', actor, text });
    if (s.scene === 'finish' || (s.scene === 'run' && ['dance', 'song'].includes(command))) control('home');
    if (!game.find(actor.id) || command === 'join') comment('加入');
    if (command === 'join') {
      if (s.scene === 'room') send({ type: 'control', action: 'focus', target: actor.id });
      say(name + ' 已加入，试试双熊跳舞或带队跑操。');
    } else if (command === 'song') {
      try {
        playSong();
        send({ type: 'gift', gift: 'ticket', actor });
        comment('点歌 郁金香跑操');
        say(name + ' 用一张模拟人气票点了《郁金香跑操》。');
      } catch {
        stopSong();
        say('无法播放这首歌，请试试新版 Edge 或 Chrome。', true);
      }
    } else if (command === 'dance') {
      comment('跳舞');
      say(name + ' 让双熊跳起了舞。下一站去操场！');
    } else {
      const alreadyRunning = s.scene === 'run';
      if (!alreadyRunning) {
        control('crowd');
        send({ type: 'like', actor, count: s.settings.target - s.likes });
      }
      if (alreadyRunning && s.leader === actor.id && command === 'lead') comment('换装');
      comment('领跑');
      say(name + ' 带队，33 人同跑。再点一次可全队换装。');
      if (command === 'finish') {
        now += s.race.end - s.now + 550;
      }
    }
    // Make the first visible frame useful even with reduced motion or a paused clock.
    if (command !== 'finish') now += 500;
    show();
    screen.setAttribute(
      'aria-label',
      SCENES[s.scene] + '，' + name + ' 已加入，共 ' + s.people.length + ' 人',
    );
    schedule();
  }

  el('nick').addEventListener('submit', (e) => {
    e.preventDefault();
    interact('join');
  });
  for (const id of ['song', 'dance', 'lead', 'finish']) el(id).addEventListener('click', () => interact(id));
  for (const id of ['join', 'song', 'dance', 'lead', 'finish', 'larger', 'motion']) el(id).disabled = false;
  nickname.addEventListener('focus', () => nickname.select());
  send({ type: 'gift', actor: s.people[0], gift: 'love' });
  now = 780;
  show();
  say('换上你的昵称，试试带队跑操。点歌后有声音。');
  schedule();
}

team();
load()
  .then(start)
  .catch(() => say('画面未能载入，请重新下载试玩页，用新版 Edge 或 Chrome 打开。', true));
