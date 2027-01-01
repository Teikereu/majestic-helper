import { spawn } from 'node:child_process';
import http from 'node:http';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const WebSocket = require('ws');

const exe = 'E:/madj/release/win-unpacked/Majestic Helper.exe';
const port = 9334;
const child = spawn(exe, [`--remote-debugging-port=${port}`], { cwd: 'E:/madj/release/win-unpacked', stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => { let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } }); }).on('error', reject);
  });
}
let ws, seq = 0; const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
}
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval error');
  return r.result?.value;
}
try {
  let target;
  for (let i = 0; i < 50; i++) {
    try { const list = await getJson(`http://127.0.0.1:${port}/json/list`); target = list.find((t) => t.type === 'page'); if (target) break; } catch {}
    await sleep(500);
  }
  if (!target) throw new Error('no target');
  ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 20 * 1024 * 1024 });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  ws.on('message', (raw) => { const m = JSON.parse(String(raw)); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } });
  await send('Runtime.enable');
  await sleep(2500);
  const appInfo = await evaluate(`window.majestic.appInfo()`);
  const upd = await evaluate(`(async () => { const r = await window.majestic.checkUpdate(); await new Promise(x => setTimeout(x, 1500)); const s = await window.majestic.updateState(); return { check: r, state: s }; })()`);
  const data = await evaluate(`(async () => { const r = await window.majestic.dataCheck(); await new Promise(x => setTimeout(x, 500)); const s = await window.majestic.dataState(); return { check: r, state: s }; })()`);
  console.log('APP', JSON.stringify(appInfo));
  console.log('UPDATE', JSON.stringify(upd));
  console.log('DATA', JSON.stringify(data));
} catch (e) {
  console.error('ERR', e && e.message);
} finally {
  try { child.kill(); } catch {}
  setTimeout(() => process.exit(0), 400);
}
