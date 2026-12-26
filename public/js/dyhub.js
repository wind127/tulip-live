import { $, $$ } from './ui.js';

const labels = {
  idle: '未接入',
  connecting: '连接中',
  live: '接收中',
  reconnecting: '重连中',
  closed: '已断开',
  error: '连接异常',
  stopped: '已停止',
};

export function bindDyHub(client) {
  const open = $('#dyhub-open');
  const dialog = $('#dyhub-dialog');
  const room = $('#dyhub-room');
  const connect = $('#dyhub-connect');
  const stop = $('#dyhub-disconnect');
  const status = $('#dyhub-status');
  const error = $('#dyhub-error');
  let active = false;
  let pending = false;
  let timer;
  let requestId = 0;
  let actionError = '';

  function showStatus(key) {
    const label = labels[key];
    if (status.dataset.status === key) return;
    status.textContent = label;
    status.dataset.status = open.dataset.status = key;
    status.classList.toggle('up', key === 'live');
    open.title = '直播接入 · ' + label;
    $('#dyhub-label').textContent = key === 'idle' ? '直播接入' : label;
    open.setAttribute('aria-label', open.title);
  }

  function showError(message) {
    if (error.textContent === message) return;
    error.textContent = message;
    error.hidden = !message;
  }

  function render(data) {
    active = !!data.roomId;
    if (active && room.value !== data.roomId) room.value = data.roomId;
    connect.hidden = active;
    stop.hidden = !active;
    showStatus(data.status);
    showError(actionError || data.lastError || '');
    for (const cell of $$('[data-dyhub-count]')) {
      cell.textContent = data.counts[cell.dataset.dyhubCount].toLocaleString();
    }
    if (Number.isInteger(data.port) && data.port > 0 && data.port <= 65535) {
      $('#dyhub-link').href = 'http://127.0.0.1:' + data.port + '/';
    }
  }

  async function update(command) {
    if (pending || (!command && document.hidden)) return;
    clearTimeout(timer);
    // A status read that started before a button press must not overwrite the action's result.
    const id = ++requestId;
    const options = { cache: 'no-store', signal: AbortSignal.timeout(command ? 15000 : 5000) };
    if (command) {
      pending = true;
      actionError = '';
      showError('');
      connect.disabled = stop.disabled = room.readOnly = true;
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(command);
    }
    try {
      const response = await fetch('/api/dyhub', options);
      const data = await response.json();
      if (id !== requestId) return;
      if (!response.ok || data.ok === false) {
        if (command) actionError = data.error || '操作未完成，请重试';
        else showStatus('error');
        showError(actionError || data.error || '无法查询接入状态，请检查本机服务');
      } else {
        render(data);
      }
    } catch {
      if (id !== requestId) return;
      showStatus('error');
      showError('无法确认接入状态，请检查本机放送台是否运行');
    } finally {
      if (id === requestId) {
        pending = false;
        connect.disabled = stop.disabled = false;
        room.readOnly = active;
        if (command && dialog.open) room.focus();
        if (dialog.open || active) timer = setTimeout(update, dialog.open ? 1500 : 5000);
      }
    }
  }

  open.onclick = () => {
    actionError = '';
    dialog.showModal();
    update();
  };
  room.oninput = () => {
    room.setCustomValidity('');
    if (actionError) {
      actionError = '';
      showError('');
    }
  };
  $('#dyhub-form').onsubmit = (e) => {
    e.preventDefault();
    if (connect.disabled || active) return;
    const raw = room.value.normalize('NFKC').trim();
    const match = raw.match(/^https?:\/\/live\.douyin\.com\/([0-9]+)\/?(?:[?#].*)?$/i);
    const roomId = match ? match[1] : raw;
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(roomId) || /^0+$/.test(roomId)) {
      room.setCustomValidity('请填写房间号或以 live.douyin.com 开头的完整直播间网址');
      room.reportValidity();
      return;
    }
    room.value = roomId;
    update({ action: 'connect', roomId });
  };
  stop.onclick = () => update({ action: 'disconnect' });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update();
  });
  client.addEventListener('connection', () => {
    if (client.connected) update();
  });
  // Only reveal the input. A link must never start a capture or choose a room.
  if (new URLSearchParams(location.search).has('live')) open.click();
}
