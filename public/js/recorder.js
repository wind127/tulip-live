import { $, download, notify } from './ui.js';
import { mmss } from './catalog.js';
import { withDuration } from './webm.js';

// Record the animated canvas and the app mix only. No microphone, display or window capture.
export function bindRecorder(sound) {
  const button = $('#record'),
    label = $('#record-label');
  let recorder = null;
  const prompt = (e) => {
    e.preventDefault();
    e.returnValue = '';
  };
  // Prefer the lower-complexity encoder when the desk and several stages share one CPU.
  const codecs = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
  const mime = window.MediaRecorder && codecs.find((c) => MediaRecorder.isTypeSupported(c));
  if (!mime || !HTMLCanvasElement.prototype.captureStream) {
    button.disabled = true;
    button.title = '浏览器不支持本地录制';
    return;
  }
  button.onclick = async () => {
    if (recorder) {
      if (recorder.state !== 'inactive') {
        button.disabled = true;
        recorder.stop();
      }
      return;
    }
    const canvas = $('#preview').contentDocument?.querySelector('canvas[data-rev]');
    if (!canvas) {
      notify('请等待预览加载', true);
      return;
    }
    const chunks = [];
    let stream,
      refresher,
      startup,
      bytes = 0,
      ready = false;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    label.textContent = '准备中';
    const clean = () => {
      clearInterval(refresher);
      clearTimeout(startup);
      delete canvas.dataset.recording;
      stream?.getTracks().forEach((t) => t.stop());
      sound.release();
      recorder = null;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.setAttribute('aria-pressed', 'false');
      label.textContent = '录制';
      window.removeEventListener('beforeunload', prompt);
    };
    try {
      canvas.dataset.recording = '1';
      stream = canvas.captureStream(30);
      stream.addTrack(await sound.capture());
      recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 4800000,
        audioBitsPerSecond: 128000,
      });
      const updateTime = () =>
        (label.textContent = mmss(Math.floor((performance.now() - begin) / 1000) * 1000));
      recorder.ondataavailable = (e) => {
        if (!e.data.size) return;
        chunks.push(e.data);
        bytes += e.data.size;
        // An encoder may remain in "recording" for several seconds before it
        // outputs a usable chunk. Stopping then can produce a zero-byte video.
        if (!ready && bytes > 128 && recorder?.state === 'recording') {
          ready = true;
          clearTimeout(startup);
          button.setAttribute('aria-pressed', 'true');
          button.removeAttribute('aria-busy');
          button.disabled = false;
          updateTime();
          refresher = setInterval(updateTime, 250);
          notify(sound.enabled ? '正在录制画面和放送台声音' : '录制已开始，点击「开启声音」可录入音乐');
        }
        if (bytes >= 192 * 1024 * 1024 && recorder?.state === 'recording') {
          notify('已达到单段缓存上限，正在保存视频');
          recorder.stop();
        }
      };
      recorder.onstop = async () => {
        const length = performance.now() - begin;
        clean();
        if (bytes <= 128) {
          notify('编码未启动，请保持预览可见或关闭多余采集页再试', true);
          return;
        }
        const raw = new Blob(chunks, { type: mime });
        const blob = await withDuration(raw, length).catch(() => raw);
        const url = URL.createObjectURL(blob);
        download('团团放送局-' + Date.now() + '.webm', url);
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        notify('已导出竖屏录像 · ' + (blob.size / 1048576).toFixed(1) + ' MB');
      };
      recorder.onerror = () => notify('编码中断，正在尝试保存已有内容', true);
      const begin = performance.now();
      recorder.start(500);
      stream.getVideoTracks()[0].requestFrame?.();
      startup = setTimeout(() => {
        if (!ready && recorder?.state === 'recording') recorder.stop();
      }, 15000);
      window.addEventListener('beforeunload', prompt);
    } catch {
      clean();
      notify('当前浏览器无法录制，请使用独立采集画面', true);
    }
  };
}
