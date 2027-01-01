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

async function embedPassage(text, index) {
  const enc = tokenizer.encode(`passage: ${text}`);
  let ids = (enc.ids || []).slice(0, MAX_TOKENS);
  let mask = (enc.attention_mask || ids.map(() => 1)).slice(0, MAX_TOKENS);
  if (!ids.length) ids = [0];
  if (!mask.length) mask = [1];
  const len = ids.length;
  const feeds = {
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map((x) => BigInt(x))), [1, len]),
    attention_mask: new ort.Tensor('int64', BigInt64Array.from(mask.map((x) => BigInt(x))), [1, len]),
    token_type_ids: new ort.Tensor('int64', new BigInt64Array(len), [1, len]),
  };
  const out = await session.run(feeds);
  const key = session.outputNames[0];
  const data = out[key].data;
  const dim = out[key].dims[2] || DIM;
  const vec = new Float32Array(dim);
  let count = 0;
  for (let i = 0; i < len; i += 1) {
    if (!mask[i]) continue;
    count += 1;
    const off = i * dim;
    for (let j = 0; j < dim; j += 1) vec[j] += data[off + j];
  }
  let norm = 0;
  const denom = count || 1;
  for (let j = 0; j < dim; j += 1) {
    vec[j] /= denom;
    norm += vec[j] * vec[j];
  }
  norm = Math.sqrt(norm) || 1;
  const base = index * DIM;
  for (let j = 0; j < dim; j += 1) matrix[base + j] = vec[j] / norm;
}

const started = Date.now();
for (let i = 0; i < items.length; i += 1) {
  await embedPassage(items[i].text, i);
  if ((i + 1) % 500 === 0 || i === items.length - 1) {
    console.log(`${i + 1}/${items.length} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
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
