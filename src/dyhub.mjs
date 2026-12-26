import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMapper } from './dyhub-events.mjs';
import { ensure, InputError } from './inputs.mjs';

const counts = () => ({ chat: 0, like: 0, gift: 0, ignored: 0, failed: 0 });
const roomStatuses = new Set(['connecting', 'live', 'closed', 'stopped', 'error']);

function mapperFor(roomId, dataDir) {
  let gifts;
  try {
    gifts = JSON.parse(readFileSync(join(dataDir, 'dyhub-gifts.json'), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new InputError('请检查 dyhub-gifts.json 的格式和读取权限');
  }
  try {
    return createMapper({ roomId, gifts });
  } catch {
    throw new InputError('请检查 dyhub-gifts.json 的礼物 ID 和本机代码');
  }
}

// One explicitly selected room per desk. DyHub owns capture, credentials and upstream retries.
// The same validated dispatch path as POST /api/event runs synchronously inside Tulip.
export class DyHubBridge {
  socket = null;
  timer = null;
  attempt = 0;
  roomId = '';
  status = 'idle';
  counts = counts();
  lastError = '';

  constructor({ port, dataDir, dispatch }) {
    ensure(Number.isInteger(port) && port > 0 && port <= 65535, 'DYHUB_PORT 需要是 1–65535 的整数');
    this.port = port;
    this.dataDir = dataDir;
    this.dispatch = dispatch;
  }

  snapshot() {
    const { status, port, roomId, lastError } = this;
    return { status, port, roomId, lastError, counts: { ...this.counts } };
  }

  command(input) {
    if (input?.action === 'disconnect') {
      this.close();
      return this.snapshot();
    }
    ensure(input?.action === 'connect', '未知的直播接入操作');
    ensure(
      typeof input.roomId === 'string' &&
        /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(input.roomId) &&
        !/^0+$/.test(input.roomId),
      '请填写直播间房间号，不含网址',
    );
    ensure(!this.roomId, '请先停止当前直播间的接收', 409);
    this.map = mapperFor(input.roomId, this.dataDir);
    this.roomId = input.roomId;
    this.status = 'connecting';
    this.counts = counts();
    this.lastError = '';
    this.attempt = 0;
    this.subscribe();
    return this.snapshot();
  }

  close() {
    clearTimeout(this.timer);
    const socket = this.socket;
    this.socket = null;
    this.roomId = '';
    this.map = null;
    this.status = 'idle';
    this.lastError = '';
    socket?.close();
  }

  subscribe() {
    const url = new URL('ws://127.0.0.1:' + this.port + '/ws');
    url.searchParams.set('roomId', this.roomId);
    url.searchParams.set('types', 'chat,like,gift,roomStatus');
    const socket = new WebSocket(url);
    this.socket = socket;
    // A late close/error from a previous subscription must never restart it.
    const retry = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      clearTimeout(this.timer);
      socket.close();
      this.status = 'reconnecting';
      this.lastError = '与 DyHub 的连接中断，正在重试。请确认本机服务已启动。';
      this.timer = setTimeout(() => this.subscribe(), Math.min(30000, 1000 * 2 ** this.attempt++));
    };
    this.timer = setTimeout(retry, 15000);
    socket.onclose = socket.onerror = retry;
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) return;
      if (typeof data !== 'string' || data.length > 262144) {
        this.counts.ignored++;
        return;
      }
      let event;
      try {
        event = JSON.parse(data);
      } catch {
        this.counts.ignored++;
        return;
      }
      if (event?.roomId !== this.roomId) return;
      if (event.type === '__hello' || event.type === '__connecting') {
        clearTimeout(this.timer);
        this.status = 'connecting';
        this.lastError = '';
        return;
      }
      if (event.type === '__error') {
        // Do not repeatedly initiate a failed upstream session (e.g. no local account).
        this.status = 'error';
        this.lastError = '请在 DyHub 检查账号和房间号，停止接收后再连接。';
        this.socket = null;
        clearTimeout(this.timer);
        socket.close();
        return;
      }
      if (event.type === '__connected' || event.type === 'roomStatus') {
        const status = event.type === '__connected' ? event.room?.status : event.data?.status;
        if (!roomStatuses.has(status)) return;
        if (status === 'stopped') {
          // A stop in DyHub is explicit. Never let a later socket retry resume capture.
          this.close();
          this.status = 'stopped';
          return;
        }
        clearTimeout(this.timer);
        this.status = status;
        this.lastError =
          status === 'error' || status === 'closed'
            ? '请在 DyHub 查看房间状态。如已开播，请在 DyHub 重新连接。'
            : '';
        if (status === 'live') this.attempt = 0;
        return;
      }
      try {
        const input = this.map(event);
        if (!input || this.dispatch(input).duplicate) {
          this.counts.ignored++;
          return;
        }
        this.counts[event.type]++;
        this.status = 'live';
        this.attempt = 0;
        clearTimeout(this.timer);
      } catch (error) {
        this.counts.failed++;
        this.lastError = error instanceof InputError ? error.message : '互动处理失败，请检查场次状态。';
      }
    };
  }
}
