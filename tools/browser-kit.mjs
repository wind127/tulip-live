import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { resolve } from 'node:path';
import { startServer } from '../server.mjs';

export async function browser() {
  const options = [
    process.env.BROWSER,
    process.env['ProgramFiles(x86)'] + '/Microsoft/Edge/Application/msedge.exe',
    process.env.ProgramFiles + '/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ];
  const executablePath = options.find((x) => x && existsSync(x));
  if (!executablePath) throw Error('浏览器未找到，请将环境变量 BROWSER 指向 Chrome、Edge 或 Chromium。');
  return chromium.launch({
    headless: true,
    executablePath,
    args: [
      '--disable-component-update',
      '--disable-background-networking',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
    ],
  });
}
export function scratch(label = 'session') {
  mkdirSync('artifacts', { recursive: true });
  return mkdtempSync(resolve('artifacts', label + '-'));
}
export async function session(fn, options = {}) {
  const dataDir = scratch();
  let app = await startServer({ port: 0, dataDir, ...options });
  const restart = async (duringOutage) => {
    const port = Number(new URL(app.url).port);
    await app.close();
    await duringOutage();
    app = await startServer({ dataDir, ...options, port });
    return app;
  };
  let web;
  try {
    web = await browser();
    return await fn({ ...app, web, dataDir, restart });
  } finally {
    await web?.close();
    await app.close();
  }
}
export async function event(url, data) {
  const res = await fetch(url + '/api/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await res.json();
  if (!result.ok) throw Error(result.error);
  return result;
}
