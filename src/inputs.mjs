import { GIFT, OPTIONS } from '../public/js/catalog.js';

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function ensure(ok, message, status) {
  if (!ok) throw new InputError(message, status);
}
export const isRecord = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
export function clean(value, n, label) {
  ensure(typeof value === 'string', label + '需要是文字');
  const trimmed = value
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
  ensure(trimmed.length && Array.from(trimmed).length <= n, label + '需要 1–' + n + ' 个字');
  return trimmed;
}
export function token(value, label = 'ID') {
  ensure(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value), label + '格式错误');
  return value;
}
export function int(v, min, max, label) {
  ensure(Number.isSafeInteger(v) && v >= min && v <= max, label + '需为 ' + min + '–' + max + ' 的整数');
  return v;
}
export function settings(changes) {
  ensure(isRecord(changes) && Object.keys(changes).length, '缺少设置');
  const out = {};
  for (const [key, v] of Object.entries(changes)) {
    ensure(Object.hasOwn(OPTIONS, key), '不支持的设置');
    switch (key) {
      case 'target':
        out.target = int(v, 1, 1000000, '点赞目标');
        break;
      case 'duration':
        out.duration = int(v, 15, 1800, '跑操时长');
        break;
      case 'laps':
        out.laps = int(v, 1, 5, '圈数');
        break;
      default:
        ensure(typeof v === 'boolean', '开关值需要为布尔值');
        out[key] = v;
    }
  }
  return out;
}
function parseActor(o) {
  ensure(isRecord(o), '请选择一名观众');
  const id = token(o.id, '观众 ID');
  const name = clean(o.name, 20, '昵称');
  ensure(!o.skin || ['milk', 'cocoa'].includes(o.skin), '未知的小熊颜色');
  return { id, name, skin: o.skin || '' };
}
export function validate(o) {
  ensure(isRecord(o), '事件需为对象');
  const req = { type: o.type };
  if (o.id !== undefined) req.id = token(o.id, '消息 ID');
  if (['join', 'like', 'comment', 'gift'].includes(o.type)) req.actor = parseActor(o.actor);
  switch (o.type) {
    case 'like':
      req.count = int(o.count ?? 1, 1, 1000000, '点赞数');
      break;
    case 'join':
      break;
    case 'comment':
      req.text = clean(o.text, 96, '弹幕');
      break;
    case 'gift':
      ensure(typeof o.gift === 'string' && Object.hasOwn(GIFT, o.gift), '未知的模拟礼物');
      req.gift = o.gift;
      break;
    case 'settings':
      req.changes = settings(o.changes);
      break;
    case 'control':
      ensure(
        [
          'start',
          'home',
          'finish',
          'crowd',
          'clear',
          'pause',
          'resume',
          'tour',
          'stopTour',
          'clearLikes',
          'focus',
        ].includes(o.action),
        '未知的场控动作',
      );
      req.action = o.action;
      if (o.action === 'focus') req.target = token(o.target);
      if (o.action === 'crowd') req.count = int(o.count ?? 33, 1, 72, '示例人数');
      break;
    case 'music':
      ensure(
        ['play', 'pause', 'skip', 'add', 'remove', 'promote', 'next', 'clear'].includes(o.action),
        '未知的播放器动作',
      );
      req.action = o.action;
      if (['add', 'next'].includes(o.action)) req.song = token(o.song, '歌曲 ID');
      if (['remove', 'promote'].includes(o.action)) req.key = token(o.key, '队列 ID');
      break;
    default:
      throw new InputError('未知事件类型');
  }
  return req;
}
