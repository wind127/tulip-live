import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { LiveRoom } from './src/engine.mjs';
import { DyHubBridge } from './src/dyhub.mjs';
import { Store, AUDIO_LIMIT, AUDIO_TYPE } from './src/library.mjs';
import { ensure, InputError } from './src/inputs.mjs';
import { ORIGINALS } from './public/js/catalog.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const host = '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
const pages = { '/': 'index.html', '/stage': 'stage.html', '/audience': 'audience.html' };
function headers(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
  );
  res.setHeader('Cache-Control', 'no-store');
}
function json(res, object, status = 200) {
  res.writeHead(status, { 'Content-Type': types['.json'] });
  res.end(JSON.stringify(object));
}
async function body(req, limit) {
  ensure(
    +req.headers['content-length'] <= limit || req.headers['content-length'] === undefined,
    '文件或请求过大',
    413,
  );
  const chunks = [];
  let n = 0;
  for await (const part of req) {
    n += part.length;
    ensure(n <= limit, '文件或请求过大', 413);
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
function file(req, res, path, mime, media = false) {
  const stat = statSync(path, { throwIfNoEntry: false });
  ensure(stat?.isFile(), '文件不存在', 404);
  const size = stat.size;
  const etag = '"' + size + '-' + Math.floor(stat.mtimeMs) + '"';
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', media ? 'private, max-age=3600' : 'no-cache');
  res.setHeader('Content-Type', mime);
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304);
    res.end();
    return;
  }
  let start = 0,
    end = size - 1,
    status = 200;
  if (media) {
    res.setHeader('Accept-Ranges', 'bytes');
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      ensure(match && (match[1] || match[2]), '无效范围', 416);
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else {
        start = Number(match[1]);
        if (match[2]) end = Math.min(size - 1, Number(match[2]));
      }
      ensure(start <= end && start < size, '无效范围', 416);
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
      status = 206;
    }
  }
  res.writeHead(status, { 'Content-Length': end - start + 1 });
  if (req.method === 'HEAD' || !size) {
    res.end();
    return;
  }
  const stream = createReadStream(path, { start, end });
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

