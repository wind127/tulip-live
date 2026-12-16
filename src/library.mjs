import { existsSync, readFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ORIGINALS } from '../public/js/catalog.js';
import { ensure, clean, int, settings } from './inputs.mjs';

export const AUDIO_LIMIT = 50 * 1024 * 1024;
export const AUDIO_TYPE = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
};
const validAudio = (data, ext) => {
  const head = data.subarray(0, 12).toString('latin1');
  switch (ext) {
    case 'wav':
      return head.startsWith('RIFF') && head.endsWith('WAVE');
    case 'ogg':
      return head.startsWith('OggS');
    case 'mp3':
      return head.startsWith('ID3') || (data[0] === 255 && (data[1] & 224) === 224);
    case 'm4a':
      return head.slice(4, 8) === 'ftyp';
    case 'flac':
      return head.startsWith('fLaC');
    default:
      return false;
  }
};
function fileTrack(track) {
  const { id, ext, title, duration } = track;
  ensure(
    typeof id === 'string' && /^local-[a-f0-9]{24}$/.test(id) && Object.hasOwn(AUDIO_TYPE, ext),
    '无效音频文件',
  );
  return {
    id,
    ext,
    title: clean(title, 28, '歌名'),
    duration: int(duration, 1000, 3600000, '音频时长（毫秒）'),
    source: 'file',
  };
}
export class Store {
  constructor(dir) {
    this.dir = dir;
    this.music = join(dir, 'music');
    this.warnings = [];
    this.settings = this.read('settings.json', (data) => settings(data), {});
    this.local = this.read(
      'tracks.json',
      (data) =>
        data.map(fileTrack).filter((t) => {
          const exists = existsSync(this.path(t));
          if (!exists) this.warnings.push('已略过缺失曲目《' + t.title + '》');
          return exists;
        }),
      [],
    );
  }
  path(track) {
    return join(this.music, track.id + '.' + track.ext);
  }
  read(name, transform, fallback) {
    const src = join(this.dir, name);
    if (!existsSync(src)) return fallback;
    try {
      return transform(JSON.parse(readFileSync(src, 'utf8')));
    } catch {
      this.warnings.push('无法读取 ' + name + '，本次采用默认值。');
      return fallback;
    }
  }
  write(name, value) {
    mkdirSync(this.dir, { recursive: true });
    const path = join(this.dir, name);
    writeFileSync(path + '.tmp', JSON.stringify(value, null, 2) + '\n');
    renameSync(path + '.tmp', path);
  }
  importTrack(data, params) {
    const title = clean(params.get('title'), 28, '歌名');
    const ext = params.get('ext');
    const duration = Number(params.get('duration'));
    ensure(validAudio(data, ext), '不支持或无法识别音频格式');
    const id = 'local-' + createHash('sha256').update(data).digest('hex').slice(0, 24);
    const track = fileTrack({ id, ext, duration, title });
    ensure(this.local.length < 48, '本地歌库已达 48 首', 409);
    ensure(!this.local.some((t) => t.id === id), '这首音频已经导入', 409);
    const norm = (s) => s.replace(/\s/g, '').toLowerCase();
    ensure(
      ![...this.local, ...ORIGINALS].some((t) => norm(t.title) === norm(title)),
      '重名曲目，请先修改文件名',
      409,
    );
    mkdirSync(this.music, { recursive: true });
    const dest = this.path(track);
    if (!existsSync(dest)) writeFileSync(dest, data, { flag: 'wx' });
    this.write('tracks.json', [...this.local, track]);
    this.local.push(track);
    return track;
  }
}
