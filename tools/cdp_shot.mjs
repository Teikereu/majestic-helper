import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const WebSocket = require('ws');

const root = 'E:/madj';
const port = 9333;
const docs = path.join(root, 'docs');
fs.mkdirSync(docs, { recursive: true });
const exe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe');
const child = spawn(exe, ['.', `--remote-debugging-port=${port}`], { cwd: root, stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}
async function waitTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await getJson(`http://127.0.0.1:${port}/json/list`);
      const page = list.find((t) => t.type === 'page' && /index\.html/.test(t.url || ''));
      if (page) return page;
    } catch {}
    await sleep(500);
  }
  throw new Error('devtools target not found');
}

let ws;
let seq = 0;
const pending = new Map();
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text || 'eval error');
  return res.result?.value;
}
async function shot(name) {
  const res = await send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(docs, name);
  fs.writeFileSync(file, Buffer.from(res.data, 'base64'));
  console.log('shot', file);
}

try {
  const target = await waitTarget();
  ws = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 100 * 1024 * 1024 });
  await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await sleep(3500);
  const info = await evaluate(`(() => ({
    title: document.title,
    accent: getComputedStyle(document.body).getPropertyValue('--accent').trim(),
    bg: getComputedStyle(document.body).getPropertyValue('--bg').trim(),
    rulesDocs: document.querySelectorAll('#rulesList .doc-card').length,
    lawsDocs: document.querySelectorAll('#lawsList .doc-card').length,
    hidden: {
      practice: !document.querySelector('.rail-btn[data-view="practice"]') || document.querySelector('.rail-btn[data-view="practice"]').offsetParent === null,
      wheel: !document.querySelector('.rail-btn[data-view="wheel"]') || document.querySelector('.rail-btn[data-view="wheel"]').offsetParent === null,
      bp: !document.querySelector('.rail-btn[data-view="bp"]') || document.querySelector('.rail-btn[data-view="bp"]').offsetParent === null,
      tg: !document.querySelector('[data-set-tab="telegram"]') || document.querySelector('[data-set-tab="telegram"]').offsetParent === null,
      discordCard: !document.querySelector('#discordToggle') || document.querySelector('#discordToggle').offsetParent === null,
    },
    dbStat: document.querySelector('#dbStat')?.textContent,
    serverTabs: [...document.querySelectorAll('#serverTabs .chip')].map(x => x.textContent),
    homeStats: [...document.querySelectorAll('.hero-stats b')].map(x => x.textContent),
    homeH1: document.querySelector('.home-hero h2')?.innerText,
    themePresets: [...document.querySelectorAll('#themePresets .theme-preset b')].map(x => x.textContent),
    sem: null,
  }))()`);
  console.log('INFO', JSON.stringify(info));
  await shot('screen-home.png');

  // Laws
  await evaluate(`document.querySelector('.rail-btn[data-view="laws"]').click()`);
  await sleep(700);
  await shot('screen-laws.png');

  // Settings/theme
  await evaluate(`document.querySelector('#settingsBtn').click()`);
  await sleep(700);
  await shot('screen-settings.png');
  await evaluate(`document.querySelector('#settingsClose').click()`);
  await sleep(300);

  // Search
  await evaluate(`(() => { document.querySelector('.rail-btn[data-view="search"]').click(); const q = document.querySelector('#q'); q.value = 'ограбление банка'; q.dispatchEvent(new Event('input')); })()`);
  await sleep(1800);
  const search = await evaluate(`[...document.querySelectorAll('#results .result')].slice(0,5).map(r => ({num: r.querySelector('.result-num')?.textContent, doc: r.querySelector('.result-doc')?.textContent, name: r.querySelector('.result-name')?.textContent}))`);
  console.log('SEARCH', JSON.stringify(search));
  await shot('screen-search.png');

  // AI
  await evaluate(`(() => { document.querySelector('.rail-btn[data-view="ai"]').click(); const i = document.querySelector('#aiInput'); i.value = 'Я ехал на машине, меня подрезали, я вышел и застрелил водителя без отыгровки. Потом вернулся на место смерти и убил ещё раз.'; i.dispatchEvent(new Event('input')); document.querySelector('#aiRun').click(); })()`);
  await sleep(5000);
  const ai = await evaluate(`({ verdict: document.querySelector('#aiResult .verdict h3')?.textContent || null, cards: document.querySelectorAll('#aiResult .result').length, html: (document.querySelector('#aiResult')?.innerText || '').slice(0, 700) })`);
  console.log('AI', JSON.stringify(ai));
  await shot('screen-ai.png');

  // Semantic status via preload
  const sem = await evaluate(`window.majestic.semanticStatus()`);
  console.log('SEM', JSON.stringify(sem));
} catch (err) {
  console.error('CDP ERROR', err && err.message);
} finally {
  try { child.kill(); } catch {}
  try { ws && ws.close(); } catch {}
  setTimeout(() => process.exit(0), 500);
}
