import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Tokenizer } = require('@huggingface/tokenizers');
const ort = require('onnxruntime-node');

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const modelDir = path.join(root, 'app', 'models', 'e5-small');
const rules = JSON.parse(fs.readFileSync(path.join(root, 'data-dist', 'rules.json'), 'utf8'));
const laws = JSON.parse(fs.readFileSync(path.join(root, 'data-dist', 'laws.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data-dist', 'manifest.json'), 'utf8'));

function loadTerms() {
  const src = fs.readFileSync(path.join(root, 'app', 'rp-terms.js'), 'utf8');
  const win = {};
  new Function('window', src)(win);
  return Array.isArray(win.MH_TERMS) ? win.MH_TERMS : [];
}

const terms = loadTerms();

function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

const items = [];
const seen = new Set();
function add(key, kind, text) {
  if (seen.has(key)) return;
  seen.add(key);
  items.push({ key, kind, text: clean(text) });
}

for (const doc of rules) {
  for (const it of doc.items || []) {
    add(`rule:${doc.id}|${it.num}`, 'rule',
      `${doc.title}. Пункт ${it.num} ${it.name || ''}: ${it.text || ''}${it.penalty ? ' Наказание: ' + it.penalty : ''}`);
  }
}
for (const doc of laws) {
  for (const it of doc.items || []) {
    add(`law:${doc.id}|${it.num}`, 'law',
      `${doc.title} ${doc.kind || ''}. Статья ${it.num} ${it.name || ''}: ${it.text || ''}`);
  }
}
terms.forEach((term, idx) => {
  add(`term:${idx}`, 'term', `${term.term} (${term.full}). ${term.desc} Пример: ${term.example}`);
});

console.log(`items: ${items.length} (rules/laws/terms)`);

const tokenizerJson = JSON.parse(fs.readFileSync(path.join(modelDir, 'tokenizer.json'), 'utf8'));
const tokenizerConfig = JSON.parse(fs.readFileSync(path.join(modelDir, 'tokenizer_config.json'), 'utf8'));
const tokenizer = new Tokenizer(tokenizerJson, tokenizerConfig);
const session = await ort.InferenceSession.create(path.join(modelDir, 'model_quantized.onnx'), {
  executionProviders: ['cpu'],
  intraOpNumThreads: Math.min(8, require('node:os').cpus().length || 4),
});

const DIM = 384;
const MAX_TOKENS = 256;
const matrix = new Float32Array(items.length * DIM);

const BATCH = 16;
async function embedBatch(texts, startIndex) {
  const enc = texts.map((t) => {
    const r = tokenizer.encode(`passage: ${t}`);
    let ids = (r.ids || []).slice(0, MAX_TOKENS);
    let mask = (r.attention_mask || ids.map(() => 1)).slice(0, MAX_TOKENS);
    if (!ids.length) ids = [0];
    if (!mask.length) mask = [1];
    return { ids, mask };
  });
  const num = enc.length;
  const maxLen = Math.max(1, ...enc.map((s) => s.ids.length));
  const batchIds = new Int32Array(num * maxLen).fill(1);
  const batchMask = new Int32Array(num * maxLen);
  for (let i = 0; i < num; i += 1) {
    const seg = enc[i];
    for (let j = 0; j < maxLen; j += 1) {
      const idx = i * maxLen + j;
      if (j < seg.ids.length) { batchIds[idx] = seg.ids[j]; batchMask[idx] = seg.mask[j]; }
    }
  }
  const feeds = {
    input_ids: new ort.Tensor('int64', BigInt64Array.from(batchIds, (x) => BigInt(x)), [num, maxLen]),
    attention_mask: new ort.Tensor('int64', BigInt64Array.from(batchMask, (x) => BigInt(x)), [num, maxLen]),
    token_type_ids: new ort.Tensor('int64', new BigInt64Array(num * maxLen), [num, maxLen]),
  };
  const out = await session.run(feeds);
  const key = session.outputNames[0];
  const data = out[key].data;
  const dim = out[key].dims[2] || DIM;
  for (let i = 0; i < num; i += 1) {
    const seg = enc[i];
    const segLen = seg.ids.length;
    const vec = new Float32Array(dim);
    let count = 0;
    for (let j = 0; j < segLen; j += 1) {
      if (!seg.mask[j]) continue;
      count += 1;
      const off = (i * maxLen + j) * dim;
      for (let k = 0; k < dim; k += 1) vec[k] += data[off + k];
    }
    const denom = count || 1;
    let norm = 0;
    for (let k = 0; k < dim; k += 1) { vec[k] /= denom; norm += vec[k] * vec[k]; }
    norm = Math.sqrt(norm) || 1;
    const base = (startIndex + i) * DIM;
    for (let k = 0; k < dim; k += 1) matrix[base + k] = vec[k] / norm;
  }
}

const started = Date.now();
for (let i = 0; i < items.length; i += BATCH) {
  const chunk = items.slice(i, i + BATCH);
  await embedBatch(chunk.map((it) => it.text), i);
  const done = Math.min(i + BATCH, items.length);
  if (done % 500 === 0 || done === items.length || done < BATCH) {
    console.log(`${done}/${items.length} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  }
}

fs.writeFileSync(path.join(modelDir, 'index.bin'), Buffer.from(matrix.buffer, matrix.byteOffset, matrix.byteLength));
fs.writeFileSync(path.join(modelDir, 'index.json'), JSON.stringify({
  model: 'Xenova/multilingual-e5-small',
  file: 'model_quantized.onnx',
  dim: DIM,
  dataVersion: manifest.version || 0,
  generatedAt: new Date().toISOString(),
  entries: items.map((it) => ({ key: it.key, kind: it.kind })),
}));
console.log('saved index:', path.join(modelDir, 'index.json'), 'bin MB:', (matrix.byteLength / 1048576).toFixed(2));
