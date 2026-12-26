import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openDesk, startServer } from '../server.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hub = resolve(root, '../dyhub');
const dataDir = resolve(process.env.TULIP_DATA_DIR || join(root, '.local'));
const stateFile = join(dataDir, 'live.json');
const stopFile = join(dataDir, 'live.shutdown');
const host = '127.0.0.1';
const url = (port) => 'http://' + host + ':' + port;
const stopping = process.argv.includes('--stop');
const auto = process.argv.includes('--open') && !process.argv.includes('--headless');
const busy = (error) => error.code === 'EADDRINUSE' || error.code === 'EACCES';
const timeout = 60000;

function portOf(key, fallback) {
  const value = Number(process.env[key] || fallback);
  if (!Number.isInteger(value) || value < 0 || value > 65535) throw Error(key + ' 需要是 0–65535 的整数');
  return value;
}

function directoryId(dir) {
  const path = realpathSync.native(dir);
  return createHash('sha256')
    .update(process.platform === 'win32' ? path.toLowerCase() : path)
    .digest('hex');
}

// An OS-owned lock also covers the time spent starting the browser. No commands are accepted over IPC.
async function lockDirectory() {
  const id = 'tulip-live-' + directoryId(dataDir);
  const path =
    process.platform === 'win32'
      ? '\\\\.\\pipe\\' + id
      : process.platform === 'linux'
        ? '\0' + id
        : join(dataDir, 'live.sock');
  const lock = createServer((socket) => socket.destroy());
  try {
    lock.listen(path);
    await once(lock, 'listening');
    return lock;
  } catch (error) {
    if (error.code === 'EADDRINUSE') return null;
    throw error;
  }
}

function readState() {
  try {
    return JSON.parse(readFileSync(stateFile, 'utf8'));
  } catch {
    return null;
  }
}

async function probe(port, path) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  try {
    const res = await fetch(url(port) + path, { redirect: 'error', signal: AbortSignal.timeout(2000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function verified(state, requireHub) {
  const health = await probe(state.port, '/api/health');
  if (!health?.ok || health.app !== 'tulip-live' || !state.instance || health.instance !== state.instance)
    return false;
  const bridge = await probe(state.port, '/api/dyhub');
  if (bridge?.port !== state.dyhubPort) return false;
  if (!requireHub) return true;
  const stats = await probe(state.dyhubPort, '/api/stats');
  return Array.isArray(stats?.rooms) && typeof stats.wsClients === 'number';
}

function show(state, reused) {
  const desk = url(state.port);
  console.log(reused ? '团团放送局已在运行' : '团团放送局', desk);
  console.log('纯净画面', desk + '/stage');
  console.log('DyHub', url(state.dyhubPort));
  if (!reused) console.log('默认未接入直播间。按 Ctrl+C 退出两项服务，免安装版也可双击 Stop.cmd。');
  if (auto) openDesk(desk + '/?live');
}

async function existing(owner) {
  const deadline = Date.now() + timeout;
  do {
    const state = readState();
    if (state) {
      if (state.owner !== owner) throw Error('数据目录正由另一份联动程序使用。请使用各自的数据目录。');
      if (await verified(state, !stopping)) {
        if (!stopping) return show(state, true);
        writeFileSync(stopFile, state.instance);
        for (let i = 0; i < 150; i++) {
          await wait(100);
          if (readState()?.instance !== state.instance) return console.log('本目录的联动服务已停止。');
        }
        throw Error('已请求停止，但尚未确认退出。请检查启动窗口。');
      }
      throw Error('已有联动正在退出或服务异常，已保留原场次。请检查启动窗口。');
    }
    await wait(150);
  } while (Date.now() < deadline);
  throw Error('等待正在启动的联动服务超时。请检查启动窗口。');
}

async function runHub() {
  process.once('disconnect', () => {
    if (process.listenerCount('SIGTERM')) process.emit('SIGTERM');
    else process.exit(0);
  });
  const accounts = await import(pathToFileURL(join(hub, 'dist/collector/accountStore.js')));
  if (!accounts.getDefaultAccountId()) accounts.createAccount('默认');
  await import(pathToFileURL(join(hub, 'dist/index.js')));
}

function hubEnv(port) {
  const temp = join(dataDir, 'tmp');
  mkdirSync(temp, { recursive: true });
  const env = {
    ...process.env,
    TEMP: temp,
    TMP: temp,
    TMPDIR: temp,
    DYHUB_HOST: host,
    DYHUB_PORT: String(port),
    DYHUB_HEADED: '0',
    DYHUB_COLLECTOR: 'browser',
  };
  delete env.DYHUB_COOKIE;
  if (process.platform === 'win32' && !env.DYHUB_CHROME) {
    const candidates = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    const browsers = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'];
    const installed = browsers.flatMap((name) => candidates.map((dir) => join(dir, name))).find(existsSync);
    if (installed) env.DYHUB_CHROME = installed;
  }
  return env;
}

async function availablePort(port) {
  const test = createServer();
  try {
    test.listen(port, host);
    await once(test, 'listening');
  } catch (error) {
    if (port && busy(error)) return availablePort(0);
    throw error;
  }
  const selected = test.address().port;
  await new Promise((done) => test.close(done));
  return selected;
}

function launchHub(port) {
  const child = fork(fileURLToPath(import.meta.url), ['--hub', '--headless'], {
    cwd: hub,
    env: hubEnv(port),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });
  // Only the pinned DyHub build's own post-listen marker can signal readiness.
  // Its remaining output may include room or account information, so do not relay it.
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('DyHub 启动超时，请检查 Chrome 或 Edge。')), timeout);
    let occupied = false;
    child.stderr.on('data', (s) => {
      if (/EADDRINUSE|EACCES.*127\.0\.0\.1/.test(s.toString())) occupied = true;
    });
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (line === '[dyhub] 管理台就绪: ' + url(port)) {
        clearTimeout(timer);
        resolve(true);
      }
    });
    child.once('error', () => {
      clearTimeout(timer);
      reject(Error('无法启动 DyHub 子进程。请检查便携包是否完整。'));
    });
    child.once('exit', () => {
      clearTimeout(timer);
      if (occupied) resolve(false);
      else reject(Error('DyHub 启动失败。请检查 Chrome 或 Edge 是否可用，目录是否可写及依赖是否完整。'));
    });
  });
  return { child, ready };
}

