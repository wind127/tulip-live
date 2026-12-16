export function id() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}
export class RoomClient extends EventTarget {
  constructor() {
    super();
    this.state = null;
    this.at = 0;
    this.connected = false;
    try {
      if (typeof SharedWorker !== 'function') throw Error();
      this.worker = new SharedWorker('/js/feed-worker.js', 'tulip-live');
      this.worker.onerror = () => this.direct();
      this.worker.port.onmessage = (e) => {
        if (e.data.offline) this.status(false);
        else this.apply(e.data.payload, Math.max(0, Date.now() - e.data.stamp));
      };
      this.worker.port.postMessage('sync');
      this.renew = setInterval(() => this.worker?.port.postMessage('alive'), 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.worker?.port.postMessage('sync');
      });
    } catch {
      this.direct();
    }
    window.addEventListener('pagehide', (e) => {
      if (e.persisted) return;
      this.source?.close();
      this.worker?.port.postMessage('close');
      this.worker?.port.close();
      clearInterval(this.renew);
    });
  }
  direct() {
    if (this.source) return;
    this.worker?.port.postMessage('close');
    this.worker?.port.close();
    this.worker = null;
    clearInterval(this.renew);
    this.source = new EventSource('/api/stream');
    this.source.onmessage = (e) => this.apply(e.data, 0);
    this.source.onerror = () => this.status(false);
  }
  apply(payload, age) {
    this.state = JSON.parse(payload);
    this.at = performance.now() - age;
    this.status(true);
    this.dispatchEvent(new Event('update'));
  }
  status(ok) {
    if (this.connected === ok) return;
    this.connected = ok;
    this.dispatchEvent(new Event('connection'));
  }
  now() {
    return this.state
      ? this.state.now + (this.state.paused ? 0 : Math.min(performance.now() - this.at, 3800))
      : 0;
  }
  async send(event) {
    const body = JSON.stringify({ id: id(), ...event });
    for (let attempt = 0; attempt < 2; attempt++) {
      let response;
      try {
        response = await fetch('/api/event', {
          method: 'POST',
          body,
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(4000),
        });
      } catch {
        if (!attempt) continue;
        throw new Error('未连接到本机放送台，请检查服务');
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '当前操作无法完成');
      return result;
    }
  }
}
