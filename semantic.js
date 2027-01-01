const { app, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

let ort = null;
let tokenizers = null;

const DIM = 384;
const MAX_TOKENS = 256;
const BATCH = 16;

const state = {
  ready: false,
  loading: false,
  warming: false,
  error: '',
  session: null,
  tokenizer: null,
  entries: [],   // {key, kind, text}
  matrix: null,  // Float32Array N*DIM (L2-normalized)
  dim: DIM,
  dataVersion: '',
  source: 'shipped',
  loadMs: 0,
};

function modelDir() {
  const dev = path.join(__dirname, 'app', 'models', 'e5-small');
  if (fs.existsSync(dev)) {
    if (__dirname.includes('app.asar') && !__dirname.includes('app.asar.unpacked')) {
      return dev.replace('app.asar', 'app.asar.unpacked');
    }
    return dev;
  }
  let base = __dirname;
  if (base.includes('app.asar')) base = base.replace('app.asar', 'app.asar.unpacked');
  return path.join(base, 'app', 'models', 'e5-small');
}

function unpackModelPath(file) {
  let p = path.join(modelDir(), file);
  if (p.includes('app.asar') && !p.includes('app.asar.unpacked')) {
    p = p.replace('app.asar', 'app.asar.unpacked');
  }
  return p;
}

function cacheDir() { return path.join(app.getPath('userData'), 'semantic'); }
function cacheBin() { return path.join(cacheDir(), 'index.bin'); }
function cacheJson() { return path.join(cacheDir(), 'index.json'); }
function ensureCacheDir() { try { fs.mkdirSync(cacheDir(), { recursive: true }); } catch {} }

function loadRuntime() {
  if (!ort) ort = require('onnxruntime-node');
  if (!tokenizers) tokenizers = require('@huggingface/tokenizers');
}

function int64(arr) {
  const b = new BigInt64Array(arr.length);
  for (let i = 0; i < arr.length; i += 1) b[i] = BigInt(arr[i] >>> 0);
  return b;
}

// Batch-passage embedding. texts: array of plain strings (no prefix).
// Returns array of L2-normalized Float32Array vectors.
async function embedPassages(texts) {
  const enc = texts.map((t) => {
    const r = state.tokenizer.encode(t);
    const ids = (r.ids || []).slice(0, MAX_TOKENS);
    const mask = (r.attention_mask || ids.map(() => 1)).slice(0, MAX_TOKENS);
    if (!ids.length) ids = [0];
    if (!mask.length) mask = [1];
    return { ids, mask };
  });
  const maxLen = Math.max(1, ...enc.map((s) => s.ids.length));
  const num = texts.length;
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
    input_ids: new ort.Tensor('int64', int64(batchIds), [num, maxLen]),
    attention_mask: new ort.Tensor('int64', int64(batchMask), [num, maxLen]),
    token_type_ids: new ort.Tensor('int64', new BigInt64Array(num * maxLen), [num, maxLen]),
  };
  const out = await state.session.run(feeds);
  const key = state.session.outputNames[0];
  const data = out[key].data;
  const dim = out[key].dims[2] || DIM;
  const vecs = [];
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
    for (let k = 0; k < dim; k += 1) vec[k] /= norm;
    vecs.push(vec);
  }
  return { vecs, dim };
}

// Embed a single QUERY; always returns {vec, dim} L2-normalized.
async function embedQuery(text) {
  const { vecs } = await embedPassages([`query: ${text}`]);
  return { vec: vecs[0], dim: DIM };
}

function dotSearch(qvec, limit, kinds) {
  if (!state.matrix) return [];
  const n = state.entries.length;
  const dim = state.dim;
  const maxRes = Math.max(limit || 20, 1);
  const hasKinds = kinds && kinds.length;
  const res = [];
  for (let i = 0; i < n; i += 1) {
    if (hasKinds && !kinds.includes(state.entries[i].kind)) continue;
    const base = i * dim;
    let score = 0;
    for (let j = 0; j < dim; j += 1) score += qvec[j] * state.matrix[base + j];
    if (res.length < maxRes) {
      res.push({ index: i, score });
      if (res.length === maxRes) res.sort((a, b) => b.score - a.score);
    } else if (score > res[res.length - 1].score) {
      res[res.length - 1] = { index: i, score };
      res.sort((a, b) => b.score - a.score);
    }
  }
  return res;
}

async function search(query, { limit = 16, kinds = ['rule', 'law', 'term'], minScore = 0 } = {}) {
  if (!state.ready || !state.matrix || !state.session) {
    return { ok: false, results: [], status: status() };
  }
  const safe = String(query || '').trim();
  if (!safe) return { ok: true, results: [], status: status() };
  try {
    const { vec } = await embedQuery(safe);
    const hits = dotSearch(vec, limit, kinds);
    const threshold = Math.max(minScore, 0.35);
    const results = [];
    for (const h of hits) {
      if (h.score < threshold) continue;
      results.push({ key: state.entries[h.index].key, kind: state.entries[h.index].kind, score: h.score });
    }
    return { ok: true, results, status: status() };
  } catch (err) {
    return { ok: false, error: (err && err.message) || String(err), results: [], status: status() };
  }
}