export async function startServer({
  port = 17321,
  dataDir = join(root, '.local'),
  samples = 9,
  clock,
  dyhubPort = 8757,
} = {}) {
  const store = new Store(dataDir);
  const room = new LiveRoom({
    settings: store.settings,
    library: [...store.local].reverse().concat(ORIGINALS),
    clock,
    samples,
    saveSettings: (value) => store.write('settings.json', value),
  });
  const instance = randomUUID();
  const bridge = new DyHubBridge({
    port: dyhubPort,
    dataDir,
    dispatch: (event) => room.dispatch(event, { live: true }),
  });
  for (const warning of store.warnings) room.message('system', '本机存储', warning);
  const clients = new Set();
  let lastRev = -1,
    lastBeat = 0;
  function publish() {
    const s = room.advance(),
      now = performance.now();
    if (lastRev === s.rev && now - lastBeat < 2500) return;
    lastRev = s.rev;
    lastBeat = now;
    if (!clients.size) return;
    const msg = 'data: ' + JSON.stringify(s) + '\n\n';
    for (const c of clients) {
      if (c.writableLength > 1024 * 1024) {
        clients.delete(c);
        c.destroy();
        continue;
      }
      c.write(msg);
    }
  }
  const http = createServer(async (req, res) => {
    headers(res);
    try {
      const h = req.headers.host;
      const port = http.address()?.port;
      ensure(h === host + ':' + port || h === 'localhost:' + port, '仅允许本机访问', 403);
      const site = 'http://' + h;
      ensure(!req.headers.origin || req.headers.origin === site, '请从本机控制台操作', 403);
      ensure(
        !req.headers['sec-fetch-site'] || ['none', 'same-origin'].includes(req.headers['sec-fetch-site']),
        '仅允许同源访问',
        403,
      );
      const url = new URL(req.url, site);
      const path = url.pathname;
      if (req.method === 'POST') {
        if (path === '/api/event' || path === '/api/dyhub') {
          ensure(req.headers['content-type']?.split(';')[0] === 'application/json', '需要 JSON 格式', 415);
          const raw = await body(req, 16384);
          let input;
          try {
            input = JSON.parse(raw.toString('utf8'));
          } catch {
            throw new InputError('无法解析事件');
          }
          const result = path === '/api/dyhub' ? bridge.command(input) : room.dispatch(input);
          json(res, result);
          return;
        }
        if (path === '/api/music') {
          ensure(req.headers['content-type'] === 'application/octet-stream', '请选择本地音频', 415);
          const raw = await body(req, AUDIO_LIMIT);
          const track = store.importTrack(raw, url.searchParams);
          room.s.library.unshift(track);
          room.message('song', '本地歌库', '导入《' + track.title + '》');
          json(res, { ok: true, track }, 201);
          return;
        }
        throw new InputError('接口不存在', 404);
      }
      ensure(req.method === 'GET' || req.method === 'HEAD', '不支持的请求方法', 405);
      if (path === '/api/health') {
        json(res, { ok: true, app: 'tulip-live', instance });
        return;
      }
      if (path === '/api/dyhub') {
        json(res, bridge.snapshot());
        return;
      }
      if (path === '/api/state') {
        json(res, room.advance());
        return;
      }
      if (path === '/api/stream' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write('retry: 900\ndata: ' + JSON.stringify(room.advance()) + '\n\n');
        clients.add(res);
        res.on('close', () => clients.delete(res));
        return;
      }
      if (path.startsWith('/music/')) {
        const track = store.local.find((t) => path === '/music/' + t.id);
        ensure(track, '曲目不存在', 404);
        file(req, res, store.path(track), AUDIO_TYPE[track.ext], true);
        return;
      }
      const rel = pages[path] || path.slice(1);
      ensure(
        /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\.[a-z0-9]+$/.test(rel) && Object.hasOwn(types, extname(rel)),
        '页面不存在',
        404,
      );
      file(req, res, join(root, 'public', rel), types[extname(rel)]);
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      const expected = e instanceof InputError;
      if (!expected) console.error('服务错误', e.code ?? e.message);
      json(
        res,
        { ok: false, error: expected ? e.message : '本机服务异常，请检查目录权限和剩余空间' },
        expected ? e.status : 500,
      );
    }
  });
  await new Promise((ready, reject) => {
    http.once('error', reject);
    http.listen(port, host, () => {
      http.off('error', reject);
      ready();
    });
  });
  const ticker = setInterval(publish, 25);
  const url = 'http://' + host + ':' + http.address().port;
  const close = () =>
    new Promise((resolve) => {
      clearInterval(ticker);
      bridge.close();
      for (const conn of clients) conn.end();
      http.close(() => resolve());
      http.closeAllConnections();
    });
  return { url, room, close, instance };
}

export function openDesk(url) {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]];
  const proc = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true });
  proc.on('error', () => console.warn('请在浏览器打开 ' + url));
  proc.unref();
}
async function main() {
  const port = Number(process.env.PORT || 17321);
  ensure(Number.isInteger(port) && port >= 0 && port <= 65535, 'PORT 需要是 0–65535 的整数');
  const auto = process.argv.includes('--open');
  const launch = (p) =>
    startServer({
      port: p,
      dataDir: process.env.TULIP_DATA_DIR || undefined,
      dyhubPort: Number(process.env.DYHUB_PORT || 8757),
    });
  let app;
  try {
    app = await launch(port);
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    const url = 'http://' + host + ':' + port;
    const health = await fetch(url + '/api/health', { signal: AbortSignal.timeout(900), redirect: 'error' })
      .then((r) => r.json())
      .catch(() => null);
    if (health?.app === 'tulip-live') {
      console.log('放送台已在运行 ' + url);
      if (auto) openDesk(url);
      return;
    }
    app = await launch(0);
  }
  console.log(
    [
      '',
      '  团团放送局   Tulip Live',
      '  控制台    ' + app.url,
      '  采集画面  ' + app.url + '/stage',
      '  观众体验  ' + app.url + '/audience',
      '',
      '  仅本机运行 · 按 Ctrl+C 结束本场',
      '',
    ].join('\n'),
  );
  if (auto) openDesk(app.url);
  // Let an embedding launcher end its own child cleanly when the pipe closes.
  if (process.env.TULIP_QUIT_ON_EOF === '1') {
    process.stdin.once('end', () => app.close());
    process.stdin.resume();
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => app.close());
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error('启动失败', e.message);
    process.exitCode = 1;
  });
}
