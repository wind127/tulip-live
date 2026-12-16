import { elapsedOf } from './catalog.js';

// The desk owns the only speaker. Captures and audience pages never double the audio.
export class Sound {
  constructor(room, notify) {
    this.room = room;
    this.notify = notify;
    this.enabled = false;
    this.volume = 0.38;
    this.cache = new Map();
    this.pending = new Set();
    this.lastEffect = -1;
    this.key = '';
    this.music = new Audio();
    this.music.preload = 'auto';
    this.music.addEventListener('error', () => {
      if (this.music.getAttribute('src')) notify('本地音频无法解码，请切换曲目');
    });
  }
  async ready() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.ctx.destination);
      this.ctx.createMediaElementSource(this.music).connect(this.gain);
      this.worker = new Worker('/js/score-worker.js', { type: 'module' });
      this.worker.onmessage = (e) => {
        const { id, samples } = e.data;
        const audio = this.ctx.createBuffer(1, samples.length, 24000);
        audio.copyToChannel(samples, 0);
        this.cache.set(id, audio);
        this.pending.delete(id);
        if (this.cache.size > 2) this.cache.delete(this.cache.keys().next().value);
        this.sync();
      };
      this.worker.onerror = () => this.notify('无法合成音乐，请刷新后再试');
    }
    await this.ctx.resume();
  }
  async capture() {
    await this.ready();
    this.destination = this.ctx.createMediaStreamDestination();
    this.gain.connect(this.destination);
    return this.destination.stream.getAudioTracks()[0];
  }
  release() {
    if (!this.destination) return;
    this.gain.disconnect(this.destination);
    this.destination = null;
    if (!this.enabled) this.ctx.suspend();
  }
  async toggle() {
    if (!this.enabled) await this.ready();
    this.enabled = !this.enabled;
    this.lastEffect = this.room.state?.effects.at(-1)?.key ?? 0;
    if (!this.enabled) {
      this.stop();
      if (!this.destination) await this.ctx.suspend();
    } else {
      this.chime('activate');
      this.sync();
    }
    return this.enabled;
  }
  setVolume(level) {
    this.volume = level;
    if (this.ctx) this.gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.025);
  }
  stop() {
    if (this.voice) {
      this.voice.stop();
      this.voice.disconnect();
      this.voice = null;
    }
    this.music.pause();
    this.key = '';
  }
  chime(kind) {
    if (!this.enabled) return;
    const seq =
      kind === 'finish'
        ? [523, 659, 784, 1046]
        : kind === 'start'
          ? [440, 554, 880]
          : kind === 'activate'
            ? [523, 784]
            : [784, 988];
    const t = this.ctx.currentTime;
    seq.forEach((f, i) => {
      const o = this.ctx.createOscillator(),
        g = this.ctx.createGain();
      const at = t + i * 0.07;
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.001, at);
      g.gain.linearRampToValueAtTime(0.082, at + 0.009);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
      o.connect(g).connect(this.gain);
      o.start(at);
      o.stop(at + 0.32);
    });
  }
  sync() {
    if (!this.enabled) return;
    const s = this.room.state;
    if (!s || s.paused || !this.room.connected) {
      this.stop();
      return;
    }
    const fx = s.effects.findLast(
      (e) => e.key > this.lastEffect && !['like', 'song', 'wave', 'cheer'].includes(e.kind),
    );
    if (fx && s.settings.effects) {
      this.lastEffect = fx.key;
      if (this.room.now() - fx.start < 450 && (!this.lastChime || performance.now() - this.lastChime > 300)) {
        this.chime(fx.kind);
        this.lastChime = performance.now();
      }
    }
    const m = s.music,
      item = m.current;
    if (!item || m.paused) {
      this.stop();
      return;
    }
    const track = s.library.find((t) => t.id === item.id);
    if (!track) return;
    const offset = elapsedOf(m, this.room.now()) / 1000;
    if (offset >= track.duration / 1000) return;
    if (this.key === item.key) {
      const playing = track.source === 'file' ? this.music.currentTime : this.ctx.currentTime - this.started;
      if (Math.abs(playing - offset) < 0.35) return;
    }
    this.stop();
    if (track.source === 'file') {
      if (this.music.dataset.id !== track.id) {
        this.music.dataset.id = track.id;
        this.music.src = '/music/' + track.id;
      }
      this.music.currentTime = offset;
      this.music.play().catch((e) => {
        if (e.name !== 'AbortError') this.notify('本机音频播放失败，请检查文件');
      });
    } else {
      if (!this.cache.has(track.id)) {
        if (!this.pending.has(track.id)) {
          this.pending.add(track.id);
          this.worker.postMessage({ id: track.id });
        }
        return;
      }
      this.voice = this.ctx.createBufferSource();
      this.voice.buffer = this.cache.get(track.id);
      this.voice.connect(this.gain);
      this.voice.start(0, offset);
      this.started = this.ctx.currentTime - offset;
    }
    this.key = item.key;
  }
}

export async function uploadSong(file) {
  if (file.size > 50 * 1024 * 1024) throw Error('音频不能大于 50 MB');
  const audio = new Audio(),
    src = URL.createObjectURL(file);
  try {
    const duration = await new Promise((done, fail) => {
      const timer = setTimeout(() => fail(Error('读取超时，请检查音频文件')), 10000);
      audio.onloadedmetadata = () => {
        clearTimeout(timer);
        done(Math.round(audio.duration * 1000));
      };
      audio.onerror = () => {
        clearTimeout(timer);
        fail(Error('浏览器无法打开这首音频'));
      };
      audio.preload = 'metadata';
      audio.src = src;
    });
    if (!Number.isFinite(duration) || duration < 1000 || duration > 3600000)
      throw Error('请导入 1 秒到 1 小时的音频');
    const title = file.name.slice(0, file.name.lastIndexOf('.'));
    const ext = file.name.split('.').pop().toLowerCase();
    const q = new URLSearchParams({ title, ext, duration });
    const r = await fetch('/api/music?' + q, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    const result = await r.json();
    if (!r.ok) throw Error(result.error);
    return result.track;
  } finally {
    URL.revokeObjectURL(src);
  }
}
