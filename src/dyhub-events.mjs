import { createHash } from 'node:crypto';
import { GIFT, GIFTS } from '../public/js/catalog.js';
import { clean, InputError, isRecord } from './inputs.mjs';

const byName = new Map(GIFTS.map(({ name, id }) => [name, id]));
const validId = (s) =>
  typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}$/.test(s) && !/^0+$/.test(s);
const validCounter = (n) => n === undefined || (Number.isSafeInteger(n) && n >= 0);

function localId(...parts) {
  // Keep 64-bit IDs as opaque strings. Prefixes and room scope separate identities and messages.
  return 'dy_' + createHash('sha256').update(JSON.stringify(parts)).digest('base64url');
}

function remember(cache, id) {
  cache.add(id);
  if (cache.size > 8192) cache.delete(cache.values().next().value);
}

function cleaned(value, limit) {
  try {
    return clean(value, limit, '文字');
  } catch (error) {
    if (error instanceof InputError) return '';
    throw error;
  }
}

// One mapper per room, retained across reconnects. Retry the returned JSON directly.
export function createMapper({ roomId, gifts = {} }) {
  if (!validId(roomId)) throw new TypeError('房间号无效');
  if (!isRecord(gifts)) throw new TypeError('礼物映射需为对象');
  const byId = new Map(Object.entries(gifts));
  for (const [id, code] of byId) {
    if (!validId(id) || typeof code !== 'string' || !Object.hasOwn(GIFT, code))
      throw new TypeError('礼物 ID 或本机礼物代码无效');
  }
  const messages = new Set();
  const groups = new Set(); // A burst of likes must not evict recent gift groups.

  return function map(event) {
    if (!isRecord(event) || event.platform !== 'douyin' || event.roomId !== roomId) return null;
    const { type, user, data } = event;
    if (!isRecord(user) || !isRecord(data) || !validId(user.id) || !validId(event.id)) return null;
    const messageId = localId('message', roomId, event.id);
    if (messages.has(messageId)) return null;

    let id = messageId;
    let action;
    if (type === 'chat') {
      const text = cleaned(data.content, 96);
      if (!text) return null;
      action = { type: 'comment', text };
    } else if (type === 'like') {
      const { count } = data;
      if (!Number.isSafeInteger(count) || count < 1 || count > 1_000_000) return null;
      action = { type: 'like', count };
    } else if (type === 'gift') {
      if (!validCounter(data.repeatCount) || !validCounter(data.comboCount)) return null;
      if (data.repeatEnd !== undefined && typeof data.repeatEnd !== 'boolean') return null;
      const giftId = validId(data.giftId) ? data.giftId : null;
      const gift = byId.get(giftId) ?? byName.get(data.giftName);
      if (!gift) return null;
      if (validId(data.groupId)) {
        // A combo grants one effect even when its progress and closing frames use distinct IDs.
        id = localId('group', roomId, user.id, giftId ?? gift, data.groupId);
        if (groups.has(id)) return null;
        remember(groups, id);
      } else if (data.repeatEnd || data.repeatCount > 1 || data.comboCount > 1) {
        // A missing/zero group must not merge independent gifts. Skip unkeyed updates and closing frames.
        return null;
      }
      action = { type: 'gift', gift };
    } else return null;

    remember(messages, messageId);
    const name = Array.from(cleaned(user.nickname, 1024) || '观众').slice(0, 20).join('').trimEnd();
    return { id, actor: { id: localId('actor', roomId, user.id), name }, ...action };
  };
}
