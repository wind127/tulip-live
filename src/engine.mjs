import {
  CAPACITY,
  GIFT,
  FORMS,
  OUTFITS,
  ORIGINALS,
  OPTIONS,
  QUEUE_LIMIT,
  demoActor,
  elapsedOf,
} from '../public/js/catalog.js';
import { validate, ensure, InputError } from './inputs.mjs';

const DURATION = {
  love: 7800,
  shades: 7200,
  belly: 6000,
  solo: 7000,
  banana: 4200,
  magic: 2600,
  outfit: 3000,
  hook: 30000,
};
const KEYWORDS = new Map([
  ['跳舞', 'love'],
  ['墨镜', 'shades'],
  ['变身', 'magic'],
  ['换装', 'outfit'],
  ['领跑', 'lead'],
  ['出列', 'solo'],
  ['香蕉皮', 'banana'],
  ['摸肚子', 'belly'],
  ['上衣架', 'hook'],
  ['心疼', 'save'],
]);
const emptyMusic = () => ({ current: null, queue: [], paused: false, since: 0, position: 0 });
const base = (settings, library) => ({
  settings: { ...OPTIONS, ...settings },
  library: [...library],
  now: 0,
  rev: 0,
  scene: 'room',
  paused: false,
  likes: 0,
  total: 0,
  completed: 0,
  people: [],
  effects: [],
  log: [],
  race: null,
  leader: '',
  focus: '',
  outfit: 0,
  hanger: null,
  music: emptyMusic(),
  tour: false,
  lastRound: null,
});
const norm = (text) => text.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
function autoSkin(id) {
  let n = 5381;
  for (const c of id) n = (n * 33 + c.charCodeAt(0)) | 0;
  return n & 1 ? 'milk' : 'cocoa';
}
function guest(actor, index, now) {
  return {
    ...actor,
    skin: actor.skin || autoSkin(actor.id),
    ribbon: index % 3 === 1,
    form: 0,
    tickets: 0,
    score: 0,
    cheers: 0,
    rounds: 0,
    entered: now,
    order: index,
  };
}
function tag(req) {
  return JSON.stringify({ ...req, id: undefined });
}

// Only the service clock moves the world forward. No animation timer may mutate it.
export class LiveRoom {
  // Only actual samples and live arrivals can rotate. Insertion order tracks activity
  // even while paused, without exposing origins or timestamps in room snapshots.
  #rotating = new Map();

