import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const WebSocket = require('ws');

const exe = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Majestic Helper', 'Majestic Helper.exe');
const port = 9335;
const child = spawn(exe, [`--remote-debugging-port=${port}`], { cwd: path.dirname(exe), stdio: 'ignore' });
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
  for (let i = 0; i < 60; i++) {
    try { const list = await getJson(`http://127.0.0.1:${port}/json/list`); target = list.find((t) => t.type === 'page'); if (target) break; } catch {}
    await sleep(500);
  }
  if (!target) throw new Error('no target');
  ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 20 * 1024 * 1024 });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  ws.on('message', (raw) => { const m = JSON.parse(String(raw)); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result); } });
  await send('Runtime.enable');
  await sleep(4500);
  const info = await evaluate(`(async () => {
    const snap = window.majestic.dataSnapshot || {};
    const laws = Array.isArray(snap.laws) ? snap.laws : [];
    const rules = Array.isArray(snap.rules) ? snap.rules : [];
    let sem = null; try { sem = await window.majestic.semanticStatus(); } catch (e) {}
    const upd0 = await window.majestic.checkUpdate();
    await new Promise(x => setTimeout(x, 1800));
    const upd = await window.majestic.updateState();
    const dat0 = await window.majestic.dataCheck();
    await new Promise(x => setTimeout(x, 500));
    const dat = await window.majestic.dataState();
    return {
      app: await window.majestic.appInfo(),
      rulesDocs: rules.length,
      lawsDocs: laws.length,
      servers: [...new Set(laws.map(d => d.server))].sort(),
      serverTabs: document.querySelectorAll('#serverTabs .chip').length,
      dbStat: document.querySelector('#dbStat')?.textContent,
      homeStats: [...document.querySelectorAll('.hero-stats b')].map(x => x.textContent),
      accent: getComputedStyle(document.body).getPropertyValue('--accent').trim(),
      sem: sem ? { ready: sem.ready, count: sem.count, dataVersion: sem.dataVersion, source: sem.source } : null,
      update: { status: upd.status, current: upd.current, latest: upd.latest, error: upd.error, available: upd.available },
      data: { current: dat.current, remote: dat.remote, ok: dat0.ok },
    };
  })()`);
  console.log('INSTALLED', JSON.stringify(info));
} catch (e) {
  console.error('ERR', e && e.message);
} finally {
  try { child.kill(); } catch {}
  setTimeout(() => process.exit(0), 400);
}