async function runStack(owner) {
  if (!existsSync(join(hub, 'dist/index.js')) || !existsSync(join(hub, 'dist/ui/dashboard.html')))
    throw Error('未找到 DyHub。请完整解压便携包，源码版请按 docs/DYHUB.md 构建同级目录中的 DyHub。');
  const port = portOf('PORT', 17321);
  let dyhubPort = portOf('DYHUB_PORT', 8757);
  let app, child, watch, stop;
  const stopped = new Promise((done) => {
    stop = done;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      dyhubPort = await availablePort(attempt ? 0 : dyhubPort);
      const launch = launchHub(dyhubPort);
      child = launch.child;
      if (await launch.ready) break;
      if (attempt === 2) throw Error('无法为 DyHub 分配空闲端口。');
    }
    const launch = (port) => startServer({ port, dyhubPort, dataDir, samples: 0 });
    try {
      app = await launch(port);
    } catch (error) {
      if (!port || !busy(error)) throw error;
      app = await launch(0);
    }
    const state = {
      owner,
      instance: app.instance,
      port: Number(new URL(app.url).port),
      dyhubPort,
      pid: process.pid,
    };
    if (!(await verified(state, true)) || !child.connected) throw Error('联动服务未就绪，请检查本机端口。');
    writeFileSync(stateFile + '.tmp', JSON.stringify(state));
    renameSync(stateFile + '.tmp', stateFile);
    watch = setInterval(() => {
      try {
        if (existsSync(stopFile) && readFileSync(stopFile, 'utf8') === app.instance) stop();
      } catch {
        // The request file may still be in use by the second process. Retry next tick.
      }
    }, 300);
    child.once('exit', () => {
      if (watch) {
        console.error('DyHub 已退出，当前放送台场次仍保留。保存录像后可停止并重新启动联动。');
        process.exitCode = 1;
      }
    });
    show(state, false);
    await stopped;
  } finally {
    clearInterval(watch);
    watch = null;
    await app?.close();
    if (child?.connected) {
      const exit = once(child, 'exit');
      child.disconnect();
      const guard = setTimeout(() => child.kill(), 10000);
      try {
        await exit;
      } finally {
        clearTimeout(guard);
      }
    }
    if (app && readState()?.instance === app.instance) {
      if (existsSync(stopFile) && readFileSync(stopFile, 'utf8') === app.instance) unlinkSync(stopFile);
      unlinkSync(stateFile);
    }
  }
}

async function main() {
  if (process.argv.includes('--hub') && process.send) return runHub();
  mkdirSync(dataDir, { recursive: true });
  const owner = directoryId(root);
  const lock = await lockDirectory();
  if (!lock) return existing(owner);
  try {
    if (stopping) return console.log('本目录未检测到正在运行的联动服务。');
    await runStack(owner);
  } finally {
    lock.close();
  }
}

try {
  await main();
} catch (error) {
  console.error('联动失败', error.code ? '请检查目录权限、运行文件及端口。' + error.code : error.message);
  // An IPC listener keeps a fork alive after an import error. Fail fast so the launcher can report it.
  if (process.argv.includes('--hub') && process.connected) process.exit(1);
  process.exitCode = 1;
}
