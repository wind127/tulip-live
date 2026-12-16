// Share one EventSource across the desk, previews and audience tabs.
// This prevents browsers exhausting their HTTP/1.1 pool with idle streams.
const listeners = new Map();
let last = null,
  stream = null;
function open() {
  stream = new EventSource('/api/stream');
  stream.onmessage = (e) => {
    last = { payload: e.data, stamp: Date.now() };
    for (const port of listeners.keys()) port.postMessage(last);
  };
  stream.onerror = () => {
    last = null;
    for (const port of listeners.keys()) port.postMessage({ offline: true });
  };
}
function detach(port) {
  listeners.delete(port);
  if (!listeners.size) {
    stream?.close();
    stream = null;
    last = null;
  }
}
self.onconnect = (e) => {
  const port = e.ports[0];
  listeners.set(port, Date.now());
  port.onmessage = (event) => {
    if (event.data === 'close') {
      detach(port);
      port.close();
      return;
    }
    listeners.set(port, Date.now());
    if (!stream) open();
    else if (last && event.data === 'sync') port.postMessage(last);
  };
  port.onmessageerror = () => detach(port);
};
setInterval(() => {
  const cutoff = Date.now() - 180000;
  for (const [port, seen] of listeners) if (seen < cutoff) detach(port);
}, 60000);
