/* Majestic RP — Помощник. Локальное приложение: данные в data/*.js */
(() => {
  'use strict';

  const api = window.majestic || {
    minimize() {}, maximize() {}, close() {},
    showWindow: async () => true,
    pin: async () => false,
    compact: async () => false,
    capsule: async () => false,
    capsuleState: async () => ({ capsule: false, compact: false }),
    setMiniSettings: async () => ({}),
    setHotkeys: async () => ({ voice: true, compact: true }),
    suspendHotkeys: async () => true,
    open: (url) => window.open(url, '_blank'),
    notify: async () => false,
    appInfo: async () => ({ version: '1.0.0', packaged: false }),
    whatsNew: async () => null,
    checkUpdate: async () => ({ ok: false, configured: false, error: 'Недоступно' }),
    downloadUpdate: async () => ({ ok: false, error: 'Недоступно' }),
    installUpdate: async () => ({ ok: false, error: 'Недоступно' }),
    updateState: async () => null,
    openReleases: async () => true,
    openUpdate: async () => true,
    updateCacheInfo: async () => ({ ok: false, size: 0 }),
    clearUpdateCache: async () => ({ ok: false, error: 'Недоступно' }),
    onUpdate() {},
    onWindowState() {}, onHotkeyVoice() {}, onHotkeyCompact() {}, onCompactSet() {}, onVoiceProgress() {},
    dataUpdate: async () => ({ ok: false, error: 'Недоступно' }),
    dataUpdateLaws: async () => ({ ok: false, error: 'Недоступно' }),
    dataCheck: async () => ({ ok: false, error: 'Недоступно' }),
    dataState: async () => null,
    onDataEvent() {},
    onDataProgress() {},
    voiceStatus: async () => ({ ready: false, models: [], exe: null }),
    voiceSetup: async () => ({ ok: false, error: 'Недоступно' }),
    transcribe: async () => ({ ok: false, error: 'Недоступно' }),
    cancelTranscribe: async () => false,
    telegramRequest: async () => ({ ok: false, error: 'Недоступно' }),
    saveShare: async () => ({ ok: false, error: 'Недоступно' }),
    copyText: async () => false,
    discordSet: async () => ({ ok: false, error: 'Недоступно' }),
    discordState: async () => ({ ok: false, enabled: false, error: '' }),
    discordActivity: async () => false,
    semanticStatus: async () => ({ ready: false, count: 0 }),
    semanticSearch: async () => ({ ok: false, results: [] }),
    semanticRefresh: async () => ({ ok: false }),
  };


  const DATA_SNAPSHOT = (window.majestic && window.majestic.dataSnapshot) || null;
  const RULES = (DATA_SNAPSHOT && Array.isArray(DATA_SNAPSHOT.rules) && DATA_SNAPSHOT.rules.length) ? DATA_SNAPSHOT.rules : (window.MH_RULES || []);
  const LAWS = (DATA_SNAPSHOT && Array.isArray(DATA_SNAPSHOT.laws) && DATA_SNAPSHOT.laws.length) ? DATA_SNAPSHOT.laws : (window.MH_LAWS || []);
  const CASES = window.MH_CASES || [];
  const TERMS = window.MH_TERMS || [];
  let dataUpdateReady = false;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
    },
  };

  /* ---------- утилиты ---------- */
  const norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const plain = (s) => norm(s).replace(/[^a-zа-я0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

  const escapeHtml = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function highlight(text, tokens) {
    let html = escapeHtml(text);
    const uniq = [...new Set(tokens.filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length);
    for (const tok of uniq.slice(0, 12)) {
      html = html.replace(new RegExp('(' + escRe(escapeHtml(tok)) + ')', 'gi'), '<mark>$1</mark>');
    }
    return html;
  }

  function snippet(text, tokens, len = 240) {
    const src = String(text || '').replace(/\s+/g, ' ');
    const low = norm(src);
    let pos = -1;
    for (const t of tokens) {
      const i = low.indexOf(norm(t));
      if (i >= 0 && (pos < 0 || i < pos)) pos = i;
    }
    if (pos < 0) return src.length > len ? src.slice(0, len).trim() + '…' : src;
    const start = Math.max(0, pos - Math.floor(len * 0.35));
    const end = Math.min(src.length, start + len);
    return (start > 0 ? '…' : '') + src.slice(start, end).trim() + (end < src.length ? '…' : '');
  }

  const plural = (n, a, b, c) => {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return a;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return b;
    return c;
  };

  /* ---------- иконки ---------- */
  const ICON_PATHS = {
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15.5H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5V21"/><path d="M8 7.5h7M8 11h5"/>',
    crown: '<path d="m4 17-1-10 5.5 4L12 4l3.5 7L21 7l-1 10z"/><path d="M5 20h14"/>',
    truck: '<path d="M14 18V6H2v12h2"/><path d="M14 9h4l4 4v5h-2"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    vault: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12h3.2M7 8v8M17 8v8"/>',
    mask: '<path d="M4 8c2.4-1.8 5-2.1 8-1 3-1.1 5.6-.8 8 1v4.5c0 3.6-3 6.6-8 7.5-5-.9-8-3.9-8-7.5z"/><path d="M8.5 11.5h2.2M13.3 11.5h2.2"/><path d="M10 15.2c1.3.7 2.7.7 4 0"/>',
    store: '<path d="m4 9.5 1.5-5h13L20 9.5"/><path d="M4 9.5h16"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-5.5h5V20"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    shieldCheck: '<path d="M12 3 5 6v6c0 4.2 2.9 7.4 7 9 4.1-1.6 7-4.8 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
    landmark: '<path d="m3 9 9-5 9 5"/><path d="M5 9v9M9.5 9v9M14.5 9v9M19 9v9"/><path d="M3 20h18"/>',
    gun: '<path d="M4 7h14v4h-7.5l-1.5 4H6z"/><path d="M14 11l2.2 7h-2.2L12.8 13"/><path d="M18 9h2"/>',
    siren: '<path d="M7 15a5 5 0 0 1 10 0"/><path d="M12 4v2M5.2 7.7l1.5 1.5M18.8 7.7l-1.5 1.5"/><rect x="4" y="15" width="16" height="3.5" rx="1.2"/><path d="M6 20.5h12"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22"/>',
    factory: '<path d="M3 20V10l6 3v-3l6 3V8l5 2.5V20z"/><path d="M7 16h2M12 16h2M17 16h1.5"/><path d="M6 10V5h3v4"/>',
    map: '<path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
    ballot: '<path d="M4 13h16v7H4z"/><path d="M8 13V8l4-4 4 4v5"/><path d="m10.2 8 1.6 1.6L15 6.5"/>',
    parachute: '<path d="M3.5 11a8.5 8.5 0 0 1 17 0z"/><path d="M8.5 11 12 19l3.5-8M12 11v8"/>',
    scroll: '<path d="M6 5h11a2 2 0 0 1 2 2v12H8a2 2 0 0 1-2-2z"/><path d="M6 5a2 2 0 0 0-2 2v2h2M19 19a2 2 0 0 0 2-2v-2h-2"/><path d="M9 9h6M9 13h4"/>',
    gavel: '<path d="m14.5 12.5-8 8a2.12 2.12 0 1 1-3-3l8-8"/><path d="m16 16 6-6"/><path d="m8 8 6-6"/><path d="m9 7 8 8"/><path d="m21 11-8-8"/>',
    clipboard: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1M9 10h6M9 14h6"/>',
    scales: '<path d="M12 4v16M7 20h10"/><path d="M5 7h14"/><path d="m5 7-2.5 6a3 3 0 0 0 5 0L5 7zM19 7l-2.5 6a3 3 0 0 0 5 0L19 7z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    idcard: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.5-1.3 1.6-2 3-2s2.5.7 3 2M13 10h5M13 13h4"/>',
    lock: '<rect x="5" y="10" width="14" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.2"/>',
    banknote: '<rect x="3" y="6" width="18" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.8"/><path d="M6.5 9.5h.01M17.5 14.5h.01"/>',
    heart: '<path d="M12 20s-7-4.4-7-9.5A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.5C19 15.6 12 20 12 20z"/><path d="M12 10.5v4M10 12.5h4"/>',
    car: '<path d="m5 13 1.8-5H17l2 5"/><rect x="3" y="13" width="18" height="4.5" rx="2"/><circle cx="7.5" cy="18.5" r="1.5"/><circle cx="16.5" cy="18.5" r="1.5"/>',
    users: '<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c.6-3 2.7-4.7 5.5-4.7s4.9 1.7 5.5 4.7"/><circle cx="17" cy="9.5" r="2.3"/><path d="M16 14.4c2.4.2 4 1.7 4.6 4.1"/>',
    waves: '<path d="M3 9c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 14c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 19c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/>',
    alert: '<path d="M12 4 3.5 19h17z"/><path d="M12 10v4M12 16.8h.01"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.9 2.2c-.9.6-1.4 1-1.4 2.1M12 17h.01"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.9-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.9z"/>',
    rotate: '<path d="M4 10a8 8 0 1 1 2.3 6.3"/><path d="M4 5v5h5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    searchX: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M8.5 8.5l5 5M13.5 8.5l-5 5"/>'
  };

  function svgIcon(name) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.doc}</svg>`;
  }

  const RULE_DOC_ICONS = {
    r1: ['book', 'violet'],
    r2: ['crown', 'amber'],
    r3: ['truck', 'cyan'],
    r4: ['vault', 'green'],
    r5: ['mask', 'pink'],
    r6: ['store', 'green'],
    r7: ['chat', 'blue'],
    r10: ['shieldCheck', 'cyan'],
    r11: ['landmark', 'blue'],
    r12: ['gun', 'red'],
    r14: ['siren', 'red'],
    r15: ['target', 'amber'],
    r1047: ['factory', 'amber'],
    r20184: ['map', 'violet'],
    r32940: ['ballot', 'blue'],
    r5353: ['parachute', 'cyan'],
  };

  function ruleDocMeta(doc) {
    if (RULE_DOC_ICONS[doc.id]) return RULE_DOC_ICONS[doc.id];
    const t = String(doc.title || '').toLowerCase();
    if (/лидер|фракц/.test(t)) return ['crown', 'amber'];
    if (/поставк|перехват/.test(t)) return ['truck', 'cyan'];
    if (/банк/.test(t)) return ['vault', 'green'];
    if (/похищ|ограблен/.test(t)) return ['mask', 'pink'];
    if (/бизнес/.test(t)) return ['store', 'green'];
    if (/форум/.test(t)) return ['chat', 'blue'];
    if (/сторонн|проверк/.test(t)) return ['shieldCheck', 'cyan'];
    if (/государств/.test(t)) return ['landmark', 'blue'];
    if (/криминал/.test(t)) return ['gun', 'red'];
    if (/военн|арми|оборон/.test(t)) return ['siren', 'red'];
    if (/войн|территор/.test(t)) return ['map', 'violet'];
    if (/цех|дилер/.test(t)) return ['factory', 'amber'];
    if (/выбор|гонк/.test(t)) return ['ballot', 'blue'];
    return ['book', 'violet'];
  }

  function lawDocMeta(doc) {
    const kind = String(doc.kind || '').toLowerCase();
    const t = String(doc.title || '').toLowerCase();
    if (/уголовн/.test(kind)) return ['gavel', 'red'];
    if (/коап|административ/.test(kind)) return ['clipboard', 'amber'];
    if (/процессуальн/.test(kind)) return ['scales', 'blue'];
    if (/трудов/.test(kind)) return ['briefcase', 'green'];
    if (/этик/.test(kind)) return ['idcard', 'violet'];
    if (/устав/.test(kind)) return ['book', 'cyan'];
    if (/дорожн|транспорт/.test(t)) return ['car', 'cyan'];
    if (/чрезвычайн|военном положении|вводимых правовых/.test(t)) return ['siren', 'amber'];
    if (/оружи|вооруж|оборон|военн|гвард/.test(t)) return ['gun', 'red'];
    if (/выбор|голосован/.test(t)) return ['ballot', 'amber'];
    if (/парти|объединен|митинг|собрани/.test(t)) return ['users', 'pink'];
    if (/полиц|прокурат|следствен|безопасн|охране|охраны|инспекц|собственн/.test(t)) return ['shieldCheck', 'blue'];
    if (/тайне|неприкосновен|должностных/.test(t)) return ['lock', 'violet'];
    if (/предпринимат|налог|бюджет|экономик/.test(t)) return ['banknote', 'green'];
    if (/территор|земел/.test(t)) return ['map', 'cyan'];
    if (/здоров|медиц|лекарств/.test(t)) return ['heart', 'pink'];
    if (/адвокат|судебн|судопроизвод|юстиц/.test(t)) return ['scales', 'blue'];
    if (/сми|средствах массовой|новостн|информац/.test(t)) return ['chat', 'pink'];
    if (/рыболовств|водн/.test(t)) return ['waves', 'cyan'];
    if (/документ/.test(t)) return ['doc', 'green'];
    if (/конституц/.test(kind)) return ['scroll', 'blue'];
    if (/фкз/.test(kind)) return ['landmark', 'blue'];
    if (/закон/.test(kind)) return ['scroll', 'green'];
    return ['doc', 'blue'];
  }

  function docIconHtml(doc, kind) {
    const meta = kind === 'law' ? lawDocMeta(doc) : ruleDocMeta(doc);
    return `<span class="dc-icon tone-${meta[1] || 'violet'}">${svgIcon(meta[0])}</span>`;
  }

  /* ---------- индекс ---------- */
  const INDEX = [];
  for (const doc of RULES) {
    for (const item of doc.items) {
      INDEX.push({
        kind: 'rule',
        docId: doc.id,
        docTitle: doc.title,
        group: doc.group,
        tag: doc.tag,
        num: item.num,
        name: item.name,
        text: item.text,
        penalty: item.penalty,
        section: item.section,
        url: doc.url,
        anchor: item.anchor || 'p' + String(item.num).replace(/\./g, '-'),
        src: item,
        prio: doc.id === 'r1' ? 0 : doc.group === 'general' ? 1 : doc.group === 'kutuz' ? 3 : 2,
      });
    }
  }
  for (const doc of LAWS) {
    for (const item of doc.items) {
      INDEX.push({
        kind: 'law',
        docId: doc.id,
        docTitle: doc.title,
        server: doc.server,
        num: item.num,
        name: item.name,
        text: item.text,
        penalty: item.penalty,
        section: item.section,
        url: doc.url,
        anchor: item.anchor,
        src: item,
        prio: 4,
      });
    }
  }

  const HAY = INDEX.map((e) => norm([e.docTitle, e.num, e.name, e.text, e.penalty, e.section, e.server || ''].join(' ')));

  /* ---------- состояние ---------- */
  const state = {
    view: 'home',
    lastView: 'home',
    filter: 'all',
    server: 'New York',
    query: '',
    sel: -1,
    doc: null,
    entryReturn: null,
    voiceTarget: 'search',
    aiBusy: false,
    voiceState: { ready: false, models: [], exe: null },
    practiceOutcome: 'all',
    practiceServer: 'all',
    practiceQuery: '',
    calc: store.get('majestic_calc', []),
    compact: false,
    capsule: false,
    capsuleText: '',
    searchSeq: 0,
  };

  const FAV_KEY = 'majestic_fav';
  const HIST_KEY = 'majestic_hist';
  const entryKey = (e) => e.docId + '|' + e.num;

  const HOTKEY_DEFS = [
    { id: 'voice', label: 'Голосовой вопрос', global: true, def: 'Control+Shift+Space' },
    { id: 'compact', label: 'Мини-режим поверх игры', global: true, def: 'Control+Shift+M' },
    { id: 'search', label: 'Фокус в поиск', global: false, def: 'Control+K' },
    { id: 'ai', label: 'Открыть ИИ-разбор', global: false, def: 'Control+Shift+A' },
  ];
  const HOTKEY_DEFAULTS = Object.fromEntries(HOTKEY_DEFS.map((d) => [d.id, d.def]));
  const savedHotkeys = store.get('majestic_hotkeys', {});
  const hotkeys = { ...HOTKEY_DEFAULTS };

  function isSafeGlobalAccel(acc) {
    const parts = String(acc || '').split('+').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return false;
    if (/^Mouse[3-5]$/.test(parts[0])) return true;
    if (parts.some((p) => ['Control', 'Alt', 'Super'].includes(p))) return true;
    const key = parts[parts.length - 1];
    return /^F([1-9]|1[0-9]|2[0-4])$/i.test(key)
      || ['Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Pause', 'ScrollLock'].includes(key);
  }

  function isBlockedLocal(acc) {
    const parts = String(acc || '').split('+');
    if (parts.length !== 1) return false;
    return ['Escape', 'Tab', 'CapsLock', 'Space', 'Enter'].includes(parts[0]);
  }

  for (const d of HOTKEY_DEFS) {
    if (savedHotkeys && typeof savedHotkeys[d.id] === 'string' && savedHotkeys[d.id]) hotkeys[d.id] = savedHotkeys[d.id];
    if (d.global && !isSafeGlobalAccel(hotkeys[d.id])) hotkeys[d.id] = d.def;
    if (!d.global && isBlockedLocal(hotkeys[d.id])) hotkeys[d.id] = d.def;
  }
  let hkEditing = null;

  function prettyAccel(acc) {
    return String(acc || '')
      .replace(/Control/g, 'Ctrl')
      .replace(/Super/g, 'Win')
      .replace(/Mouse([3-5])/g, 'Мышь $1')
      .replace(/\+/g, ' + ');
  }

  function accelFromEvent(e) {
    const mods = [];
    if (e.ctrlKey) mods.push('Control');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Super');
    const code = e.code || '';
    if (/^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code)) return null;
    let key = '';
    if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
    else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
    else if (/^F([1-9]|1[0-2])$/.test(code)) key = code;
    else if (/^Numpad[0-9]$/.test(code)) key = 'num' + code.slice(6);
    else {
      const map = {
        Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
        Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
        ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
        Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
        Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
      };
      key = map[code] || '';
    }
    if (!key) return null;
    return [...mods, key].join('+');
  }

  function isTypingTarget(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function renderHotkeys() {
    const host = $('#hotkeyList');
    if (!host) return;
    host.innerHTML = HOTKEY_DEFS.map((d) => `<div class="hk-row">
      <div class="hk-label">${escapeHtml(d.label)}<span>${d.global ? 'глобальная' : 'в приложении'}</span></div>
      <button class="hk-key" data-hk="${d.id}" title="Нажмите, чтобы изменить">${prettyAccel(hotkeys[d.id])}</button>
      <button class="hk-reset" data-hk-reset="${d.id}" title="Сбросить">${svgIcon('rotate')}</button>
    </div>`).join('');
    updateTopbarHint();
    const editing = hkEditing && host.querySelector(`.hk-key[data-hk="${hkEditing}"]`);
    if (editing) {
      editing.classList.add('capturing');
      editing.textContent = 'Нажмите сочетание…';
    }
  }

  function updateTopbarHint() {
    const el = $('#topbarHint');
    if (el) {
      const keys = prettyAccel(hotkeys.search).split(' + ').map((k) => `<kbd>${escapeHtml(k)}</kbd>`).join('');
      el.innerHTML = `${keys} поиск`;
    }
    const mic = $('#micBtn');
    if (mic) mic.title = 'Голосовой поиск — ' + prettyAccel(hotkeys.voice);
  }

  async function applyHotkeys(notify = true) {
    const snapshot = {};
    for (const d of HOTKEY_DEFS) snapshot[d.id] = hotkeys[d.id];
    store.set('majestic_hotkeys', snapshot);
    const res = await api.setHotkeys({ voice: hotkeys.voice, compact: hotkeys.compact });
    if (notify) {
      const bad = [];
      if (!res.voice) bad.push('голосовой вопрос');
      if (!res.compact) bad.push('мини-режим');
      if (bad.length) toast('Не удалось назначить: ' + bad.join(', ') + '. Сочетание занято другой программой.');
    }
    return res;
  }

  async function startHotkeyCapture(id) {
    hkEditing = id;
    await api.suspendHotkeys();
    renderHotkeys();
    const hint = $('#hkHint');
    if (hint) hint.innerHTML = 'Нажмите сочетание, одиночную клавишу или кнопку мыши 4/5. Глобальные — с <kbd>Ctrl</kbd>/<kbd>Alt</kbd>/<kbd>Win</kbd>, <kbd>F1</kbd>–<kbd>F24</kbd> или мышью. <kbd>Esc</kbd> — отмена.';
  }

  async function endHotkeyCapture(reapply) {
    hkEditing = null;
    renderHotkeys();
    const hint = $('#hkHint');
    if (hint) hint.innerHTML = 'Нажмите на сочетание и введите новое. Можно клавишу или кнопку мыши 4/5. Для глобальных — <kbd>Ctrl</kbd>/<kbd>Alt</kbd>/<kbd>Win</kbd>, <kbd>F1</kbd>–<kbd>F24</kbd> или мышь. <kbd>Esc</kbd> — отмена.';
    if (reapply) await applyHotkeys(false);
  }

  $('#hotkeyList').addEventListener('click', async (e) => {
    const keyBtn = e.target.closest('[data-hk]');
    if (keyBtn) { startHotkeyCapture(keyBtn.dataset.hk); return; }
    const reset = e.target.closest('[data-hk-reset]');
    if (!reset) return;
    if (hkEditing) await endHotkeyCapture(false);
    const id = reset.dataset.hkReset;
    hotkeys[id] = HOTKEY_DEFAULTS[id];
    renderHotkeys();
    applyHotkeys();
    toast('Сочетание сброшено.');
  });

  document.addEventListener('click', (e) => {
    if (hkEditing && !e.target.closest('#hotkeyList')) endHotkeyCapture(true);
  });

  document.addEventListener('keydown', async (e) => {
    if (!hkEditing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      await endHotkeyCapture(true);
      return;
    }
    const acc = accelFromEvent(e);
    if (!acc) return;
    await commitHotkey(acc);
  }, true);

  async function commitHotkey(acc) {
    if (!hkEditing) return;
    const def = HOTKEY_DEFS.find((d) => d.id === hkEditing);
    if (def && def.global && !isSafeGlobalAccel(acc)) {
      const hint = $('#hkHint');
      if (hint) hint.textContent = 'Для глобального действия нужен Ctrl/Alt/Win, F1–F24 или кнопка мыши 4/5.';
      return;
    }
    if (def && !def.global && isBlockedLocal(acc)) {
      const hint = $('#hkHint');
      if (hint) hint.textContent = 'Escape, Tab, Space, Enter и CapsLock назначить нельзя.';
      return;
    }
    const conflict = HOTKEY_DEFS.find((d) => d.id !== hkEditing && hotkeys[d.id] === acc);
    if (conflict) {
      const hint = $('#hkHint');
      if (hint) hint.textContent = 'Это сочетание уже занято: ' + conflict.label + '.';
      return;
    }
    const id = hkEditing;
    const old = hotkeys[id];
    hotkeys[id] = acc;
    await endHotkeyCapture(false);
    const res = await applyHotkeys();
    if ((id === 'voice' && !res.voice) || (id === 'compact' && !res.compact)) {
      hotkeys[id] = old;
      renderHotkeys();
      applyHotkeys(false);
      toast('Не удалось назначить — вернул прежнее.');
    }
  }

  document.addEventListener('mousedown', (e) => {
    if (e.button < 3) return;
    const acc = e.button === 3 ? 'Mouse4' : 'Mouse5';
    if (hkEditing) {
      e.preventDefault();
      e.stopPropagation();
      commitHotkey(acc);
      return;
    }
    e.preventDefault();
    const modalOpen = !$('#settingsModal').hidden || !$('#calcModal').hidden || !$('#templateModal').hidden || !$('#voiceModal').hidden || !$('#whatsNewModal').hidden || ($('#manualUpdateModal') && !$('#manualUpdateModal').hidden);
    if (modalOpen) return;
    if (acc === hotkeys.search) {
      setView('search');
      $('#q').focus();
    } else if (acc === hotkeys.ai) {
      setView('ai');
      setTimeout(() => $('#aiInput').focus(), 50);
    }
  }, true);

  document.addEventListener('auxclick', (e) => {
    if (e.button >= 3) e.preventDefault();
  }, true);

  /* ---------- навигация ---------- */
  const SECTION_TITLES = { home: 'Главная', search: 'Поиск', rules: 'Правила проекта', laws: 'Законодательная база', terms: 'RP-термины', practice: 'Практика администрации', wheel: 'Колесо удачи', bp: 'Опыт и распыление', ai: 'ИИ-разбор ситуации', reader: 'Документ' };

  function setView(view) {
    state.view = view;
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    $$('.rail-btn[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    const title = $('#sectionTitle');
    if (title) title.textContent = SECTION_TITLES[view] || '';
    if (discordSettings && discordSettings.enabled) {
      const details = {
        home: 'На главной · готов помочь', search: 'Ищет правила и законы', rules: 'Изучает правила проекта', laws: 'Изучает законодательную базу',
        terms: 'Повторяет RP-термины', ai: 'Разбирает ситуацию', practice: 'Смотрит практику администрации',
        wheel: 'Проверяет колесо удачи', bp: 'Считает опыт и распыление', reader: 'Читает документ',
      }[view] || 'Ищет правила и законы';
      api.discordActivity({ details });
    }
    if (view !== 'reader') state.lastView = view;
    if (view === 'home') renderHome();
    if (view === 'search') setTimeout(() => $('#q').focus(), 40);
    if (view === 'practice') renderPractice();
    if (view === 'wheel') renderWheel();
    if (view === 'bp') renderBp();
    if (view === 'laws') setTimeout(refreshDataState, 60);
  }

  $$('.rail-btn[data-view]').forEach((btn) => btn.addEventListener('click', () => setView(btn.dataset.view)));

  /* ---------- поиск ---------- */
  const SPOKEN_NUMS = {
    'ноль': 0, 'нуль': 0, 'один': 1, 'одна': 1, 'одну': 1, 'два': 2, 'две': 2, 'три': 3, 'четыре': 4,
    'пять': 5, 'шесть': 6, 'семь': 7, 'восемь': 8, 'девять': 9, 'десять': 10, 'одиннадцать': 11,
    'двенадцать': 12, 'тринадцать': 13, 'четырнадцать': 14, 'пятнадцать': 15, 'шестнадцать': 16,
    'семнадцать': 17, 'восемнадцать': 18, 'девятнадцать': 19, 'двадцать': 20, 'тридцать': 30,
    'сорок': 40, 'пятьдесят': 50, 'шестьдесят': 60, 'семьдесят': 70, 'восемьдесят': 80, 'девяносто': 90,
  };
  const SPOKEN_RULE_WORD = /^(?:правило|правила|правил|пункт|пункта|пункты|статья|статьи|статью|статей|закон|закона|законы|номер)$/;
  const SPOKEN_DOT_WORD = new Set(['точка', 'точку', 'запятая', 'запятую', 'целых']);
  const VOICE_ABBRS = [
    [/(?<![а-яёa-z])(?:ди|дэ)\s+эм(?![а-яёa-z])/gi, 'dm'],
    [/(?<![а-яёa-z])ди\s+би(?![а-яёa-z])/gi, 'db'],
    [/(?<![а-яёa-z])эн\s+эл\s+ар(?![а-яёa-z])/gi, 'nlr'],
    [/(?<![а-яёa-z])эн\s+эр\s+ди(?![а-яёa-z])/gi, 'nrd'],
    [/(?<![а-яёa-z])эм\s+(?:джи|ги)(?![а-яёa-z])/gi, 'mg'],
    [/(?<![а-яёa-z])пи\s+джи(?![а-яёa-z])/gi, 'pg'],
    [/(?<![а-яёa-z])эс\s+кей(?![а-яёa-z])/gi, 'sk'],
    [/(?<![а-яёa-z])ти\s+кей(?![а-яёa-z])/gi, 'tk'],
    [/(?<![а-яёa-z])эр\s+кей(?![а-яёa-z])/gi, 'rk'],
    [/(?<![а-яёa-z])фир\s*рп(?![а-яёa-z])/gi, 'fearrp'],
    [/(?<![а-яёa-z])нон\s*рп(?![а-яёa-z])/gi, 'nonrp'],
    [/(?<![а-яёa-z])о\s+о\s+си(?![а-яёa-z])/gi, 'ooc'],
    [/(?<![а-яёa-z])и\s+си(?![а-яёa-z])/gi, 'ic'],
  ];

  function spokenVal(word) {
    if (SPOKEN_NUMS[word] !== undefined) return SPOKEN_NUMS[word];
    if (/^\d{1,3}$/.test(word)) return parseInt(word, 10);
    return undefined;
  }

  function convertSpokenNumberSeq(seq) {
    if (!seq.length) return '';
    const joinVals = (words) => {
      const vals = [];
      for (let i = 0; i < words.length; i += 1) {
        const v = spokenVal(words[i]);
        if (v === undefined) continue;
        const next = i + 1 < words.length ? spokenVal(words[i + 1]) : undefined;
        if (v >= 20 && v % 10 === 0 && next !== undefined && next < 10) {
          vals.push(v + next);
          i += 1;
        } else {
          vals.push(v);
        }
      }
      return vals;
    };
    const dotIndex = seq.findIndex((w) => SPOKEN_DOT_WORD.has(w));
    if (dotIndex >= 0) {
      const left = joinVals(seq.slice(0, dotIndex));
      const right = joinVals(seq.slice(dotIndex + 1));
      if (!left.length || !right.length) return '';
      const sec = right.length === 1 ? String(right[0]) : right.join('');
      return `${left.join('')}.${sec}`;
    }
    const vals = joinVals(seq);
    if (vals.length < 2) return '';
    const chapter = vals[0];
    const rest = vals.slice(1);
    if (!chapter || chapter > 20) return '';
    const section = rest.join('');
    if (!section) return '';
    return `${chapter}.${section}`;
  }

  function normalizeSpokenNumbers(input) {
    let text = String(input || '');
    // Русская десятичная запятая: «1,1» должно искать пункт 1.1, а не просто цифру 1.
    text = text.replace(/(\d)\s*,\s*(\d)/g, '$1.$2');
    // Типичные ошибки Whisper на коротких голосовых запросах по правилам проекта.
    text = text
      .replace(/\bгарил(?:а|о|ы|у|ой)?\b/gi, 'правила')
      .replace(/\bодинка\b/gi, 'один')
      .replace(/\bкриминальн(?:ый|ая|ое|ые|ого|ой|ую|ых|ым|ыми)?\s+хрегат[а-я]*\b/gi, 'криминальных организаций')
      .replace(/\bхрегат[а-я]*\b/gi, 'организаций');
    for (const [re, rep] of VOICE_ABBRS) text = text.replace(re, rep);
    const words = text.toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean);
    if (!words.length) return text;
    const cleanWord = (w) => w.replace(/^[^a-zа-я0-9.]+|[^a-zа-я0-9.]+$/g, '');
    const out = [];
    let i = 0;
    while (i < words.length) {
      const w = cleanWord(words[i]);
      if (!w) { i += 1; continue; }
      const collect = (start) => {
        let j = start;
        const seq = [];
        while (j < words.length) {
          const wj = cleanWord(words[j]);
          if (spokenVal(wj) !== undefined || SPOKEN_DOT_WORD.has(wj)) { seq.push(wj); j += 1; }
          else break;
        }
        return { seq, next: j };
      };
      if (SPOKEN_RULE_WORD.test(w)) {
        const { seq, next } = collect(i + 1);
        if (seq.length) {
          const num = convertSpokenNumberSeq(seq);
          if (num) { out.push(w, num); i = next; continue; }
        }
        out.push(w); i += 1; continue;
      }
      if (spokenVal(w) !== undefined) {
        const { seq, next } = collect(i);
        if (seq.some((x) => SPOKEN_DOT_WORD.has(x))) {
          const num = convertSpokenNumberSeq(seq);
          if (num) { out.push(num); i = next; continue; }
        }
        if ((seq.length === words.length || i === 0) && seq.length >= 2 && seq.length <= 4) {
          const num = convertSpokenNumberSeq(seq);
          if (num) { out.push(num); i = next; continue; }
        }
      }
      out.push(w);
      i += 1;
    }
    return out.join(' ');
  }

  const SYN = {
    'дм': 'dm', 'дб': 'db', 'мг': 'mg', 'пг': 'pg', 'нлр': 'nlr', 'ск': 'sk', 'тк': 'tk',
    'рк': 'rk', 'рдм': 'rdm', 'нрд': 'nrd', 'бхоп': 'bh', 'бх': 'bh',
    'фрп': 'fearrp', 'фирп': 'fearrp', 'фир': 'fearrp',
    'нoнрп': 'nonrp', 'нонрп': 'nonrp', 'нон-рп': 'nonrp', 'нон рп': 'nonrp', 'нррп': 'nonrp',
    'госник': 'гос', 'госники': 'гос', 'коп': 'полиция', 'копы': 'полиция', 'мент': 'полиция',
    'админка': 'администрация', 'админы': 'администрация', 'админ': 'администрация', 'администратор': 'администрация', 'администраторы': 'администрация',
    'багоюз': 'баг', 'баггер': 'баг',
    'чит': 'стороннее по', 'читы': 'стороннее по', 'читер': 'стороннее по', 'софтер': 'стороннее по',
    'вейтлист': 'whitelist', 'вайтлист': 'whitelist',
    'машина': 'транспорт', 'машины': 'транспорт', 'тачка': 'транспорт', 'тачку': 'транспорт', 'авто': 'транспорт',
    'пушка': 'оружие', 'ствол': 'оружие', 'ствола': 'оружие', 'волына': 'оружие',
    'цз': 'зеленая зона', 'зз': 'зеленая зона', 'зеленка': 'зеленая зона',
    'похитил': 'похищение', 'похитили': 'похищение',
    'ограбил': 'ограбление', 'ограбили': 'ограбление', 'грабеж': 'ограбление',
    'кикнул': 'кик', 'забанил': 'бан', 'замутил': 'мут', 'заварнил': 'варн',
    'убил': 'убийство', 'убила': 'убийство', 'убили': 'убийство', 'застрелил': 'убийство', 'застрелила': 'убийство', 'зарезал': 'убийство',
    'сбил': 'наезд', 'сбила': 'наезд', 'сбили': 'наезд', 'переехал': 'наезд', 'задавил': 'наезд',
    'кидок': 'обман', 'кинул': 'обман',
  };

  const STOP = new Set([
    'без', 'для', 'при', 'что', 'как', 'не', 'ни', 'и', 'в', 'на', 'с', 'со', 'по', 'о', 'об', 'от', 'до', 'из', 'за', 'у', 'же', 'ли', 'то', 'а', 'но', 'или', 'если', 'это',
    'мне', 'меня', 'мой', 'моя', 'был', 'была', 'были', 'есть', 'быть', 'будет', 'будут', 'было',
    'про', 'такое', 'такой', 'такая', 'такие', 'значит', 'означает', 'называется', 'объясни', 'объясните', 'подскажи', 'подскажите', 'скажи', 'пожалуйста',
    'какой', 'какая', 'какие', 'какое', 'каком', 'какого', 'кто', 'кого', 'кому', 'кем', 'где', 'куда', 'откуда', 'когда', 'почему', 'зачем', 'можно', 'нельзя',
    'этот', 'этом', 'этого', 'этой', 'тот', 'та', 'те', 'его', 'ее', 'их', 'они', 'она', 'он', 'мы', 'вы', 'ты', 'я', 'уже', 'еще', 'только', 'либо', 'также', 'тоже',
    'правило', 'правила', 'правил', 'пункт', 'пункта', 'пункты', 'статья', 'статьи', 'статью', 'статей', 'закон', 'закона', 'законы', 'номер'
  ]);

  function tokens(q) {
    const t = norm(q)
      .replace(/[^a-zа-я0-9.\s-]/gi, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .filter((w) => !STOP.has(w))
      .map((w) => SYN[w] || w)
      .flatMap((w) => w.split(' '))
      .filter((w) => !STOP.has(w));
    return [...new Set(t)];
  }

  /* ---------- практика администрации ---------- */
  const CASE_TOKENS = CASES.map((c) => tokens(c.complaint + ' ' + c.title).filter((t) => t.length > 2));
  const CASE_DF = new Map();
  for (const list of CASE_TOKENS) {
    for (const t of new Set(list)) CASE_DF.set(t, (CASE_DF.get(t) || 0) + 1);
  }
  const CASE_N = Math.max(1, CASES.length);

  function findCases(text, limit = 3) {
    const q = tokens(text).filter((t) => t.length > 2 && !/^\d+$/.test(t));
    if (!q.length) return [];
    const scored = [];
    for (let i = 0; i < CASES.length; i++) {
      const set = new Set(CASE_TOKENS[i]);
      let weight = 0;
      let hits = 0;
      for (const t of q) {
        if (!set.has(t)) continue;
        weight += Math.log((CASE_N + 1) / ((CASE_DF.get(t) || 0) + 1)) + 0.4;
        hits++;
      }
      if (hits < 2) continue;
      const score = weight / Math.sqrt(Math.max(6, CASE_TOKENS[i].length));
      scored.push({ c: CASES[i], score, hits });
    }
    scored.sort((a, b) => b.score - a.score || b.hits - a.hits);
    if (!scored.length) return [];
    const best = scored[0].score;
    return scored.filter((x) => x.score >= best * 0.55).slice(0, limit);
  }

  function detectNumber(q) {
    const fixed = normalizeSpokenNumbers(q);
    const s = norm(fixed).replace(/ё/g, 'е').replace(/(\d),(\d)/g, '$1.$2');
    let m = s.match(/(?:^|\s)(?:п\.?|пункт(?:а|ы)?|правил(?:о|а)?|раздел(?:а)?|номер|№)\s*([0-9]+(?:[.\s][0-9]+)*)/);
    if (m) return m[1].replace(/\s+/g, '.');
    m = s.match(/(?:^|\s)(?:ст\.?|статья|статьи|статью|статей)\s*([0-9]+(?:[.\s][0-9]+)*)/);
    if (m) return m[1].replace(/\s+/g, '.');
    m = s.match(/(?:^|\s)([0-9]{1,2}(?:\.[0-9]{1,3}){1,2})(?=\s|$)/);
    if (m) return m[1];
    if (/^[0-9]+(?:\.[0-9]+){1,3}$/.test(s)) return s;
    return null;
  }

  function passesFilter(e) {
    if (state.filter === 'rules' && e.kind !== 'rule') return false;
    if (state.filter === 'laws' && e.kind !== 'law') return false;
    if (state.filter === 'kutuz') {
      if (e.kind === 'law') return e.server === 'New York';
      return e.group === 'kutuz' || e.group === 'general';
    }
    return true;
  }

  const END = /(ами|ями|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ой|ей|ую|юю|ах|ях|ам|ям|ом|ем|ов|ев|ий|ый|а|я|ы|и|у|ю|е|о|ь)$/;
  function forms(t) {
    const set = new Set([t]);
    const r = t.replace(END, '');
    if (r.length >= 4) set.add(r);
    if (t.length >= 7) {
      const r2 = t.slice(0, -2);
      if (r2.length >= 4) set.add(r2);
    }
    return [...set];
  }

  function containsWord(hay, t) {
    if (t.length > 4 || /[0-9]/.test(t)) return hay.includes(t);
    return new RegExp('(^|[^a-zа-я0-9])' + escRe(t)).test(hay);
  }

  function search(q, options = {}) {
    let raw = String(q || '').trim();
    if (!raw) return [];
    raw = normalizeSpokenNumbers(raw);
    const toks = tokens(raw);
    const num = options.noNumber ? null : detectNumber(raw);
    const out = [];
    const limit = options.limit || 80;
    const lowRaw = norm(raw);
    const lawIntent = /^(статья|статьи|ст\.)/.test(lowRaw);
    const ruleIntent = /^(пункт|п\.|правило)/.test(lowRaw);
    let boostNums = null;
    if (!num && !options.noNumber) {
      try {
        boostNums = new Set();
        for (const tr of TRIGGERS) {
          let matched = false;
          try { matched = Boolean(tr && typeof tr.match === 'function' && tr.match(lowRaw)); } catch {}
          if (!matched) continue;
          for (const spec of tr.rules || (tr.nums || []).map((n) => [n, null])) {
            const n = Array.isArray(spec) ? spec[0] : spec;
            if (n) boostNums.add(String(n));
          }
        }
      } catch { boostNums = null; }
    }

    for (let i = 0; i < INDEX.length; i++) {
      const e = INDEX[i];
      if (!options.ignoreFilter && !passesFilter(e)) continue;
      let score = 0;
      let matchedAny = false;

      if (num) {
        if (e.num === num) score += 120;
        else if (e.num.startsWith(num + '.')) score += 60;
        else continue;
      }

      let hits = 0;
      for (const t of toks) {
        let hit = 0;
        const f = forms(t);
        if (f.some((x) => containsWord(norm(e.name), x))) hit += 12;
        if (f.some((x) => norm(e.num).includes(x))) hit += 8;
        if (f.some((x) => containsWord(HAY[i], x))) hit += 4;
        if (f.some((x) => containsWord(norm(e.docTitle), x))) hit += 3;
        if (f.some((x) => containsWord(norm(e.penalty), x))) hit += 2;
        if (hit) {
          score += hit;
          hits += 1;
        }
      }

      const boosted = Boolean(boostNums && boostNums.has(String(e.num)));
      if (num) {
        if (score < 5 && !boosted) continue;
      } else if (boosted) {
        score += 6;
      } else {
        if (!hits) continue;
        if (hits < toks.length && !(hits >= 2 ? score >= 8 : score >= 12)) continue;
      }
      if (boosted) score += 200;
      if (e.kind === 'rule' && !lawIntent) score += 3;
      out.push({ e, score });
    }

    out.sort((a, b) => {
      if (lawIntent && a.e.kind !== b.e.kind) return a.e.kind === 'law' ? -1 : 1;
      if (ruleIntent && a.e.kind !== b.e.kind) return a.e.kind === 'rule' ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      if (a.e.prio !== b.e.prio) return a.e.prio - b.e.prio;
      return String(a.e.num).localeCompare(String(b.e.num), 'ru', { numeric: true });
    });

    return out.slice(0, limit);
  }

  function findTermHits(q, limit = 3) {
    const toks = tokens(q).filter((t) => t.length > 1);
    if (!toks.length) return [];
    const scored = [];
    for (const term of TERMS) {
      const title = norm(term.term + ' ' + term.full);
      const hay = norm([term.term, term.full, term.desc, term.example].join(' '));
      let score = 0;
      let strong = false;
      for (const t of toks) {
        const f = forms(t);
        if (f.some((x) => containsWord(title, x))) { score += 12; strong = true; }
        else if (f.some((x) => containsWord(hay, x))) score += 3;
        else score -= 4;
      }
      if (strong && score > 0) scored.push({ term, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit);
  }

  // Маппинг семантического хита к объекту нормы/термина.
  function semEntryFor(h) {
    if (!h || typeof h.key !== 'string') return null;
    if (h.kind === 'term') {
      const idx = Number(h.key.slice(2));
      const term = TERMS[idx];
      return term ? { kind: 'term', term, docId: '', num: '', docTitle: '', name: term.term, text: term.full } : null;
    }
    const m = String(h.key).match(/^(rule|law):(.+?)\|(.+)$/);
    if (!m) return null;
    const kind = m[1];
    const docId = m[2];
    const num = m[3];
    return INDEX.find((e) => e.kind === kind && e.docId === docId && e.num === num) || null;
  }

  function termHitsHtml(list) {
    return `<div class="search-term-hits"><div class="home-sec">Термины</div><div class="terms-grid">${list.map(({ term }) => `<article class="term-card">
      <div class="term-head"><b>${escapeHtml(term.term)}</b><span class="term-full">${escapeHtml(term.full)}</span></div>
      <p class="term-desc">${escapeHtml(term.desc)}</p>
      <div class="term-example"><b>Пример:</b> ${escapeHtml(term.example)}</div>
    </article>`).join('')}</div></div>`;
  }

  /* ---------- рендер результатов ---------- */
  function resultCard(e, toks) {
    const text = snippet(e.text, toks);
    const showName = e.name && e.name.length <= 60 && plain(e.name) !== plain(e.text);
    const name = showName ? e.name : '';
    const docLabel = e.kind === 'rule' ? e.docTitle : e.docTitle + (e.server ? ' · ' + e.server : '');
    return `
      <article class="result" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}" data-anchor="${escapeHtml(e.anchor || '')}">
        <div class="result-top">
          <span class="kind ${e.kind}">${e.kind === 'rule' ? 'Правило' : 'Закон'}</span>
          <span class="result-num">${escapeHtml(e.num)}</span>
          ${name ? `<span class="result-name">${escapeHtml(name)}</span>` : ''}
        </div>
        <div class="result-source ${e.kind}">
          <span class="src-label">Источник</span>
          <span class="result-doc">${escapeHtml(docLabel)}</span>
        </div>
        <div class="result-text">${highlight(text, toks)}</div>
        <div class="result-foot">
          ${e.penalty ? `<span class="pen"><b>Наказание</b> ${escapeHtml(e.penalty)}</span>` : ''}
          ${e.section ? `<span class="tag">${escapeHtml(e.section)}</span>` : ''}
          <span class="result-actions">
            <button class="res-act" data-result-action="share" title="Красивая карточка для соцсетей">Поделиться</button>
            <button class="res-act" data-result-action="md" title="Скопировать Markdown">Markdown</button>
          </span>
        </div>
    </article>`;
  }

  function compactResultCard(e, toks) {
    const text = snippet(e.text, toks, 240);
    const showName = e.name && e.name.length <= 52 && plain(e.name) !== plain(e.text);
    const name = showName ? e.name : (e.docTitle || '');
    const fav = isFav(e);
    const inCalc = state.calc.some((x) => x.docId === e.docId && x.num === e.num);
    const docLabel = e.kind === 'law' ? e.docTitle + (e.server ? ' · ' + e.server : '') : e.docTitle;
    return `<article class="crow" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}" data-anchor="${escapeHtml(e.anchor || '')}">
      <button class="crow-head" type="button">
        <span class="crow-num">${e.kind === 'law' ? 'Ст. ' : ''}${escapeHtml(e.num)}</span>
        <span class="crow-name">${escapeHtml(name || e.docTitle || '')}</span>
        ${e.penalty ? `<span class="crow-pen">${escapeHtml(String(e.penalty).slice(0, 34))}${String(e.penalty).length > 34 ? '…' : ''}</span>` : ''}
        <svg class="crow-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div class="crow-body" hidden>
        <div class="crow-doc">${escapeHtml(docLabel || '')}${e.section ? ' · ' + escapeHtml(e.section) : ''}</div>
        <div class="crow-text">${highlight(text, toks)}</div>
        ${e.penalty ? `<div class="crow-pen-full"><b>Наказание</b> ${escapeHtml(e.penalty)}</div>` : ''}
        <div class="crow-actions">
          <button class="crow-act" type="button" data-crow-action="copy">Копировать</button>
          <button class="crow-act ${fav ? 'active' : ''}" type="button" data-crow-action="fav">${fav ? '★ В избранном' : '☆ В избранное'}</button>
          <button class="crow-act ${inCalc ? 'active' : ''}" type="button" data-crow-action="calc">${inCalc ? '✓ В расчёте' : '+ В расчёт'}</button>
          <button class="crow-act" type="button" data-crow-action="open">Открыть →</button>
        </div>
      </div>
    </article>`;
  }

  function caseHtml(entry) {
    const c = entry.c;
    const label = c.outcome === 'punished' ? 'Наказан' : c.outcome === 'rejected' ? 'Отказ' : 'Разобрано';
    const verdict = c.verdict.replace(/^Здравствуйте[^:]{0,80}:\s*/i, '');
    return `<article class="case-card" data-open="${escapeHtml(c.url)}">
      <div class="case-top">
        <span class="case-badge ${c.outcome}">${label}</span>
        <span class="case-title">${escapeHtml(c.title || 'Жалоба')}</span>
        <span class="case-date">${escapeHtml(c.date || '')}${c.server ? ' · ' + escapeHtml(c.server) : ''}</span>
      </div>
      <div class="case-text">${escapeHtml(c.complaint.slice(0, 240))}</div>
      <div class="case-verdict"><b>Вердикт:</b> ${escapeHtml(verdict.slice(0, 280))}${c.reason ? ` <span class="case-reason">${escapeHtml(c.reason)}</span>` : ''}</div>
      ${c.rules.length ? `<div class="case-rules">${c.rules.map((r) => `<span>${escapeHtml(r)}</span>`).join('')}</div>` : ''}
    </article>`;
  }

  function favEntries() {
    return store.get(FAV_KEY, [])
      .map((key) => {
        const [docId, num] = String(key).split('|');
        return INDEX.find((e) => e.docId === docId && e.num === num);
      })
      .filter(Boolean);
  }

  function histEntries() {
    return store.get(HIST_KEY, [])
      .map((key) => {
        const [docId, num] = String(key).split('|');
        return INDEX.find((e) => e.docId === docId && e.num === num);
      })
      .filter(Boolean);
  }

  function miniList(list) {
    return `<div class="home-mini">${list.map((e) => `<button class="mini-card" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}">
      <b>${e.kind === 'law' ? 'Ст. ' : ''}${escapeHtml(e.num)}</b>
      <span>${escapeHtml(e.name || e.docTitle)}</span>
    </button>`).join('')}</div>`;
  }

  function nyHtml() {
    const now = new Date();
    const month = now.getMonth();
    const day = now.getDate();
    const isGreeting = month === 0 && day <= 8;
    const isDecember = month === 11;
    if (!isGreeting && !isDecember) return '';
    const year = now.getFullYear() + (isDecember ? 1 : 0);
    if (isGreeting) {
      return `<div class="ny-card ny-done">
        <div class="ny-left">
          <span class="ny-icon"><svg viewBox="0 0 24 24"><path d="M12 2v20M4.2 6.2l15.6 11.6M19.8 6.2 4.2 17.8"/><path d="m9 4 3 3 3-3M9 20l3-3 3 3M4.5 9l4 1-1 4M19.5 9l-4 1 1 4"/></svg></span>
          <div><span class="ny-kicker">Новый год</span><b class="ny-title">С Новым годом!</b><span class="ny-sub">Пусть год будет спокойным и удачным</span></div>
        </div>
        <button class="ny-replay" id="nyReplayBtn" data-ny-year="${year}" type="button">✦ Поздравление</button>
      </div>`;
    }
    const target = new Date(year, 0, 1, 0, 0, 0);
    const left = target - now;
    const days = Math.floor(left / 86400000);
    const hours = Math.floor((left % 86400000) / 3600000);
    const minutes = Math.floor((left % 3600000) / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    return `<div class="ny-card" id="nyCard" data-ny-target="${target.getTime()}">
      <div class="ny-left">
        <span class="ny-icon"><svg viewBox="0 0 24 24"><path d="M12 2v20M4.2 6.2l15.6 11.6M19.8 6.2 4.2 17.8"/><path d="m9 4 3 3 3-3M9 20l3-3 3 3M4.5 9l4 1-1 4M19.5 9l-4 1 1 4"/></svg></span>
        <div><span class="ny-kicker">Новый год · ${year}</span><b class="ny-title">До Нового года</b><span class="ny-sub">Совсем немного — можно готовиться</span></div>
      </div>
      <div class="ny-clock">
        <div class="ny-unit"><b id="nyDays">${days}</b><span>дней</span></div>
        <div class="ny-unit"><b id="nyHours">${pad(hours)}</b><span>часов</span></div>
        <div class="ny-unit"><b id="nyMinutes">${pad(minutes)}</b><span>минут</span></div>
        <div class="ny-unit"><b id="nySeconds">${pad(seconds)}</b><span>секунд</span></div>
      </div>
    </div>`;
  }

  function tickNewYear() {
    const card = $('#nyCard');
    if (!card) return;
    const target = Number(card.dataset.nyTarget) || 0;
    if (!target) return;
    const left = target - Date.now();
    if (left <= 0) {
      card.outerHTML = nyHtml();
      maybeShowNewYearGreeting();
      return;
    }
    const days = Math.floor(left / 86400000);
    const hours = Math.floor((left % 86400000) / 3600000);
    const minutes = Math.floor((left % 3600000) / 60000);
    const seconds = Math.floor((left % 60000) / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    if ($('#nyDays')) $('#nyDays').textContent = days;
    if ($('#nyHours')) $('#nyHours').textContent = pad(hours);
    if ($('#nyMinutes')) $('#nyMinutes').textContent = pad(minutes);
    if ($('#nySeconds')) $('#nySeconds').textContent = pad(seconds);
  }

  /* ---------- Новогоднее поздравление ---------- */
  const NY_GREETING_DAYS = 8;
  const nySeenKey = (year) => 'majestic_ny_congrats_' + year;
  let nyFx = null;
  let nyCloseTimer = 0;

  function newYearGreetingYear() {
    const now = new Date();
    return now.getMonth() === 0 && now.getDate() <= NY_GREETING_DAYS ? now.getFullYear() : 0;
  }

  function startNewYearFx(canvas) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return { stop() {} };
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let elapsed = 0;
    let nextLaunch = 0.08;
    let launches = 0;
    let running = true;
    const rockets = [];
    const sparks = [];
    const confetti = [];
    const colors = ['#ffd36a', '#fff1c2', '#ff9bd7', '#8fe7ff', '#b9a6ff', '#ffffff', '#ffb36b'];
    const rand = (a, b) => a + Math.random() * (b - a);

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function makeConfetti() {
      confetti.length = 0;
      const count = Math.round(Math.min(96, Math.max(42, w / 13)));
      for (let i = 0; i < count; i += 1) {
        confetti.push({
          x: Math.random() * w,
          y: Math.random() * h,
          w: rand(4, 8),
          h: rand(7, 14),
          vx: rand(-10, 10),
          vy: rand(20, 54),
          sway: rand(0.5, 2),
          phase: rand(0, Math.PI * 2),
          rot: rand(0, Math.PI * 2),
          vr: rand(-2.4, 2.4),
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: rand(0.32, 0.74),
        });
      }
    }

    function burst(x, y, color) {
      const count = 64 + Math.floor(Math.random() * 34);
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(62, 305) * (Math.random() < 0.24 ? 1.28 : 1);
        sparks.push({
          x,
          y,
          px: x,
          py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          age: 0,
          life: rand(0.9, 1.75),
          size: rand(1.3, 3),
          drag: rand(0.975, 0.992),
          color: Math.random() < 0.32 ? '#ffffff' : (Math.random() < 0.58 ? color : colors[Math.floor(Math.random() * colors.length)]),
        });
      }
      sparks.push({ x, y, px: x, py: y, vx: 0, vy: 0, age: 0, life: 0.42, size: 30, drag: 1, ring: true, color });
    }

    function launch() {
      if (rockets.length + sparks.length > 1100) return;
      // Основные залпы — по бокам от карточки, чтобы не прятать их за поздравлением.
      const zone = Math.random();
      let targetX;
      let targetY;
      if (zone < 0.42) {
        targetX = rand(w * 0.05, w * 0.25);
        targetY = rand(h * 0.14, h * 0.62);
      } else if (zone < 0.84) {
        targetX = rand(w * 0.75, w * 0.95);
        targetY = rand(h * 0.14, h * 0.62);
      } else {
        targetX = rand(w * 0.3, w * 0.7);
        targetY = rand(h * 0.07, h * 0.2);
      }
      const startX = targetX + rand(-w * 0.05, w * 0.05);
      const time = rand(0.78, 1.08);
      const g = 240;
      rockets.push({
        x: startX,
        y: h + 8,
        px: startX,
        py: h + 8,
        vx: (targetX - startX) / time,
        vy: (targetY - (h + 8)) / time - 0.5 * g * time,
        gravity: g,
        age: 0,
        time,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
      launches += 1;
    }

    function update(dt) {
      elapsed += dt;
      if (elapsed >= nextLaunch) {
        launch();
        nextLaunch = elapsed + (launches < 4 ? rand(0.18, 0.3) : rand(0.3, 0.58));
      }
      for (let i = rockets.length - 1; i >= 0; i -= 1) {
        const r = rockets[i];
        r.age += dt;
        r.px = r.x;
        r.py = r.y;
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.vy += r.gravity * dt;
        if (r.age >= r.time || r.vy >= 12) {
          burst(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i];
        p.age += dt;
        if (p.age >= p.life) { sparks.splice(i, 1); continue; }
        if (!p.ring) {
          p.px = p.x;
          p.py = p.y;
          p.vx *= Math.pow(p.drag, dt * 60);
          p.vy = p.vy * Math.pow(p.drag, dt * 60) + 62 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
      }
      for (const c of confetti) {
        c.phase += dt * c.sway * 1.7;
        c.rot += c.vr * dt;
        c.x += (c.vx + Math.sin(c.phase) * 24) * dt;
        c.y += c.vy * dt;
        if (c.y > h + 18) { c.y = -18; c.x = Math.random() * w; }
        if (c.x < -20) c.x = w + 20;
        if (c.x > w + 20) c.x = -20;
      }
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of rockets) {
        const alpha = Math.max(0, 1 - r.age / (r.time + 0.18));
        ctx.globalAlpha = alpha * 0.8;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(r.px, r.py);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const p of sparks) {
        const fade = 1 - p.age / p.life;
        if (p.ring) {
          ctx.globalAlpha = fade * 0.55;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + p.age / p.life * 1.35), 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }
        ctx.globalAlpha = fade * 0.16;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.82;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.globalAlpha = fade;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * (0.55 + fade * 0.6)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      for (const c of confetti) {
        ctx.save();
        ctx.globalAlpha = c.alpha;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function frame(ts) {
      if (!running) return;
      if (document.hidden) {
        last = 0;
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016);
      last = ts;
      update(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }

    function onResize() {
      resize();
      makeConfetti();
    }

    resize();
    makeConfetti();
    window.addEventListener('resize', onResize);
    draw();
    raf = requestAnimationFrame(frame);

    return {
      stop() {
        running = false;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onResize);
        ctx.clearRect(0, 0, w, h);
      },
    };
  }

  function showNewYearCongrats(year, opts = {}) {
    const modal = $('#nyGala');
    if (!modal) return;
    const y = Number(year) || new Date().getFullYear();
    if (!opts.force && store.get(nySeenKey(y), false)) return;
    store.set(nySeenKey(y), true);
    clearTimeout(nyCloseTimer);
    if (nyFx) { nyFx.stop(); nyFx = null; }
    const yearEl = $('#nyGalaYear');
    const bgEl = $('#nyGalaYearBg');
    if (yearEl) yearEl.textContent = String(y);
    if (bgEl) bgEl.textContent = String(y);
    modal.hidden = false;
    modal.classList.remove('is-closing', 'is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('ny-open');
    // Даём браузеру время применить размеры и запускаем появление.
    requestAnimationFrame(() => {
      modal.classList.add('is-open');
      nyFx = startNewYearFx($('#nyGalaCanvas'));
      $('#nyGalaOk')?.focus({ preventScroll: true });
    });
  }

  function closeNewYearCongrats() {
    const modal = $('#nyGala');
    if (!modal || modal.hidden || modal.classList.contains('is-closing')) return;
    modal.classList.remove('is-open');
    modal.classList.add('is-closing');
    if (nyFx) { nyFx.stop(); nyFx = null; }
    clearTimeout(nyCloseTimer);
    nyCloseTimer = setTimeout(() => {
      modal.hidden = true;
      modal.classList.remove('is-closing');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('ny-open');
    }, 320);
  }

  function maybeShowNewYearGreeting() {
    const year = newYearGreetingYear();
    if (!year) return;
    if (store.get(nySeenKey(year), false)) return;
    showNewYearCongrats(year);
  }

  $('#nyGala')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeNewYearCongrats();
  });
  $('#nyGalaX')?.addEventListener('click', closeNewYearCongrats);
  $('#nyGalaOk')?.addEventListener('click', closeNewYearCongrats);

  const QUICK_ITEMS = [
    ['5.1', 'DM', 'убийство или урон без причины'],
    ['5.2', 'DB', 'наезд транспортом'],
    ['5.4', 'NLR', 'возврат на место смерти'],
    ['5.8', 'MG', 'информация из вне игры'],
    ['5.18', 'Зоны', 'стрельба в безопасных зонах'],
    ['6.8', 'Баги', 'уязвимости и эксплойты'],
    ['6.16', 'Софт', 'стороннее ПО'],
    ['6.21', 'Реал', 'продажа за реальные деньги'],
  ];

  function quickHtml() {
    return `<div class="quick-grid">
      ${QUICK_ITEMS.map(([num, title, desc]) => `<button class="quick-card" data-q="${num}">
        <span class="qc-num">${num}</span><b>${title}</b><span>${desc}</span></button>`).join('')}
    </div>`;
  }

  function homeHtml() {
    const ruleCount = RULES.reduce((n, d) => n + d.items.length, 0);
    const articleCount = LAWS.reduce((n, d) => n + d.items.length, 0);
    const favs = favEntries().slice(0, 8);
    const favKeys = new Set(favs.map(entryKey));
    const hist = histEntries().filter((e) => !favKeys.has(entryKey(e))).slice(0, 8);
    const hour = new Date().getHours();
    const greet = greetingForHour(hour);
    return `${nyHtml()}<div class="home-hero">
        <div class="home-hero-glow"></div>
        <div class="home-hero-copy">
          <div class="hero-kicker">Majestic Helper · Majestic RP</div>
          <h2><span id="greetText">${greet}</span>!<br>Что ищем сегодня?</h2>
          <p>Правила, законы, разбор ситуаций и словарь RP-терминов — всё под рукой, даже поверх игры.</p>
          <div class="home-search">
            <svg class="s-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
            <input id="homeSearchInput" type="text" autocomplete="off" spellcheck="false" placeholder="Пункт, статья или ситуация — например, 5.1">
            <button class="btn primary" id="homeSearchBtn">Найти</button>
          </div>
          <div class="home-hero-chips">
            <button class="home-chip" data-q="5.1">5.1 · DM</button>
            <button class="home-chip" data-q="5.4">5.4 · NLR</button>
            <button class="home-chip" data-q="5.8">5.8 · MG</button>
            <button class="home-chip" data-q="6.16">6.16 · Софт</button>
          </div>
        </div>
        <div class="home-hero-art" aria-hidden="true">
          <span class="hha-aura"></span>
          <span class="hha-grid"></span>
          <span class="hha-ring r1"></span>
          <span class="hha-ring r2"></span>
          <div class="hha-panel">
            <div class="hha-top">
              <span class="hha-brand"><i></i> Majestic Helper</span>
              <span class="hha-live"><i></i> online</span>
            </div>
            <div class="hha-query">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
              <span>5.1 · DM</span>
              <kbd>↵</kbd>
            </div>
            <div class="hha-answer">
              <div class="hha-answer-top"><span class="hha-tag">Правила · 5.1</span><b>DM</b></div>
              <p>Убийство или урон без причины</p>
              <div class="hha-meter"><i></i></div>
              <div class="hha-answer-foot"><span>Источник</span><b>Правила проекта</b></div>
            </div>
          </div>
          <div class="hha-float one"><i></i> ${ruleCount} пунктов правил</div>
          <div class="hha-float two"><b>ИИ</b> разбор ситуации</div>
          <span class="hha-spark s1"></span>
          <span class="hha-spark s2"></span>
          <span class="hha-spark s3"></span>
        </div>
      </div>
      <div class="hero-stats">
        <div><b>${ruleCount}</b><span>пунктов правил</span></div>
        <div><b>${LAWS.length}</b><span>законов</span></div>
        <div><b>${articleCount}</b><span>статей</span></div>
      </div>
      
      <div class="compact-hint">Введите пункт или нажмите микрофон — можно спросить голосом, не выходя из игры.</div>
      ${favs.length ? `<div class="home-sec">Избранное</div>${miniList(favs)}` : ''}
      ${hist.length ? `<div class="home-sec">Недавние</div>${miniList(hist)}` : ''}
      <div class="home-sec">Часто спрашивают</div>
      ${quickHtml()}
      <div class="home-sec">Разделы</div>
      <div class="section-cards">
        <button class="section-card" id="homeCalcBtn">
          <span class="sc-icon tone-amber"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8 7.5h8M8 11h2M12 11h2M16 11h.01M8 14.5h2M12 14.5h2M16 14.5h.01M8 18h6"/></svg></span>
          <b>Калькулятор наказания</b>
          <span>Сложите пункты, посчитайте срок и запустите таймер в Telegram</span>
          <em>Открыть →</em>
        </button>
        <button class="section-card" data-go="rules">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10.5 5 8.5 4.5 5 4.5v14c3.5 0 5.5.5 7 2 1.5-1.5 3.5-2 7-2v-14c-3.5 0-5.5.5-7 2z"/><path d="M12 6.5v14"/></svg></span>
          <b>Правила проекта</b>
          <span>${RULES.length} документов · официальные правила Majestic RP</span>
          <em>Открыть →</em>
        </button>
        <button class="section-card" data-go="laws">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7l-2.5 6.5a3 3 0 006 0L5 7zM19 7l-2.5 6.5a3 3 0 006 0L19 7z"/></svg></span>
          <b>Законодательная база</b>
          <span>${LAWS.length} документов · кодексы и законы серверов</span>
          <em>Открыть →</em>
        </button>
        <button class="section-card" data-go="practice">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1M9 11h6M9 15h4"/><path d="m14 17 1.6 1.6L19 15"/></svg></span>
          <b>Практика администрации</b>
          <span>${CASES.length} разборов жалоб: наказания и отказы</span>
          <em>Смотреть →</em>
        </button>
        <button class="section-card" data-go="ai">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg></span>
          <b>ИИ-разбор ситуации</b>
          <span>Опишите, что произошло — покажем возможные нарушения</span>
          <em>Разобрать →</em>
        </button>
        <button class="section-card" data-go="terms">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg></span>
          <b>Словарь RP-терминов</b>
          <span>${TERMS.length} терминов · DM, NLR, MG, FearRP и другие</span>
          <em>Открыть →</em>
        </button>
        <button class="section-card" data-go="bp">
          <span class="sc-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6M10 3v6l-5 9a2.5 2.5 0 002.2 3.5h9.6A2.5 2.5 0 0019 18l-5-9V3"/><path d="M7.5 15h9"/></svg></span>
          <b>Опыт и распыление</b>
          <span>Калькулятор опыта и распыление наград пропуска</span>
          <em>Посчитать →</em>
        </button>
      </div>`;
  }

  function greetingForHour(h) {
    return h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
  }

  const GREET_KEY = 'majestic_greet_last';

  // Приветствие меняется само по текущему времени суток, без перезапуска.
  // Обновляем и запоминаем смену, чтобы при возврате на главную показать актуальное.
  function refreshGreeting() {
    const el = $('#greetText');
    if (!el) return;
    const next = greetingForHour(new Date().getHours());
    if (el.textContent !== next) el.textContent = next;
    try { store.set(GREET_KEY, next); } catch {}
  }

  function startGreetingTimer() {
    refreshGreeting();
    // Проверяем каждые 30 секунд — смена утро/день/вечер/ночь будет видна сразу, даже если окно открыто давно.
    setInterval(refreshGreeting, 30000);
    // При возврате окна на передний план (из трея/мини-режима) тоже обновляем.
    window.addEventListener('focus', refreshGreeting);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshGreeting(); });
  }

  function renderHome() {
    const host = $('#homeContent');
    if (host) host.innerHTML = homeHtml();
    refreshGreeting();
  }

  function searchLandingHtml() {
    return `<div class="search-landing">
        <div class="search-landing-ico">${svgIcon('search')}</div>
        <h3>Начните вводить запрос</h3>
        <p>Номер пункта, название статьи или просто опишите ситуацию — например, «ограбили на спавне».</p>
      </div>
      <div class="home-sec">Часто спрашивают</div>
      ${quickHtml()}`;
  }

  function submitHomeSearch() {
    const input = $('#homeSearchInput');
    const value = (input && input.value || '').trim();
    setView('search');
    $('#q').value = value;
    runSearch();
    setTimeout(() => $('#q').focus(), 40);
  }

  const homeHost = $('#homeContent');
  homeHost?.addEventListener('click', (e) => {
    if (e.target.closest('#homeSearchBtn')) submitHomeSearch();
    if (e.target.closest('#homeTgBtn')) openSettings('telegram');
    if (e.target.closest('#homeCalcBtn')) openCalc();
    const nyReplay = e.target.closest('#nyReplayBtn');
    if (nyReplay) showNewYearCongrats(Number(nyReplay.dataset.nyYear) || new Date().getFullYear(), { force: true });
  });
  homeHost?.addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'homeSearchInput' && e.key === 'Enter') {
      e.preventDefault();
      submitHomeSearch();
    }
  });

  async function runSearch() {
    const rawQ = $('#q').value.trim();
    const q = normalizeSpokenNumbers(rawQ).trim();
    state.query = q;
    const seq = (state.searchSeq || 0) + 1;
    state.searchSeq = seq;
    const box = $('#results');
    if (!q) {
      $('#searchMeta').textContent = 'Введите номер пункта или опишите ситуацию — найдётся нужная норма.';
      box.innerHTML = searchLandingHtml();
      return;
    }
    const toks = tokens(q);
    let found = search(q, { limit: 100 });
    if (!found.length) found = search(q, { limit: 100, noNumber: true });
    const termHits = findTermHits(q, 3);
    const num = detectNumber(q);

    // Семантический поиск по смыслу (локальная модель) — только для свободных формулировок.
    let semanticRes = [];
    if (!num && q.length >= 4) {
      try {
        const s = await api.semanticSearch(q, { limit: 18, minScore: 0.55, kinds: ['rule', 'law', 'term'] });
        if (seq !== state.searchSeq) return;
        if (s && s.ok && Array.isArray(s.results)) semanticRes = s.results;
      } catch { semanticRes = []; }
    }
    // Слияние: смысловые кандидаты добавляются после ключевых и только из верхней полосы по сходству.
    const have = new Set(found.map(({ e }) => `${e.kind}:${entryKey(e)}`));
    const semTop = semanticRes.length ? semanticRes[0].score : 0;
    const semHits = [];
    for (const h of semanticRes) {
      if (!h || typeof h.score !== 'number') continue;
      if (h.score < 0.75 || h.score < semTop - 0.03) break;
      const mk = semEntryFor(h);
      if (!mk) continue;
      if (mk.kind === 'term') continue; // термины учитываются отдельно (semTermCards)
      const card = `${mk.kind}:${mk.docId}|${mk.num}`;
      if (have.has(card)) continue;
      if (state.filter && !passesFilter(mk)) continue;
      have.add(card);
      semHits.push({ e: mk, score: 0 });
      if (semHits.length >= 6) break;
    }
    // Термины смыслового поиска
    const semTermCards = [];
    for (const h of semanticRes) {
      if (h.kind !== 'term') continue;
      if (h.score < 0.75) continue;
      const term = TERMS[Number(String(h.key).slice(2))];
      if (term && !termHits.some((t) => t.term.term === term.term)) semTermCards.push(term);
    }
    const merged = [...found, ...semHits];
    merged.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.e.prio !== b.e.prio) return a.e.prio - b.e.prio;
      return String(a.e.num).localeCompare(String(b.e.num), 'ru', { numeric: true });
    });
    // Семантические добавки всегда оставляем видимыми в конце выдачи.
    let shown;
    if (semHits.length) {
      const kw = found.slice(0, Math.max(0, 100 - semHits.length));
      shown = [...kw, ...semHits];
    } else {
      shown = merged.slice(0, 100);
    }
    const semTerms = [...termHits, ...semTermCards.slice(0, 2)].slice(0, 3);
    $('#searchMeta').textContent = shown.length
      ? `Найдено ${shown.length} ${plural(shown.length, 'совпадение', 'совпадения', 'совпадений')}${semanticRes.length ? ' · с учётом смысла' : ''}`
      : semTerms.length
        ? 'Найдено в словаре терминов'
        : 'Ничего не найдено. Попробуйте другой номер или формулировку.';
    if (!shown.length && !semTerms.length) {
      box.innerHTML = `<div class="empty"><div class="empty-art">${svgIcon('searchX')}</div><h2>Пусто</h2>
        <p>Проверьте номер: например, <button class="link" data-q="5.1">5.1</button> или <button class="link" data-q="6.8">6.8</button>.
        Ещё можно спросить у ИИ-разбора.</p></div>`;
      setCapsuleText(q);
      return;
    }
    if (state.compact) {
      // Мини-режим: компактные строки, первая раскрыта, термины — сворачиваемым списком.
      const topShown = shown.slice(0, 60);
      box.innerHTML = `${semTerms.length ? termHitsHtml(semTerms) : ''}<div class="crow-list">${topShown.map(({ e }, i) =>
        compactResultCard(e, toks).replace('<article class="crow"', i === 0 ? '<article class="crow expanded"' : '<article class="crow"').replace('<div class="crow-body" hidden>', i === 0 ? '<div class="crow-body">' : '<div class="crow-body" hidden>')).join('')}</div>`;
      setCapsuleText(q, topShown[0] ? topShown[0].e : null);
    } else {
      box.innerHTML = `${semTerms.length ? termHitsHtml(semTerms) : ''}${shown.map(({ e }) => resultCard(e, toks)).join('')}`;
      setCapsuleText(q, shown[0] ? shown[0].e : null);
    }
  }

  let searchTimer = null;
  $('#q').addEventListener('input', () => {
    clearTimeout(searchTimer);
    state.sel = -1;
    searchTimer = setTimeout(runSearch, 140);
  });

  function moveSelection(dir) {
    const cards = $$('#results .result');
    if (!cards.length) return;
    state.sel = Math.max(0, Math.min(cards.length - 1, state.sel + dir));
    cards.forEach((c, i) => c.classList.toggle('sel', i === state.sel));
    cards[state.sel].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  $('#q').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const cards = $$('#results .result');
      if (!cards.length && state.query) runSearch();
      else moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const cards = $$('#results .result');
      if (state.sel >= 0 && cards[state.sel]) cards[state.sel].click();
      else runSearch();
    }
  });

  $('#filterChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    $$('#filterChips .chip').forEach((c) => c.classList.toggle('active', c === chip));
    if (state.query) runSearch();
  });

  document.addEventListener('click', (e) => {
    const q = e.target.closest('[data-q]');
    if (q) {
      $('#q').value = q.dataset.q;
      setView('search');
      runSearch();
      return;
    }
    const ex = e.target.closest('[data-ex]');
    if (ex) {
      $('#aiInput').value = ex.dataset.ex;
      setView('ai');
      runAI();
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { setView(go.dataset.go); return; }
    const open = e.target.closest('[data-open]');
    if (open) { api.open(open.dataset.open); return; }

    const action = e.target.closest('[data-result-action]');
    if (action) {
      const card = action.closest('.result');
      const entry = entryByCard(card);
      if (action.dataset.resultAction === 'share') shareEntryCard(entry);
      else exportMarkdown(entry);
      return;
    }

    // Компактные строки результатов в мини-режиме
    const crowAct = e.target.closest('[data-crow-action]');
    if (crowAct) {
      e.preventDefault();
      const card = crowAct.closest('.crow');
      const entry = entryByCard(card);
      if (!entry) return;
      const kind = crowAct.dataset.crowAction;
      if (kind === 'copy') {
        copyText(markdownForEntry(entry)).then((ok) => toast(ok ? 'Скопировано.' : 'Не удалось скопировать.'));
      } else if (kind === 'fav') {
        const now = toggleFav(entry);
        crowAct.classList.toggle('active', now);
        crowAct.textContent = now ? '★ В избранном' : '☆ В избранное';
        toast(now ? 'Добавлено в избранное.' : 'Убрано из избранного.');
      } else if (kind === 'calc') {
        addToCalc({ docId: entry.docId, num: entry.num, title: entry.name || entry.docTitle, penalty: entry.penalty, kind: entry.kind });
        crowAct.classList.add('active');
        crowAct.textContent = '✓ В расчёте';
      } else if (kind === 'open') {
        openEntry(entry.docId, entry.num);
      }
      return;
    }
    const crowHead = e.target.closest('.crow-head');
    if (crowHead) {
      e.preventDefault();
      const card = crowHead.closest('.crow');
      const body = card && card.querySelector('.crow-body');
      if (!body) return;
      const open = body.hidden;
      body.hidden = !open;
      card.classList.toggle('expanded', open);
      return;
    }

    const res = e.target.closest('.result');
    if (res) { openEntry(res.dataset.doc, res.dataset.num); return; }

    const mini = e.target.closest('.mini-card');
    if (mini) { openEntry(mini.dataset.doc, mini.dataset.num); return; }

    const rel = e.target.closest('.rel-item');
    if (rel) { openEntry(rel.dataset.doc, rel.dataset.num); return; }

    const card = e.target.closest('.doc-card');
    if (card) openDoc(card.dataset.doc);
  });

  /* ---------- списки документов ---------- */
  function renderRulesList() {
    const host = $('#rulesList');
    host.innerHTML = RULES.map((doc) => {
      const count = doc.items.length;
      const sections = doc.sections.length;
      return `<div class="doc-card" data-doc="${doc.id}">
        <div class="dc-top">${docIconHtml(doc, 'rule')}<span class="badge">${escapeHtml(doc.tag)}</span></div>
        <h3>${escapeHtml(doc.title)}</h3>
        <p>${count} ${plural(count, 'пункт', 'пункта', 'пунктов')} · ${sections} ${plural(sections, 'раздел', 'раздела', 'разделов')}</p>
        <div class="dc-foot"><span>${escapeHtml(doc.sections[0] ? doc.sections[0].title : 'Правила')}</span><span>Открыть →</span></div>
      </div>`;
    }).join('');
  }

  const SERVER_ORDER = ['New York', 'Detroit', 'Chicago', 'San Francisco', 'Atlanta', 'San Diego', 'Los Angeles', 'Miami', 'Las Vegas', 'Washington', 'Dallas', 'Boston', 'Houston', 'Seattle', 'Phoenix', 'Denver', 'Portland', 'Orlando', 'Memphis'];
  function renderServerTabs() {
    const host = $('#serverTabs');
    if (!host) return;
    const present = [];
    for (const doc of LAWS) {
      if (doc.server && !present.includes(doc.server)) present.push(doc.server);
    }
    const ordered = SERVER_ORDER.filter((s) => present.includes(s));
    for (const s of present) if (!ordered.includes(s)) ordered.push(s);
    if (state.server !== 'all' && !ordered.includes(state.server)) state.server = 'all';
    host.innerHTML = '<button class="chip' + (state.server === 'all' ? ' active' : '') + '" data-server="all">Все серверы</button>' +
      ordered.map((s) => '<button class="chip' + (state.server === s ? ' active' : '') + '" data-server="' + escapeHtml(s) + '">' + escapeHtml(s) + '</button>').join('');
  }
  function renderLawsList() {
    renderServerTabs();
    const host = $('#lawsList');
    const list = LAWS.filter((d) => state.server === 'all' || d.server === state.server);
    host.innerHTML = list.map((doc) => {
      const count = doc.items.length;
      return `<div class="doc-card" data-doc="${doc.id}">
        <div class="dc-top">${docIconHtml(doc, 'law')}<span class="badge">${escapeHtml(doc.server)}</span></div>
        <h3>${escapeHtml(doc.title)}</h3>
        <p>${escapeHtml(doc.desc || 'Документ законодательной базы сервера.')}</p>
        <div class="dc-foot"><span>${count} ${plural(count, 'статья', 'статьи', 'статей')}</span><span>${escapeHtml(doc.kind || '')} · Открыть →</span></div>
      </div>`;
    }).join('');
  }

  $('#serverTabs').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.server = chip.dataset.server;
    $$('#serverTabs .chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderLawsList();
  });

  function renderTerms() {
    const host = $('#termsList');
    if (!host) return;
    const q = norm($('#termsQ')?.value || '');
    const list = TERMS.filter((item) => !q || norm([item.term, item.full, item.desc, item.example].join(' ')).includes(q));
    const count = $('#termsCount');
    if (count) count.textContent = `${list.length} ${plural(list.length, 'термин', 'термина', 'терминов')}`;
    host.innerHTML = list.length
      ? list.map((item) => `<article class="term-card">
          <div class="term-head"><b>${escapeHtml(item.term)}</b><span class="term-full">${escapeHtml(item.full)}</span></div>
          <p class="term-desc">${escapeHtml(item.desc)}</p>
          <div class="term-example"><b>Пример:</b> ${escapeHtml(item.example)}</div>
        </article>`).join('')
      : `<div class="empty"><div class="empty-art">${svgIcon('search')}</div><h2>Ничего не найдено</h2><p>Попробуйте DM, DB, NLR, MG или FearRP.</p></div>`;
  }
  $('#termsQ')?.addEventListener('input', renderTerms);

  $('#rulesSearchBtn').addEventListener('click', () => {
    setView('search');
    state.filter = 'rules';
    $$('#filterChips .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === 'rules'));
    $('#q').focus();
  });

  /* ---------- читалка ---------- */
  function firstSentence(text, max = 260) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    const m = t.match(/^(.{15,}?[.!?])(\s|$)/);
    const s = m ? m[1] : t;
    return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
  }

  function itemHtml(item, kind, opts = {}) {
    const full = String(item.text || '').trim();
    const name = String(item.name || '').trim();
    let brief = '';
    if (kind === 'law' && name.length >= 12) brief = name;
    else brief = firstSentence(full, kind === 'law' ? 300 : 240);
    if (!brief) brief = full;
    const long = full.length > (kind === 'law' ? 330 : 400) && plain(full) !== plain(brief);
    const showName = !opts.noName && kind === 'rule' && name && name.length <= 48 && plain(name) !== plain(full);
    const id = opts.id ? ` id="${escapeHtml(opts.id)}"` : '';
    const cls = kind === 'rule' ? 'rule-item' : 'law-item';
    return `<div class="${cls}"${id}>
      ${opts.noHead ? '' : `<div class="ri-head"><span class="ri-num">${kind === 'law' ? 'Ст. ' : ''}${escapeHtml(item.num)}</span>${showName ? `<span class="ri-name">${escapeHtml(name)}</span>` : ''}</div>`}
      <div class="ri-text">${escapeHtml(long ? brief : full)}</div>
      ${long ? `<button class="expand" type="button">Полный текст <span>↓</span></button><div class="ri-text full" hidden>${escapeHtml(full)}</div>` : ''}
      ${item.notes && item.notes.length ? `<div class="ri-notes">${item.notes.map((n) => `<div class="note"><b>${escapeHtml(n.type)}:</b> ${escapeHtml(n.text)}</div>`).join('')}</div>` : ''}
      ${item.penalty ? `<div class="ri-pen"><span class="pen"><b>Наказание</b> ${escapeHtml(item.penalty)}</span></div>` : ''}
    </div>`;
  }

  const LAW_TOPICS = {
    '5.1': ['убийство', 'вред здоровью', 'побои', 'истязание'],
    '5.2': ['нарушение правил дорожного', 'дорожно-транспортн', 'вред здоровью'],
    '5.3': ['нарушение правил дорожного'],
    '5.6': ['убийство'],
    '5.7': ['убийство', 'вред здоровью'],
    '5.10': ['воспрепятствование', 'медицинск'],
    '5.11': ['оружие', 'хранение'],
    '5.13': ['мошенничество', 'присвоение', 'растрата', 'обман'],
    '5.14': ['увольнение', 'трудов'],
    '5.18': ['оружие', 'стрельба', 'хулиганств'],
    '5.19': ['оружие'],
    '6.8': ['неправомерный доступ', 'компьютерн'],
    '6.10': ['угроза убийством'],
    '6.16': ['оружие', 'незаконн'],
    '6.18': ['незаконн'],
    '6.21': ['незаконная предпринимательская', 'валют', 'спекуляц'],
    '6.24': ['персональн', 'клевета', 'неприкосновенн'],
    '2.1': ['регистрац'],
    '4.7': ['оскорбление', 'клевета'],
  };

  function relatedLaws(entry) {
    let keys = LAW_TOPICS[entry.num] || [];
    if (!keys.length && entry.name) {
      keys = tokens(entry.name).filter((t) => t.length > 4);
    }
    if (!keys.length) return [];
    const scored = [];
    for (const doc of LAWS) {
      for (const item of doc.items) {
        const name = norm(item.name);
        let hits = 0;
        for (const k of keys) if (name.includes(norm(k))) hits++;
        if (!hits) continue;
        scored.push({
          kind: 'law', docId: doc.id, docTitle: doc.title, server: doc.server,
          num: item.num, name: item.name, text: item.text, penalty: item.penalty,
          anchor: item.anchor, hits, pref: doc.server === 'New York' ? 1 : 0,
        });
      }
    }
    scored.sort((a, b) => b.hits - a.hits || b.pref - a.pref);
    const seen = new Set();
    return scored.filter((x) => {
      const k = x.docId + ':' + x.num;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 3);
  }

  function relatedRules(entry) {
    if (!entry.name) return [];
    const toks = tokens(entry.name).filter((t) => t.length > 4 && !/^\d+$/.test(t)).slice(0, 3);
    if (!toks.length) return [];
    const score = new Map();
    for (const t of toks) {
      for (const { e } of search(t, { limit: 12, ignoreFilter: true })) {
        if (e.kind !== 'rule') continue;
        if (e.docId === entry.docId && e.num === entry.num) continue;
        const key = e.docId + ':' + e.num;
        const cur = score.get(key) || { e, n: 0 };
        cur.n += 1;
        score.set(key, cur);
      }
    }
    return [...score.values()].sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.e);
  }

  function relHtml(items, title, note) {
    if (!items.length) return '';
    return `<div class="rel-block"><h4>${escapeHtml(title)}</h4><div class="rel-list">
      ${items.map((e) => `<button class="rel-item" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}">
        <b>${e.kind === 'law' ? 'Ст. ' : 'п. '}${escapeHtml(e.num)}</b>
        <span>${escapeHtml(e.name || e.docTitle)}${e.server ? ' · ' + escapeHtml(e.server) : ''}</span>
      </button>`).join('')}
    </div>${note ? `<div class="rel-note">${escapeHtml(note)}</div>` : ''}</div>`;
  }

  async function copyText(text) {
    try {
      const res = await api.copyText(String(text || ''));
      if (res === true) return true;
    } catch {}
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
    try {
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok === true;
    } catch { return false; }
  }

  function entryByCard(el) {
    if (!el) return null;
    return INDEX.find((x) => x.docId === el.dataset.doc && x.num === el.dataset.num) || null;
  }

  function markdownForEntry(e) {
    if (!e) return '';
    const doc = RULES.find((d) => d.id === e.docId) || LAWS.find((d) => d.id === e.docId);
    const kind = e.kind === 'law' ? 'Статья' : 'Пункт';
    const title = e.name ? `${e.num} — ${e.name}` : e.num;
    const lines = [
      `### ${kind} ${title}`,
      '',
      `**Документ:** ${e.docTitle || (doc && doc.title) || ''}${e.server ? ` · ${e.server}` : ''}`,
      '',
      String(e.text || '').trim(),
    ];
    if (e.penalty) lines.push('', `**Наказание:** ${e.penalty}`);
    if (doc && doc.url) lines.push('', `**Источник:** ${doc.url}`);
    lines.push('', '— Majestic Helper · https://github.com/Teikereu/majestic-helper/releases/latest');
    return lines.join('\n');
  }

  async function exportMarkdown(e) {
    const ok = await copyText(markdownForEntry(e));
    toast(ok ? 'Markdown скопирован — можно вставить в Discord или Telegram.' : 'Не удалось скопировать Markdown.');
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || '').split(/\s+/);
    let line = '';
    let lines = 0;
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, y);
        y += lineHeight;
        lines += 1;
        line = word;
        if (lines >= maxLines) break;
      } else {
        line = test;
      }
    }
    if (line && lines < maxLines) {
      ctx.fillText(line, x, y);
      y += lineHeight;
    }
    return y;
  }

  async function shareEntryCard(e) {
    if (!e) return;
    const doc = RULES.find((d) => d.id === e.docId) || LAWS.find((d) => d.id === e.docId);
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 1200, 630);
    bg.addColorStop(0, '#0b0712');
    bg.addColorStop(0.55, '#171124');
    bg.addColorStop(1, '#241533');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = 'rgba(192,132,252,0.14)';
    ctx.beginPath(); ctx.arc(1080, 40, 260, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(124,58,237,0.12)';
    ctx.beginPath(); ctx.arc(80, 620, 230, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(192,132,252,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, 1136, 566);
    ctx.fillStyle = '#c084fc';
    ctx.font = '700 24px Segoe UI, Arial, sans-serif';
    ctx.fillText('MAJESTIC HELPER', 72, 88);
    ctx.fillStyle = '#a78bfa';
    ctx.font = '600 20px Segoe UI, Arial, sans-serif';
    ctx.fillText(e.kind === 'law' ? 'ЗАКОН · MAJESTIC RP' : 'ПРАВИЛО · MAJESTIC RP', 72, 124);
    ctx.fillStyle = '#f5f0ff';
    ctx.font = '800 54px Segoe UI, Arial, sans-serif';
    const label = `${e.kind === 'law' ? 'Ст.' : 'П.'} ${e.num}`;
    ctx.fillText(label.length > 26 ? label.slice(0, 25) + '…' : label, 72, 205);
    const bodyText = String(e.text || '').replace(/\s+/g, ' ').trim();
    const nameText = String(e.name || '').trim();
    const nameIsLead = nameText && bodyText.toLowerCase().startsWith(nameText.replace(/…$/, '').trim().toLowerCase());
    const showName = nameText && !nameIsLead;
    if (showName) {
      ctx.fillStyle = '#e9e1f7';
      ctx.font = '600 28px Segoe UI, Arial, sans-serif';
      wrapCanvasText(ctx, nameText, 72, 252, 1040, 36, 2);
    }
    ctx.fillStyle = '#b8b0c8';
    ctx.font = '400 24px Segoe UI, Arial, sans-serif';
    wrapCanvasText(ctx, bodyText, 72, showName ? 330 : 262, 1040, 34, 5);
    if (e.penalty) {
      ctx.fillStyle = '#f472b6';
      ctx.font = '700 22px Segoe UI, Arial, sans-serif';
      wrapCanvasText(ctx, 'Наказание: ' + e.penalty, 72, 510, 1040, 30, 1);
    }
    ctx.fillStyle = '#c4b5fd';
    ctx.font = '600 20px Segoe UI, Arial, sans-serif';
    ctx.fillText('Скачать: github.com/Teikereu/majestic-helper/releases/latest', 72, 575);
    ctx.fillStyle = '#8b7ca8';
    ctx.font = '500 18px Segoe UI, Arial, sans-serif';
    ctx.fillText(doc && doc.title ? String(doc.title).slice(0, 54) : 'Правила и законы «Majestic RP»', 72, 548);
    const dataUrl = canvas.toDataURL('image/png');
    try {
      const res = await api.saveShare({ dataUrl, filename: `helper-${e.kind}-${String(e.num).replace(/[^0-9a-z.-]/gi, '_')}.png` });
      if (res && res.ok) toast('Карточка сохранена и скопирована в буфер.');
      else toast('Не удалось сохранить карточку.');
    } catch (err) {
      toast('Не удалось сохранить карточку.');
    }
  }

  function checkHistory() {
    let hist = store.get(HIST_KEY, []);
    return hist;
  }

  function rememberEntry(entry) {
    let hist = checkHistory().filter((k) => k !== entryKey(entry));
    hist.unshift(entryKey(entry));
    store.set(HIST_KEY, hist.slice(0, 12));
  }

  function isFav(entry) {
    return store.get(FAV_KEY, []).includes(entryKey(entry));
  }

  function toggleFav(entry) {
    let favs = store.get(FAV_KEY, []);
    if (favs.includes(entryKey(entry))) favs = favs.filter((k) => k !== entryKey(entry));
    else favs.unshift(entryKey(entry));
    store.set(FAV_KEY, favs.slice(0, 40));
    return favs.includes(entryKey(entry));
  }

  function openEntry(docId, num) {
    const entry = INDEX.find((x) => x.docId === docId && x.num === num);
    if (!entry) return;
    const doc = RULES.find((d) => d.id === docId) || LAWS.find((d) => d.id === docId);
    if (!doc) return;
    const isLaw = entry.kind === 'law';
    state.doc = doc;
    state.entryReturn = null;
    rememberEntry(entry);
    $('#readerTitle').textContent = `${isLaw ? 'Статья' : 'Пункт'} ${num} · ${doc.title}`;
    const srcBtn = $('#readerOpen');
    srcBtn.style.display = doc.url ? '' : 'none';
    srcBtn.onclick = () => doc.url && api.open(doc.url);

    const title = `${isLaw ? 'Ст. ' : ''}${num}` + (entry.name && entry.name.length <= 42 ? ' — ' + entry.name : '');
    const fav = isFav(entry);
    const inCalc = state.calc.some((x) => x.docId === docId && x.num === num);
    const related = isLaw ? relatedRules(entry) : relatedLaws(entry);
    const relTitle = isLaw ? 'Связанные пункты правил' : 'Связанные статьи закона';
    const relNote = isLaw ? 'Подобрано по смыслу формулировки.' : 'Подобрано по смыслу пункта, это не официальная связка.';
    const html = `<div class="doc-head entry-head">
        <span class="kicker">${isLaw ? 'Закон' : 'Правило'}</span>
        ${entry.section ? `<span class="kicker-sub">${escapeHtml(entry.section)}</span>` : ''}
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(doc.title)}${doc.server ? ' · ' + escapeHtml(doc.server) : ''}${doc.url ? ` · <button class="link" data-open="${doc.url}">первоисточник ↗</button>` : ''}</p>
      </div>
      ${itemHtml(entry.src, entry.kind, { noName: true, noHead: true })}
      <div class="entry-actions">
        <button class="btn ghost small ${fav ? 'active' : ''}" id="favBtn">${svgIcon('star')} ${fav ? 'В избранном' : 'В избранное'}</button>
        <button class="btn ghost small ${inCalc ? 'active' : ''}" id="calcAdd">${svgIcon(inCalc ? 'check' : 'plus')} ${inCalc ? 'В расчёте' : 'В расчёт'}</button>
        <button class="btn ghost small" id="copyLinkBtn">Скопировать ссылку</button>
        <button class="btn ghost small" id="shareBtn">Поделиться карточкой</button>
        <button class="btn ghost small" id="mdBtn">Экспорт Markdown</button>
        <button class="btn ghost small" id="openWholeDoc">Открыть документ целиком →</button>
      </div>
      ${relHtml(related, relTitle, relNote)}`;

    $('#readerBody').innerHTML = html;
    setView('reader');
    $('#readerBody').scrollTop = 0;

    const favBtn = $('#favBtn');
    if (favBtn) favBtn.onclick = () => {
      const now = toggleFav(entry);
      favBtn.classList.toggle('active', now);
      favBtn.innerHTML = `${svgIcon('star')} ${now ? 'В избранном' : 'В избранное'}`;
      toast(now ? 'Добавлено в избранное.' : 'Убрано из избранного.');
    };
    const calcAdd = $('#calcAdd');
    if (calcAdd) calcAdd.onclick = () => {
      addToCalc({ docId, num, title: entry.name || doc.title, penalty: entry.penalty, kind: entry.kind });
      calcAdd.classList.add('active');
      calcAdd.innerHTML = `${svgIcon('check')} В расчёте`;
    };
    const copyBtn = $('#copyLinkBtn');
    if (copyBtn) copyBtn.onclick = async () => {
      const ok = await copyText(doc.url || (doc.title + ' — п. ' + num));
      toast(ok ? 'Ссылка скопирована.' : 'Не удалось скопировать.');
    };
    const shareBtn = $('#shareBtn');
    if (shareBtn) shareBtn.onclick = () => shareEntryCard(entry);
    const mdBtn = $('#mdBtn');
    if (mdBtn) mdBtn.onclick = () => exportMarkdown(entry);
    const whole = $('#openWholeDoc');
    if (whole) {
      whole.onclick = () => {
        state.entryReturn = { docId, num };
        openDoc(docId, entry.anchor);
      };
    }
  }

  function openDoc(docId, anchor) {
    const doc = RULES.find((d) => d.id === docId) || LAWS.find((d) => d.id === docId);
    if (!doc) return;
    state.doc = doc;
    $('#readerTitle').textContent = doc.title + (doc.server ? ' · ' + doc.server : '');
    const srcBtn = $('#readerOpen');
    srcBtn.style.display = doc.url ? '' : 'none';
    srcBtn.onclick = () => doc.url && api.open(doc.url);

    let html = `<div class="doc-head"><h1>${escapeHtml(doc.title)}</h1>
      <p>${escapeHtml(doc.desc || (doc.kind === 'rules' ? '' : 'Законодательный документ сервера «' + (doc.server || '') + '».'))}</p>
      ${doc.url ? `<div class="src"><button class="link" data-open="${doc.url}">Открыть первоисточник ↗</button></div>` : ''}
    </div>`;

    if (doc.summary && doc.summary.length) {
      const shown = doc.summary.slice(0, 3);
      const rest = doc.summary.slice(3);
      html += `<div class="doc-summary">
        <h4>Коротко о документе</h4>
        <ul>${shown.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}${rest.map((s) => `<li class="sum-more" hidden>${escapeHtml(s)}</li>`).join('')}</ul>
        ${rest.length ? `<button class="expand sum-toggle" type="button">Показать полностью <span>↓</span></button>` : ''}
        ${doc.tips && doc.tips.length ? `<div class="tips"><b>С чего начать:</b> ${doc.tips.map((t) => escapeHtml(t)).join(' ')}</div>` : ''}
      </div>`;
    }

    if (doc.type === 'rules') {
      for (const sec of doc.sections) {
        html += `<div class="sec">${escapeHtml(sec.title)}</div>`;
        for (const item of sec.items) {
          const id = item.anchor || 'p' + String(item.num).replace(/\./g, '-');
          html += itemHtml(item, 'rule', { id });
        }
      }
    } else {
      for (const sec of doc.sections) {
        if (!sec.items.length) continue;
        html += `<div class="sec">${escapeHtml(sec.title)}</div>`;
        for (const item of sec.items) {
          if (!item.text && !item.name) continue;
          const id = item.anchor ? 'a-' + item.anchor : '';
          html += itemHtml(item, 'law', { id });
        }
      }
    }

    $('#readerBody').innerHTML = html;
    const backTo = state.view === 'reader' ? state.lastView : state.view;
    state.lastView = backTo;
    setView('reader');

    if (anchor) {
      const el = document.getElementById(anchor) || document.getElementById('a-' + anchor);
      if (el) {
        el.classList.add('target');
        setTimeout(() => {
          const body = $('#readerBody');
          body.scrollTop = Math.max(0, el.offsetTop - 70);
        }, 70);
      }
    } else {
      $('#readerBody').scrollTop = 0;
    }
  }

  $('#readerBack').addEventListener('click', () => {
    if (state.entryReturn) {
      const back = state.entryReturn;
      state.entryReturn = null;
      openEntry(back.docId, back.num);
      return;
    }
    setView(state.lastView || 'search');
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.expand');
    if (!btn) return;
    if (btn.classList.contains('sum-toggle')) {
      const box = btn.closest('.doc-summary');
      const more = box ? [...box.querySelectorAll('.sum-more')] : [];
      if (!more.length) return;
      const open = more[0].hidden;
      more.forEach((li) => { li.hidden = !open; });
      btn.innerHTML = open ? 'Свернуть <span>↑</span>' : 'Показать полностью <span>↓</span>';
      return;
    }
    const full = btn.nextElementSibling;
    if (!full) return;
    const open = full.hidden;
    full.hidden = !open;
    btn.classList.toggle('open', open);
    btn.innerHTML = open ? 'Свернуть <span>↑</span>' : 'Полный текст <span>↓</span>';
  });

  /* ---------- Практика ---------- */
  function renderPractice() {
    const host = $('#practiceList');
    let list = CASES.slice();
    if (state.practiceOutcome !== 'all') list = list.filter((c) => c.outcome === state.practiceOutcome);
    if (state.practiceQuery) {
      const toks = tokens(state.practiceQuery).filter((t) => t.length > 1);
      if (toks.length) {
        list = list.filter((c) => toks.every((t) => norm(c.complaint + ' ' + c.title + ' ' + c.reason + ' ' + (c.rules || []).join(' ')).includes(t)));
      }
    }
    if ($('#practiceCount')) $('#practiceCount').textContent = `${list.length} ${plural(list.length, 'разбор', 'разбора', 'разборов')}`;
    if (!list.length) {
      host.innerHTML = `<div class="practice-empty">По этим фильтрам жалоб нет. Снизьте фильтры или измените запрос.</div>`;
      return;
    }
    host.innerHTML = list.slice(0, 300).map((c) => caseHtml({ c })).join('');
  }

  $('#practiceQ').addEventListener('input', () => {
    state.practiceQuery = $('#practiceQ').value.trim();
    renderPractice();
  });
  $('#practiceOutcome').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.practiceOutcome = chip.dataset.outcome;
    $$('#practiceOutcome .chip').forEach((c) => c.classList.toggle('active', c === chip));
    renderPractice();
  });
  $('#practiceServer')?.addEventListener('change', (e) => {
    state.practiceServer = e.target.value;
    renderPractice();
  });

  /* ---------- Опыт и распыление ---------- */
  const BP_ITEMS = Array.isArray(window.MH_BP_ITEMS) ? window.MH_BP_ITEMS : [];
  const bpSelected = new Set();
  let bpQuery = '';
  let bpIndex = 0;

  function bpNeed(level) {
    if (level <= 100) return 1100 + (level - 1) * 230;
    if (level <= 150) return 15000;
    return 20000;
  }

  function bpTotal(level) {
    if (level <= 0) return 0;
    if (level <= 100) return level * (2200 + (level - 1) * 230) / 2;
    if (level <= 150) return 1248500 + (level - 100) * 15000;
    return 1998500 + (level - 150) * 20000;
  }

  function bpLevelFor(xp) {
    let level = 0;
    while (level < 500 && bpTotal(level + 1) <= xp) level += 1;
    return level;
  }

  function bpWeekly(done, planned) {
    let total = 0;
    for (let week = 1; week <= Math.min(13, Math.max(0, planned)); week += 1) {
      if (week <= done) continue;
      total += [4, 8, 13].includes(week) ? 12000 : 6000;
    }
    return total;
  }

  function bpNumber(id, fallback, max) {
    const el = $('#' + id);
    if (!el) return fallback;
    const value = Math.max(0, Math.min(max, parseInt(el.value, 10) || 0));
    return value;
  }

  function bpFormat(value) {
    return Math.round(value).toLocaleString('ru-RU');
  }

  function bpRate() {
    const el = $('#bpServer');
    return el ? parseFloat(el.value) || 1 : 1;
  }

  function bpSpraySum() {
    const current = bpNumber('bpCurrent', 0, 500);
    let total = 0;
    bpSelected.forEach((index) => {
      const item = BP_ITEMS[index];
      if (item && item.l > current) total += item.x || 0;
    });
    return total;
  }

  function bpSelectedCount() {
    const current = bpNumber('bpCurrent', 0, 500);
    let count = 0;
    bpSelected.forEach((index) => {
      const item = BP_ITEMS[index];
      if (item && item.l > current) count += 1;
    });
    return count;
  }

  function bpFiltered() {
    const current = bpNumber('bpCurrent', 0, 500);
    const query = bpQuery.toLowerCase().trim();
    return BP_ITEMS
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => item && item.l > current)
      .filter(({ item }) => !query || String(item.t || '').toLowerCase().includes(query));
  }

  function bpStep(delta) {
    const list = bpFiltered();
    if (!list.length) return;
    bpIndex = (bpIndex + delta + list.length) % list.length;
    renderBpSpray();
  }

  function renderBpSpray() {
    const host = $('#bpSprayList');
    if (!host) return;
    const list = bpFiltered();
    const counter = $('#bpCounter');
    if (!list.length) {
      host.innerHTML = '<div class="bp-spray-empty">Ничего не найдено</div>';
      if (counter) counter.textContent = '0 / 0';
      return;
    }
    if (bpIndex >= list.length) bpIndex = 0;
    const offsets = list.length === 1 ? [0] : list.length === 2 ? [-1, 0] : list.length === 3 ? [-1, 0, 1] : list.length === 4 ? [-2, -1, 0, 1] : [-2, -1, 0, 1, 2];
    host.innerHTML = offsets.map((offset) => {
      const target = (bpIndex + offset + list.length) % list.length;
      const { item, index } = list[target];
      const rarity = String(item.r || '').replace(/[^a-z0-9_-]/gi, '');
      const image = item.img
        ? `<img src="${escapeHtml(item.img)}" alt="" loading="lazy" decoding="async">`
        : '';
      return `<div class="bp-slide bp-item bp-r-${rarity || 'default'} pos-${offset}" data-pos="${offset}" data-target="${target}">
        <input type="checkbox" data-bp-item="${index}" ${bpSelected.has(index) ? 'checked' : ''}>
        <span class="bp-thumb">${image}<i class="bp-lvl">${item.l}</i></span>
        <b class="bp-name" title="${escapeHtml(item.t)}">${escapeHtml(item.t)}</b>
        <span class="bp-meta">${item.p ? '<em class="bp-prem">Premium</em>' : ''}<span class="bp-xp">${bpFormat(item.x)} XP</span></span>
      </div>`;
    }).join('');
    if (counter) counter.textContent = (bpIndex + 1) + ' / ' + list.length;
  }

  function recalcBp() {
    if (!$('#bpFinalLevel')) return;
    const rate = bpRate();
    const currentLevel = bpNumber('bpCurrent', 0, 500);
    const currentXp = bpNumber('bpCurrentXp', 0, 100000);
    const target = Math.max(1, bpNumber('bpTarget', 1, 500));
    const days = bpNumber('bpDays', 0, 365);
    const payday = bpNumber('bpPayday', 0, 20);
    const daily = bpNumber('bpDaily', 0, 100000);
    const extra = bpNumber('bpExtra', 0, 2000000);
    const hours = parseInt($('#bpHours')?.value, 10) || 500;
    const ginger = bpNumber('bpGinger', 0, 24);
    const weekDone = bpNumber('bpWeekDone', 0, 13);
    const weekPlan = bpNumber('bpWeekPlan', 0, 13);
    const royal = $('#bpRoyal')?.checked ? 300000 : 0;

    const paydayXp = 300 * payday * days * rate;
    const dailyXp = daily * days;
    const hoursXp = hours * days;
    const gingerXp = 300 * ginger * rate;
    const weeklyXp = bpWeekly(weekDone, weekPlan) * rate;
    const sprayBase = bpSpraySum();
    const sprayXp = sprayBase * rate;
    const gain = paydayXp + dailyXp + hoursXp + gingerXp + weeklyXp + sprayXp + royal + extra;
    const currentTotal = bpTotal(currentLevel) + currentXp;
    const finalTotal = currentTotal + gain;
    const finalLevel = Math.min(500, bpLevelFor(finalTotal));
    const remaining = Math.max(0, bpTotal(target) - finalTotal);
    const buy = finalLevel >= 500 ? 0 : Math.ceil(Math.max(0, bpTotal(finalLevel + 1) - finalTotal) / 2);

    $('#bpFinalLevel').textContent = finalLevel;
    $('#bpFinalNote').textContent = finalLevel >= target
      ? 'цель достигнута'
      : 'не хватает ' + bpFormat(remaining) + ' XP';
    $('#bpGain').textContent = bpFormat(gain);
    $('#bpRemain').textContent = bpFormat(remaining);
    $('#bpBuy').textContent = bpFormat(buy);
    const goalEl = $('#bpGoalFill');
    if (goalEl) {
      const targetTotal = bpTotal(target);
      const pct = target <= currentLevel ? 100 : Math.max(2, Math.min(100, Math.round((finalTotal / Math.max(1, targetTotal)) * 100)));
      goalEl.style.width = pct + '%';
    }

    const rows = [
      ['PayDay', paydayXp],
      ['Задания', dailyXp],
      ['Часы в игре', hoursXp],
      ['Пряник', gingerXp],
      ['Недельные', weeklyXp],
      ['Распыление', sprayXp],
      ['Королевский опыт', royal],
      ['Доп. опыт', extra],
    ].filter(([, value]) => value > 0);
    $('#bpBreakdown').innerHTML = rows.length
      ? rows.map(([label, value]) => `<div><span>${label}</span><b>${bpFormat(value)} XP</b></div>`).join('')
      : '<div class="bp-empty">Заполните данные — покажем расчёт.</div>';

    const count = bpSelectedCount();
    $('#bpSprayInfo').textContent = count ? count + ' предм. выбрано' : 'Ничего не выбрано';
    $('#bpSprayXp').textContent = bpFormat(sprayXp) + ' XP';
  }

  function renderBp() {
    renderBpSpray();
    recalcBp();
  }

  $('#bpSpraySearch')?.addEventListener('input', (e) => {
    bpQuery = e.target.value || '';
    bpIndex = 0;
    renderBpSpray();
  });

  $('#bpSprayClear')?.addEventListener('click', () => {
    bpSelected.clear();
    bpIndex = 0;
    renderBpSpray();
    recalcBp();
    toast('Распыление очищено.');
  });

  $('#bpSprayList')?.addEventListener('error', (e) => {
    if (e.target && e.target.tagName === 'IMG') {
      const thumb = e.target.closest('.bp-thumb');
      if (thumb) thumb.classList.add('noimg');
    }
  }, true);

  $('#bpSprayList')?.addEventListener('change', (e) => {
    const input = e.target.closest('[data-bp-item]');
    if (!input) return;
    const index = Number(input.dataset.bpItem);
    if (input.checked) bpSelected.add(index);
    else bpSelected.delete(index);
    recalcBp();
  });

  ['bpCurrent', 'bpCurrentXp', 'bpTarget', 'bpDays', 'bpPayday', 'bpDaily', 'bpExtra', 'bpGinger', 'bpWeekDone', 'bpWeekPlan'].forEach((id) => {
    $('#' + id)?.addEventListener('input', () => {
      if (id === 'bpCurrent') {
        const current = bpNumber('bpCurrent', 0, 500);
        [...bpSelected].forEach((index) => {
          const item = BP_ITEMS[index];
          if (!item || item.l <= current) bpSelected.delete(index);
        });
        bpIndex = 0;
        renderBpSpray();
      }
      recalcBp();
    });
  });

  $('#bpPrev')?.addEventListener('click', () => bpStep(-1));
  $('#bpNext')?.addEventListener('click', () => bpStep(1));

  $('#bpSprayList')?.addEventListener('click', (e) => {
    if (e.target.closest('input')) return;
    const slide = e.target.closest('.bp-slide');
    if (!slide) return;
    const pos = Number(slide.dataset.pos);
    if (!pos) return;
    bpIndex = Number(slide.dataset.target);
    renderBpSpray();
  });

  ['bpServer', 'bpHours', 'bpRoyal'].forEach((id) => {
    $('#' + id)?.addEventListener('change', recalcBp);
  });

  renderBp();

  /* ---------- Колесо удачи ---------- */
  const WHEEL_END = 'majestic_wheel_end';
  const WHEEL_START = 'majestic_wheel_start';
  const WHEEL_NOTIFIED = 'majestic_wheel_notified';
  let wheelEnd = Number(store.get(WHEEL_END, 0)) || 0;
  let wheelStart = Number(store.get(WHEEL_START, 0)) || 0;
  let wheelNotified = Number(store.get(WHEEL_NOTIFIED, 0)) || 0;
  let wheelBonus = Boolean(store.get('majestic_wheel_bonus', false));

  function wheelTwo(value) {
    return String(value).padStart(2, '0');
  }

  function wheelClock(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return wheelTwo(hours) + ':' + wheelTwo(minutes) + ':' + wheelTwo(seconds);
  }

  function wheelTimeLabel(ts) {
    return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function renderWheel() {
    const card = $('#wheelCard');
    if (!card) return;
    const ring = $('#wheelRing');
    const stateEl = $('#wheelState');
    const timeEl = $('#wheelTime');
    const subEl = $('#wheelSub');
    const footEl = $('#wheelFoot');
    const cancel = $('#wheelCancel');
    const now = Date.now();

    if (!wheelEnd) {
      card.classList.remove('active', 'done');
      ring.style.setProperty('--p', '0%');
      stateEl.textContent = 'Свободно';
      timeEl.textContent = '—';
      subEl.textContent = 'Запустите таймер после прокрутки';
      footEl.textContent = 'Таймер сохраняется между запусками';
      cancel.hidden = true;
      return;
    }

    const left = wheelEnd - now;
    const total = Math.max(60000, wheelEnd - wheelStart);
    cancel.hidden = false;

    if (left > 0) {
      const percent = Math.min(100, Math.max(0, ((total - left) / total) * 100));
      ring.style.setProperty('--p', percent.toFixed(2) + '%');
      card.classList.add('active');
      card.classList.remove('done');
      stateEl.textContent = 'Доступно через';
      timeEl.textContent = wheelClock(left);
      subEl.textContent = 'Колесо снова можно крутить в ' + wheelTimeLabel(wheelEnd);
      footEl.textContent = 'Запущено в ' + wheelTimeLabel(wheelStart);
      return;
    }

    ring.style.setProperty('--p', '100%');
    card.classList.add('done');
    card.classList.remove('active');
    stateEl.textContent = 'Колесо доступно';
    timeEl.textContent = '00:00:00';
    subEl.textContent = 'Можно крутить прямо сейчас';
    footEl.textContent = 'Таймер завершён';

    if (wheelNotified !== wheelEnd) {
      wheelNotified = wheelEnd;
      store.set(WHEEL_NOTIFIED, wheelNotified);
      try { api.notify('Колесо удачи', 'Колесо снова доступно — можно крутить!'); } catch {}
      toast('Колесо удачи снова доступно');
    }
  }

  function startWheel(ms) {
    if (!Number.isFinite(ms) || ms < 60000) {
      toast('Минимальное время — 1 минута.');
      return;
    }
    wheelStart = Date.now();
    wheelEnd = wheelStart + ms;
    wheelNotified = 0;
    store.set(WHEEL_START, wheelStart);
    store.set(WHEEL_END, wheelEnd);
    store.set(WHEEL_NOTIFIED, 0);
    renderWheel();
    tgSyncTimer({ id: 'wheel', title: 'Колесо удачи', endAt: wheelEnd });
    toast('Таймер колеса запущен.');
  }

  function applyWheelBonus() {
    const check = $('#wheelBonus');
    if (check) check.checked = wheelBonus;
    const premiumBtn = $('.wheel-preset.premium');
    if (premiumBtn) {
      premiumBtn.classList.toggle('locked', !wheelBonus);
      premiumBtn.setAttribute('aria-disabled', wheelBonus ? 'false' : 'true');
    }
  }

  $('#wheelBonus')?.addEventListener('change', (e) => {
    wheelBonus = Boolean(e.target.checked);
    store.set('majestic_wheel_bonus', wheelBonus);
    applyWheelBonus();
    toast(wheelBonus ? 'Бонус 4 часа включён.' : 'Бонус 4 часа выключен.');
  });

  $$('.wheel-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hours = Number(btn.dataset.wheelHours) || 0;
      if (hours === 4 && !wheelBonus) {
        toast('Бонус 4 часа доступен после 35 дней активной Premium-подписки.');
        return;
      }
      startWheel(hours * 3600 * 1000);
    });
  });

  $('#wheelStart').addEventListener('click', () => {
    const hours = Math.min(72, Math.max(0, parseInt($('#wheelHours').value, 10) || 0));
    const minutes = Math.min(59, Math.max(0, parseInt($('#wheelMinutes').value, 10) || 0));
    $('#wheelHours').value = hours;
    $('#wheelMinutes').value = minutes;
    startWheel((hours * 60 + minutes) * 60 * 1000);
  });

  $('#wheelCancel').addEventListener('click', () => {
    wheelStart = 0;
    wheelEnd = 0;
    wheelNotified = 0;
    store.set(WHEEL_START, 0);
    store.set(WHEEL_END, 0);
    store.set(WHEEL_NOTIFIED, 0);
    renderWheel();
    tgRemoveTimer('wheel');
    toast('Таймер колеса сброшен.');
  });

  applyWheelBonus();
  renderWheel();
  setInterval(renderWheel, 1000);

  /* ---------- Калькулятор наказания ---------- */
  const MIN_FACTOR = { 'минут': 1, 'мин': 1, 'час': 60, 'ч': 60, 'сутк': 1440, 'дн': 1440, 'день': 1440, 'недел': 10080, 'месяц': 43200, 'мес': 43200, 'год': 525600, 'лет': 525600 };

  function unitMin(raw) {
    const s = norm(raw);
    if (s.includes('сутк') || s === 'дн' || s === 'день' || s === 'дня' || s === 'дней' || s.includes('дне')) return 1440;
    if (s.includes('недел')) return 10080;
    if (s.includes('месяц') || s.includes('мес')) return 43200;
    if (s.includes('год') || s.includes('лет')) return 525600;
    if (s.includes('час') || s === 'ч') return 60;
    return 1;
  }

  function parseTime(text) {
    const s = String(text || '').toLowerCase();
    const vals = [];
    const perm = /(perm\s*ban|перманент|permanen|чс проекта|чс сервер)/.test(s);
    const U = '(?:минут\\w*|мин\\b|час\\w*|ч\\b|сутк\\w*|дн\\w*|день\\w*|дня\\w*|дней\\w*|недел\\w*|месяц\\w*|мес\\w*|год\\w*|лет\\b)';
    const rangeRe = new RegExp('([0-9]+(?:[.,][0-9]+)?)\\s*(?:-|–|до)\\s*([0-9]+(?:[.,][0-9]+)?)\\s*(' + U + ')', 'g');
    const leftover = s.replace(rangeRe, (_all, a, b, u) => {
      const f = unitMin(u);
      vals.push(parseFloat(a.replace(',', '.')) * f, parseFloat(b.replace(',', '.')) * f);
      return ' ';
    });
    const unitRe = new RegExp('([0-9]+(?:[.,][0-9]+)?)\\s*(' + U + ')', 'g');
    let m;
    while ((m = unitRe.exec(leftover))) {
      const f = unitMin(m[2]);
      vals.push(parseFloat(m[1].replace(',', '.')) * f);
    }
    if (!vals.length && perm) return { min: 0, max: null, permBan: true };
    return { min: vals.length ? Math.min(...vals) : 0, max: vals.length ? Math.max(...vals) : null, permBan: perm };
  }

  function formatMinutes(min) {
    if (min === null) return 'perm-ban';
    if (min < 60) return Math.round(min) + ' мин';
    if (min < 1440) return (min / 60).toFixed(min % 60 ? 1 : 0).replace(/\.0$/, '') + ' ч';
    if (min < 43200) return (min / 1440).toFixed(min % 1440 ? 1 : 0).replace(/\.0$/, '') + ' дн';
    if (min < 525600) return (min / 43200).toFixed(1).replace(/\.0$/, '') + ' мес';
    return (min / 525600).toFixed(1).replace(/\.0$/, '') + ' лет';
  }

  function addToCalc(item) {
    if (state.calc.some((x) => x.docId === item.docId && x.num === item.num)) { openCalc(); return; }
    state.calc.push({ docId: item.docId, num: item.num, title: item.title, penalty: item.penalty, kind: item.kind });
    store.set('majestic_calc', state.calc);
    renderCalc();
    toast('Добавлено в расчёт.');
  }

  function removeFromCalc(i) {
    state.calc.splice(i, 1);
    store.set('majestic_calc', state.calc);
    renderCalc();
  }

  let calcLast = null;
  function renderCalc() {
    const host = $('#calcList');
    host.innerHTML = state.calc.length ? state.calc.map((c, i) => `
      <div class="calc-row" data-i="${i}">
        <div class="cr-main">
          <div class="cr-title"><b>${c.kind === 'law' ? 'Ст. ' : 'п. '}${escapeHtml(c.num)}</b>${escapeHtml(c.title)}</div>
          ${c.penalty ? `<div class="cr-pen">${escapeHtml(c.penalty)}</div>` : ''}
        </div>
        <button class="cr-x" title="Убрать" data-remove="${i}">×</button>
      </div>`).join('') : `<div class="calc-empty">Пока пусто — добавьте пункты из карточек или поиска ниже.</div>`;

    const totalEl = $('#calcTotal');
    if (!totalEl) return;
    if (!state.calc.length) { calcLast = null; totalEl.innerHTML = ''; renderPunishTimers(); return; }
    const mult = $('#calcRp').checked ? 1.5 : 1;
    let acc = { min: 0, max: 0 };
    let permBan = false;
    let sum = 0;
    for (const c of state.calc) {
      const t = parseTime(c.penalty);
      permBan = permBan || t.permBan;
      if (t.permBan) continue;
      acc.min += t.min;
      acc.max += t.max !== null ? t.max : t.min;
      sum++;
    }
    acc.min = acc.min > 0 ? acc.min * mult : 0;
    acc.max = acc.max > 0 ? acc.max * mult : 0;
    calcLast = { acc, permBan };
    let html = `<div class="ct-big">`;
    if (permBan) html += `PermBan в списке — наказание бессрочное.`;
    else if (!acc.max) html += `Нет числовых сроков — вероятны Warn/кик.`;
    else if (acc.min === acc.max) html += `≈ ${formatMinutes(acc.min)}`;
    else html += `≈ ${formatMinutes(acc.min)} – ${formatMinutes(acc.max)}`;
    html += `</div>`;
    html += `<div class="ct-note">${state.calc.length} ${plural(state.calc.length, 'пункт', 'пункта', 'пунктов')}`;
    if (mult > 1) html += `, ×1.5 за срыв РП`;
    html += `. Расчёт ориентировочный: срок и сложение определяет администрация.</div>`;
    totalEl.innerHTML = html;
    renderPunishTimers();
  }

  function openCalc() {
    $('#calcModal').hidden = false;
    renderCalc();
    renderPunishTimers();
    $('#calcSearch').value = '';
    $('#calcSuggest').innerHTML = '';
    setTimeout(() => $('#calcSearch').focus(), 40);
  }
  function closeCalc() { $('#calcModal').hidden = true; $('#calcSuggest').innerHTML = ''; }

  $('#calcSearch').addEventListener('input', () => {
    const q = $('#calcSearch').value.trim();
    const box = $('#calcSuggest');
    if (!q) { box.innerHTML = ''; return; }
    const found = search(q, { limit: 8, ignoreFilter: true })
      .map(({ e }) => e)
      .filter((e) => !state.calc.some((x) => x.docId === e.docId && x.num === e.num));
    box.innerHTML = found.map((e) => `<button class="calc-sug" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}">
      <b>${e.kind === 'law' ? 'Ст. ' : 'п. '}${escapeHtml(e.num)}</b>${escapeHtml(e.name || e.docTitle)}
    </button>`).join('');
  });
  $('#calcSuggest').addEventListener('mousedown', (e) => {
    const sug = e.target.closest('.calc-sug');
    if (!sug) return;
    e.preventDefault();
    const entry = INDEX.find((x) => x.docId === sug.dataset.doc && x.num === sug.dataset.num);
    if (entry) addToCalc({ docId: entry.docId, num: entry.num, title: entry.name || entry.docTitle, penalty: entry.penalty, kind: entry.kind });
    $('#calcSearch').value = '';
    $('#calcSuggest').innerHTML = '';
  });
  $('#calcSearch').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = $('#calcSuggest .calc-sug');
    if (first) {
      e.preventDefault();
      first.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    }
  });
  $('#calcList').addEventListener('click', (e) => {
    const x = e.target.closest('[data-remove]');
    if (x) removeFromCalc(Number(x.dataset.remove));
  });
  $('#calcRp').addEventListener('change', renderCalc);
  $('#calcClear').addEventListener('click', () => { state.calc = []; store.set('majestic_calc', state.calc); renderCalc(); });
  $('#calcClose').addEventListener('click', closeCalc);
  $('#calcRailBtn')?.addEventListener('click', openCalc);

  /* ---------- Telegram и таймеры наказаний ---------- */
  let tg = store.get('majestic_tg', null) || null;
  let punishTimers = store.get('majestic_punish_timers', []) || [];
  let tgPoll = null;
  let tgPendingCode = '';
  let tgPendingTries = 0;
  async function tgReq(req) {
    try { return await api.telegramRequest(req); }
    catch (err) { return { ok: false, error: String((err && err.message) || err) }; }
  }
  async function tgSyncTimer(timer) {
    if (!tg || !tg.apiKey) return false;
    const r = await tgReq({ method: 'POST', path: '/api/timers', apiKey: tg.apiKey, body: timer });
    return Boolean(r && r.ok);
  }
  async function tgRemoveTimer(id) {
    if (!tg || !tg.apiKey) return;
    try { await tgReq({ method: 'DELETE', path: '/api/timers/' + encodeURIComponent(id), apiKey: tg.apiKey }); } catch {}
  }
  function savePunishTimers() { store.set('majestic_punish_timers', punishTimers); }
  function homeTgCardHtml() {
    const saved = store.get('majestic_tg', null) || null;
    const on = Boolean(saved && saved.apiKey);
    const who = saved && saved.username ? ' · @' + escapeHtml(saved.username) : '';
    return `<div class="home-tg${on ? ' connected' : ''}" id="homeTgCard">
      <div class="home-tg-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 4 3 11l5 2 2 5 3-4 5 4z"/></svg></div>
      <div class="home-tg-copy">
        <div class="home-tg-kicker">${on ? 'Подключено' : 'Уведомления 24/7'}</div>
        <h3>${on ? 'Telegram подключён' : 'Уведомления в Telegram'}</h3>
        <p>${on ? 'Рестарт в 07:00 МСК, окончание наказаний и обратная связь приходят в Telegram' + who + '.' : 'Подключи бота @majestic_helper_bot: рестарт сервера в 07:00 МСК, окончание наказаний и ответы администрации — прямо в Telegram.'}</p>
      </div>
      <button class="btn ${on ? 'ghost' : 'primary'} home-tg-btn" id="homeTgBtn">${on ? 'Настройки Telegram' : 'Подключить Telegram'}</button>
    </div>`;
  }
  function renderTg() {
    const st = $('#tgStatus');
    if (!st) return;
    if (tg && tg.apiKey) {
      st.innerHTML = `✅ Telegram подключён${tg.username ? ' · @' + escapeHtml(tg.username) : ''}. Уведомления о рестарте и таймерах включены.`;
      $('#tgConnect').hidden = true;
      $('#tgTest').hidden = false;
      $('#tgDisconnect').hidden = false;
      tgPendingCode = '';
    } else {
      st.textContent = tgPendingCode
        ? 'Ожидаю подтверждение в Telegram — нажми «Запустить» в боте или отправь ему код вручную.'
        : 'Telegram не подключён. Нажми кнопку ниже — откроется бот, нажми «Запустить».';
      $('#tgConnect').hidden = false;
      $('#tgTest').hidden = true;
      $('#tgDisconnect').hidden = true;
    }
    const pend = $('#tgPending');
    if (pend) pend.hidden = !tgPendingCode || Boolean(tg && tg.apiKey);
    if ($('#tgCode')) $('#tgCode').textContent = tgPendingCode || '';
    if ($('#tgCmd')) $('#tgCmd').textContent = tgPendingCode ? '/start ' + tgPendingCode : '/start ...';
    const dot = $('#tgDot');
    if (dot) dot.classList.toggle('on', Boolean(tg && tg.apiKey));
    const topBtn = $('#tgTopBtn');
    if (topBtn) topBtn.title = tg && tg.apiKey ? 'Telegram подключён — открыть уведомления' : 'Telegram-уведомления — подключить';
  }
  $('#tgTopBtn')?.addEventListener('click', () => openSettings('telegram'));
  function renderPunishTimers() {
    const host = $('#calcTimers');
    if (!host) return;
    const now = Date.now();
    const active = punishTimers.filter((t) => t.endAt > now - 60000);
    host.innerHTML = active.length ? active.map((t) => {
      const left = Math.max(0, t.endAt - now);
      const label = left > 0 ? 'осталось ' + formatMinutes(Math.ceil(left / 60000)) : 'завершён';
      return `<div class="calc-row"><div class="cr-main"><div class="cr-title"><b>${escapeHtml(t.title)}</b></div><div class="cr-pen">${label}${t.bot ? ' · Telegram' : ''}</div></div><button class="cr-x" data-timer-cancel="${escapeHtml(t.id)}" title="Отменить">×</button></div>`;
    }).join('') : '';
  }
  async function checkPunishTimers() {
    let changed = false;
    const now = Date.now();
    for (const t of punishTimers) {
      if (!t.notified && t.endAt <= now) {
        t.notified = true;
        changed = true;
        try { api.notify('Наказание закончилось', t.title); } catch {}
        if (tg && tg.apiKey && !t.bot) {
          try { await tgReq({ method: 'POST', path: '/api/notify', apiKey: tg.apiKey, body: { text: '⏰ Наказание закончилось: ' + t.title } }); } catch {}
        }
      }
    }
    if (changed) {
      punishTimers = punishTimers.filter((t) => !t.notified || Date.now() - t.endAt < 10 * 60 * 1000);
      savePunishTimers();
    }
    if ($('#calcModal') && !$('#calcModal').hidden) renderPunishTimers();
  }
  setInterval(checkPunishTimers, 1000);

  $('#calcTimerStart')?.addEventListener('click', async () => {
    if (!calcLast || !calcLast.acc.max) { toast('Добавьте пункты с числовым сроком наказания.'); return; }
    if (calcLast.permBan) { toast('В списке PermBan — таймер на него не ставится.'); return; }
    const demo = Boolean($('#calcDemorgan')?.checked);
    const minutes = Math.max(1, Math.round(calcLast.acc.max * (demo ? 5 : 1)));
    const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const title = state.calc.map((c) => (c.kind === 'law' ? 'ст. ' : 'п. ') + c.num).join(', ').slice(0, 90) + (demo ? ' · деморган ×5' : '');
    const timer = { id, title, endAt: Date.now() + minutes * 60000, notified: false, bot: false };
    punishTimers.push(timer);
    savePunishTimers();
    renderPunishTimers();
    toast('Таймер запущен: ' + formatMinutes(minutes));
    if (tg && tg.apiKey) {
      const r = await tgReq({ method: 'POST', path: '/api/timers', apiKey: tg.apiKey, body: { id, title, endAt: timer.endAt } });
      if (r.ok) { timer.bot = true; savePunishTimers(); renderPunishTimers(); }
    }
  });
  $('#calcTimers')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-timer-cancel]');
    if (!btn) return;
    const id = btn.dataset.timerCancel;
    punishTimers = punishTimers.filter((t) => t.id !== id);
    savePunishTimers();
    renderPunishTimers();
    if (tg && tg.apiKey) {
      try { await tgReq({ method: 'DELETE', path: '/api/timers/' + encodeURIComponent(id), apiKey: tg.apiKey }); } catch {}
    }
    toast('Таймер отменён.');
  });

  async function openTgForCode() {
    if (!tgPendingCode) return;
    const ok = await api.open('tg://resolve?domain=majestic_helper_bot&start=' + tgPendingCode);
    if (!ok) api.open('https://t.me/majestic_helper_bot?start=' + tgPendingCode);
  }
  $('#tgConnect')?.addEventListener('click', async () => {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const code = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    tgPendingCode = code;
    const bytes2 = new Uint8Array(12);
    crypto.getRandomValues(bytes2);
    tgPendingTries = 0;
    renderTg();
    openTgForCode();
    toast('Открыл Telegram — нажми «Запустить» в боте.');
    if (tgPoll) clearInterval(tgPoll);
    tgPoll = setInterval(async () => {
      tgPendingTries++;
      const r = await tgReq({ path: '/api/link/status?code=' + encodeURIComponent(code) });
      if (r && r.ok && r.linked && r.apiKey) {
        clearInterval(tgPoll); tgPoll = null;
        tg = { apiKey: r.apiKey, chatId: r.chatId, username: r.username || '' };
        tgPendingCode = '';
        store.set('majestic_tg', tg);
        renderTg();
        if (wheelEnd > Date.now()) tgSyncTimer({ id: 'wheel', title: 'Колесо удачи', endAt: wheelEnd });
        for (const t of punishTimers) {
          if (!t.notified && t.endAt > Date.now() && !t.bot) {
            const ok = await tgSyncTimer({ id: t.id, title: t.title, endAt: t.endAt });
            if (ok) t.bot = true;
          }
        }
        savePunishTimers();
        renderPunishTimers();
        if (state.view === 'home') renderHome();
        toast('Telegram подключён.');
      } else if (tgPendingTries >= 90) {
        clearInterval(tgPoll); tgPoll = null;
        toast('Не дождался подтверждения в Telegram. Можно скопировать код и отправить /start вручную.');
      }
    }, 2000);
  });
  $('#tgOpen')?.addEventListener('click', () => openTgForCode());
  $('#tgCopy')?.addEventListener('click', async () => {
    if (!tgPendingCode) return;
    const ok = await copyText('/start ' + tgPendingCode);
    toast(ok ? 'Код скопирован — отправь его боту в Telegram.' : 'Не удалось скопировать код.');
  });
  $('#tgTest')?.addEventListener('click', async () => {
    if (!tg || !tg.apiKey) return;
    const r = await tgReq({ method: 'POST', path: '/api/notify', apiKey: tg.apiKey, body: { text: '✅ Тестовое уведомление от Majestic Helper' } });
    toast(r.ok ? 'Тестовое сообщение отправлено в Telegram.' : 'Не удалось отправить: ' + (r.error || 'ошибка'));
  });
  $('#tgDisconnect')?.addEventListener('click', () => {
    tg = null;
    tgPendingCode = '';
    if (tgPoll) { clearInterval(tgPoll); tgPoll = null; }
    store.set('majestic_tg', null);
    renderTg();
    if (state.view === 'home') renderHome();
    toast('Уведомления в Telegram отключены.');
  });
  async function verifyTelegramBinding() {
    if (!tg || !tg.apiKey) return;
    const r = await tgReq({ path: '/api/timers', apiKey: tg.apiKey });
    if (r && (r.httpStatus === 401 || (r.ok === false && /api key/i.test(String(r.error || ''))))) {
      tg = null;
      store.set('majestic_tg', null);
      renderTg();
      if (state.view === 'home') renderHome();
      toast('Привязка Telegram устарела после обновления бота — подключите заново.');
      return;
    }
    if (r && r.ok) {
      if (wheelEnd > Date.now()) tgSyncTimer({ id: 'wheel', title: 'Колесо удачи', endAt: wheelEnd });
      for (const t of punishTimers) {
        if (!t.notified && t.endAt > Date.now()) {
          const ok = await tgSyncTimer({ id: t.id, title: t.title, endAt: t.endAt });
          if (ok) t.bot = true;
        }
      }
      savePunishTimers();
      renderPunishTimers();
    }
  }
  renderTg();
  renderPunishTimers();
  setTimeout(verifyTelegramBinding, 1200);

  /* ---------- Шаблон жалобы ---------- */
  function openTemplate(prefill) {
    $('#templateModal').hidden = false;
    $('#tplOut').value = '';
    if (typeof prefill === 'string' && prefill.trim()) $('#tplText').value = prefill.trim();
  }
  function closeTemplate() { $('#templateModal').hidden = true; }

  function buildTemplate() {
    const type = $('#tplType').value;
    const server = $('#tplServer').value;
    const me = $('#tplMe').value.trim();
    const nick = $('#tplNick').value.trim();
    const rule = $('#tplRule').value.trim();
    const date = $('#tplDate').value.trim();
    const text = $('#tplText').value.trim();
    const proof = $('#tplProof').value.trim();
    const isReport = type === 'report';
    const head = isReport
      ? `Рапорт\nСервер: ${server}\nНик: ${me || '—'}`
      : type === 'admin'
        ? `Жалоба на администратора\nСервер: ${server}\nВаш ник: ${me || '—'}`
        : `Жалоба на игрока\nСервер: ${server}\nВаш ник: ${me || '—'}`;
    const out = `${head}

Здравствуйте, уважаемая администрация.

${isReport ? `Хочу сообщить о происшествии:\n${text}` : `Подаю жалобу на игрока ${nick || '[ник]'}.${rule ? `\nНарушение: правило ${rule}.` : ''}
${text}`}${date ? `\nКогда: ${date}.` : ''}${proof ? `\nДоказательства:\n${proof}` : ''}

Прошу рассмотреть ${isReport ? 'рапорт' : 'жалобу'} и принять меры.
${me ? `С уважением, ${me}` : ''}`;
    $('#tplOut').value = out.trim();
  }

  $('#tplBuild').addEventListener('click', buildTemplate);
  $('#tplCopy').addEventListener('click', async () => {
    const text = $('#tplOut').value;
    if (!text) { toast('Сначала соберите текст.'); return; }
    const ok = await copyText(text);
    toast(ok ? 'Текст скопирован.' : 'Не удалось скопировать.');
  });
  $('#tplForum').addEventListener('click', () => api.open('https://forum.majestic-rp.ru/'));
  $('#templateClose').addEventListener('click', closeTemplate);
  $('#templateBtn').addEventListener('click', () => openTemplate());

  /* ---------- ИИ-разбор ---------- */
  const TRIGGERS = [
    {
      id: 'abbr_dm',
      match: (t) => /(^|[^а-яa-z])(dm|дм)([^а-яa-z]|$)/i.test(t),
      nums: ['5.1'],
      why: 'В ситуации указан DM — убийство или урон без IC-причины и отыгровки.',
    },
    {
      id: 'abbr_db',
      match: (t) => /(^|[^а-яa-z])(db|дб)([^а-яa-z]|$)/i.test(t),
      nums: ['5.2'],
      why: 'В ситуации указан DB — целенаправленный наезд транспортом.',
    },
    {
      id: 'abbr_nrd',
      match: (t) => /(^|[^а-яa-z])(nrd|нрд)([^а-яa-z]|$)/i.test(t),
      nums: ['5.3'],
      why: 'NRD — вождение в невозможных условиях (nonRP Drive).',
    },
    {
      id: 'abbr_nrp',
      match: (t) => /(^|[^а-яa-z])(nrp|nonrp|нонрп|нрп)([^а-яa-z]|$)/i.test(t),
      nums: ['5.3'],
      why: 'NonRP — поведение или действия, идущие вразрез с RP-логикой.',
    },
    {
      id: 'abbr_mg',
      match: (t) => /(^|[^а-яa-z])(mg|мг)([^а-яa-z]|$)/i.test(t),
      nums: ['5.8'],
      why: 'MG — использование информации, которой персонаж не знает в игре.',
    },
    {
      id: 'abbr_pg',
      match: (t) => /(^|[^а-яa-z])(pg|пг)([^а-яa-z]|$)/i.test(t),
      nums: ['5.5'],
      why: 'PG — преувеличение возможностей персонажа.',
    },
    {
      id: 'abbr_nlr',
      match: (t) => /(^|[^а-яa-z])(nlr|нлр)([^а-яa-z]|$)/i.test(t),
      nums: ['5.4'],
      why: 'NLR — возвращение на место гибели или месть после смерти.',
    },
    {
      id: 'abbr_sk',
      match: (t) => /(^|[^а-яa-z])(sk|ск)([^а-яa-z]|$)/i.test(t),
      nums: ['5.6'],
      why: 'SK — убийство или урон на месте появления.',
    },
    {
      id: 'abbr_tk',
      match: (t) => /(^|[^а-яa-z])(tk|тк)([^а-яa-z]|$)/i.test(t),
      nums: ['5.7'],
      why: 'TK — урон или убийство своего напарника / члена организации.',
    },
    {
      id: 'abbr_ooc',
      match: (t) => /ooc\s*(in|в)\s*ic/i.test(t),
      nums: ['4.1'],
      why: 'OOC-информация в IC-чате — нарушение правила «чат только IC».',
    },
    {
      id: 'dm',
      match: (t) => /(убил|застрелил|зарезал|нанес урон|ударил|напал|открыл огонь|стрелял|избил)/.test(t)
        && /(без причины|без отыгровк|без рп|без диалог|просто так|ни за что|без повода|без ic)/.test(t)
        && !/(была ic|ic-причина была|ic причина была|причина была|была причина|была отыгровка|действие было отыграно)/.test(t),
      nums: ['5.1'],
      why: 'Урон или убийство без IC-причины и отыгровки — это DM (Deathmatch).',
    },
    {
      id: 'db',
      match: (t) => /(сбил|наехал|переехал|таранил|задавил)/.test(t)
        && /(намеренно|специально|умышленно|целенаправленно|по приколу)/.test(t),
      nums: ['5.2'],
      why: 'Умышленный наезд транспортом — это DB (DriveBy).',
    },
    {
      id: 'db2',
      match: (t) => /(сбил|наехал|переехал|таранил|задавил)/.test(t)
        && /(машин|авто|транспорт|тачк|камаз|мотоцикл|байк)/.test(t)
        && !/(случайн|нечаян|невзначай|авари|дтп|по неосторожн)/.test(t),
      nums: ['5.2'],
      why: 'Наезд транспортом на игрока без согласования и причины — DB (DriveBy).',
    },
    {
      id: 'nlr',
      match: (t) => /(вернулся на место|вернулся и|отомстил|месть|после смерти|убили и я)/.test(t),
      nums: ['5.4'],
      why: 'Возврат на место гибели и месть после смерти — нарушение NLR: персонаж забывает последние 15 минут.',
    },
    {
      id: 'mg',
      match: (t) => /(дискорд|discord|в войсе|по войсу|стрим|твич|twitch|ютуб|вне игры|ooc|из чата|написали в тг|телеграм)/.test(t)
        && /(убил|приехал|нашел|нашёл|знал|сказал|подсказал|информац|позици|где стоит)/.test(t),
      nums: ['5.8'],
      why: 'Использование информации, полученной вне игры, — это MG (Meta Gaming).',
    },
    {
      id: 'pg',
      match: (t) => /(выжил после|не умер|поднял машину|унес машину|выпрыгнул с|невозможн|преувелич|сделал то, чего не мог)/.test(t),
      nums: ['5.5'],
      why: 'Преувеличение возможностей персонажа — это PG (Power Gaming).',
    },
    {
      id: 'sk',
      match: (t) => /(спавн|респаун|место появления|точк[ае] появления|возле больницы убил)/.test(t)
        && /(убил|застрелил|напал|ударил|стрелял)/.test(t),
      nums: ['5.6'],
      why: 'Убийство или урон на месте появления — это SK (Spawn Kill).',
    },
    {
      id: 'tk',
      match: (t) => /(своего|своих|напарник|сокомандник|член[а]? фракции|союзник)/.test(t)
        && /(убил|застрелил|ударил|нанес урон)/.test(t),
      nums: ['5.7'],
      why: 'Урон своему напарнику или члену организации — это TK (Team Kill).',
    },
    {
      id: 'leave',
      match: (t) => /(вышел из игры|вышел с игры|покинул игру|alt\+f4|ушел в афк|афк во время|спрятался в интерьер|залез в воду)/.test(t),
      nums: ['5.9'],
      why: 'Выход из игры, АФК или укрытие во время RP-процесса — уход от RP.',
    },
    {
      id: 'green',
      match: (t) => /(зелен[а-я]* зон|безопасн[а-я]* зон|тир|больниц)/.test(t)
        && !/(обычном месте|не в безопасной зоне|не в зелен[её]ной зоне)/.test(t)
        && /(стрелял|убил|ограбил|напал|перестрелк)/.test(t),
      nums: ['5.18', '5.19'],
      why: 'Криминальные действия и перестрелки в безопасных зонах запрещены.',
    },
    {
      id: 'med',
      match: (t) => /(больниц|медик|врач|сотрудник больницы)/.test(t)
        && /(убил|ограбил|напал|ударил)/.test(t),
      nums: ['5.10'],
      why: 'Криминальные действия против сотрудников Больницы в рабочее время запрещены.',
    },
    {
      id: 'family',
      match: (t) => /(оскорб|обозвал|сказал про|упомянул)/.test(t)
        && /(мать|матер|родител|родственник|семь|сирот|детдом)/.test(t),
      nums: ['4.2', '4.3'],
      why: 'Оскорбления и упоминания родственников — отдельное грубое нарушение чата.',
    },
    {
      id: 'insult',
      match: (t) => /(оскорб|обозвал|оскорблял|унизил|унижал)/.test(t)
        && /(чат|игрок|игрока|игроков|в игре|глобал|общий|раци|ic|ooc|оос)/.test(t),
      nums: ['4.8', '4.7'],
      why: 'Оскорбления в чате и OOC-травля запрещены правилами общения.',
    },
    {
      id: 'voicechange',
      match: (t) => /(изменил голос|менял голос|менятор голоса|программ[аы] для голоса|питч голоса)/.test(t),
      nums: ['4.5'],
      why: 'Использование программ для изменения тональности голоса запрещено.',
    },
    {
      id: 'loud',
      match: (t) => /(громк[а-я]* (звук|музык|крик)|мешал звук|дудел в микрофон|орал в микрофон)/.test(t),
      nums: ['4.6'],
      why: 'Громкие и мешающие звуки в голосовом чате запрещены.',
    },
    {
      id: 'ooc',
      match: (t) => /(ooc|оос|в дискорде|в войсе|в голосовом|в чате)/.test(t)
        && /(оскорб|травля|унизил|буллинг|агресс)/.test(t),
      nums: ['4.7'],
      why: 'OOC-травля и оскорбления игроков запрещены.',
    },
    {
      id: 'caps',
      match: (t) => /(капс|capslock|заглавными буквами|кричал в чат)/.test(t),
      nums: ['4.11'],
      why: 'CapsLock в глобальных чатах запрещён.',
    },
    {
      id: 'spam',
      match: (t) => /(спам|флуд|заспамил|много сообщений|повторял одно)/.test(t),
      nums: ['4.4'],
      why: 'Спам и флуд в текстовых чатах запрещены.',
    },
    {
      id: 'mat',
      match: (t) => /(мат|материл|матерился|нецензур|матюк)/.test(t) && /(\/dep|деп|глобальн|общий чат|чат|\/gnews|\/mark|рация)/.test(t),
      nums: ['4.8'],
      why: 'Мат и грубые оскорбления в глобальных чатах запрещены.',
    },
    {
      id: 'cheat',
      match: (t) => /(софт|шедоу|автобус|макрос|скрипт|стороннее по|по для игры)/.test(t) || /(^|[^а-яa-z])чит/.test(t),
      nums: ['6.16', '6.17'],
      why: 'Стороннее ПО и файлы для игрового преимущества — PermBan.',
    },
    {
      id: 'bug',
      match: (t) => /(баг|уязвим|дырк|эксплойт|абуз)/.test(t) && /(использ|абузил|залез|получил|вынес|заработал)/.test(t),
      nums: ['6.8', '6.2'],
      why: 'Использование багов и уязвимостей, а также их сокрытие — нарушение.',
    },
    {
      id: 'real',
      match: (t) => /(за реал|реальн[а-я]* ден|рубл|перевел на карту|донат|продал валюту|купил валюту|продал имущество за)/.test(t),
      nums: ['6.21'],
      why: 'Продажа игровой валюты, ценностей и услуг за реальные деньги запрещена.',
    },
    {
      id: 'scam',
      match: (t) => /(обманул|кинул|развел|скам|не отдал|присвоил)/.test(t) && /(сделк|обмен|деньг|имуществ|транспорт|бизнес)/.test(t),
      nums: ['5.13'],
      why: 'Обман в сделках с имуществом — тяжёлое нарушение с обнулением.',
    },
    {
      id: 'threat',
      match: (t) => /(угроз|угрожал)/.test(t) && /(реальн|irl|адрес|найду|убью в жизни|расправ)/.test(t),
      nums: ['6.10', '6.24'],
      why: 'Угрозы в реальной жизни и распространение личных данных — грубейшее нарушение.',
    },
    {
      id: 'dox',
      match: (t) => /(личн[а-я]* данн|слил адрес|номер телефона|паспорт|фото из жизни)/.test(t),
      nums: ['6.24', '6.19'],
      why: 'Публикация личных данных игроков и администрации запрещена.',
    },
    {
      id: 'ad',
      match: (t) => /(реклам|промокод|ссылк[аи] на|другой проект|свой дискорд|набор в дискорд)/.test(t),
      nums: ['6.19', '6.33'],
      why: 'Реклама сторонних ресурсов и промокодов запрещена.',
    },
    {
      id: 'bypass',
      match: (t) => /(обход бан|обошел бан|обошёл бан|после бана|забанен и зашел|новый акк после)/.test(t),
      nums: ['6.18'],
      why: 'Обход наказания — PermBan и ЧС проекта.',
    },
    {
      id: 'multi',
      match: (t) => /(второй акк|мультиакк|два акка|несколько аккаунт|акк друга)/.test(t),
      nums: ['2.1', '2.2'],
      why: 'Разрешён только один аккаунт; передача аккаунта третьим лицам запрещена.',
    },
    {
      id: 'antiafk',
      match: (t) => /(анти\s*афк|anti\s*afk|обход афк|обошел афк|обошёл афк|макрос на афк)/.test(t),
      nums: ['6.11'],
      why: 'Обход системы Anti-AFK запрещён.',
    },
    {
      id: 'discrim',
      match: (t) => /(дискриминац|разжиган|унижал по|оскорблял по)/.test(t)
        && /(наци|рас|религи|пол|вероисповед|национальн)/.test(t),
      nums: ['6.12', '6.14'],
      why: 'Дискриминация и разжигание вражды запрещены правилами проекта.',
    },
    {
      id: 'hack',
      match: (t) => /(взлом|взломал|взломали)/.test(t) && /(аккаунт|имуществ|игрок|страниц)/.test(t),
      nums: ['6.35'],
      why: 'Взлом игровых аккаунтов и имущества запрещён.',
    },
    {
      id: 'nick',
      match: (t) => /(ник|имя|фамили)/.test(t) && /(nonrp|нонрп|англ|смешн|не русск|из фильма|политик)/.test(t),
      nums: ['2.9'],
      why: 'NonRP-имя или фамилия — demorgan до смены никнейма.',
    },
    {
      id: 'provoke',
      match: (t) => /(спровоцировал|подстрекал|доводил|специально вывел)/.test(t),
      nums: ['5.12'],
      why: 'Провоцировать игроков на нарушение правил запрещено.',
    },
    {
      id: 'weapon',
      match: (t) => /(убрал оружие|спрятал оружие|сменил оружие|выкинул оружие)/.test(t) && /(смерт|умер|перестрелк|погиб)/.test(t),
      nums: ['5.11'],
      why: 'Убирать или менять оружие, чтобы сохранить его после смерти, запрещено.',
    },
    {
      id: 'fired',
      match: (t) => /(уволил|снял с должности|выговор|понизил)/.test(t) && /(без причин|незаконно|просто так|без основан)/.test(t),
      nums: ['5.14'],
      why: 'Увольнения, выговоры и снятия без корректной причины запрещены.',
    },
    {
      id: 'admin',
      match: (t) => /(админ|администрац)/.test(t) && /(оскорб|обманул|выдал себя|помешал|угрожал)/.test(t),
      nums: ['6.4', '6.5', '6.1'],
      why: 'Оскорбления администрации, выдача себя за неё и помеха работе — нарушения.',
    },
    {
      id: 'stream',
      match: (t) => /(стрим|твич|twitch|ютуб|youtube)/.test(t) && /(снайп|помешал|подарил|передал деньги|помог)/.test(t),
      nums: ['3.7', '3.8'],
      why: 'Помеха стримерам (стрим-снайп) и помощь им без просьбы запрещены.',
    },
    {
      id: 'rob1',
      match: (t) => /(ограб|грабил|ограбил)/.test(t) && /(один|сам|в одиночку|без напарник)/.test(t),
      rules: [['2.3', 'r5']],
      docHints: ['r5'],
      why: 'Минимальное количество грабителей при ограблении — 2 человека.',
    },
    {
      id: 'kidnap',
      match: (t) => /(похит|похищ|взял в заложник)/.test(t),
      rules: [['3.1', 'r5']],
      docHints: ['r5'],
      why: 'Похищения регулируются отдельными правилами: минимум 4 похитителя и только через функционал.',
    },
    {
      id: 'bank',
      match: (t) => /(банк)/.test(t) && /(ограб|напал|штурм|грабил)/.test(t),
      docHints: ['r4'],
      why: 'Ограбление банка проводится по отдельным правилам: время, оружие, роли сторон.',
    },
    {
      id: 'biz',
      match: (t) => /(бизнес|магазин|завод|цех)/.test(t) && /(ограб|напал|грабил)/.test(t),
      docHints: ['r6', 'r1047'],
      why: 'Ограбления бизнесов и захват цехов регулируются отдельными правилами.',
    },
    {
      id: 'supply',
      match: (t) => /(поставк|фура|перехват|груз)/.test(t),
      docHints: ['r3', 'r5353'],
      why: 'Перехват поставок и нападение на них регулируются отдельными правилами.',
    },
    {
      id: 'war',
      match: (t) => /(война за территори|захват территор|стрела|делегаци)/.test(t),
      docHints: ['r12', 'r20184'],
      why: 'Войны за территорию и RP-стрелы ведутся по правилам криминальных организаций.',
    },
    {
      id: 'gov',
      match: (t) => /(гибдд|полиц|мвд|фсб|прокурор|судья|госник|сотрудник|гос структур)/.test(t)
        && /(нарушил|превысил|незаконн|без причин|без основан|избил|обыск|взятк|оскорб|уволил|выписал|задержал|арестовал|применил силу)/.test(t),
      docHints: [],
      why: 'Действия государственных структур регулируются отдельными правилами и уставами.',
    },
    {
      id: 'gibdd_stop',
      match: (t) => /(гибдд|инспектор|дпс|гаишник)/.test(t) && /(остановил|остановили|тормознул)/.test(t)
        && /(без причин|незаконн|просто так|не нарушал|без основан)/.test(t),
      rules: [['10.4', 'r11'], ['10.3', 'r11']],
      why: 'Инспектор вправе остановить транспорт только при наличии оснований и обязан действовать в рамках закона.',
    },
    {
      id: 'police_search',
      match: (t) => /(обыск|досмотр|изъял|изъяли|задержал без|арестовал без)/.test(t)
        && /(без причин|без основан|незаконн|без ордера|без протокол|без объяснен)/.test(t),
      rules: [['14.1', 'r11'], ['1.21.1', 'r11']],
      why: 'Обыск, изъятие и задержание требуют оснований, ордера и соблюдения процедуры.',
    },
    {
      id: 'leader',
      match: (t) => /(лидер|зам лидера|заместитель лидера)/.test(t)
        && /(нарушил|без причин|незаконн|снял|выговор|уволил|понизил|подставил)/.test(t),
      docHints: ['r2'],
      why: 'Для лидеров фракций действуют отдельные правила.',
    },
    {
      id: 'election',
      match: (t) => /(выбор|предвыборн|агитац|кандидат)/.test(t),
      docHints: ['r32940'],
      why: 'Предвыборная гонка на New York регулируется отдельными правилами.',
    },
    {
      id: 'army',
      match: (t) => /(военн|арми|база|аэродром|air drop|аирдроп)/.test(t) && /(напал|атаковал|штурм|оборон)/.test(t),
      docHints: ['r15', 'r14'],
      why: 'Нападение на военные объекты регулируется правилами армии и военного положения.',
    },
    {
      id: 'acc_sale',
      match: (t) => /(продал|продаю|продает|продаёт|обменял|обменяю|передал)/.test(t)
        && /(аккаунт|аккаунта|акк)/.test(t),
      nums: ['2.4'],
      why: 'Продажа и обмен игровых аккаунтов запрещены.',
    },
    {
      id: 'biz_many',
      match: (t) => /(два|две|2|несколько|три|3|больше одного)/.test(t)
        && /бизнес/.test(t)
        && /(у меня|имею|владею|есть|купил|открыл)/.test(t),
      nums: ['2.7'],
      why: 'На аккаунте разрешено иметь только один бизнес.',
    },
    {
      id: 'ooc_ic',
      match: (t) => /(перенес|перенос|перевел|перевёл|перетащил)/.test(t)
        && /конфликт/.test(t)
        && /(ooc|оос|ic|ис)/.test(t),
      nums: ['6.9'],
      why: 'Переносить конфликты из OOC в IC и наоборот запрещено.',
    },
    {
      id: 'econ',
      match: (t) => /(навредил|нанес вред|разрушил|обрушил|уронил|сломал|убил)/.test(t)
        && /экономик/.test(t),
      nums: ['6.7'],
      why: 'Нанесение вреда экономике сервера запрещено.',
    },
    {
      id: 'auction',
      match: (t) => /(сговор|сговорил|договорил|договоренност|договорённост)/.test(t)
        && /(аукцион|торг|имуществ|занижен)/.test(t),
      nums: ['6.6'],
      why: 'Сговор и договорённости на аукционных торгах запрещены.',
    },
    {
      id: 'admin_lie',
      match: (t) => /(обманул|солгал|ввел в заблуждение|ввёл в заблуждение|дезинформ)/.test(t)
        && /(админ|администрац|следствен|жалоб)/.test(t),
      nums: ['6.26'],
      why: 'Обман администрации проекта запрещён.',
    },
    {
      id: 'hide_offender',
      match: (t) => /(скрыл|скрывал|скрываю|укрывал|укрыл)/.test(t)
        && /(нарушител|преступник|злоумышленник|друг|нарушивш)/.test(t),
      nums: ['6.3'],
      why: 'Скрывать нарушителей от администрации запрещено.',
    },
    {
      id: 'rp_hinder',
      match: (t) => /(помешал|мешал|сорвал|прервал)/.test(t)
        && /(рп|ролев|отыгров|rp|процесс)/.test(t),
      nums: ['6.29'],
      why: 'Помеха RP-процессу запрещена.',
    },
    {
      id: 'demorgan_hinder',
      match: (t) => /(помешал|мешал|сорвал)/.test(t) && /деморган/.test(t),
      nums: ['6.31'],
      why: 'Мешать игрокам в деморгане выполнять задания запрещено.',
    },
    {
      id: 'func_abuse',
      match: (t) => /(злоупотребил|абузил|использую|использовал)/.test(t)
        && /(функционал|функци[ия] сервера)/.test(t)
        && !/баг/.test(t),
      nums: ['6.27'],
      why: 'Злоупотребление функционалом сервера запрещено.',
    },
    {
      id: 'func_bypass',
      match: (t) => /(обошел|обошёл|обход|обойти)/.test(t)
        && /(функционал|систем|ограничен|привязк)/.test(t)
        && !/бан|мут/.test(t),
      nums: ['6.28'],
      why: 'Обход функционала сервера запрещён.',
    },
    {
      id: 'donate_trade',
      match: (t) => /(донат|донат-услуг|донат услуг)/.test(t)
        && /(обменял|обмен|передал|продал|купил)/.test(t),
      nums: ['6.34'],
      why: 'Внутриигровые обмены донат-услуг на имущество запрещены.',
    },
    {
      id: 'spec_keep',
      match: (t) => /(спец|вооруж|спецтранспорт)/.test(t)
        && /(сохранить|получить|выбить|выбил|реализовал)/.test(t)
        && /(наруш|правил|убил|забрал)/.test(t),
      nums: ['6.32'],
      why: 'Нарушение правил ради получения или сохранения спецсредств запрещено.',
    },
    {
      id: 'leader_setup',
      match: (t) => /подставил/.test(t) && /лидер/.test(t),
      nums: ['6.30'],
      why: 'Намеренно подставлять лидера для выговора или снятия запрещено.',
    },
    {
      id: 'many_viol',
      match: (t) => /(многочислен|много нарушен|куча нарушен|повторно наруш|неоднократн)/.test(t)
        && /наруш/.test(t),
      nums: ['6.15'],
      why: 'Многочисленные нарушения правил — отдельное нарушение.',
    },
    {
      id: 'vuln_rules',
      match: (t) => /(уязвимост[а-я]* (правил|сервера)|пользуюсь уязвимост|пользовался уязвимост|абуз правил)/.test(t),
      nums: ['6.20'],
      why: 'Пользоваться уязвимостью правил сервера запрещено.',
    },
    {
      id: 'complaint_deadline',
      match: (t) => /жалоб/.test(t) && /(через|спустя).*(час|дн|сут|недел)/.test(t),
      nums: ['7.8'],
      why: 'Жалоба-обращение подаётся не позднее 120 минут с момента происшествия.',
    },
    {
      id: 'fly',
      match: (t) => /(вертолет|вертолёт|самолет|самолёт|летал|летаю|летел)/.test(t)
        && /(невозможн|высоко|сквозь|в воздухе|в небе|на крыш)/.test(t),
      nums: ['5.3'],
      why: 'Управление воздушным транспортом в невозможных условиях (Fly) — NonRP.',
    },
    {
      id: 'void_chat',
      match: (t) => /(не несущ|не несет|не несёт|бессмыслен|без смысл)/.test(t)
        && /(сообщ|диалог|отыгров)/.test(t),
      nums: ['4.10'],
      why: 'Сообщения и диалоги без смысловой нагрузки запрещены.',
    },
    {
      id: 'server_transfer',
      match: (t) => /(трансфер|перекинул|перевез|перенес|перенёс)/.test(t)
        && /(между сервер|на другой сервер|с сервера на сервер)/.test(t),
      nums: ['6.22'],
      why: 'Трансфер имущества между серверами запрещён.',
    },
  ];

  const findRule = (num, docId) => {
    const docs = docId ? RULES.filter((d) => d.id === docId) : [RULES.find((d) => d.id === 'r1'), ...RULES];
    for (const d of docs) {
      if (!d) continue;
      const item = d.items.find((i) => i.num === num);
      if (item) return { item, doc: d };
    }
    return null;
  };

  function docItems(docId, query, limit = 2) {
    const doc = RULES.find((d) => d.id === docId);
    if (!doc) return [];
    const toks = tokens(query).filter((t) => t.length > 3);
    const scored = doc.items.map((it) => {
      const hay = norm(it.name + ' ' + it.text + ' ' + it.section);
      let s = 0;
      for (const t of toks) if (hay.includes(t)) s++;
      return { it, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    return scored.slice(0, limit).map((x) => x.it);
  }

  function makeItemSource(item, doc) {
    return {
      kind: 'rule',
      docId: doc.id,
      docTitle: doc.title,
      num: item.num,
      name: item.name,
      text: item.text,
      penalty: item.penalty,
      section: item.section,
      url: doc.url,
      anchor: item.anchor || 'p' + String(item.num).replace(/\./g, '-'),
      notes: item.notes || [],
    };
  }

  function analyze(raw, semHits = []) {
    const fixedRaw = normalizeSpokenNumbers(raw);
    const t = norm(fixedRaw);
    const strongHits = new Map();
    const weakHits = new Map();
    const addHit = (entry, why, strong = true) => {
      const key = entry.docId + ':' + entry.num;
      const map = strong ? strongHits : weakHits;
      if (!map.has(key)) map.set(key, { ...entry, why, strong });
    };

    for (const tr of TRIGGERS) {
      try {
        if (!tr.match(t)) continue;
      } catch { continue; }
      for (const spec of tr.rules || (tr.nums || []).map((n) => [n, null])) {
        const num = Array.isArray(spec) ? spec[0] : spec;
        const docId = Array.isArray(spec) ? spec[1] : null;
        const found = findRule(num, docId);
        if (found) addHit(makeItemSource(found.item, found.doc), tr.why, true);
      }
      for (const docId of tr.docHints || []) {
        for (const item of docItems(docId, fixedRaw, 2)) {
          const doc = RULES.find((d) => d.id === docId);
          if (doc) addHit(makeItemSource(item, doc), tr.why, false);
        }
      }
    }

    const matched = [...strongHits.values()];
    const weak = [...weakHits.values()].filter((w) => !matched.some((m) => m.docId === w.docId && m.num === w.num));
    const related = search(fixedRaw, { limit: 8, ignoreFilter: true })
      .map(({ e }) => e)
      .filter((e) => !matched.some((m) => m.docId === e.docId && m.num === e.num))
      .filter((e) => !weak.some((m) => m.docId === e.docId && m.num === e.num))
      .slice(0, 4);

    // Смысловые кандидаты из локальной модели: только верхняя полоса сходства, чтобы не засыпать шумом.
    const semTopScore = semHits.length ? semHits[0].score : 0;
    const semBand = (h) => h && typeof h.score === 'number' && h.score >= 0.76 && h.score >= semTopScore - 0.03;
    const semRules = semHits
      .filter(semBand)
      .map((h) => ({ hit: h, mk: semEntryFor(h) }))
      .filter((x) => x.mk && x.mk.kind === 'rule')
      .filter((x) => !matched.some((m) => m.docId === x.mk.docId && m.num === x.mk.num))
      .filter((x) => !weak.some((m) => m.docId === x.mk.docId && m.num === x.mk.num))
      .filter((x) => !related.some((e) => e.docId === x.mk.docId && e.num === x.mk.num))
      .slice(0, 3)
      .map((x) => ({ ...x.mk, why: 'Похоже по смыслу на описанную вами ситуацию — проверьте, подходит ли этот пункт.' }));
    weak.push(...semRules);

    const lawHints = search(fixedRaw, { limit: 6, ignoreFilter: true }).filter(({ e }) => e.kind === 'law').map(({ e }) => e).slice(0, 2);
    const lawHitsSet = new Set(lawHints.map((e) => e.docId + ':' + e.num));
    const semLaws = semHits
      .filter(semBand)
      .map((h) => semEntryFor(h))
      .filter((mk) => mk && mk.kind === 'law')
      .filter((mk) => !lawHitsSet.has(mk.docId + ':' + mk.num))
      .slice(0, 2);
    lawHints.push(...semLaws);
    const cases = findCases(fixedRaw, 3);

    let verdict;
    if (matched.length) {
      verdict = {
        tone: 'bad',
        iconName: 'alert',
        title: 'Похоже, есть признаки нарушения',
        text: `Совпало ${matched.length} ${plural(matched.length, 'норма', 'нормы', 'норм')}. Ниже — что именно могло быть нарушено и какое наказание предусмотрено. Проверьте исключения: они могут снять нарушение.`,
      };
    } else if (weak.length) {
      verdict = {
        tone: 'warn',
        iconName: 'info',
        title: 'Явных нарушений не видно',
        text: 'Ситуация касается отдельных правил — смежные пункты ниже. Проверьте их, если в деталях было что-то ещё: основание, зона, отыгровка.',
      };
    } else if (related.length) {
      verdict = {
        tone: 'warn',
        iconName: 'help',
        title: 'Прямого запрета не видно',
        text: 'Похожие пункты — ниже. Возможно, ситуация регулируется ими или требует уточнения деталей.',
      };
    } else {
      verdict = {
        tone: 'ok',
        iconName: 'checkCircle',
        title: 'Признаков нарушения не найдено',
        text: 'По описанию не удалось сопоставить ситуацию с конкретным пунктом. Опишите подробнее: кто что сделал, где, была ли IC-причина и отыгровка.',
      };
    }

    if (cases.length >= 2) {
      const punished = cases.filter((x) => x.c.outcome === 'punished').length;
      const rejected = cases.filter((x) => x.c.outcome === 'rejected').length;
      if (rejected > punished) {
        verdict.text += ' Похожие жалобы на форуме чаще отклоняли — возможно, не хватает доказательств (видео, скриншотов).';
      } else if (punished > rejected) {
        verdict.text += ' Похожие жалобы администрация обычно удовлетворяла — практика на стороне пострадавшего.';
      }
    }

    const questions = [];
    if (!/(причин|отыгров|диалог|ic|рп)/.test(t)) {
      questions.push({
        id: 'ic', text: 'Была ли IC-причина и отыгровка действия?',
        options: [
          ['Да, была причина и отыгровка', 'Была IC-причина, действие было отыграно.'],
          ['Нет, без всякой причины', 'IC-причины и отыгровки не было, действие совершено без причины.'],
          ['Не знаю', 'Не могу сказать, была ли IC-причина.'],
        ],
      });
    }
    if (!/(зелен|безопасн|спавн|больниц|территор)/.test(t)) {
      questions.push({
        id: 'place', text: 'Где это происходило?',
        options: [
          ['Безопасная зона', 'Это было в безопасной зоне (например, больница или спавн).'],
          ['Спавн города', 'Это было на спавне города.'],
          ['Обычное место', 'Это было в обычном месте, не в безопасной зоне.'],
        ],
      });
    }
    if (!/(до|после|смерт|умер|убили)/.test(t)) {
      questions.push({
        id: 'death', text: 'Была ли смерть персонажа или критический урон?',
        options: [
          ['Да, была смерть', 'Была смерть персонажа или критический урон.'],
          ['Нет, без смерти', 'Персонаж не умирал, критического урона не было.'],
        ],
      });
    }
    if (!/(один|двое|два|трое|четверо|сколько)/.test(t)) {
      questions.push({
        id: 'count', text: 'Сколько человек участвовало с каждой стороны?',
        options: [
          ['Один на один', 'Участников было один на один.'],
          ['Несколько на несколько', 'С каждой стороны было по несколько человек.'],
          ['Я один против многих', 'Меня было несколько/один против нескольких человек.'],
        ],
      });
    }
    if (!/(фракц|организац|гос|криминал|лидер)/.test(t)) {
      questions.push({
        id: 'role', text: 'Кем были участники?',
        options: [
          ['Госструктура', 'Участники — сотрудники государственной структуры.'],
          ['Криминальная организация', 'Участники — из криминальной организации.'],
          ['Гражданские', 'Участники — гражданские игроки, без фракции.'],
        ],
      });
    }

    return { matched, weak, related, lawHints, cases, verdict, questions: questions.slice(0, 4) };
  }

  function aiItemHtml(e) {
    const showName = e.name && e.name.length <= 60 && plain(e.name) !== plain(e.text);
    return `<article class="result" data-doc="${e.docId}" data-num="${escapeHtml(e.num)}" data-anchor="${escapeHtml(e.anchor || '')}">
      <div class="result-top">
        <span class="kind ${e.kind}">${e.kind === 'rule' ? 'Правило' : 'Закон'}</span>
        <span class="result-num">${escapeHtml(e.num)}</span>
        ${showName ? `<span class="result-name">${escapeHtml(e.name)}</span>` : ''}
      </div>
      <div class="result-source ${e.kind}">
        <span class="src-label">Источник</span>
        <span class="result-doc">${escapeHtml(e.docTitle)}${e.server ? ' · ' + escapeHtml(e.server) : ''}</span>
      </div>
      <div class="result-text">${escapeHtml(snippet(e.text, tokens(e.name || ''), 320))}</div>
      ${e.why ? `<div class="why">${escapeHtml(e.why)}</div>` : ''}
      <div class="result-foot">
        ${e.penalty ? `<span class="pen"><b>Наказание</b> ${escapeHtml(e.penalty)}</span>` : ''}
        <span class="result-actions">
          <button class="res-act" data-result-action="share">Поделиться</button>
          <button class="res-act" data-result-action="md">Markdown</button>
        </span>
      </div>
    </article>`;
  }

  function readiness(raw, res) {
    const checks = [
      { ok: raw.length >= 180, label: 'Описание подробное — не меньше 2–3 предложений' },
      { ok: /(https?:\/\/|youtu\.?be|youtube|discord\.gg|\.mp4|видео|скриншот|скрин)/i.test(raw), label: 'Есть ссылка на видео или скриншот' },
      { ok: /(#\d{2,}|\bid\s*[:№]?\s*\d+|@[a-z0-9_]{3,})/i.test(raw), label: 'Указан ник или ID нарушителя' },
      { ok: res.matched.length > 0, label: 'Определён конкретный пункт правил' },
      { ok: /(\d{1,2}[:.]\d{2}|\d{1,2}\.\d{1,2}\.\d{2,4}|вчера|сегодня|позавчера)/.test(raw), label: 'Указаны дата или время' },
      { ok: /(доказательств|запис|скрин|видео|таймкод|момент)/i.test(raw), label: 'Описаны доказательства' },
    ];
    const passed = checks.filter((c) => c.ok).length;
    const percent = Math.round((passed / checks.length) * 100);
    let title = 'Жалобу лучше дополнить';
    let tone = 'warn';
    if (percent >= 80) { title = 'Жалоба выглядит готовой'; tone = 'ok'; }
    else if (percent <= 34) { title = 'Данных для жалобы мало'; tone = 'bad'; }
    return { checks, passed, percent, title, tone };
  }

  function readinessHtml(r) {
    return `<div class="block readiness">
      <h3>Проверка жалобы</h3>
      <div class="ready-top"><span class="ready-score ${r.tone}">${r.percent}%</span>
        <div><b>${escapeHtml(r.title)}</b><div class="hint" style="margin-top:2px">${r.passed} из ${r.checks.length} пунктов закрыто</div></div>
      </div>
      <ul class="ready-list">${r.checks.map((c) => `<li class="${c.ok ? 'ok' : 'no'}"><span>${svgIcon(c.ok ? 'check' : 'x')}</span>${escapeHtml(c.label)}</li>`).join('')}</ul>
      <button class="btn ghost small" id="aiTemplate">Собрать жалобу по шаблону →</button>
    </div>`;
  }

  async function runAI() {
    const raw = $('#aiInput').value.trim();
    const host = $('#aiResult');
    if (raw.length < 8) {
      host.innerHTML = `<div class="block"><p class="note-line">Опишите ситуацию подробнее — хотя бы одно-два предложения.</p></div>`;
      return;
    }
    // Локальная семантика: ищем похожие нормы, если модели нет — просто ключевой разбор.
    let semHits = [];
    try {
      const s = await api.semanticSearch(raw, { limit: 16, minScore: 0.45, kinds: ['rule', 'law'] });
      if (s && s.ok && Array.isArray(s.results)) semHits = s.results;
    } catch { semHits = []; }
    const res = analyze(raw, semHits);

    // Мини-режим: короткий вердикт, 2–3 пункта и кнопка «Подробнее».
    if (state.compact) {
      setCapsuleText(res.verdict.title);
      const top = res.matched.slice(0, 3);
      const extra = !top.length && res.weak.length ? res.weak.slice(0, 2) : [];
      const topList = top.length ? top : extra;
      host.innerHTML = `<div class="ai-compact">
        <div class="verdict ${res.verdict.tone} ac-verdict">
          <div class="vi">${svgIcon(res.verdict.iconName || 'info')}</div>
          <div><h3>${escapeHtml(res.verdict.title)}</h3><p>${escapeHtml(res.verdict.text)}</p></div>
        </div>
        ${topList.length ? `<div class="ac-block"><div class="ac-title">${top.length ? 'Что усматривается' : 'Смежные правила'}</div><div class="crow-list">${topList.map((e) => compactResultCard(e, [])).join('')}</div></div>` : ''}
        <button class="btn primary ac-more" id="aiMore">Подробнее в полном окне →</button>
        <p class="hint ac-hint">Короткий разбор в мини-режиме. Полная версия — с исключениями, практикой, шаблоном жалобы и уточнениями.</p>
      </div>`;
      const more = $('#aiMore');
      if (more) more.addEventListener('click', openFullFromMini);
      return;
    }

    let html = `<div class="verdict ${res.verdict.tone}">
      <div class="vi">${svgIcon(res.verdict.iconName || 'info')}</div>
      <div><h3>${escapeHtml(res.verdict.title)}</h3><p>${escapeHtml(res.verdict.text)}</p></div>
    </div>`;

    if (res.matched.length) {
      html += `<div class="block"><h3>Что усматривается</h3><div class="results">${res.matched.map(aiItemHtml).join('')}</div></div>`;
      const exceptions = res.matched
        .flatMap((m) => (m.notes || []).filter((n) => /исключ|примечан|пояснен/i.test(n.type)).map((n) => ({ num: m.num, n })))
        .slice(0, 5);
      if (exceptions.length) {
        html += `<div class="block"><h3>Исключения — проверьте</h3><ul>${exceptions
          .map((x) => `<li><b>п. ${escapeHtml(x.num)}</b> — ${escapeHtml(x.n.type)}: ${escapeHtml(x.n.text)}</li>`)
          .join('')}</ul></div>`;
      }
    }

    if (res.weak && res.weak.length) {
      html += `<div class="block"><h3>Смежные правила по теме</h3><div class="results">${res.weak.map(aiItemHtml).join('')}</div></div>`;
    }

    if (res.related.length) {
      html += `<div class="block"><h3>Похожие пункты правил</h3><div class="results">${res.related.map(aiItemHtml).join('')}</div></div>`;
    }
    if (res.lawHints.length) {
      html += `<div class="block"><h3>Возможные статьи законов</h3><div class="results">${res.lawHints.map(aiItemHtml).join('')}</div></div>`;
    }

    if (res.cases && res.cases.length) {
      const punished = res.cases.filter((x) => x.c.outcome === 'punished').length;
      const rejected = res.cases.filter((x) => x.c.outcome === 'rejected').length;
      html += `<div class="block"><h3>Похожие разборы администрации</h3>
        <p class="note-line">Из ${res.cases.length} похожих жалоб: ${punished} с наказанием, ${rejected} с отказом. Это реальная практика форума — полезно, чтобы понять, чего ждёт администрация.</p>
        <div class="cases">${res.cases.map(caseHtml).join('')}</div>
        <p class="hint">Клик по карточке открывает тему на форуме. Разборы приведены как примеры, а не как гарантия решения.</p>
      </div>`;
    }

    html += readinessHtml(readiness(raw, res));

    // Интерактивные уточнения: клик по варианту дописывает ответ и пересобирает разбор.
    if (res.questions && res.questions.length) {
      html += `<div class="block"><h3>Что уточнить</h3><div class="clarify-list">${res.questions.map((q) => `
        <div class="clarify-q"><span class="cq-text">${escapeHtml(q.text)}</span>
          <div class="cq-opts">${q.options.map(([label, add], i) =>
            `<button class="cq-btn" data-add="${escapeHtml(add)}">${escapeHtml(label)}</button>`).join('')}</div>
        </div>`).join('')}</div>
        <p class="hint">Разбор — предварительный и не заменяет решение администрации. Правила меняются: сверяйтесь с первоисточником.</p></div>`;
    } else {
      html += `<p class="hint" style="margin-top:8px">Разбор — предварительный и не заменяет решение администрации. Правила меняются: сверяйтесь с первоисточником.</p>`;
    }

    // Обратная связь по точности разбора.
    const fbItems = [
      { v: 'yes', label: 'Всё точно', icon: 'check' },
      { v: 'partial', label: 'Верно, но неполно', icon: 'info' },
      { v: 'no', label: 'Разбор неверный', icon: 'x' },
    ];
    html += `<div class="block ai-feedback">
      <div class="fb-q">Помог ли разбор? <span class="fb-saved" hidden>Спасибо, учтём!</span></div>
      <div class="fb-btns">${fbItems.map((b) => `<button class="fb-btn" data-fb="${b.v}"><span>${svgIcon(b.icon)}</span>${b.label}</button>`).join('')}</div>
      <div class="fb-extra" hidden>
        <input id="fbNote" type="text" placeholder="Что уточнить или какой пункт правильный (например, 5.4)?" />
        <button class="btn primary small" id="fbSave">Сохранить</button>
      </div>
    </div>`;

    host.innerHTML = html;
    const aiTpl = $('#aiTemplate');
    if (aiTpl) aiTpl.addEventListener('click', () => openTemplate($('#aiInput').value));
  }

  // Переход из мини-разбора в полное окно с тем же текстом.
  async function openFullFromMini() {
    const raw = $('#aiInput').value;
    if (state.capsule) await setCapsule(false);
    await setCompact(false);
    // Открываем полноценное окно (не в трей) и показываем раздел ИИ.
    api.showWindow();
    setView('ai');
    if ($('#aiResult')) $('#aiResult').innerHTML = '';
    runAI();
  }

  function appendAiAnswer(text) {
    const input = $('#aiInput');
    const cur = input.value.trim();
    input.value = (cur ? cur + ' ' : '') + text;
    runAI();
  }

  // Уточнения и обратная связь делегируются на конкретные контейнеры.
  const aiResultHost = $('#aiResult');
  if (aiResultHost) {
    aiResultHost.addEventListener('click', (e) => {
      const btn = e.target.closest('.cq-btn');
      if (btn) { appendAiAnswer(btn.dataset.add); return; }
      const fb = e.target.closest('.fb-btn');
      if (fb) {
        const hostBlock = fb.closest('.ai-feedback');
        if (hostBlock) {
          hostBlock.querySelectorAll('.fb-btn').forEach((b) => b.classList.remove('active'));
          fb.classList.add('active');
          const saved = hostBlock.querySelector('.fb-saved');
          if (saved) saved.hidden = false;
          const extra = hostBlock.querySelector('.fb-extra');
          if (fb.dataset.fb === 'no' && extra) extra.hidden = false;
          else if (extra) extra.hidden = true;
          saveFeedback({ verdict: (hostBlock.closest('#aiResult')?.querySelector('.verdict h3') || {}).textContent || '', value: fb.dataset.fb, at: Date.now() });
        }
        return;
      }
      const save = e.target.closest('#fbSave');
      if (save) {
        const noteInput = $('#fbNote');
        const note = noteInput ? noteInput.value.trim() : '';
        if (note) {
          saveFeedbackNote(note);
          const block = save.closest('.ai-feedback');
          if (block) {
            const saved = block.querySelector('.fb-saved');
            if (saved) saved.textContent = 'Спасибо, учтём!' + (note ? ' Отметка сохранена.' : '');
            saved.hidden = false;
          }
          setTimeout(runAI, 600);
        } else {
          toast('Напишите пару слов для уточнения.');
        }
        return;
      }
    });
  }

  // Локальное хранение обратной связи (никогда не уходит в сеть).
  function readFeedbackAll() {
    const v = store.get('majestic_ai_feedback', []);
    return Array.isArray(v) ? v : [];
  }
  function writeFeedbackAll(list) {
    store.set('majestic_ai_feedback', list.slice(0, 500));
  }
  function saveFeedback(rec) {
    const list = readFeedbackAll();
    list.push({ ...rec, text: ($('#aiInput').value || '').slice(0, 600) });
    writeFeedbackAll(list);
  }
  function saveFeedbackNote(note) {
    saveFeedback({ note, at: Date.now() });
  }
  window.__aiFeedbackCount = () => readFeedbackAll().length;

  $('#aiRun').addEventListener('click', runAI);
  $('#aiInput').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runAI();
  });

  /* ---------- голос ---------- */
  let recorder = null;
  let voiceBusy = false;
  let voiceSession = 0;

  async function startVoice(target) {
    if (voiceBusy) return;
    voiceBusy = true;
    const session = ++voiceSession;
    state.voiceTarget = target || (state.view === 'ai' ? 'ai' : 'search');
    let status;
    try { status = await api.voiceStatus(); }
    catch (err) { if (session === voiceSession) { voiceBusy = false; toast('Не удалось проверить голосовой модуль: ' + (err.message || err)); } return; }
    if (session !== voiceSession) return;
    state.voiceState = status;
    if (!status.ready) {
      voiceBusy = false;
      openSettings('voice');
      toast('Сначала скачайте голосовой модуль — это один раз.');
      return;
    }
    if (!status.models.some((m) => m.key === 'base')) {
      voiceBusy = false;
      openSettings('voice');
      toast('Голосовой модуль установлен не полностью — скачайте его один раз.');
      return;
    }
    const voiceModel = 'base';
    const modal = $('#voiceModal');
    modal.hidden = false;
    document.body.classList.add('voice-open');
    $('#voiceOrb').classList.add('listening');
    $('#voiceTitle').textContent = 'Подключаю микрофон…';
    $('#voiceHint').textContent = 'Голосовой помощник запускается поверх игры.';
    $('#voiceStop').disabled = true;
    $('#voiceStop').textContent = 'Остановить и распознать';
    let cleanupEarly = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      if (session !== voiceSession) {
        try { stream.getTracks().forEach((tr) => tr.stop()); } catch {}
        return;
      }
      const ctx = new AudioContext();
      // Глобальная кнопка мыши/хоткей не считается жестом пользователя для Chromium:
      // без resume() AudioContext остаётся suspended, и в Whisper уходит тишина.
      try { if (ctx.state !== 'running') await ctx.resume(); } catch {}
      if (ctx.state !== 'running') {
        await new Promise((r) => setTimeout(r, 220));
        try { if (ctx.state !== 'running') await ctx.resume(); } catch {}
      }
      if (ctx.state !== 'running') {
        try { stream.getTracks().forEach((tr) => tr.stop()); } catch {}
        closeVoice();
        toast('Не удалось запустить микрофон. Нажмите кнопку голоса ещё раз.');
        return;
      }
      const srcRate = ctx.sampleRate;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const mute = ctx.createGain();
      mute.gain.value = 0;
      const chunks = [];
      proc.onaudioprocess = (ev) => chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
      source.connect(proc);
      proc.connect(mute);
      mute.connect(ctx.destination);
      cleanupEarly = () => {
        proc.onaudioprocess = null;
        try { proc.disconnect(); } catch {}
        try { source.disconnect(); } catch {}
        try { mute.disconnect(); } catch {}
        try { stream.getTracks().forEach((tr) => tr.stop()); } catch {}
        ctx.close().catch(() => {});
      };

      $('#voiceOrb').classList.add('listening');
      $('#voiceTitle').textContent = 'Говорите…';
      $('#voiceHint').textContent = 'Назовите пункт или опишите ситуацию. Запись остановится сама, когда вы замолчите.';
      $('#voiceStop').disabled = false;

      let stopped = false;
      let phase = 'listening';
      let vad = null;
      const auto = setTimeout(() => stop(), 15000);
      const listenStarted = Date.now();

      const vadBuf = new Float32Array(analyser.fftSize);
      let speech = false;
      let silentSince = 0;
      vad = setInterval(() => {
        if (stopped) return;
        analyser.getFloatTimeDomainData(vadBuf);
        let sum = 0;
        for (let i = 0; i < vadBuf.length; i++) sum += vadBuf[i] * vadBuf[i];
        const rms = Math.sqrt(sum / vadBuf.length);
        if (rms > 0.018) {
          speech = true;
          silentSince = 0;
        } else if (speech) {
          if (!silentSince) silentSince = Date.now();
          else if (Date.now() - silentSince > 1300) stop();
        } else if (Date.now() - listenStarted > 6500) {
          cancel('Речь не слышна — запись отменена.');
        }
      }, 90);

      const cleanup = () => {
        if (vad) clearInterval(vad);
        if (cleanupEarly) cleanupEarly();
      };

      async function stop() {
        if (stopped) return;
        stopped = true;
        phase = 'recognizing';
        clearTimeout(auto);
        $('#voiceOrb').classList.remove('listening');
        $('#voiceTitle').textContent = 'Распознаю…';
        $('#voiceHint').textContent = 'Это займёт пару секунд.';
        $('#voiceStop').textContent = 'Отменить распознавание';
        $('#voiceStop').disabled = false;
        $('#voiceStop').onclick = cancel;
        cleanup();

        const total = chunks.reduce((n, c) => n + c.length, 0);
        const merged = new Float32Array(total);
        let off = 0;
        for (const c of chunks) { merged.set(c, off); off += c.length; }

        if (total < 1600) {
          closeVoice();
          toast('Слишком коротко — попробуйте ещё раз.');
          return;
        }
        // Проверяем, что в записи реально есть голос, и только потом усиливаем тихий звук.
        let peak = 0;
        for (let i = 0; i < merged.length; i++) {
          const a = Math.abs(merged[i]);
          if (a > peak) peak = a;
        }
        if (peak < 0.012) {
          closeVoice();
          toast('Речь не слышна — проверьте микрофон и попробуйте ещё раз.');
          return;
        }
        if (peak < 0.55) {
          const gain = Math.min(5, 0.7 / peak);
          for (let i = 0; i < merged.length; i++) merged[i] = Math.max(-1, Math.min(1, merged[i] * gain));
        }
        const pcm = srcRate === 16000 ? merged : downsample(merged, srcRate, 16000);
        const wav = encodeWav(pcm, 16000);
        let res;
        try { res = await api.transcribe({ wav, model: voiceModel }); }
        catch (err) {
          if (session !== voiceSession) return;
          closeVoice();
          toast('Не удалось распознать: ' + (err.message || err));
          return;
        }
        if (session !== voiceSession) return;
        if (res && res.cancelled) { closeVoice(); toast('Распознавание отменено.'); return; }
        closeVoice();
        if (!res || !res.ok) { toast('Не удалось распознать: ' + ((res && res.error) || 'ошибка')); return; }
        const text = (res.text || '').replace(/\s+/g, ' ').trim();
        if (!text) { toast('Речь не распознана — попробуйте громче.'); return; }
        if (/^(?:[а-яёa-z]{1,5}[-–—]\s*){2,}[а-яёa-z]{1,5}[.!?]*$/i.test(text) || /^(?:[а-яёa-z]{1,3}\s+){5,}[а-яёa-z]{1,3}[.!?]*$/i.test(text)) {
          toast('Речь не распознана — попробуйте ещё раз.');
          return;
        }
        applyVoiceText(text);
      }

      function cancel(message) {
        const wasRecognizing = phase === 'recognizing';
        if (!stopped) {
          stopped = true;
          clearTimeout(auto);
          cleanup();
        } else if (wasRecognizing) {
          try { api.cancelTranscribe(); } catch {}
        }
        closeVoice();
        const fallback = wasRecognizing ? 'Распознавание отменено.' : 'Запись отменена.';
        toast(typeof message === 'string' ? message : fallback);
      }

      recorder = { stop, cancel, get phase() { return phase; } };
      $('#voiceStop').onclick = stop;
      $('#voiceCancel').onclick = cancel;
    } catch (err) {
      try { if (cleanupEarly) cleanupEarly(); } catch {}
      if (session !== voiceSession) return;
      closeVoice();
      toast('Нет доступа к микрофону: ' + (err.message || err));
    }
  }

  function closeVoice() {
    voiceSession++;
    $('#voiceModal').hidden = true;
    document.body.classList.remove('voice-open');
    $('#voiceOrb').classList.remove('listening');
    $('#voiceStop').textContent = 'Остановить и распознать';
    recorder = null;
    voiceBusy = false;
  }

  async function toggleVoice(target) {
    if (recorder) {
      if (recorder.phase === 'listening') recorder.stop();
      else if (recorder.phase === 'recognizing') recorder.cancel('Распознавание отменено.');
      return;
    }
    if (voiceBusy) {
      closeVoice();
      toast('Запись отменена.');
      return;
    }
    if (!state.compact) await setCompact(true, true);
    await startVoice(target || (state.view === 'ai' ? 'ai' : 'search'));
  }

  function downsample(samples, fromRate, toRate) {
    if (toRate >= fromRate) return samples;
    const ratio = fromRate / toRate;
    const length = Math.floor(samples.length / ratio);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const start = Math.floor(i * ratio);
      const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
      let sum = 0;
      for (let j = start; j < end; j++) sum += samples[j];
      out[i] = end > start ? sum / (end - start) : samples[start] || 0;
    }
    return out;
  }

  function encodeWav(samples, sampleRate) {
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, samples.length * 2, true);
    let off = 44;
    for (let i = 0; i < samples.length; i++, off += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return buffer;
  }

  function applyVoiceText(text) {
    let clean = normalizeSpokenNumbers(String(text || '')).replace(/\s+/g, ' ').trim();
    if (!clean) { toast('Речь не распознана — попробуйте ещё раз.'); return; }
    const aiCmd = clean.match(/^(разбери|разобрать|проанализируй|проанализировать|анализ|объясни|объяснить|что нарушил|кто нарушил)\s+(.+)$/i);
    const searchCmd = clean.match(/^(открой|открыть|найди|найти|покажи|показать|поиск|поищи|ищи)\s+(.+)$/i);
    if (aiCmd) {
      clean = aiCmd[2].replace(/^(ситуацию|ситуация)\s+/i, '');
    } else if (searchCmd) {
      clean = searchCmd[2].replace(/^(пункт[а-я]*|правил[а-я]*|стать[яиюей]*|закон[а-я]*|номер)\s+/i, '');
    }
    const toAI = Boolean(aiCmd) || state.voiceTarget === 'ai';
    if (toAI) {
      const area = $('#aiInput');
      area.value = clean;
      setView('ai');
      runAI();
      ensureOverlay();
    } else {
      $('#q').value = clean;
      setView('search');
      runSearch();
      ensureOverlay();
      toast('Распознано: ' + clean);
    }
  }

  $('#micBtn').addEventListener('click', () => {
    toggleVoice('search');
  });

  /* ---------- что нового ---------- */
  let whatsNewShownVersion = '';

  function renderWhatsNew(version) {
    const data = window.MH_WHATS_NEW;
    if (!data || !Array.isArray(data.items) || !data.items.length) return false;
    const v = version || data.version || '';
    whatsNewShownVersion = v;
    const list = $('#whatsNewList');
    if (list) list.innerHTML = data.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
    if ($('#whatsNewTitle')) $('#whatsNewTitle').textContent = data.title || 'Что нового';
    if ($('#whatsNewVersion')) $('#whatsNewVersion').textContent = v ? 'Версия ' + shortVersion(v) : '';
    return true;
  }

  async function openWhatsNew() {
    let version = whatsNewShownVersion;
    if (!version) {
      try { const info = await api.appInfo(); version = info.version; } catch {}
    }
    if (!renderWhatsNew(version)) { toast('Список изменений не найден.'); return; }
    $('#whatsNewModal').hidden = false;
  }

  function closeWhatsNew() {
    if (whatsNewShownVersion) store.set('helper_seen_version', whatsNewShownVersion);
    $('#whatsNewModal').hidden = true;
  }

  async function maybeShowWhatsNew() {
    const data = window.MH_WHATS_NEW;
    if (!data || !Array.isArray(data.items) || !data.items.length) return;
    let version = data.version || '';
    try { const info = await api.appInfo(); if (info.version) version = info.version; } catch {}
    if (!version) return;
    whatsNewShownVersion = version;
    const seen = store.get('helper_seen_version', null);
    if (!seen) { store.set('helper_seen_version', version); return; }
    if (seen === version) return;
    renderWhatsNew(version);
    $('#whatsNewModal').hidden = false;
  }

  $('#whatsNewBtn').addEventListener('click', openWhatsNew);
  $('#whatsNewOk').addEventListener('click', closeWhatsNew);
  $('#whatsNewClose').addEventListener('click', closeWhatsNew);
  $('#privacyBtn')?.addEventListener('click', () => { $('#privacyModal').hidden = false; });
  $('#privacyOk')?.addEventListener('click', () => { $('#privacyModal').hidden = true; });
  $('#privacyClose')?.addEventListener('click', () => { $('#privacyModal').hidden = true; });
  const openFeedback = () => { $('#feedbackModal').hidden = false; setTimeout(() => $('#fbText')?.focus(), 40); };
  $('#feedbackBtn')?.addEventListener('click', openFeedback);
  $('#feedbackBtn2')?.addEventListener('click', openFeedback);
  $('#feedbackClose')?.addEventListener('click', () => { $('#feedbackModal').hidden = true; });
  $('#fbSend')?.addEventListener('click', async () => {
    const text = String($('#fbText')?.value || '').trim();
    if (text.length < 3) { toast('Напишите сообщение подробнее.'); return; }
    $('#fbSend').disabled = true;
    const r = await tgReq({ method: 'POST', path: '/api/feedback', body: { text, contact: String($('#fbContact')?.value || '').trim() } });
    $('#fbSend').disabled = false;
    if (r && r.ok) {
      toast('Сообщение отправлено разработчику.');
      $('#feedbackModal').hidden = true;
      if ($('#fbText')) $('#fbText').value = '';
      if ($('#fbContact')) $('#fbContact').value = '';
    } else {
      toast('Не удалось отправить: ' + ((r && r.error) || 'бот недоступен'));
    }
  });

  /* ---------- что изменилось в правилах ---------- */
  function openRulesDiff(diff) {
    const modal = $('#rulesDiffModal');
    if (!modal) return;
    if (!diff || !diff.total) { toast('Изменений в базе пока нет.'); return; }
    const label = { added: 'Добавлено', removed: 'Удалено', changed: 'Изменено' };
    const sum = $('#rulesDiffSummary');
    if (sum) sum.innerHTML = `База от <b>${new Date(diff.at || Date.now()).toLocaleDateString('ru-RU')}</b>: добавлено <b>${diff.added}</b>, изменено <b>${diff.changed}</b>, удалено <b>${diff.removed}</b>.`;
    const host = $('#rulesDiffList');
    if (host) {
      host.innerHTML = (diff.changes || []).map((c) => {
        const title = `${c.kind === 'law' ? 'Ст.' : 'П.'} ${escapeHtml(c.num)}${c.name ? ' — ' + escapeHtml(c.name) : ''}`;
        const body = c.type === 'changed'
          ? `<p><span class="diff-before">Было:</span> ${escapeHtml(c.before || '')}<br><span class="diff-after">Стало:</span> ${escapeHtml(c.after || '')}</p>`
          : `<p>${escapeHtml(c.text || '')}</p>`;
        return `<div class="diff-item ${c.type}"><span class="diff-badge">${label[c.type] || c.type}</span><b>${title}</b><p>${escapeHtml(c.docTitle || '')}</p>${body}</div>`;
      }).join('');
    }
    modal.hidden = false;
  }

  function closeRulesDiff() {
    const diff = DATA_SNAPSHOT && DATA_SNAPSHOT.diff;
    if (diff && diff.version) store.set('helper_diff_seen', diff.version);
    $('#rulesDiffModal').hidden = true;
  }

  function maybeShowRulesDiff() {
    const diff = DATA_SNAPSHOT && DATA_SNAPSHOT.diff;
    if (!diff || !diff.total) return;
    const seen = Number(store.get('helper_diff_seen', 0)) || 0;
    if (seen >= Number(diff.version || 0)) return;
    setTimeout(() => openRulesDiff(diff), 1400);
  }

  $('#rulesDiffClose')?.addEventListener('click', closeRulesDiff);
  $('#rulesDiffOk')?.addEventListener('click', closeRulesDiff);
  $('#rulesDiffBtn')?.addEventListener('click', () => openRulesDiff(DATA_SNAPSHOT && DATA_SNAPSHOT.diff));

  /* ---------- настройки ---------- */
  let updateData = null;
  let updateSilent = false;

  function shortVersion(value) {
    return String(value || '').replace(/^v/i, '').trim();
  }

  function shortError(value) {
    const text = String(value || 'нет связи').split('\n')[0].trim();
    return text.slice(0, 160) || 'нет связи';
  }

  let updateDismissed = '';
  const MANUAL_UPDATE_PAGE = 'https://github.com/Teikereu/majestic-helper/releases/latest';
  const MANUAL_UPDATE_DOWNLOAD = 'https://github.com/Teikereu/majestic-helper/releases/download';
  const BROKEN_AUTO_UPDATE_VERSIONS = ['2.3.10', '2.3.11'];
  let manualUpdateDismissed = '';
  let manualUpdateLastKey = '';

  function manualUpdateUrl(version) {
    const v = shortVersion(version);
    if (/^\d+\.\d+\.\d+$/.test(v)) return `${MANUAL_UPDATE_DOWNLOAD}/v${v}/Majestic-Helper-Setup-${v}.exe`;
    return MANUAL_UPDATE_PAGE;
  }

  function isSignatureUpdateError(error) {
    return /not signed by the application owner|ERR_UPDATER_INVALID_SIGNATURE|is not signed/i.test(String(error || ''));
  }

  function isBrokenUpdaterVersion(version) {
    return BROKEN_AUTO_UPDATE_VERSIONS.includes(shortVersion(version));
  }

  function manualUpdateRequired(data) {
    if (!data) return false;
    if (isSignatureUpdateError(data.error)) return true;
    return isBrokenUpdaterVersion(data.current) && Boolean(data.available || data.latest);
  }

  function manualUpdateKey(data) {
    return shortVersion((data && (data.latest || data.current)) || '') || 'manual';
  }

  function showManualUpdateNews(force = false, data = updateData) {
    const modal = $('#manualUpdateModal');
    if (!modal) return;
    const info = data || {};
    const key = manualUpdateKey(info);
    if (!force && manualUpdateDismissed === key) return;
    if (force) manualUpdateDismissed = '';
    manualUpdateLastKey = key;
    const current = shortVersion(info.current || '') || shortVersion($('#appVersionText')?.textContent || '') || '—';
    const latest = shortVersion(info.latest || '');
    const url = manualUpdateUrl(latest);
    if ($('#manualUpdateCurrent')) $('#manualUpdateCurrent').textContent = current;
    if ($('#manualUpdateLatest')) $('#manualUpdateLatest').textContent = latest || 'свежая версия';
    const lead = $('#manualUpdateLead');
    if (lead) {
      const verText = current && current !== '—' ? `В установленной версии ${current}` : 'В установленной версии';
      lead.textContent = `${verText} не работает автоматическая проверка подписи: приложение не сможет само скачать новое обновление.`;
    }
    if ($('#manualUpdateLink')) $('#manualUpdateLink').textContent = url;
    modal.dataset.updateUrl = url;
    modal.hidden = false;
  }

  function closeManualUpdateNews(dismiss = true) {
    const modal = $('#manualUpdateModal');
    if (!modal || modal.hidden) return;
    if (dismiss) manualUpdateDismissed = manualUpdateLastKey || 'manual';
    modal.hidden = true;
  }

  function maybePromptManualUpdate(data, force = false) {
    if (!manualUpdateRequired(data)) return;
    showManualUpdateNews(force, data);
  }

  function setUpdateProgress(el, data) {
    if (!el) return;
    const percent = data.downloaded ? 100 : Math.max(0, Math.min(100, Number(data.percent) || 0));
    el.hidden = data.status !== 'downloading';
    const bar = el.querySelector('.bar');
    const label = el.querySelector('span');
    if (bar) bar.style.width = Math.max(2, percent) + '%';
    if (label) {
      if (data.downloaded) {
        label.textContent = 'Загружено';
      } else if (data.status === 'downloading' && Number(data.total) > 0) {
        const mb = (bytes) => (Number(bytes) / 1048576).toFixed(1) + ' МБ';
        label.textContent = 'Скачивание… ' + percent + '% · ' + mb(data.transferred) + ' из ' + mb(data.total);
      } else {
        label.textContent = 'Скачивание… ' + percent + '%';
      }
    }
  }

  function renderUpdate(data) {
    if (!data) return;
    const updateDot = $('#setUpdateDot');
    if (updateDot) updateDot.hidden = !data.available;
    const status = $('#appUpdateStatus');
    const box = $('#appUpdateBox');
    const progress = $('#appUpdateProgress');
    const dl = $('#appUpdateDownload');
    const page = $('#appUpdatePage');
    const banner = $('#updateBanner');
    const bannerTitle = $('#updateBannerTitle');
    const bannerVersion = $('#updateBannerVersion');
    const bannerText = $('#updateBannerText');
    const bannerBtn = $('#updateBannerBtn');
    const bannerProgress = $('#updateBannerProgress');
    const bannerNotes = $('#updateBannerNotes');
    const bannerNotesText = $('#updateBannerNotesText');
    const bannerNotesBtn = $('#updateBannerNotesBtn');
    const manualBtn = $('#appUpdateManual');
    const manual = manualUpdateRequired(data);
    if (page) page.onclick = () => api.openReleases();
    if (manualBtn) manualBtn.hidden = !manual;
    if (data.available) {
      if (box) box.hidden = false;
      if ($('#appUpdateTitle')) $('#appUpdateTitle').textContent = 'Доступна версия ' + shortVersion(data.latest || '—');
      if ($('#appUpdateNotes')) $('#appUpdateNotes').textContent = data.notes || 'Новая версия приложения.';
      if (dl) {
        dl.textContent = manual ? 'Скачать вручную' : (data.downloaded ? 'Перезапустить и установить' : 'Скачать и установить');
        dl.disabled = data.status === 'downloading';
      }
      setUpdateProgress(progress, data);
      if (status) status.textContent = manual ? 'Нужно обновить вручную' : (data.downloaded ? 'Готово к установке' : '');

      if (banner) {
        const version = data.latest || '';
        const visible = updateDismissed !== version;
        banner.hidden = !visible;
        if (visible) {
          if (bannerTitle) {
            bannerTitle.textContent = manual ? 'Важно: обновитесь вручную' : (data.downloaded ? 'Обновление готово' : 'Доступно обновление');
          }
          if (bannerVersion) {
            bannerVersion.hidden = !version;
            bannerVersion.textContent = version ? 'v' + shortVersion(version) : '';
          }
          if (bannerText) {
            bannerText.textContent = manual
              ? 'Эта версия не может обновляться автоматически — скачайте новую версию вручную с GitHub.'
              : data.downloaded
                ? 'Перезапустите приложение, чтобы установить обновление.'
                : data.status === 'downloading'
                  ? 'Скачиваю обновление…'
                  : 'Вышла новая версия — обновитесь, чтобы получить изменения.';
          }
          if (bannerNotesText) {
            bannerNotesText.textContent = data.notes || 'Описание изменений появится после загрузки релиза.';
          }
          if (bannerBtn) {
            bannerBtn.textContent = manual ? 'Скачать вручную' : (data.downloaded ? 'Перезапустить' : data.status === 'downloading' ? 'Скачиваю…' : 'Обновить');
            bannerBtn.disabled = !manual && data.status === 'downloading';
          }
          setUpdateProgress(bannerProgress, data);
        }
      }
    } else {
      if (box) box.hidden = !manual;
      if (progress) progress.hidden = true;
      if (banner) banner.hidden = !manual;
      if (bannerNotes) bannerNotes.hidden = true;
      if (status) {
        if (manual) status.textContent = 'Нужно обновить вручную с GitHub';
        else if (data.status === 'checking') status.textContent = 'Проверяю…';
        else if (data.status === 'error') status.textContent = 'Не удалось: ' + shortError(data.error);
        else if (data.status === 'idle') status.textContent = '';
        else status.textContent = 'У вас последняя версия (' + shortVersion(data.current || '—') + ')';
      }
    }
  }

  async function checkAppUpdate(silent) {
    updateSilent = Boolean(silent);
    const status = $('#appUpdateStatus');
    if (!silent && status) status.textContent = 'Проверяю…';
    try {
      const res = await api.checkUpdate();
      updateData = res;
      if (res) renderUpdate(res);
      maybePromptManualUpdate(res);
      if (res && !res.ok && !res.configured && !silent && status) status.textContent = 'Обновления не настроены в этой сборке';
    } catch (err) {
      if (status && !silent) status.textContent = 'Не удалось: ' + shortError(err);
    }
  }

  let lastAutoCheck = 0;
  async function autoCheckUpdate() {
    if (Date.now() - lastAutoCheck < 10 * 60 * 1000) return;
    lastAutoCheck = Date.now();
    await checkAppUpdate(true);
  }

  async function downloadAppUpdate() {
    const dl = $('#appUpdateDownload');
    const bb = $('#updateBannerBtn');
    if (dl) { dl.disabled = true; dl.textContent = 'Скачиваю…'; }
    if (bb) { bb.disabled = true; bb.textContent = 'Скачиваю…'; }
    try {
      const res = await api.downloadUpdate();
      if (!res || !res.ok) {
        const errText = String((res && res.error) || '');
        if (updateData) renderUpdate({ ...updateData, status: 'available', error: errText });
        if (isSignatureUpdateError(errText)) showManualUpdateNews(true, { ...(updateData || {}), error: errText });
        else toast('Не удалось скачать обновление: ' + shortError(errText));
      }
    } catch (err) {
      const errText = String((err && err.message) || err || '');
      if (updateData) renderUpdate({ ...updateData, status: 'available', error: errText });
      if (isSignatureUpdateError(errText)) showManualUpdateNews(true, { ...(updateData || {}), error: errText });
      else toast('Не удалось скачать обновление: ' + shortError(errText));
    }
  }

  async function installAppUpdate() {
    const dl = $('#appUpdateDownload');
    const bb = $('#updateBannerBtn');
    if (dl) { dl.disabled = true; dl.textContent = 'Перезапускаю…'; }
    if (bb) { bb.disabled = true; bb.textContent = 'Перезапускаю…'; }
    const res = await api.installUpdate();
    if (!res || !res.ok) {
      if (dl) { dl.disabled = false; dl.textContent = 'Перезапустить и установить'; }
      if (bb) { bb.disabled = false; bb.textContent = 'Перезапустить'; }
      toast('Не удалось запустить установку: ' + shortError(res && res.error));
      return;
    }
    toast('Перезапускаю приложение для установки обновления. Подтвердите запрос администратора.');
  }

  api.onUpdate((data) => {
    if (!data) return;
    if (data.status === 'error' && isSignatureUpdateError(data.error)) {
      updateData = { ...(updateData || {}), ...data, status: 'available', available: true };
      renderUpdate(updateData);
      showManualUpdateNews(true, updateData);
      return;
    }
    if (data.status === 'error' && updateSilent && $('#settingsModal').hidden) return;
    if (data.status === 'error' && updateData && updateData.latest && updateData.latest !== data.current) {
      updateData = { ...updateData, status: 'available', error: data.error };
      renderUpdate(updateData);
      if (!updateSilent) toast('Ошибка загрузки: ' + shortError(data.error));
      return;
    }
    updateData = { ...(updateData || {}), ...data, available: ['available', 'downloading', 'downloaded'].includes(data.status) };
    renderUpdate(updateData);
    maybePromptManualUpdate(updateData);
    if (data.status === 'downloaded') toast('Обновление скачано — можно перезапускать.');
  });

  function initSnow() {
    const canvas = $('#snowCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stored = store.get('majestic_snow', null);
    let enabled = typeof stored === 'boolean' ? stored : !reduced;
    let flakes = [];
    let raf = 0;
    let last = 0;
    let lastPaint = 0;
    const FRAME_MS = 33;
    const SPRITE = 64;
    const ROT_STEPS = 8;
    const sprites = { dark: [], light: [] };

    function buildSprites() {
      for (const theme of ['dark', 'light']) {
        const color = theme === 'light' ? 'rgba(91, 72, 140, 1)' : 'rgba(255, 255, 255, 1)';
        const list = [];
        for (let step = 0; step < ROT_STEPS; step += 1) {
          const c = document.createElement('canvas');
          c.width = SPRITE;
          c.height = SPRITE;
          const g = c.getContext('2d');
          if (!g) continue;
          const R = 14;
          g.translate(SPRITE / 2, SPRITE / 2);
          g.rotate((step / ROT_STEPS) * (Math.PI / 3));
          g.strokeStyle = color;
          g.fillStyle = color;
          g.lineWidth = 2.3;
          g.lineCap = 'round';
          g.shadowColor = theme === 'light' ? 'rgba(91, 72, 140, 0.55)' : 'rgba(255, 255, 255, 0.7)';
          g.shadowBlur = 5;
          g.beginPath();
          for (let i = 0; i < 6; i += 1) {
            const angle = (i * Math.PI) / 3;
            g.moveTo(0, 0);
            g.lineTo(Math.cos(angle) * R, Math.sin(angle) * R);
            const bx = Math.cos(angle) * R * 0.62;
            const by = Math.sin(angle) * R * 0.62;
            for (const spread of [-0.55, 0.55]) {
              g.moveTo(bx, by);
              g.lineTo(bx + Math.cos(angle + spread) * R * 0.32, by + Math.sin(angle + spread) * R * 0.32);
            }
          }
          g.stroke();
          g.beginPath();
          g.arc(0, 0, R * 0.16, 0, Math.PI * 2);
          g.fill();
          list.push(c);
        }
        sprites[theme] = list;
      }
    }

    function resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const count = Math.min(72, Math.max(28, Math.round(w / 32)));
      flakes = Array.from({ length: count }, () => {
        const size = 2.2 + Math.random() * 2.8;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          r: Math.random() < 0.18 ? size * 1.35 : size,
          vy: 10 + Math.random() * 16,
          drift: 6 + Math.random() * 10,
          phase: Math.random() * Math.PI * 2,
          spin: Math.random() * Math.PI * 2,
          vspin: (Math.random() - 0.5) * 0.5,
          alpha: 0.55 + Math.random() * 0.4,
        };
      });
    }

    function paint(advance, dt, ts) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      const theme = document.body.classList.contains('light') ? 'light' : 'dark';
      const list = sprites[theme];
      if (!list.length) return;
      const sector = Math.PI / 3;
      const stepAngle = sector / ROT_STEPS;
      for (const f of flakes) {
        if (advance) {
          f.y += f.vy * dt;
          f.x += Math.sin(f.phase + ts / 2400) * f.drift * dt;
          f.spin += f.vspin * dt;
          if (f.y > h + 8) {
            f.y = -8;
            f.x = Math.random() * w;
          }
          if (f.x < -8) f.x = w + 8;
          if (f.x > w + 8) f.x = -8;
        }
        const step = Math.floor((((f.spin % sector) + sector) % sector) / stepAngle) % ROT_STEPS;
        const sprite = list[step];
        if (!sprite) continue;
        const size = (f.r / 14) * SPRITE;
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(sprite, f.x - size / 2, f.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function frame(ts) {
      if (!enabled) return;
      if (lastPaint && ts - lastPaint < FRAME_MS - 2) {
        raf = requestAnimationFrame(frame);
        return;
      }
      const dt = Math.min(0.08, last ? (ts - last) / 1000 : 0.033);
      last = ts;
      lastPaint = ts;
      paint(true, dt, ts);
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (!enabled) return;
      cancelAnimationFrame(raf);
      last = 0;
      lastPaint = 0;
      raf = requestAnimationFrame(frame);
    }

    function pause() {
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function stop() {
      pause();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    function apply() {
      canvas.style.display = enabled ? 'block' : 'none';
      const toggle = $('#snowToggle');
      if (toggle) toggle.setAttribute('aria-checked', enabled ? 'true' : 'false');
      if (enabled) { paint(false, 0, 0); start(); }
      else stop();
    }

    $('#snowToggle')?.addEventListener('click', () => {
      enabled = !enabled;
      store.set('majestic_snow', enabled);
      apply();
      toast(enabled ? 'Снег включён.' : 'Снег выключен.');
    });
    window.addEventListener('resize', () => {
      resize();
      if (enabled) { paint(false, 0, 0); start(); }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pause();
      else if (enabled) start();
    });
    buildSprites();
    resize();
    apply();
  }

  async function initAppInfo() {
    try {
      const info = await api.appInfo();
      const el = $('#appVersionText');
      if (el) el.textContent = 'Версия ' + shortVersion(info.version);
      const fv = $('#setFootVersion');
      if (fv) fv.textContent = 'v' + shortVersion(info.version);
      const st = await api.updateState();
      if (st) { updateData = st; renderUpdate(st); }
      if (info.packaged) {
        setTimeout(autoCheckUpdate, 1200);
        setInterval(autoCheckUpdate, 30 * 60 * 1000);
        window.addEventListener('focus', autoCheckUpdate);
      }
    } catch {}
  }

  $('#appUpdateCheck').addEventListener('click', () => checkAppUpdate(false));
  $('#appUpdateDownload').addEventListener('click', () => {
    if (manualUpdateRequired(updateData)) { showManualUpdateNews(true, updateData); return; }
    if (updateData && updateData.downloaded) installAppUpdate();
    else downloadAppUpdate();
  });
  $('#appUpdateManual')?.addEventListener('click', () => showManualUpdateNews(true, updateData));
  const bannerBtn = $('#updateBannerBtn');
  if (bannerBtn) {
    bannerBtn.addEventListener('click', () => {
      if (manualUpdateRequired(updateData)) { showManualUpdateNews(true, updateData); return; }
      if (updateData && updateData.downloaded) installAppUpdate();
      else downloadAppUpdate();
    });
  }
  $('#manualUpdateClose')?.addEventListener('click', () => closeManualUpdateNews());
  $('#manualUpdateLater')?.addEventListener('click', () => closeManualUpdateNews());
  $('#manualUpdateModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeManualUpdateNews();
  });
  $('#manualUpdateDownload')?.addEventListener('click', () => {
    const modal = $('#manualUpdateModal');
    const url = (modal && modal.dataset.updateUrl) || MANUAL_UPDATE_PAGE;
    api.openUpdate(url);
  });
  $('#manualUpdateCopy')?.addEventListener('click', async () => {
    const modal = $('#manualUpdateModal');
    const url = (modal && modal.dataset.updateUrl) || MANUAL_UPDATE_PAGE;
    const ok = await api.copyText(url);
    toast(ok ? 'Ссылка на новую версию скопирована.' : 'Не удалось скопировать ссылку.');
  });
  const bannerNotesBtn = $('#updateBannerNotesBtn');
  if (bannerNotesBtn) {
    bannerNotesBtn.addEventListener('click', () => {
      const notes = $('#updateBannerNotes');
      if (!notes) return;
      notes.hidden = !notes.hidden;
      bannerNotesBtn.textContent = notes.hidden ? 'Что изменилось' : 'Скрыть';
    });
  }

  const bannerClose = $('#updateBannerClose');
  if (bannerClose) {
    bannerClose.addEventListener('click', () => {
      updateDismissed = (updateData && updateData.latest) || '1';
      $('#updateBanner').hidden = true;
      const notes = $('#updateBannerNotes');
      if (notes) notes.hidden = true;
      const notesBtn = $('#updateBannerNotesBtn');
      if (notesBtn) notesBtn.textContent = 'Что изменилось';
    });
  }

  function showSettingsTab(name) {
    document.querySelectorAll('.set-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.setTab === name);
    });
    document.querySelectorAll('.set-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.dataset.setPane === name);
    });
    if (name === 'updates') refreshUpdateCacheInfo();
  }

  function formatSize(bytes) {
    const n = Number(bytes) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' МБ';
    if (n >= 1024) return Math.round(n / 1024) + ' КБ';
    return n + ' Б';
  }

  async function refreshUpdateCacheInfo() {
    const label = $('#updateCacheSize');
    const btn = $('#clearUpdateCache');
    try {
      const info = await api.updateCacheInfo();
      if (label) label.textContent = info && info.ok ? (info.size ? 'Занято ' + formatSize(info.size) : 'Кэш пуст') : 'Не удалось проверить';
      if (btn) btn.disabled = !info || !info.ok || !info.size;
    } catch {
      if (label) label.textContent = 'Не удалось проверить';
      if (btn) btn.disabled = true;
    }
  }

  $('#clearUpdateCache')?.addEventListener('click', async () => {
    const btn = $('#clearUpdateCache');
    if (btn) btn.disabled = true;
    try {
      const res = await api.clearUpdateCache();
      if (res && res.ok) {
        toast(res.freed > 0 ? 'Кэш обновлений очищен — освобождено ' + formatSize(res.freed) + '.' : 'Кэш обновлений уже пуст.');
      } else {
        toast('Не удалось очистить: ' + shortError(res && res.error));
      }
    } catch (err) {
      toast('Не удалось очистить: ' + shortError(err));
    }
    refreshUpdateCacheInfo();
  });

  function openSettings(tab) {
    $('#settingsModal').hidden = false;
    showSettingsTab(tab || 'general');
    refreshVoiceStatus();
  }
  function closeSettings() { $('#settingsModal').hidden = true; }

  document.querySelectorAll('.set-tab').forEach((tab) => {
    tab.addEventListener('click', () => showSettingsTab(tab.dataset.setTab));
  });

  async function refreshVoiceStatus() {
    const st = await api.voiceStatus();
    state.voiceState = st;
    const modelSel = $('#modelSelect');
    if (modelSel) modelSel.value = 'base';
    const el = $('#voiceStatusText');
    if (st.ready) {
      el.innerHTML = '<span style="color:var(--green)">Голосовой модуль готов.</span> Скачивать больше ничего не нужно.';
      $('#voiceInstall').textContent = 'Переустановить голосовой модуль';
    } else {
      el.textContent = 'Голосовой модуль не установлен — нажмите кнопку ниже. Скачается один раз, после этого голосовой поиск заработает.';
      $('#voiceInstall').textContent = 'Скачать голосовой модуль (~148 МБ)';
    }
    $('#dbInfo').textContent = `${RULES.length} документов · ${INDEX.length} норм · ${LAWS.length} законов · ${CASES.length} разборов.`;
    const updated = store.get('majestic_data_updated', 'при сборке');
    const dv = $('#dataVersion');
    if (dv) dv.textContent = `База: ${RULES.length} док. · ${LAWS.length} законов · ${CASES.length} разборов`;
    const ds = $('#dataStatus');
    if (ds) {
      const stamp = DATA_SNAPSHOT && DATA_SNAPSHOT.updatedAt
        ? new Date(DATA_SNAPSHOT.updatedAt).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
        : updated;
      ds.textContent = dataUpdateReady
        ? 'Обновление базы готово — перезапустите приложение'
        : (DATA_SNAPSHOT ? `Обновлено ${stamp}` : `Встроенная база · ${stamp}`);
    }
  }

  $('#settingsBtn').addEventListener('click', () => openSettings());
  $('#settingsClose').addEventListener('click', closeSettings);
  $('#settingsDone')?.addEventListener('click', closeSettings);

  $('#voiceInstall').addEventListener('click', async () => {
    const btn = $('#voiceInstall');
    btn.disabled = true;
    const bar = $('#voiceProgress');
    bar.hidden = false;
    bar.querySelector('.bar').style.width = '2%';
    bar.querySelector('span').textContent = 'Загрузка…';
    const off = api.onVoiceProgress((p) => {
      const pct = p.total ? Math.round((p.done / p.total) * 100) : 0;
      bar.querySelector('.bar').style.width = Math.max(2, pct) + '%';
      bar.querySelector('span').textContent = `${p.stage}: ${pct}%`;
    });
    const res = await api.voiceSetup({ model: 'base' });
    btn.disabled = false;
    bar.hidden = true;
    if (!res.ok) {
      toast('Не удалось установить модуль: ' + (res.error || 'ошибка сети'));
      return;
    }
    toast('Голосовой модуль готов.');
    refreshVoiceStatus();
  });

  /* ---------- окно ---------- */
  $('#minBtn').addEventListener('click', () => api.minimize());
  $('#maxBtn').addEventListener('click', () => api.maximize());
  $('#closeBtn').addEventListener('click', () => api.close());
  $('#pinBtn').addEventListener('click', async () => {
    const pinned = await api.pin();
    $('#pinBtn').classList.toggle('active', pinned);
  });

  /* ---------- Discord Rich Presence ---------- */
  const legacyDiscord = store.get('majestic_discord', null);
  let discordSettings = { enabled: Boolean(store.get('majestic_discord_enabled', legacyDiscord && legacyDiscord.enabled)) };
  let discordConnecting = false;
  function discordStatusText(res) {
    if (!discordSettings.enabled) return 'Выключено';
    if (res && res.ok) return 'Статус показывается в Discord';
    if (res && res.error) return /IPC/i.test(res.error) ? 'Discord не запущен или перезапускается' : res.error;
    if (discordConnecting) return 'Подключение…';
    return 'Не подключено';
  }
  function applyDiscordUI(res) {
    const toggle = $('#discordToggle');
    if (toggle) toggle.setAttribute('aria-checked', discordSettings.enabled ? 'true' : 'false');
    const status = $('#discordStatus');
    if (status) status.textContent = discordStatusText(res);
  }
  function handleDiscordState(res) {
    discordConnecting = false;
    if (res && typeof res.enabled === 'boolean') discordSettings.enabled = res.enabled;
    applyDiscordUI(res);
  }
  api.onDiscordEvent?.(handleDiscordState);
  async function saveDiscordSettings(showToast = true) {
    discordSettings = { enabled: Boolean(discordSettings.enabled) };
    store.set('majestic_discord_enabled', discordSettings.enabled);
    discordConnecting = discordSettings.enabled;
    applyDiscordUI();
    const res = await api.discordSet(discordSettings);
    handleDiscordState(res);
    if (showToast) toast(res && res.ok ? 'Discord Rich Presence подключён.' : 'Discord: ' + ((res && res.error) || 'не удалось подключиться'));
  }
  $('#discordToggle')?.addEventListener('click', () => {
    discordSettings.enabled = !discordSettings.enabled;
    saveDiscordSettings(false);
  });
  $('#discordSave')?.addEventListener('click', () => saveDiscordSettings(true));
  api.discordState?.().then((res) => {
    if (res && res.enabled) {
      discordSettings.enabled = true;
      handleDiscordState(res);
    } else if (discordSettings.enabled) {
      saveDiscordSettings(false);
    } else {
      handleDiscordState(res);
    }
  }).catch(() => {});
  window.addEventListener('focus', () => {
    if (discordSettings && discordSettings.enabled) api.discordState?.().then(handleDiscordState).catch(() => {});
  });

  /* ---------- мини-режим ---------- */
  const MINI_DEFAULTS = { width: 520, height: 760, opacity: 0.96, position: 'top-right', font: 14 };
  let miniSettings = Object.assign({}, MINI_DEFAULTS, store.get('majestic_mini', {}) || {});

  function applyMiniFont() {
    document.body.style.setProperty('--mini-font', Number(miniSettings.font || 14) + 'px');
    const map = { miniWidth: miniSettings.width, miniHeight: miniSettings.height, miniOpacity: Math.round(Number(miniSettings.opacity || 0.96) * 100), miniFont: miniSettings.font };
    for (const [id, value] of Object.entries(map)) {
      const el = $('#' + id);
      if (el) el.value = value;
    }
    const pos = $('#miniPosition');
    if (pos) pos.value = miniSettings.position || 'top-right';
    if ($('#miniWidthVal')) $('#miniWidthVal').textContent = miniSettings.width + ' px';
    if ($('#miniHeightVal')) $('#miniHeightVal').textContent = miniSettings.height + ' px';
    if ($('#miniOpacityVal')) $('#miniOpacityVal').textContent = Math.round(Number(miniSettings.opacity || 0.96) * 100) + '%';
    if ($('#miniFontVal')) $('#miniFontVal').textContent = miniSettings.font + ' px';
  }

  function saveMiniSettings() {
    const width = Number($('#miniWidth')?.value) || MINI_DEFAULTS.width;
    const height = Number($('#miniHeight')?.value) || MINI_DEFAULTS.height;
    const opacity = (Number($('#miniOpacity')?.value) || 96) / 100;
    const font = Number($('#miniFont')?.value) || MINI_DEFAULTS.font;
    const position = $('#miniPosition')?.value || 'top-right';
    miniSettings = { width, height, opacity, font, position };
    store.set('majestic_mini', miniSettings);
    applyMiniFont();
    api.setMiniSettings(miniSettings);
  }

  for (const id of ['miniWidth', 'miniHeight', 'miniOpacity', 'miniFont']) {
    $('#' + id)?.addEventListener('input', saveMiniSettings);
  }
  $('#miniPosition')?.addEventListener('change', saveMiniSettings);
  $('#miniReset')?.addEventListener('click', () => {
    miniSettings = { ...MINI_DEFAULTS };
    store.set('majestic_mini', miniSettings);
    applyMiniFont();
    api.setMiniSettings(miniSettings);
    toast('Настройки мини-режима сброшены.');
  });
  applyMiniFont();
  api.setMiniSettings(miniSettings);

  function resetCapsuleUi() {
    state.capsule = false;
    document.body.classList.remove('capsule-mode', 'capsule');
    const cap = $('#miniCapsule');
    if (cap) cap.hidden = true;
  }

  async function setCompact(value, silent = false) {
    const next = typeof value === 'boolean' ? value : !state.compact;
    if (next === state.compact) return;
    state.compact = next;
    resetCapsuleUi();
    document.body.classList.toggle('compact', next);
    $('#compactBtn').classList.toggle('active', next);
    await api.compact(next, miniSettings);
    if (next) {
      if (state.view !== 'search' && state.view !== 'ai') setView('search');
      // Не крадём фокус у игры: фокусируем поле только если окно уже активно.
      if (state.view === 'search' && document.hasFocus()) setTimeout(() => $('#q').focus(), 60);
      if (!silent) toast('Мини-режим. Esc — выйти, ' + prettyAccel(hotkeys.voice) + ' — голос.');
      rerenderForMode();
    }
  }

  // ---------- Капсула мини-режима ----------
  function setCapsuleText(query, entry) {
    let text = '';
    if (entry) text = (entry.kind === 'law' ? 'Ст. ' : '') + entry.num + ' · ' + (entry.name || entry.docTitle || '');
    else if (query) text = query;
    else text = 'Спросить голосом';
    state.capsuleText = text;
    const el = $('#capsuleText');
    if (el) el.textContent = text.length > 26 ? text.slice(0, 25) + '…' : text;
  }

  function rerenderForMode() {
    if (state.view === 'search' && state.query) runSearch();
    if (state.view === 'ai' && $('#aiInput') && $('#aiInput').value.trim()) runAI();
  }

  async function setCapsule(value) {
    const next = typeof value === 'boolean' ? value : !state.capsule;
    if (next === state.capsule) return;
    if (next && !state.compact) await setCompact(true, true);
    state.capsule = next;
    document.body.classList.toggle('capsule-mode', next);
    const cap = $('#miniCapsule');
    if (cap) cap.hidden = !next;
    // В капсуле прячем всплывающие уведомления, она слишком маленькая для них.
    if (next) { const t = $('#toast'); if (t) t.hidden = true; }
    await api.capsule(next);
    if (!next) rerenderForMode();
  }

  $('#capsuleBtn')?.addEventListener('click', () => setCapsule(true));
  $('#capsuleExpand')?.addEventListener('click', () => setCapsule(false));
  $('#capsuleMic')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    await setCapsule(false);
    startVoice('search');
  });
  // двойной клик по тексту капсулы — тоже развернуть
  $('#miniCapsule')?.addEventListener('dblclick', () => setCapsule(false));

  async function ensureOverlay() {
    if (!state.compact) await setCompact(true, true);
    api.showWindow();
  }
  $('#compactBtn').addEventListener('click', () => setCompact());

  /* ---------- тема и масштаб ---------- */
  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }
  function mixHex(a, b, amount) {
    const ca = hexToRgb(a); const cb = hexToRgb(b);
    if (!ca || !cb) return a;
    return rgbToHex(ca[0] + (cb[0] - ca[0]) * amount, ca[1] + (cb[1] - ca[1]) * amount, ca[2] + (cb[2] - ca[2]) * amount);
  }
  function accentVars(hex, light) {
    const rgb = hexToRgb(hex);
    if (!rgb) return {};
    const [r, g, b] = rgb;
    const a2 = hexToRgb(mixHex(hex, '#000000', light ? 0.16 : 0.12)) || rgb;
    return {
      '--accent': hex,
      '--accent-2': mixHex(hex, '#000000', light ? 0.16 : 0.12),
      '--accent-rgb': `${r}, ${g}, ${b}`,
      '--accent-2-rgb': `${a2[0]}, ${a2[1]}, ${a2[2]}`,
      '--accent-soft': `rgba(${r}, ${g}, ${b}, ${light ? 0.10 : 0.14})`,
      '--accent-mid': mixHex(hex, '#ffffff', light ? 0.45 : 0.4),
      '--accent-light': mixHex(hex, '#ffffff', light ? 0.65 : 0.7),
      '--bg-glow': `${r}, ${g}, ${b}`
    };
  }
  function darkThemeVars(c) {
    const rgb = hexToRgb(c.accent) || [239, 68, 68];
    const rgb2 = hexToRgb(c.accent2) || rgb;
    return {
      '--bg': c.bg, '--surface': c.surface, '--surface-2': c.surface2, '--surface-3': c.surface3,
      '--line': c.line, '--line-strong': c.lineStrong, '--text': c.text, '--muted': c.muted, '--dim': c.dim,
      '--accent': c.accent, '--accent-2': c.accent2,
      '--accent-rgb': `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`,
      '--accent-2-rgb': `${rgb2[0]}, ${rgb2[1]}, ${rgb2[2]}`,
      '--accent-soft': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.14)`,
      '--accent-mid': mixHex(c.accent, '#ffffff', 0.42),
      '--accent-light': mixHex(c.accent, '#ffffff', 0.7),
      '--panel-from': c.panelFrom, '--panel-to': c.panelTo, '--panel-deep': c.panelDeep,
      '--panel-2-from': c.panel2From, '--panel-2-to': c.panel2To,
      '--shadow': '0 30px 80px rgba(0, 0, 0, 0.6)',
      '--bg-glow': `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`
    };
  }
  function lightThemeVars(accent) {
    const rgb = hexToRgb(accent) || [220, 38, 38];
    return {
      '--bg': '#f7f3fc', '--surface': '#ffffff', '--surface-2': '#f3ecfb', '--surface-3': '#eae0f6',
      '--line': 'rgba(88, 54, 140, 0.13)', '--line-strong': 'rgba(88, 54, 140, 0.24)',
      '--text': '#241a35', '--muted': '#5f5275', '--dim': '#8a7da1',
      '--accent': accent, '--accent-2': mixHex(accent, '#000000', 0.16),
      '--accent-rgb': `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`,
      '--accent-2-rgb': `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`,
      '--accent-soft': `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.10)`,
      '--accent-mid': mixHex(accent, '#ffffff', 0.42),
      '--accent-light': mixHex(accent, '#ffffff', 0.65),
      '--panel-from': '#ffffff', '--panel-to': '#f3ecfb', '--panel-deep': '#faf7fe',
      '--panel-2-from': '#ffffff', '--panel-2-to': '#f7f3fc',
      '--shadow': '0 24px 60px rgba(64, 36, 110, 0.18)',
      '--bg-glow': `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`
    };
  }
  const THEME_PRESETS = {
    crimson: {
      label: 'Красная', hint: 'тёмная · по умолчанию', light: false, accent: '#ef4444', accent2: '#dc2626',
      vars: darkThemeVars({ accent: '#ef4444', accent2: '#dc2626', bg: '#090506', surface: '#130a0c', surface2: '#1a0d10', surface3: '#261317',
        line: 'rgba(255, 150, 150, 0.11)', lineStrong: 'rgba(255, 160, 160, 0.23)', text: '#fbf0ef', muted: '#c7a5a5', dim: '#8c6d6d',
        panelFrom: '#170b0e', panelTo: '#110709', panelDeep: '#0d0506', panel2From: '#1d0e12', panel2To: '#12080a' })
    },
    violet: {
      label: 'Фиолетовая', hint: 'тёмная', light: false, accent: '#c084fc', accent2: '#a855f7',
      vars: darkThemeVars({ accent: '#c084fc', accent2: '#a855f7', bg: '#0b0712', surface: '#151020', surface2: '#1a1328', surface3: '#221a33',
        line: 'rgba(205, 165, 255, 0.10)', lineStrong: 'rgba(215, 180, 255, 0.20)', text: '#f2edfb', muted: '#ab9ec0', dim: '#766a8a',
        panelFrom: '#171124', panelTo: '#120d1c', panelDeep: '#100b18', panel2From: '#1b1229', panel2To: '#120c1c' })
    },
    light: {
      label: 'Светлая', hint: 'светлая', light: true, accent: '#dc2626', accent2: '#b91c1c',
      vars: lightThemeVars('#dc2626')
    },
    blue: {
      label: 'Синяя', hint: 'тёмная', light: false, accent: '#60a5fa', accent2: '#3b82f6',
      vars: darkThemeVars({ accent: '#60a5fa', accent2: '#3b82f6', bg: '#07101f', surface: '#0f1a2e', surface2: '#13223c', surface3: '#1a2d4e',
        line: 'rgba(147, 197, 253, 0.11)', lineStrong: 'rgba(147, 197, 253, 0.22)', text: '#eef5ff', muted: '#9fb3d1', dim: '#6e82a0',
        panelFrom: '#101d33', panelTo: '#0b1526', panelDeep: '#08111f', panel2From: '#13233d', panel2To: '#0c1729' })
    },
    emerald: {
      label: 'Изумрудная', hint: 'тёмная', light: false, accent: '#34d399', accent2: '#10b981',
      vars: darkThemeVars({ accent: '#34d399', accent2: '#10b981', bg: '#06130f', surface: '#0d1e18', surface2: '#10271f', surface3: '#163329',
        line: 'rgba(110, 231, 183, 0.11)', lineStrong: 'rgba(110, 231, 183, 0.22)', text: '#ecfff7', muted: '#9bc4b3', dim: '#6c9584',
        panelFrom: '#0e201a', panelTo: '#0a1712', panelDeep: '#07120e', panel2From: '#122a22', panel2To: '#0c1d17' })
    },
    amber: {
      label: 'Янтарная', hint: 'тёмная', light: false, accent: '#fbbf24', accent2: '#f59e0b',
      vars: darkThemeVars({ accent: '#fbbf24', accent2: '#f59e0b', bg: '#120d06', surface: '#1e180d', surface2: '#272012', surface3: '#332a18',
        line: 'rgba(253, 186, 116, 0.11)', lineStrong: 'rgba(253, 186, 116, 0.22)', text: '#fff7ea', muted: '#c9b08d', dim: '#98815f',
        panelFrom: '#20190e', panelTo: '#171208', panelDeep: '#110d06', panel2From: '#2a2113', panel2To: '#1a140b' })
    },
    rose: {
      label: 'Розовая', hint: 'тёмная', light: false, accent: '#f472b6', accent2: '#ec4899',
      vars: darkThemeVars({ accent: '#f472b6', accent2: '#ec4899', bg: '#120810', surface: '#1e0f1b', surface2: '#281423', surface3: '#351a2f',
        line: 'rgba(249, 168, 212, 0.11)', lineStrong: 'rgba(249, 168, 212, 0.22)', text: '#fff0f8', muted: '#c9a3ba', dim: '#99708a',
        panelFrom: '#21111d', panelTo: '#180b14', panelDeep: '#120810', panel2From: '#2c1627', panel2To: '#1c0d18' })
    }
  };
  const savedAppearance = store.get('majestic_appearance', null);
  let themeState = {
    theme: savedAppearance && savedAppearance.theme && THEME_PRESETS[savedAppearance.theme] ? savedAppearance.theme : (store.get('majestic_theme', false) ? 'light' : 'crimson'),
    accent: savedAppearance && /^#[0-9a-f]{6}$/i.test(String(savedAppearance.accent || '')) ? String(savedAppearance.accent).toLowerCase() : ''
  };
  let lastDarkTheme = THEME_PRESETS[themeState.theme] && !THEME_PRESETS[themeState.theme].light ? themeState.theme : (store.get('majestic_last_dark_theme', 'crimson') || 'violet');
  if (!THEME_PRESETS[lastDarkTheme] || THEME_PRESETS[lastDarkTheme].light) lastDarkTheme = 'crimson';
  function buildThemePresets() {
    const wrap = $('#themePresets');
    if (!wrap) return;
    wrap.innerHTML = Object.entries(THEME_PRESETS).map(([key, p]) => {
      const sw = `background: linear-gradient(145deg, ${p.accent}, ${p.accent2});`;
      return `<button type="button" class="theme-preset" data-theme="${key}" role="radio" aria-checked="false"><span class="theme-swatch" style="${sw}"></span><span><b>${escapeHtml(p.label)}</b><span>${escapeHtml(p.hint)}</span></span></button>`;
    }).join('');
    const swatchWrap = $('#themeSwatches');
    if (swatchWrap) {
      const quick = ['#ef4444', '#dc2626', '#f97316', '#fbbf24', '#f472b6', '#c084fc', '#60a5fa', '#22d3ee', '#34d399', '#a3e635'];
      swatchWrap.innerHTML = quick.map((c) => `<button type="button" class="theme-swatch-btn" data-color="${c}" style="background:${c}" aria-label="${c}" title="${c}"></button>`).join('');
    }
  }
  function applyAppearance() {
    const preset = THEME_PRESETS[themeState.theme] || THEME_PRESETS.crimson;
    document.body.classList.toggle('light', Boolean(preset.light));
    const vars = Object.assign({}, preset.vars);
    const accent = themeState.accent || preset.accent;
    if (themeState.accent) Object.assign(vars, accentVars(themeState.accent, preset.light));
    for (const [key, value] of Object.entries(vars)) document.body.style.setProperty(key, value);
    store.set('majestic_appearance', { theme: themeState.theme, accent: themeState.accent });
    store.set('majestic_theme', Boolean(preset.light));
    document.querySelectorAll('#themePresets .theme-preset').forEach((btn) => {
      const active = btn.dataset.theme === themeState.theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    const cur = $('#themeCurrent');
    if (cur) cur.textContent = preset.label + (preset.light ? ' · светлая' : ' · тёмная') + (themeState.accent ? ' · свой цвет' : '');
    const btn = $('#themeBtn');
    if (btn) btn.textContent = preset.light ? 'Тёмная тема' : 'Светлая тема';
    const accentInput = $('#themeAccent');
    if (accentInput) accentInput.value = accent;
    const hex = $('#themeAccentHex');
    if (hex && document.activeElement !== hex) hex.value = accent;
    const pickDot = $('#themePickDot');
    if (pickDot) pickDot.style.background = accent;
    const reset = $('#themeResetColor');
    if (reset) reset.disabled = false;
    document.querySelectorAll('#themeSwatches .theme-swatch-btn').forEach((sw) => {
      sw.classList.toggle('active', sw.dataset.color === accent.toLowerCase());
    });
  }
  function selectTheme(key) {
    if (!THEME_PRESETS[key]) return;
    if (!THEME_PRESETS[key].light) lastDarkTheme = key;
    themeState = { theme: key, accent: '' };
    store.set('majestic_last_dark_theme', lastDarkTheme);
    applyAppearance();
  }
  buildThemePresets();
  applyAppearance();
  $('#themePresets')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.theme-preset');
    if (btn) selectTheme(btn.dataset.theme);
  });
  $('#themeBtn')?.addEventListener('click', () => {
    const isLight = Boolean((THEME_PRESETS[themeState.theme] || THEME_PRESETS.crimson).light);
    if (isLight) themeState.theme = lastDarkTheme || 'crimson';
    else { lastDarkTheme = themeState.theme; themeState.theme = 'light'; }
    store.set('majestic_last_dark_theme', lastDarkTheme);
    applyAppearance();
  });
  function setCustomAccent(value) {
    const v = String(value || '').trim().toLowerCase();
    if (!/^#[0-9a-f]{6}$/.test(v)) return false;
    themeState.accent = v;
    applyAppearance();
    return true;
  }
  $('#themePickBtn')?.addEventListener('click', () => {
    const input = $('#themeAccent');
    if (!input) return;
    try { input.click(); } catch {}
  });
  $('#themeAccent')?.addEventListener('input', (e) => setCustomAccent(e.target.value));
  $('#themeAccent')?.addEventListener('change', (e) => setCustomAccent(e.target.value));
  $('#themeAccentHex')?.addEventListener('change', (e) => {
    let v = String(e.target.value || '').trim();
    if (!v.startsWith('#')) v = '#' + v;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    if (!setCustomAccent(v)) {
      const preset = THEME_PRESETS[themeState.theme] || THEME_PRESETS.crimson;
      e.target.value = themeState.accent || preset.accent;
    }
  });
  $('#themeAccentHex')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });
  $('#themeSwatches')?.addEventListener('click', (e) => {
    const sw = e.target.closest('.theme-swatch-btn');
    if (sw) setCustomAccent(sw.dataset.color);
  });
  $('#themeResetColor')?.addEventListener('click', () => {
    themeState.accent = '';
    applyAppearance();
  });

  let zoomLevel = Number(store.get('majestic_zoom', 1)) || 1;
  function applyZoom(value) {
    zoomLevel = Math.min(1.3, Math.max(0.85, Math.round(value * 100) / 100));
    document.body.style.zoom = zoomLevel;
    const label = $('#zoomValue');
    if (label) label.textContent = Math.round(zoomLevel * 100) + '%';
    store.set('majestic_zoom', zoomLevel);
  }
  applyZoom(zoomLevel);
  $('#zoomIn').addEventListener('click', () => applyZoom(zoomLevel + 0.05));
  $('#zoomOut').addEventListener('click', () => applyZoom(zoomLevel - 0.05));

  /* ---------- обновление базы ---------- */
  function fmtShortTime(ts) {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }

  async function refreshDataState() {
    try {
      const st = await api.dataState();
      if (!st) return;
      const lsync = $('#lawsSyncState');
      if (lsync) {
        if (st.status === 'downloading') lsync.textContent = 'Обновление… ' + (Number(st.percent) || 0) + '%';
        else if (st.status === 'checking') lsync.textContent = 'Проверяю…';
        else if (st.lastCheckAt) lsync.textContent = 'Проверено ' + fmtShortTime(st.lastCheckAt);
        else lsync.textContent = 'Проверка базы: ежедневно';
      }
      const ls = $('#lawsStatus');
      if (ls) {
        if (st.lastCheckAt) ls.textContent = `Последняя проверка: ${fmtShortTime(st.lastCheckAt)} · автоматически каждый день`;
        else ls.textContent = 'Проверяется раз в день автоматически';
      }
    } catch {}
  }

  let dataApplyTimer = null;
  let dataApplyScheduled = false;
  function scheduleDataApply() {
    if (dataApplyScheduled) return;
    dataApplyScheduled = true;
    const attempt = () => {
      const ae = document.activeElement;
      const typing = ae && (ae.tagName === 'TEXTAREA' || (ae.tagName === 'INPUT' && String(ae.value || '').trim()));
      const modalOpen = !$('#settingsModal').hidden || !$('#calcModal').hidden || !$('#templateModal').hidden || !$('#voiceModal').hidden || ($('#manualUpdateModal') && !$('#manualUpdateModal').hidden);
      if (typing || modalOpen || state.compact) { dataApplyTimer = setTimeout(attempt, 3000); return; }
      dataApplyTimer = setTimeout(() => location.reload(), 1200);
    };
    attempt();
  }

  function setDataProgressUi(data) {
    const bars = [$('#dataProgress'), $('#lawsProgress')].filter(Boolean);
    const status = $('#dataStatus');
    const lstatus = $('#lawsStatus');
    const lsync = $('#lawsSyncState');
    if (data.status === 'downloading') {
      for (const bar of bars) {
        bar.hidden = false;
        bar.querySelector('.bar').style.width = Math.max(2, Number(data.percent) || 0) + '%';
        bar.querySelector('span').textContent = 'Загрузка базы… ' + (Number(data.percent) || 0) + '%';
      }
      if (status) status.textContent = 'Скачиваю обновление базы…';
      if (lstatus) lstatus.textContent = 'Скачиваю обновление законов…';
      if (lsync) lsync.textContent = 'Обновление… ' + (Number(data.percent) || 0) + '%';
    } else if (data.status === 'checking') {
      if (lstatus) lstatus.textContent = 'Проверяю обновления…';
      if (lsync) lsync.textContent = 'Проверяю…';
    } else if (data.status === 'downloaded') {
      for (const bar of bars) bar.hidden = true;
      dataUpdateReady = true;
      if (status) status.textContent = 'База обновлена — применяю…';
      if (lstatus) lstatus.textContent = 'Законы обновлены — применяю…';
      if (lsync) lsync.textContent = 'Обновлено — применяю…';
      if (data.auto) {
        toast('База законов обновлена — применяю изменения…');
        scheduleDataApply();
      }
    } else if (data.status === 'available') {
      if (status) status.textContent = 'Доступно обновление базы';
      if (lstatus) lstatus.textContent = 'Доступно обновление законов';
      if (lsync) lsync.textContent = 'Доступно обновление';
    } else if (data.status === 'current') {
      for (const bar of bars) bar.hidden = true;
      if (status) status.textContent = 'База актуальна';
      if (lstatus) lstatus.textContent = 'Законы актуальны';
      if (lsync) lsync.textContent = 'Актуально · проверено ' + fmtShortTime(Date.now());
    } else if (data.status === 'error') {
      for (const bar of bars) bar.hidden = true;
      if (status) status.textContent = 'Не удалось обновить базу: ' + shortError(data.error);
      if (lstatus) lstatus.textContent = 'Не удалось проверить законы: ' + shortError(data.error);
      if (lsync) lsync.textContent = 'Ошибка проверки';
    }
  }

  api.onDataEvent((data) => {
    if (!data) return;
    setDataProgressUi(data);
  });

  async function runDataUpdate(btn, fn) {
    if (!btn || btn.disabled) return;
    const buttons = [$('#dataUpdateBtn'), $('#dataLawsBtn'), $('#lawsUpdateBtn')].filter(Boolean);
    buttons.forEach((b) => { b.disabled = true; });
    const bars = [$('#dataProgress'), $('#lawsProgress')].filter(Boolean);
    for (const bar of bars) {
      bar.hidden = false;
      bar.querySelector('.bar').style.width = '2%';
      bar.querySelector('span').textContent = 'Проверяю базу…';
    }
    const status = $('#dataStatus');
    const lstatus = $('#lawsStatus');
    if (status) status.textContent = 'Проверяю обновления базы…';
    if (lstatus) lstatus.textContent = 'Проверяю обновления законов…';
    const res = await fn();
    buttons.forEach((b) => { b.disabled = false; });
    if (res && res.ok && res.updated) {
      store.set('majestic_data_updated', new Date().toLocaleString('ru-RU'));
      if (status) status.textContent = 'База обновлена, перезагрузка…';
      if (lstatus) lstatus.textContent = 'Законы обновлены, перезагрузка…';
      toast('База обновлена — перезапускаю приложение.');
      for (const bar of bars) bar.hidden = true;
      setTimeout(() => location.reload(), 900);
    } else if (res && res.ok) {
      for (const bar of bars) bar.hidden = true;
      if (status) status.textContent = 'База уже актуальна';
      if (lstatus) lstatus.textContent = 'Законы уже актуальны';
      toast('База уже актуальна.');
      refreshDataState();
    } else {
      for (const bar of bars) bar.hidden = true;
      const short = shortError(res && res.error);
      if (status) status.textContent = 'Не удалось: ' + short;
      if (lstatus) lstatus.textContent = 'Не удалось: ' + short;
      toast('Обновление базы не удалось: ' + short);
      refreshDataState();
    }
  }

  $('#dataUpdateBtn')?.addEventListener('click', (e) => runDataUpdate(e.currentTarget, () => api.dataUpdate()));
  $('#dataLawsBtn')?.addEventListener('click', (e) => runDataUpdate(e.currentTarget, () => api.dataUpdateLaws()));
  $('#lawsUpdateBtn')?.addEventListener('click', (e) => runDataUpdate(e.currentTarget, () => api.dataUpdateLaws()));

  $('#calcOpenBtn').addEventListener('click', openCalc);
  $('#calcOpen2').addEventListener('click', openCalc);

  /* ---------- горячие клавиши ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('#nyGala') && !$('#nyGala').hidden) { closeNewYearCongrats(); return; }
      if ($('#manualUpdateModal') && !$('#manualUpdateModal').hidden) { closeManualUpdateNews(); return; }
      if (!$('#voiceModal').hidden) { if (recorder && recorder.cancel) recorder.cancel(); else closeVoice(); return; }
      if (!$('#whatsNewModal').hidden) { closeWhatsNew(); return; }
      if (!$('#settingsModal').hidden) { closeSettings(); return; }
      if (!$('#calcModal').hidden) { closeCalc(); return; }
      if (!$('#templateModal').hidden) { closeTemplate(); return; }
      if (!$('#whatsNewModal').hidden) { closeWhatsNew(); return; }
      if (state.view === 'reader') { setView(state.lastView); return; }
      if (state.capsule) { setCapsule(false); return; }
      if (state.compact) { setCompact(false); return; }
    }
    if (!e.repeat) {
      const acc = accelFromEvent(e);
      if (acc) {
        const single = !acc.includes('+');
        const modalOpen = !$('#settingsModal').hidden || !$('#calcModal').hidden || !$('#templateModal').hidden || !$('#voiceModal').hidden || !$('#whatsNewModal').hidden || ($('#nyGala') && !$('#nyGala').hidden) || ($('#manualUpdateModal') && !$('#manualUpdateModal').hidden);
        const blockedSingle = single && (isTypingTarget(e.target) || modalOpen);
        if (!blockedSingle && acc === hotkeys.search) {
          e.preventDefault();
          setView('search');
          $('#q').focus();
          return;
        }
        if (!blockedSingle && acc === hotkeys.ai) {
          e.preventDefault();
          setView('ai');
          setTimeout(() => $('#aiInput').focus(), 50);
          return;
        }
      }
    }
    if ((e.ctrlKey || e.metaKey) && ['1', '2', '3', '4', '5', '6', '7', '8'].includes(e.key)) {
      e.preventDefault();
      setView({ '1': 'home', '2': 'search', '3': 'rules', '4': 'laws', '5': 'ai', '6': 'practice', '7': 'wheel', '8': 'bp' }[e.key]);
    }
  });

  api.onHotkeyVoice(() => {
    toggleVoice(state.view === 'ai' ? 'ai' : 'search');
  });
  api.onHotkeyCompact(() => {
    // Из капсулы первое нажатие разворачивает окно, второе выходит из мини-режима.
    if (state.capsule) { setCapsule(false); return; }
    setCompact(!state.compact);
  });
  api.onCompactSet((value) => setCompact(value));
  api.onWindowState(({ maximized }) => {
    $('#maxBtn').title = maximized ? 'Восстановить' : 'Развернуть';
  });

  /* ---------- старт ---------- */
  renderRulesList();
  renderLawsList();
  renderTerms();
  renderPractice();
  renderHome();
  startGreetingTimer();
  tickNewYear();
  setInterval(tickNewYear, 1000);
  initSnow();
  setTimeout(maybeShowNewYearGreeting, 650);
  window.addEventListener('focus', maybeShowNewYearGreeting);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) maybeShowNewYearGreeting(); });
  $('#dbStat').textContent = `${RULES.length} док. · ${LAWS.length} законов`;
  const modelSelInit = $('#modelSelect');
  if (modelSelInit) {
    modelSelInit.value = 'base';
    modelSelInit.addEventListener('change', () => {
      modelSelInit.value = 'base';
      store.set('majestic_model', 'base');
    });
  }
  renderHotkeys();
  applyHotkeys(false);
  initAppInfo();
  refreshDataState();
  maybeShowWhatsNew();
  maybeShowRulesDiff();
  refreshVoiceStatus();

  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.hidden = true; }, 3200);
  }
})();

