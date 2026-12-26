import { fork } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from '../server.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const hub = resolve(root, '../dyhub');
const dataDir = resolve(process.env.TULIP_DATA_DIR || join(root, '.local'));
const stopFile = join(dataDir, 'live.stop');
const port = Number(process.env.PORT || 17321);
const dyhubPort = Number(process.env.DYHUB_PORT || 8757);

async function runHub() {
  // Keep the service's own profile and accounts in its working directory, outside Tulip.
  process.once('disconnect', () => {
    if (process.listenerCount('SIGTERM')) process.emit('SIGTERM');
    else process.exit(0);
  });
  const accounts = await import(pathToFileURL(join(hub, 'dist/collector/accountStore.js')));
  if (!accounts.getDefaultAccountId()) accounts.createAccount('默认');
  await import(pathToFileURL(join(hub, 'dist/index.js')));
}

async function runStack() {
  if (!existsSync(join(hub, 'dist/index.js')) || !existsSync(join(hub, 'dist/ui/dashboard.html'))) {
    throw Error('请先按 docs/DYHUB.md 构建同级目录中的 DyHub。');
  }
  const env = {
    ...process.env,
    DYHUB_HOST: '127.0.0.1',
    DYHUB_PORT: String(dyhubPort),
    DYHUB_HEADED: '0',
    DYHUB_COLLECTOR: 'browser',
  };
  // Only use the login managed in the local DyHub console.
  delete env.DYHUB_COOKIE;
  if (process.platform === 'win32' && !env.DYHUB_CHROME) {
    const candidates = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    const browsers = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'];
    const installed = browsers.flatMap((name) => candidates.map((dir) => join(dir, name))).find(existsSync);
    if (installed) env.DYHUB_CHROME = installed;
  }
  const app = await startServer({ port, dyhubPort, dataDir, samples: 0 });
  const child = fork(fileURLToPath(import.meta.url), ['--hub'], { cwd: hub, env, windowsHide: true });
  // A file-based signal can stop a hidden launch without exposing an HTTP shutdown route.
  const stamp = () => statSync(stopFile, { throwIfNoEntry: false })?.mtimeMs;
  const started = stamp();
  const watch = setInterval(() => {
    if (stamp() !== started) stop();
  }, 500);
  let stopping = false;
  function stop() {
    if (stopping) return;
    stopping = true;
    clearInterval(watch);
    void app.close();
    if (child.connected) child.disconnect();
  }
  child.once('error', () => {
    console.error('无法启动 DyHub。');
    process.exitCode = 1;
    stop();
  });
  child.once('exit', (code) => {
    if (!stopping && code !== 0) {
      console.error('DyHub 退出，请检查浏览器、端口和安装目录。');
      process.exitCode = 1;
    }
    stop();
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop);
  console.log('团团放送局', app.url, '\n纯净画面', app.url + '/stage');
  console.log('默认未接入直播间。按 Ctrl+C 或运行 npm run live:stop 退出两项服务。');
}

try {
  if (process.argv.includes('--stop')) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(stopFile, String(Date.now()));
    console.log('已向此数据目录对应的联动服务发出停止请求。');
  } else if (process.argv.includes('--hub') && process.send) {
    await runHub();
  } else {
    await runStack();
  }
} catch (error) {
  console.error(error.code === 'EADDRINUSE' ? '端口已占用，请检查已启动的服务。' : error.message);
  process.exitCode = 1;
}
