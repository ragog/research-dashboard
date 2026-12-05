// Drives a headless Chromium over the DevTools protocol, with no npm package.
// Used by the browser smoke test, which is skipped when no browser is found.
// Set CHROME_PATH to point at a Chrome or Chromium binary.

import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

export function findBrowser() {
  const home = os.homedir();
  const cache = [path.join(home, 'Library/Caches/ms-playwright'), path.join(home, '.cache/ms-playwright')].flatMap(dir =>
    fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => d.startsWith('chromium')).sort().reverse().flatMap(d =>
      fs.readdirSync(path.join(dir, d)).flatMap(sub => ['chrome-headless-shell', 'chrome', 'Chromium.app/Contents/MacOS/Chromium'].map(bin => path.join(dir, d, sub, bin)))) : []);
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    ...cache,
  ];
  return candidates.find(p => p && fs.existsSync(p) && fs.statSync(p).isFile()) ?? null;
}

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on('error', reject);
});

// Starts the dashboard server on a free port. Returns { url, stop }.
export async function startServer(root) {
  const port = await freePort();
  const child = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => { child.stdout.once('data', resolve); child.once('exit', () => reject(new Error('server did not start'))); });
  return { url: `http://localhost:${port}`, stop: () => child.kill() };
}

// Opens one page. Returns { evaluate, waitFor, screenshot, close }.
export async function openPage(binary, url, { width = 1400, height = 900 } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-test-'));
  const child = spawn(binary, ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let err = '';
    child.stderr.on('data', d => { err += d; const m = err.match(/DevTools listening on (ws:\S+)/); if (m) resolve(m[1]); });
    child.once('exit', () => reject(new Error('browser exited: ' + err)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const { targetId } = await send('Target.createTarget', { url });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

  // Runs an expression in the page and returns its value. Promises are awaited.
  async function evaluate(expression) {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  // Waits until the expression is truthy and returns its value.
  async function waitFor(expression, ms = 15000) {
    const end = Date.now() + ms;
    for (;;) {
      const v = await evaluate(expression).catch(() => null);
      if (v) return v;
      if (Date.now() > end) throw new Error('timed out waiting for: ' + expression);
      await new Promise(r => setTimeout(r, 50));
    }
  }
  async function screenshot(file) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
  }
  async function close() {
    ws.close();
    child.kill();
    await new Promise(r => child.once('exit', r));
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
  return { evaluate, waitFor, screenshot, close };
}
