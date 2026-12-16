import { RoomClient } from './client.js';
import { createRenderer } from './render.js';
import { loadArt } from './gifts.js';
import { SCENES } from './catalog.js';
const client = new RoomClient(),
  canvas = document.querySelector('canvas');
const error = document.querySelector('#error');
const sample = new URLSearchParams(location.search).has('preview');
const interval = 1000 / (sample ? 30 : 60);
let render,
  previous = 0,
  painted = -1;
function loop(time) {
  const s = client.state;
  const now = client.now();
  if (
    s &&
    client.connected &&
    (s.rev !== painted ||
      (!s.paused && time - previous >= interval - 0.7) ||
      (canvas.dataset.recording && time - previous >= 800))
  ) {
    render(s, now);
    if (painted !== s.rev) {
      painted = s.rev;
      canvas.dataset.rev = String(painted);
      canvas.dataset.scene = s.scene;
      canvas.dataset.count = String(s.people.length);
      canvas.setAttribute('aria-label', SCENES[s.scene] + ' · ' + s.people.length + ' 人参与');
    }
    previous = time;
  }
  requestAnimationFrame(loop);
}
client.addEventListener('connection', () => {
  canvas.dataset.connected = String(client.connected);
  if (client.connected) painted = -1;
});
try {
  render = createRenderer(canvas, await loadArt());
  requestAnimationFrame(loop);
} catch {
  error.hidden = false;
  error.textContent = '本地画面加载失败，请检查素材文件并刷新。';
}