async function buildIndex(items, dataVersion, cacheToDisk) {
  state.matrix = new Float32Array(items.length * DIM);
  state.entries = items;
  state.entriesText = items.map((it) => `passage: ${it.text}`);
  const started = Date.now();
  for (let i = 0; i < items.length; i += BATCH) {
    const chunk = items.slice(i, i + BATCH);
    const { vecs, dim } = await embedPassages(chunk.map((it) => `passage: ${it.text}`));
    for (let s = 0; s < chunk.length; s += 1) {
      const base = (i + s) * DIM;
      for (let k = 0; k < DIM; k += 1) state.matrix[base + k] = vecs[s][k];
    }
    if ((i / BATCH) % 16 === 0) await new Promise((r) => setImmediate(r));
  }
  state.dim = DIM;
  state.dataVersion = dataVersion || '';
  state.source = 'rebuilt';
  state.loadMs = Date.now() - started;
  if (cacheToDisk) {
    try {
      ensureCacheDir();
      fs.writeFileSync(cacheBin(), Buffer.from(state.matrix.buffer, state.matrix.byteOffset, state.matrix.byteLength));
      fs.writeFileSync(cacheJson(), JSON.stringify({ dim: DIM, dataVersion: state.dataVersion, source: 'rebuilt', entries: state.entries }));
    } catch (err) {
      console.error('[semantic] cache write failed', err && err.message);
    }
  }
  return state.entries.length;
}

function entriesForItems(rules, laws, terms) {
  const items = [];
  const seen = new Set();
  const add = (key, kind, text) => {
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ key, kind, text });
  };
  (rules || []).forEach((doc) => {
    (doc.items || []).forEach((it) => {
      add(`rule:${doc.id}|${it.num}`, 'rule',
        `${doc.title}. Пункт ${it.num} ${it.name || ''}: ${it.text || ''}${it.penalty ? ' Наказание: ' + it.penalty : ''}`);
    });
  });
  (laws || []).forEach((doc) => {
    (doc.items || []).forEach((it) => {
      add(`law:${doc.id}|${it.num}`, 'law',
        `${doc.title} ${doc.kind || ''}. Статья ${it.num} ${it.name || ''}: ${it.text || ''}`);
    });
  });
  (terms || []).forEach((term, idx) => {
    add(`t:${idx}`, 'term', `${term.term} (${term.full}). ${term.desc} Пример: ${term.example}`);
  });
  return items;
}

async function initSemantic({ getData, warmup = true } = {}) {
  const dir = modelDir();
  const modelPath = unpackModelPath('model_quantized.onnx');
  const tokenizerJsonPath = path.join(dir, 'tokenizer.json');
  const tokenizerCfgPath = path.join(dir, 'tokenizer_config.json');
  const shippedBin = path.join(dir, 'index.bin');
  const shippedJson = path.join(dir, 'index.json');

  state.loading = true;
  state.error = '';
  const started = Date.now();
  try {
    loadRuntime();
    state.session = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['cpu'],
      intraOpNumThreads: Math.min(6, require('node:os').cpus().length || 4),
    });
    const tj = JSON.parse(fs.readFileSync(tokenizerJsonPath, 'utf8'));
    const tc = JSON.parse(fs.readFileSync(tokenizerCfgPath, 'utf8'));
    state.tokenizer = new tokenizers.Tokenizer(tj, tc);
    state.ready = true;
  } catch (err) {
    state.ready = false;
    state.error = (err && err.message) || String(err);
    state.loading = false;
    console.error('[semantic] init failed', state.error);
    return { ok: false, error: state.error };
  }

  // Load shipped index first.
  try {
    if (fs.existsSync(shippedBin) && fs.existsSync(shippedJson)) {
      const meta = JSON.parse(fs.readFileSync(shippedJson, 'utf8'));
      const buf = fs.readFileSync(shippedBin);
      state.matrix = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
      state.entries = meta.entries || [];
      state.dim = meta.dim || DIM;
      state.dataVersion = meta.dataVersion || '';
      state.source = 'shipped';
    }
  } catch (err) {
    console.error('[semantic] shipped index load failed', err && err.message);
  }

  // Refresh against current data if versions differ.
  if (state.ready && getData) {
    try {
      const current = getData();
      if (current && current.version) {
        if (current.version !== state.dataVersion) {
          // cached rebuilt index for this version?
          let rebuilt = false;
          try {
            if (fs.existsSync(cacheBin()) && fs.existsSync(cacheJson())) {
              const meta = JSON.parse(fs.readFileSync(cacheJson(), 'utf8'));
              if (meta.dataVersion === current.version) {
                const buf = fs.readFileSync(cacheBin());
                state.matrix = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
                state.entries = meta.entries || [];
                state.dim = meta.dim || DIM;
                state.dataVersion = meta.dataVersion;
                state.source = 'rebuilt';
                rebuilt = true;
              }
            }
          } catch {}
          if (!rebuilt) {
            const items = entriesForItems(current.rules, current.laws, current.terms);
            await buildIndex(items, current.version, true);
          }
        } else if (!state.entries.length) {
          const items = entriesForItems(current.rules, current.laws, current.terms);
          await buildIndex(items, current.version, true);
        }
      }
    } catch (err) {
      console.error('[semantic] refresh failed', err && err.message);
    }
  }

  state.loadMs = Date.now() - started;
  state.loading = false;
  if (warmup && state.ready && !state.warming) {
    state.warming = true;
    embedQuery('человек убил без причины').finally(() => { state.warming = false; });
  }
  return { ok: state.ready, error: state.error, entries: state.entries.length };
}

function status() {
  return {
    ready: state.ready && !!state.session && !!state.tokenizer,
    loading: state.loading,
    warming: state.warming,
    error: state.error,
    count: state.entries.length,
    dim: state.dim,
    dataVersion: state.dataVersion,
    source: state.source,
  };
}

function initIpc() {
  ipcMain.handle('semantic:status', () => status());
  ipcMain.handle('semantic:search', async (_e, query, opts) => search(query, opts || {}));
  ipcMain.handle('semantic:refresh', async () => ({ ok: state.ready, status: status() }));
}

module.exports = { initSemantic, initIpc, status, search, modelDir };