  constructor({
    clock = () => performance.now(),
    settings = {},
    library = ORIGINALS,
    samples = 9,
    saveSettings,
  } = {}) {
    this.saveSettings = saveSettings;
    this.clock = clock;
    this.last = clock();
    this.s = base(settings, library);
    this.sequence = 0;
    this.receipts = new Map();
    this.steps = [];
    this.fill(samples);
    this.message(
      'system',
      '放送台',
      samples ? '已就绪 · ' + samples + ' 位示例观众' : '已就绪，等待观众加入',
    );
  }
  fill(count) {
    for (let i = 0; this.s.people.length < Math.min(CAPACITY, count); i++) {
      const actor = demoActor(i);
      if (this.find(actor.id)) continue;
      const p = guest(actor, this.s.people.length, this.s.now - 2000);
      this.s.people.push(p);
      this.#rotating.set(p.id, p);
    }
  }
  find(id) {
    return this.s.people.find((p) => p.id === id);
  }
  message(kind, name, text, meta = {}) {
    const s = this.s;
    const row = { key: ++this.sequence, at: s.now, kind, name, text, ...meta };
    s.log.unshift(row);
    s.log.length = Math.min(50, s.log.length);
    s.rev++;
    return row;
  }
  effect(kind, actor = '', extra = {}, duration = DURATION[kind] ?? 2600) {
    const s = this.s;
    s.effects.push({ key: ++this.sequence, kind, actor, start: s.now, end: s.now + duration, ...extra });
    if (s.effects.length > 24) s.effects.shift();
  }
  #makeRoom() {
    const s = this.s;
    if (s.tour) return;
    for (const p of this.#rotating.values()) {
      if (p.tickets || p.id === s.leader || p.id === s.hanger?.actor) continue;
      this.#rotating.delete(p.id);
      s.people.splice(p.order, 1);
      for (let i = p.order; i < s.people.length; i++) s.people[i].order = i;
      s.effects = s.effects.filter((e) => e.actor !== p.id && e.target !== p.id);
      return;
    }
  }
  commitActor(actor, live) {
    const s = this.s;
    let p = this.find(actor.id);
    if (!p) {
      if (live && s.people.length === CAPACITY) this.#makeRoom();
      ensure(s.people.length < CAPACITY, '本场已满 ' + CAPACITY + ' 人', 409);
      p = guest(actor, s.people.length, s.now);
      s.people.push(p);
      if (live) this.#rotating.set(p.id, p);
      this.effect('join', p.id, { name: p.name });
    } else p.name = actor.name;
    s.focus = p.id;
    return p;
  }
  dispatch(input, { live = false } = {}) {
    this.advance();
    const req = validate(input);
    const signature = req.id ? tag(req) : '';
    if (req.id && this.receipts.has(req.id)) {
      const hit = this.receipts.get(req.id);
      ensure(hit.signature === signature, '消息 ID 已被其他内容使用', 409);
      return { ...hit.result, duplicate: true };
    }
    const row = this.apply(req, live === true);
    const p = this.#rotating.get(req.actor?.id);
    if (p) {
      this.#rotating.delete(p.id);
      this.#rotating.set(p.id, p);
    }
    const result = { ok: true, rev: this.s.rev, text: row.text, key: row.key };
    if (req.id) {
      this.receipts.set(req.id, { signature, result });
      if (this.receipts.size > 8192) this.receipts.delete(this.receipts.keys().next().value);
    }
    return result;
  }
  apply(req, live = false) {
    const s = this.s;
    const { type, actor } = req;
    if (type === 'settings') {
      const next = { ...s.settings, ...req.changes };
      this.saveSettings?.(next);
      s.settings = next;
      if (s.scene === 'room' && s.likes >= s.settings.target)
        this.start(s.tour ? 30 : undefined, s.tour ? 1 : undefined);
      return this.message('system', '场景设置', '已保存设置');
    }
    if (type === 'control') return this.control(req);
    if (type === 'music') return this.music(req);
    if (type === 'like') {
      const p = this.find(actor.id);
      if (p) p.score += req.count;
      s.total += req.count;
      this.effect('like', actor.id, { count: req.count }, 1400);
      const row = this.message('like', actor.name, '点赞 +' + req.count, { actor: actor.id });
      if (s.scene === 'room') {
        s.likes += req.count;
        if (s.likes >= s.settings.target) this.start(s.tour ? 30 : undefined, s.tour ? 1 : undefined);
      }
      return row;
    }
    if (type === 'join' || (type === 'comment' && /^(加入|报到|上车|跑操|入队)$/.test(req.text))) {
      const existed = this.find(actor.id);
      const p = this.commitActor(actor, live);
      if (existed) this.effect('wave', p.id);
      return this.message(
        'join',
        p.name,
        existed ? '已经入队，打了个招呼' : '加入了' + (s.scene === 'run' ? '跑操队伍' : '双熊客厅'),
        { actor: p.id },
      );
    }
    if (type === 'comment') {
      if (req.text.startsWith('点歌')) {
        const title = req.text.slice(2).replace(/^[+:：\s]+/, '');
        ensure(title, '在「点歌」后写歌名');
        const track = s.library.find((t) => norm(t.title) === norm(title));
        ensure(track, '歌单里没有这首歌，请核对歌名', 404);
        const p = this.find(actor.id);
        ensure(!s.settings.ticket || p?.tickets > 0, '请先送一张模拟人气票', 409);
        this.checkQueue();
        const who = this.commitActor(actor, live);
        if (s.settings.ticket) who.tickets--;
        return this.queue(track, who.name, who.id);
      }
      if (req.text === '加油') {
        const p = this.commitActor(actor, live);
        p.cheers++;
        this.effect('cheer', p.id, { name: p.name });
        return this.message('comment', p.name, '为全队加油', { actor: p.id });
      }
      const gift = KEYWORDS.get(req.text);
      if (gift) return this.trigger(this.commitActor(actor, live), gift, 'comment');
      return this.message('comment', actor.name, req.text, { actor: actor.id, chat: true });
    }
    return this.trigger(this.commitActor(actor, live), req.gift, 'gift');
  }
  trigger(p, key, kind) {
    const s = this.s;
    let label = GIFT[key].action,
      extra = {};
    switch (key) {
      case 'ticket':
        p.tickets = Math.min(99, p.tickets + 1);
        label = '获得点歌票 · 余 ' + p.tickets + ' 张';
        break;
      case 'swap':
        p.ribbon = !p.ribbon;
        label = p.ribbon ? '换上蝴蝶结' : '摘下蝴蝶结';
        break;
      case 'magic':
        p.form = (p.form + 1) % FORMS.length;
        label = '变身' + FORMS[p.form];
        break;
      case 'outfit':
        s.outfit = (s.outfit + 1) % OUTFITS.length;
        label = '全员换上' + OUTFITS[s.outfit];
        break;
      case 'banana': {
        const people = s.people;
        const target = people[(p.order + 1) % people.length];
        extra.target = target.id;
        label = '香蕉皮滑到了' + target.name + '脚下';
        break;
      }
      case 'lead':
        s.leader = p.id;
        label = '成为前排领队';
        break;
      case 'hook':
        s.effects = s.effects.filter((f) => f.kind !== 'hook');
        s.hanger = { actor: p.id, end: s.now + 30000 };
        label = '衣架挑战 30 秒';
        break;
      case 'save':
        if (s.hanger) {
          s.hanger.end -= 20000;
          for (const effect of s.effects) if (effect.kind === 'hook') effect.end = s.hanger.end;
          if (s.hanger.end <= s.now) {
            s.hanger = null;
            label = '小熊被解救了';
          } else label = '衣架挑战减 20 秒';
        } else label = '给小熊一个拥抱';
        break;
      default:
        break;
    }
    this.effect(key, p.id, { name: p.name, ...extra });
    return this.message(kind, p.name, label, { actor: p.id, gift: key });
  }
  start(seconds = this.s.settings.duration, laps = this.s.settings.laps) {
    const s = this.s;
    ensure(s.scene === 'room', '当前已经在操场', 409);
    s.scene = 'run';
    s.likes = 0;
    s.hanger = null;
    s.race = { start: s.now, end: s.now + seconds * 1000, laps };
    s.effects = s.effects.filter((e) => e.kind !== 'hook');
    this.effect('start', '', {}, 1700);
    return this.message('scene', '郁金香跑操', s.people.length + ' 人同跑 · 共 ' + laps + ' 圈');
  }
  finish() {
    const s = this.s;
    ensure(s.scene === 'run', '当前没有进行中的跑操', 409);
    s.completed++;
    s.hanger = null;
    s.effects = s.effects.filter((f) => f.kind !== 'hook');
    s.scene = 'finish';
    for (const p of s.people) p.rounds++;
    s.lastRound = {
      index: s.completed,
      count: s.people.length,
      leader: s.leader,
      time: s.now - s.race.start,
      at: s.now,
      laps: s.race.laps,
    };
    s.race.end = s.now;
    s.race.leave = s.now + 6000;
    this.effect('finish', '', {}, 6000);
    return this.message('scene', '跑操合影', '第 ' + s.completed + ' 场完成，6 秒后回到客厅');
  }
  home() {
    const s = this.s;
    s.race = null;
    s.scene = 'room';
    s.likes = 0;
    s.hanger = null;
    s.effects = [];
    this.steps = [];
    s.tour = false;
    return this.message('scene', '双熊客厅', '回到客厅，本轮点赞重新计数');
  }
  control(req) {
    const s = this.s,
      name = '场控';
    switch (req.action) {
      case 'crowd':
        this.fill(req.count);
        return this.message('system', name, '已集合 ' + s.people.length + ' 位观众');
      case 'start':
        ensure(!s.tour, '请先结束演示', 409);
        return this.start();
      case 'finish':
        ensure(s.scene === 'run', '当前没有进行中的跑操', 409);
        this.steps = [];
        s.tour = false;
        return this.finish();
      case 'home':
      case 'stopTour':
        return this.home();
      case 'clear': {
        const old = this.s;
        this.s = { ...base(old.settings, old.library), rev: old.rev };
        this.#rotating.clear();
        this.steps = [];
        return this.message('system', name, '新场次已就绪');
      }
      case 'focus': {
        const p = this.find(req.target);
        ensure(p, '找不到这名观众', 404);
        s.focus = p.id;
        this.effect('wave', p.id);
        return this.message('system', p.name, '来到镜头前');
      }
      case 'pause':
      case 'resume':
        s.paused = req.action === 'pause';
        return this.message('system', name, s.paused ? '画面和音乐已暂停' : '继续放送');
      case 'clearLikes':
        s.likes = 0;
        return this.message('system', name, '本轮点赞已清零');
      case 'tour':
        return this.tour();
    }
  }
  tour() {
    const s = this.s;
    ensure(!s.tour && s.scene === 'room', '请先回到客厅', 409);
    s.tour = true;
    s.paused = false;
    this.fill(33);
    const guestAt = (i) => {
      const { id, name, skin } = s.people[i];
      return { id, name, skin };
    };
    const action = (time, gift, index) => ({
      at: s.now + time * 1000,
      req: { type: 'gift', gift, actor: guestAt(index) },
    });
    this.steps = [
      action(0, 'love', 0),
      action(4, 'ticket', 2),
      { at: s.now + 5200, req: { type: 'comment', text: '点歌 郁金香跑操', actor: guestAt(2) } },
      { at: s.now + 8500, run: true },
      action(11, 'lead', 5),
      action(14, 'magic', 1),
      action(17, 'banana', 4),
      action(22, 'outfit', 8),
      action(26, 'solo', 2),
      action(34, 'shades', 3),
    ];
    return this.message('system', '演示', '双熊舞、点歌、跑操和合影 · 约 45 秒');
  }
  checkQueue() {
    ensure(this.s.music.queue.length < QUEUE_LIMIT, '待播队列已满，稍后再点', 409);
  }
  queue(track, name, actor = '', priority = false) {
    const s = this.s,
      m = s.music;
    this.checkQueue();
    const item = { id: track.id, key: 'q' + ++this.sequence, name, actor };
    if (!m.current) {
      m.current = item;
      m.since = s.now;
      m.position = 0;
      m.paused = false;
    } else if (priority) m.queue.unshift(item);
    else m.queue.push(item);
    this.effect('song', actor, { name, title: track.title });
    return this.message(
      'song',
      name,
      (m.current === item ? '开始播放' : '已排队') + '《' + track.title + '》',
      { actor },
    );
  }
  nextSong(at) {
    const s = this.s,
      m = s.music;
    m.current = m.queue.shift() ?? null;
    m.position = 0;
    m.since = at;
    if (!m.current) m.paused = false;
    const title = s.library.find((t) => t.id === m.current?.id)?.title;
    return this.message('song', '点歌台', title ? '正在播放《' + title + '》' : '歌单已播完');
  }
  music(req) {
    const s = this.s,
      m = s.music;
    switch (req.action) {
      case 'add':
      case 'next': {
        const track = s.library.find((t) => t.id === req.song);
        ensure(track, '找不到歌曲', 404);
        return this.queue(track, '主播', '', req.action === 'next');
      }
      case 'remove':
      case 'promote': {
        const i = m.queue.findIndex((e) => e.key === req.key);
        ensure(i >= 0, '找不到待播歌曲', 404);
        const [entry] = m.queue.splice(i, 1);
        if (req.action === 'promote') {
          m.queue.unshift(entry);
          const title = s.library.find((t) => t.id === entry.id).title;
          return this.message('song', '点歌台', '《' + title + '》将下一首播放');
        }
        return this.message('song', '点歌台', '已移出待播队列');
      }
      case 'clear':
        m.queue = [];
        return this.message('song', '点歌台', '已清空待播队列');
      case 'skip':
        ensure(m.current, '当前没有歌曲', 409);
        return this.nextSong(s.now);
      case 'pause':
        ensure(m.current, '当前没有歌曲', 409);
        m.position = elapsedOf(m, s.now);
        m.paused = true;
        return this.message('song', '点歌台', '已暂停播放');
      case 'play':
        ensure(m.current, '请先选择一首歌曲', 409);
        if (m.paused) {
          m.paused = false;
          m.since = s.now;
        }
        return this.message('song', '点歌台', '继续播放');
    }
  }
  deadlines() {
    const s = this.s,
      m = s.music;
    let deadline = Infinity;
    if (s.scene === 'run') deadline = s.race.end;
    if (s.scene === 'finish') deadline = s.race.leave;
    if (s.hanger) deadline = Math.min(deadline, s.hanger.end);
    if (this.steps.length) deadline = Math.min(deadline, this.steps[0].at);
    if (m.current && !m.paused) {
      const song = s.library.find((t) => t.id === m.current.id);
      deadline = Math.min(deadline, m.since + song.duration - m.position);
    }
    return deadline;
  }
  advance() {
    const real = this.clock(),
      s = this.s;
    const until = s.now + (s.paused ? 0 : Math.max(0, real - this.last));
    this.last = real;
    for (let due = this.deadlines(); due <= until; due = this.deadlines()) {
      s.now = due;
      if (s.scene === 'run' && s.race.end <= due) this.finish();
      if (s.scene === 'finish' && s.race.leave <= due) this.home();
      if (s.hanger && s.hanger.end <= due) {
        s.hanger = null;
        s.rev++;
      }
      const m = s.music;
      if (
        m.current &&
        !m.paused &&
        m.since + s.library.find((t) => t.id === m.current.id).duration - m.position <= due
      )
        this.nextSong(due);
      while (this.steps[0]?.at <= due) {
        const step = this.steps.shift();
        try {
          if (step.run) {
            if (s.scene === 'room') {
              const left = s.settings.target - s.likes;
              s.total += left;
              this.message('like', '演示', '本轮点赞达标 +' + left);
              this.start(30, 1);
            }
          } else {
            const actor = this.find(step.req.actor.id);
            this.apply({ ...step.req, actor: actor ?? step.req.actor });
          }
        } catch (e) {
          if (!(e instanceof InputError)) throw e;
          this.message('system', '演示', e.message);
        }
      }
    }
    s.now = until;
    s.effects = s.effects.filter((e) => e.end > until);
    return s;
  }
  snapshot() {
    return structuredClone(this.advance());
  }
}
