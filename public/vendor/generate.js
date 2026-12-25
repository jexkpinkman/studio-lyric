// Port browser dari scripts/generate_choreography.mjs asli (tanpa fs/ffprobe).
// Input: linesIn [{text,t0,t1}], proj {id,title,artist,duration,style,fnName}
// Output: source module choreography.js (string), sama seperti versi server.
export function generateChoreography(linesIn, proj, env = {}) {
// ---------- word-level timings (Whisper) ----------
// LRC hanya memberi waktu AWAL baris; baris bisa 13 detik dengan jeda
// instrumental di tengah. word_timings.json (scripts/align_words.py) memberi
// [t0,t1] per kata yang benar-benar dinyanyikan -> dipakai sebagai sumber waktu
// token. Tanpa file ini generator jatuh ke pemetaan envelope.
let WORDS = [];
const normWord = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9']/g, '');
let wtCursor = 0;
// kata lirik -> timing Whisper (berurutan, toleran 6 kata salah dengar)
function takeWordTimes(words) {
  if (!WORDS.length) return null;
  const out = [];
  for (const w of words) {
    const key = normWord(w);
    let hit = -1;
    for (let k = 0; k < 6 && wtCursor + k < WORDS.length; k++) {
      const cw = normWord(WORDS[wtCursor + k].w);
      if (cw === key || (key.length > 2 && cw.startsWith(key)) || (cw.length > 2 && key.startsWith(cw))) { hit = wtCursor + k; break; }
    }
    if (hit < 0) { out.push(null); continue; }
    out.push({ t0: WORDS[hit].t0, t1: WORDS[hit].t1 });
    wtCursor = hit + 1;
  }
  return out.length && out.some(Boolean) ? out : null;
}

// ---------- style: watermark / theme / mode ----------
const THEMES = {
  amber:   { kw:'#ff6b35', fn:'#fbbf24', obj:'#f8fafc', strGold:'#fb7185', strGreen:'#34d399', teal:'#2dd4bf', orange:'#fb923c', danger:'#ff4d6d', brGold:'#fbbf24', brViolet:'#f472b6', brCyan:'#2dd4bf', accent:'#fbbf24', tab2:'#fb7185', statusBarBg:'#d4a017', statusDark:true,  cursors:['#fbbf24','#fb7185','#2dd4bf','#34d399','#ff4d6d','#fbbf24'], selects:['#2dd4bf','#fbbf24','#fb7185','#34d399'] },
  blood:   { kw:'#ff5c6c', fn:'#ff9f9f', obj:'#ffe8ea', strGold:'#ffb3c1', strGreen:'#ff6b81', teal:'#ff7b89', orange:'#ff5e57', danger:'#ff2d55', brGold:'#ff9f9f', brViolet:'#ff4d6d', brCyan:'#ff6b81', accent:'#ff4d6d', tab2:'#ff9f9f', statusBarBg:'#c81e3e', statusDark:true,  cursors:['#ff4d6d','#ff9f9f','#ffb3c1','#ff6b81','#ff2d55','#ff4d6d'], selects:['#ff6b81','#ff4d6d','#ff9f9f','#ff2d55'] },
  cyber:   { kw:'#22d3ee', fn:'#a3e635', obj:'#e2e8f0', strGold:'#f0abfc', strGreen:'#34d399', teal:'#22d3ee', orange:'#38bdf8', danger:'#f43f5e', brGold:'#a3e635', brViolet:'#c084fc', brCyan:'#22d3ee', accent:'#22d3ee', tab2:'#a3e635', statusBarBg:'#0e7490', statusDark:true,  cursors:['#22d3ee','#a3e635','#f0abfc','#38bdf8','#f43f5e','#22d3ee'], selects:['#22d3ee','#a3e635','#f0abfc','#38bdf8'] },
  vapor:   { kw:'#f472b6', fn:'#c084fc', obj:'#fdf4ff', strGold:'#fbbf24', strGreen:'#5eead4', teal:'#67e8f9', orange:'#fb7185', danger:'#f43f5e', brGold:'#c084fc', brViolet:'#f472b6', brCyan:'#67e8f9', accent:'#e879f9', tab2:'#c084fc', statusBarBg:'#a21caf', statusDark:true,  cursors:['#e879f9','#f472b6','#c084fc','#67e8f9','#fbbf24','#e879f9'], selects:['#e879f9','#c084fc','#f472b6','#67e8f9'] },
  emerald: { kw:'#34d399', fn:'#a7f3d0', obj:'#f8fafc', strGold:'#fde68a', strGreen:'#6ee7b7', teal:'#2dd4bf', orange:'#a3e635', danger:'#f87171', brGold:'#a7f3d0', brViolet:'#5eead4', brCyan:'#2dd4bf', accent:'#34d399', tab2:'#a7f3d0', statusBarBg:'#047857', statusDark:true,  cursors:['#34d399','#a7f3d0','#fde68a','#6ee7b7','#f87171','#34d399'], selects:['#2dd4bf','#34d399','#a7f3d0','#6ee7b7'] },
  mono:    { kw:'#e2e8f0', fn:'#cbd5e1', obj:'#f8fafc', strGold:'#94a3b8', strGreen:'#94a3b8', teal:'#cbd5e1', orange:'#e2e8f0', danger:'#f87171', brGold:'#94a3b8', brViolet:'#cbd5e1', brCyan:'#94a3b8', accent:'#e2e8f0', tab2:'#94a3b8', statusBarBg:'#26262b', statusDark:false, cursors:['#e2e8f0','#94a3b8','#cbd5e1','#64748b','#f87171','#e2e8f0'], selects:['#94a3b8','#cbd5e1','#e2e8f0','#64748b'] },
};
const MODES = {
  chill:   { shotSkip: 1, fillGap: 2.45, impactBase: 0.98, impactSlope: 0.14, maxImpacts: 6, glitch: 1, heroCap: 5, curves: ['float', 'snapOut'], panSpread: 9,  yawMin: 0.12, yawMax: 0.30, extraShot: 0 },
  standar: { shotSkip: 0, fillGap: 3.0,  impactBase: 0.96, impactSlope: 0.42, maxImpacts: 10, glitch: 2, heroCap: 8, curves: ['float', 'zolly', 'whip', 'snapOut'], panSpread: 16, yawMin: 0.18, yawMax: 0.46, extraShot: 0 },
  gila:    { shotSkip: 0, fillGap: 2.2,  impactBase: 1.05, impactSlope: 0.50, maxImpacts: 12, glitch: 3, heroCap: 12, curves: ['zolly', 'whip', 'snapOut', 'float'], panSpread: 24, yawMin: 0.24, yawMax: 0.60, extraShot: 1 },
};
// ---------- programming language profiles ----------
const LANGS = {
  ts: {
    name: 'TypeScript', ext: 'ts', icon: 'TS', iconCol: '#3178c6',
    header: [['async ', 'kw'], ['function ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['const ', 'return ', 'let ', '', 'await ', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `bun run ${t}`,
  },
  js: {
    name: 'JavaScript', ext: 'js', icon: 'JS', iconCol: '#f7df1e',
    header: [['function ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['const ', 'return ', 'let ', '', 'await ', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `node ${t}`,
  },
  py: {
    name: 'Python', ext: 'py', icon: 'PY', iconCol: '#4b8bbe',
    header: [['async ', 'kw'], ['def ', 'kw'], ['FN', 'fn', 1.2], ['():', 'brGold']],
    starters: ['return ', 'await ', 'yield ', '', 'global ', ''],
    term: '', comment: '#', close: { text: '# fin', color: 'comment' }, run: (t) => `python3 ${t}`,
  },
  go: {
    name: 'Go', ext: 'go', icon: 'GO', iconCol: '#00add8',
    header: [['func ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['var ', 'return ', '', '', 'defer ', ''],
    term: '', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `go run ${t}`,
  },
  rs: {
    name: 'Rust', ext: 'rs', icon: 'RS', iconCol: '#dea584',
    header: [['async ', 'kw'], ['fn ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['let ', 'return ', 'await ', '', 'let mut ', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `cargo run -- ${t}`,
  },
  java: {
    name: 'Java', ext: 'java', icon: 'JV', iconCol: '#e76f00',
    header: [['public ', 'kw'], ['void ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['String ', 'var ', 'return ', '', 'this.', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `java ${t}`,
  },
  cpp: {
    name: 'C++', ext: 'cpp', icon: 'C+', iconCol: '#00599c',
    header: [['void ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['auto ', 'return ', 'const ', '', 'sizeof ', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `g++ ${t} -o out`,
  },
  php: {
    name: 'PHP', ext: 'php', icon: 'PHP', iconCol: '#777bb4',
    header: [['function ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['$line = ', 'return ', 'echo ', '', 'array_', ''],
    term: ';', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `php ${t}`,
  },
  rb: {
    name: 'Ruby', ext: 'rb', icon: 'RB', iconCol: '#cc342d',
    header: [['def ', 'kw'], ['FN', 'fn', 1.2], ['()', 'brGold']],
    starters: ['return ', 'puts ', '', '', 'yield ', ''],
    term: '', comment: '#', close: { text: 'end', color: 'kw' }, run: (t) => `ruby ${t}`,
  },
  swift: {
    name: 'Swift', ext: 'swift', icon: 'SW', iconCol: '#fa7343',
    header: [['func ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['let ', 'var ', 'return ', '', 'await ', ''],
    term: '', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `swift ${t}`,
  },
  kt: {
    name: 'Kotlin', ext: 'kt', icon: 'KT', iconCol: '#7f52ff',
    header: [['fun ', 'kw'], ['FN', 'fn', 1.2], ['() ', 'brGold'], ['{', 'brViolet']],
    starters: ['val ', 'var ', 'return ', '', 'when (', ''],
    term: '', comment: '//', close: { text: '}', color: 'brViolet' }, run: (t) => `kotlinc -script ${t}`,
  },
};

const style = proj.style || {};
const THEME = THEMES[style.theme] || THEMES.amber;
const MODE = MODES[style.mode] || MODES.standar;
const LANG = LANGS[style.lang] || LANGS.ts;
const ZOOM = Math.max(0.8, Math.min(1.8, Number(style.zoom) || 1));
const WATERMARK = String(style.watermark || proj.artist || 'STUDIO').replace(/['\\]/g, '').slice(0, 24) || 'STUDIO';

let duration = Number(env.duration || proj.duration || 36);
const bpm = Number(env.bpm || 96);
const beatPhase = Number(env.beatPhase || 0);
const fps = 120;

// ---------- deterministic rng ----------
function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seed = (() => { let h = 2166136261; for (const c of (proj.id || 'song')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; })();
const rng = mulberry32(seed);
const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// ---------- helpers ----------
const cleanWord = (w) => w.replace(/['"`’]/g, '').replace(/^[^\w]+|[^\w]+$/g, '');
const isShort = (w) => /^[a-zA-Z]{1,2}$/.test(w);

// split lyric text into chunks of <= maxChars at word boundaries
function chunkText(text, maxChars = 26) {
  const words = String(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const chunks = [];
  let cur = [];
  for (const w of words) {
    const joined = [...cur, w].join(' ');
    if (joined.length <= maxChars || !cur.length) cur.push(w);
    else { chunks.push(cur.join(' ')); cur = [w]; }
  }
  if (cur.length) chunks.push(cur.join(' '));
  return chunks;
}

// ---------- vocal activity alignment ----------
// LRC cuma kasih waktu AWAL baris. Dulu karakter disebar rata sepanjang
// [t0,t1], jadi di lagu lambat ketikan jalan terus waktu penyanyi diam,
// dan selesai sebelum/lewat nyanyian.
// edit_envelopes.json punya vocal envelope 120fps -> dipakai sebagai gerbang:
// karakter hanya maju selama vokal berbunyi, melambat saat vokal turun.
// Hasilnya span token (= kecepatan ketik di engine) mengikuti nyanyian.
const ENV_FPS = Number(env.fps || 120) || 120;
const VOCAL = Array.isArray(env.vocal_120hz) ? env.vocal_120hz
  : (Array.isArray(env.rms_120hz) ? env.rms_120hz : null);

function vocalActive(a, b) {
  if (!VOCAL || !VOCAL.length) return null;
  const i0 = Math.max(0, Math.floor(a * ENV_FPS));
  const i1 = Math.min(VOCAL.length - 1, Math.ceil(b * ENV_FPS));
  if (i1 - i0 < 8) return null;
  let peak = 0, sum = 0, n = 0;
  for (let i = i0; i <= i1; i++) { const v = VOCAL[i] || 0; if (v > peak) peak = v; sum += v; n++; }
  if (!n || peak <= 0) return null;
  const mean = sum / n;
  const thr = Math.max(0.02, Math.min(mean * 0.8, peak * 0.22));
  const w = new Float64Array(i1 - i0 + 1);
  let first = -1, last = -1;
  for (let i = i0; i <= i1; i++) {
    const on = (VOCAL[i] || 0) >= thr;
    w[i - i0] = on ? 1 : 0.05;
    if (on) { if (first < 0) first = i - i0; last = i - i0; }
  }
  if (first < 0 || last - first < 3) return null;
  return { i0, w, first, last };
}

// pemeta: fraksi karakter (0..1) -> waktu, proporsional waktu vokal aktif
function charMapper(a, b) {
  const act = vocalActive(a, b);
  if (!act) return null;
  const { i0, w, first, last } = act;
  const cum = new Float64Array(w.length + 1);
  for (let i = 0; i < w.length; i++) cum[i + 1] = cum[i] + w[i];
  const base = cum[first];
  const span = cum[last + 1] - base;
  if (span <= 0) return null;
  const aEff = Math.max(a, (i0 + first) / ENV_FPS - 0.08);
  const bEff = Math.min(b, (i0 + last) / ENV_FPS + 0.22);
  if (bEff - aEff < 0.3) return null;
  const at = (frac) => {
    const target = base + Math.max(0, Math.min(1, frac)) * span;
    let lo = 0, hi = w.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    return Math.min(bEff, Math.max(aEff, (i0 + lo) / ENV_FPS));
  };
  return { at, a: aEff, b: bEff };
}

// expand lyric lines into (chunk, window) pairs
const rawLines = linesIn.filter(l => l.text && String(l.text).trim());
const pieces = []; // { text, a, b }
for (const l of rawLines) {
  let a = Math.max(0, Number(l.t0)), b = Math.min(duration - 0.05, Number(l.t1));
  if (b <= a) b = a + 1.0;
  if (a >= duration - 0.2) continue;
  const chunks = chunkText(l.text);
  const weights = chunks.map(c => c.length + 1);
  const sum = weights.reduce((x, y) => x + y, 0);
  let cur = a;
  for (let i = 0; i < chunks.length; i++) {
    const span = ((b - a) * weights[i]) / sum;
    const ca = cur, cb = Math.min(duration - 0.05, cur + span);
    cur = cb;
    if (cb - ca < 0.3 && !WORDS.length) continue;
    pieces.push({ text: chunks[i], a: Number(ca.toFixed(2)), b: Number(Math.max(ca + 0.3, cb).toFixed(2)), lineT0: Number(l.t0), firstChunk: i === 0 });
  }
}

// ---------- build LINES ----------
const WORD_COLORS = ['fn', 'obj', 'orange', 'teal', 'danger', 'kw'];
const STARTERS = LANG.starters.map((pre) => ({ pre, preCol: pre ? 'kw' : null }));
const SEPS = [' ', ' + ', ' = ', ', ', ' && ', ' / '];
const CURSORS = THEME.cursors;
const SELECT_COLS = THEME.selects;
const HERO_VALS = [1.2, 1.28, 1.35, 1.42, 1.48, 1.24, 1.32, 1.52, 1.38, 1.55];

const bodyLines = []; // filled with line objects (body only)
const LINES = [];
let starterUsage = {};

// header (language aware)
const headerToks = LANG.header.map(([text, color, hero]) => ({
  text: text === 'FN' ? (proj.fnName || 'theSong') : text,
  color, ...(hero ? { hero } : {}),
}));
{
  const span = 0.62 / headerToks.length;
  headerToks.forEach((tk, i) => { tk.t0 = Number((0.02 + span * i).toFixed(2)); tk.t1 = Number((0.02 + span * (i + 1)).toFixed(2)); });
}
LINES.push({ num: '01', indent: 0, cursorColor: THEME.kw, tokens: headerToks });

let prevEnd = 0.64;
let lineIdx = 0;
for (const pc of pieces) {
  const words = pc.text.split(' ').map(cleanWord).filter(Boolean);
  if (!words.length) continue;
  const a = Math.max(prevEnd + 0.06, pc.a);
  let b = Math.max(a + 0.5, pc.b);
  if (b > duration - 0.06) b = duration - 0.06;
  if (b - a < 0.35) continue;

  const st0 = STARTERS[(lineIdx + Math.floor(rng() * 2)) % STARTERS.length];
  const starter = { ...st0 };
  starterUsage[starter.pre] = (starterUsage[starter.pre] || 0) + 1;
  if (starter.pre && starterUsage[starter.pre] > 3) { starter.pre = ''; starter.preCol = null; }

  const tokens = [];
  if (starter.pre) tokens.push({ text: starter.pre, color: starter.preCol, glue: true });
  words.forEach((w, wi) => {
    if (wi > 0) tokens.push({ text: SEPS[(wi + lineIdx) % SEPS.length], glue: true });
    tokens.push({ text: w, color: WORD_COLORS[(wi + lineIdx) % WORD_COLORS.length], word: true, wi });
  });
  if (LANG.term) tokens.push({ text: LANG.term, glue: true });

  // line-length budget: indent + joined text must be <= 42
  const textLen = () => 2 + tokens.reduce((s, t) => s + t.text.length, 0);
  if (textLen() > 42 && starter.pre) { tokens.shift(); }
  if (textLen() > 42) {
    // too long even without starter — split remaining words into another piece
    const wds = tokens.filter(t => !t.glue).map(t => t.text);
    if (wds.length > 1) {
      const half = Math.ceil(wds.length / 2);
      const sp = Number((a + (b - a) * 0.55).toFixed(2));
      pieces.push({ text: wds.slice(half).join(' '), a: sp, b });
      b = sp; // first half keeps the earlier window
      words.length = half;
      // rebuild tokens for the first half
      tokens.length = 0;
      if (starter.pre) tokens.push({ text: starter.pre, color: starter.preCol, glue: true });
      words.forEach((w, wi) => {
        if (wi > 0) tokens.push({ text: ' ', glue: true });
        tokens.push({ text: w, color: WORD_COLORS[(wi + lineIdx) % WORD_COLORS.length], word: true, wi });
      });
      if (LANG.term) tokens.push({ text: LANG.term, glue: true });
    } else {
      // single very long word — drop starter & separators
      for (let i = tokens.length - 1; i >= 0; i--) if (tokens[i].glue && tokens[i].text !== LANG.term) tokens.splice(i, 1);
    }
  }

  // distribute time: glue tokens fixed small, words proportional; scale to fit window
  const glueDur = 0.09;
  const wordWeights = words.map(w => w.length + 1);
  const wSum = wordWeights.reduce((x, y) => x + y, 0) || 1;
  const glueCount = tokens.filter(t => t.glue).length;
  const rawDur = tokens.map(tk => tk.glue ? glueDur : Math.max(0.12, (wordWeights[tk.wi] / wSum) * (b - a - glueCount * glueDur)));
  let rawSum = rawDur.reduce((x, y) => x + y, 0);
  const window = b - a;
  const fit = rawSum > window ? window / rawSum : 1;

  // kata diketik selama span token-nya (engine: tAppear = t0 + i*dt/len).
  // Jadi span token = kecepatan ketik. Kalau envelope vokal ada, span dipetakan
  // ke waktu vokal aktif -> ketikan nempel ke nyanyian, termasuk lagu lambat.
  const wt = takeWordTimes(words);
  if (wt) {
    // isi kata yang tidak ketemu dengan interpolasi antar tetangga
    for (let i = 0; i < wt.length; i++) {
      if (wt[i]) continue;
      let p = i - 1, n = i + 1;
      while (p >= 0 && !wt[p]) p--;
      while (n < wt.length && !wt[n]) n++;
      const pt = p >= 0 ? wt[p].t1 : a;
      const nt = n < wt.length ? wt[n].t0 : b;
      const span = Math.max(0.12, nt - pt) / Math.max(1, n - p);
      const t0 = pt + span * (i - p);
      wt[i] = { t0, t1: t0 + span };
    }
    // window sebenarnya = rentang kata yang benar-benar dinyanyikan
    const wtReal = wt.filter(Boolean);
    // Whisper sering menyeret kata pertama ke ekor baris sebelumnya: kalau
    // jatuhnya jauh sebelum waktu LRC, pakai waktu LRC sebagai gantinya.
    if (pc.firstChunk && wtReal[0].t0 < pc.lineT0 - 0.3) wtReal[0].t0 = pc.lineT0;
    const wlo = Math.max(0, wtReal[0].t0 - 0.05);
    const whi = Math.min(duration - 0.02, Math.max(...wtReal.map((w) => w.t1)) + 0.2);
    let prev = wlo;
    for (const tk of tokens) {
      const len2 = tk.text.length;
      let t0, t1;
      if (tk.glue) {
        t0 = prev;
        t1 = t0 + 0.04;
      } else {
        const ww = wt[tk.wi] || { t0: prev, t1: prev + 0.2 };
        t0 = Math.max(prev, ww.t0);
        // batas atas durasi: Whisper suka menyeret kata pendek di awal segmen
        const cap = Math.max(0.5, len2 * 0.45 + 0.15);
        let dur = Math.min(Math.max(0.08, ww.t1 - ww.t0), cap);
        if (isShort(tk.text)) dur = Math.min(dur, 0.7);
        t1 = Math.max(t0 + 0.05, t0 + dur);
      }
      tk.t0 = Number(t0.toFixed(2));
      tk.t1 = Number(Math.min(whi, t1).toFixed(2));
      prev = tk.t1;
    }
    for (const tk of tokens) { delete tk.dur; delete tk.glue; delete tk.word; delete tk.wi; }
  } else if (charMapper(a, b)) {
    const map = charMapper(a, b);
    if (map) {
    const G = 0.05; // glue/pemisah diketik sekejap, bukan makan waktu vokal
    const glueCnt = tokens.filter(tk => tk.glue).length;
    const contentLen = tokens.reduce((s, tk) => s + (tk.glue ? 0 : tk.text.length), 0) || 1;
    const span0 = Math.max(0.001, map.b - map.a);
    const budget = Math.max(0.3, span0 - glueCnt * G);
    const remap = (tt) => map.a + ((tt - map.a) / span0) * budget;
    let off = 0, prev = map.a;
    for (const tk of tokens) {
      const len2 = tk.text.length;
      let t0, t1;
      if (tk.glue) {
        t0 = prev;
        t1 = prev + G;
      } else {
        t0 = Math.max(prev, remap(map.at(off / contentLen)));
        t1 = Math.max(t0 + 0.05, remap(map.at((off + len2) / contentLen)));
        off += len2;
      }
      tk.t0 = Number(t0.toFixed(2));
      tk.t1 = Number(Math.min(b - 0.02, t1).toFixed(2));
      prev = tk.t1;
    }
    for (const tk of tokens) { delete tk.dur; delete tk.glue; delete tk.word; delete tk.wi; }
    }
  } else {
    // fallback: distribusi proporsional panjang kata (perilaku lama)
    // cap short words (<= 2 alpha chars) at 0.70s
    let t = a;
    tokens.forEach((tk, i) => {
      let d = rawDur[i] * fit;
      if (tk.word && isShort(tk.text) && d > 0.7) d = 0.7;
      tk.t0 = Number(t.toFixed(2));
      tk.t1 = Number(Math.min(b - 0.02, Math.max(tk.t0 + 0.08, t + d)).toFixed(2));
      t = tk.t1;
      delete tk.dur; delete tk.glue; delete tk.word; delete tk.wi;
    });
  }

  // jeda nyanyian di tengah baris (held note lalu instrumental) diisi ♪ supaya
  // tidak jadi DEAD GAP dan tidak ada karakter "menggantung" tanpa suara
  for (let i = 1; i < tokens.length; i++) {
    const gap = tokens[i].t0 - tokens[i - 1].t1;
    if (gap > 2.6) {
      const ft0 = Number((tokens[i - 1].t1 + 0.08).toFixed(2));
      const ft1 = Number((tokens[i].t0 - 0.08).toFixed(2));
      if (ft1 - ft0 > 0.4) {
        tokens.splice(i, 0, { text: LANG.comment + ' \u266A', color: 'comment', t0: ft0, t1: ft1 });
        i++;
      }
    }
  }

  // trailing instrumental filler (bridges dead gaps inside the line)
  const lastEnd = tokens[tokens.length - 1].t1;
  if (b - lastEnd > 2.7) {
    tokens.push({ text: LANG.comment + ' \u266A', color: 'comment', t0: Number((lastEnd + 0.06).toFixed(2)), t1: Number((b - 0.04).toFixed(2)) });
  }
  // baris berikutnya dihitung dari akhir LIRIK, bukan ujung filler ♪
  const lyricEnd = tokens.filter((tk) => tk.color !== 'comment').reduce((m, tk) => Math.max(m, tk.t1), 0);

  // quote the last word on every other line (emotional string)
  const lineObj = {
    num: String(LINES.length + 1).padStart(2, '0'),
    indent: 2,
    cursorColor: CURSORS[lineIdx % CURSORS.length],
    tokens,
  };
  LINES.push(lineObj);
  bodyLines.push(lineObj);
  prevEnd = lyricEnd || Math.max(...tokens.map(tk => tk.t1));
  lineIdx++;
}

// ---------- urutkan baris ----------
// piece yang dipecah di tengah baris bisa masuk belakangan dengan waktu lebih
// awal; urutkan kronologis supaya monitor & kamera tidak melompat balik.
{
  const header = LINES.shift();
  const firstT = (ln) => (ln.tokens && ln.tokens.length ? Math.min(...ln.tokens.map((t) => t.t0)) : 0);
  LINES.sort((a, b) => firstT(a) - firstT(b));
  LINES.unshift(header);
  bodyLines.length = 0;
  for (const ln of LINES) if (ln !== header) bodyLines.push(ln);
}

// ---------- jaga urutan baris ----------
// Whisper kadang menaruh kata terakhir lebih jauh dari waktu LRC baris
// berikutnya. Kompres baris itu supaya selesai sebelum baris berikutnya mulai,
// biar kamera & ketikan tidak tabrakan.
{
  const real = LINES.filter((ln) => ln.tokens && ln.tokens.length && ln.tokens[0].text !== 'async ');
  for (let i = 0; i < real.length - 1; i++) {
    const ln = real[i], nx = real[i + 1];
    const start = Math.min(...ln.tokens.map((t) => t.t0));
    const end = Math.max(...ln.tokens.map((t) => t.t1));
    const nextStart = Math.min(...nx.tokens.map((t) => t.t0));
    const limit = nextStart - 0.15;
    if (end > limit && limit - start > 0.5) {
      const f = (limit - start) / (end - start);
      for (const tk of ln.tokens) {
        tk.t0 = Number((start + (tk.t0 - start) * f).toFixed(2));
        tk.t1 = Number(Math.max(tk.t0 + 0.04, start + (tk.t1 - start) * f).toFixed(2));
      }
    }
  }
  // rapikan: token tidak boleh mulai sebelum token sebelumnya selesai
  for (const ln of real) {
    let prev = 0;
    for (const tk of ln.tokens) {
      if (tk.t0 < prev) tk.t0 = prev;
      if (tk.t1 <= tk.t0) tk.t1 = Number((tk.t0 + 0.04).toFixed(2));
      prev = tk.t1;
    }
  }
}

// stanza blanks
const withBlanks = [];
let bodyCount = 0;
for (const ln of LINES) {
  if (ln.tokens && ln.tokens.length && ln.tokens[0].text !== 'async ') {
    if (bodyCount > 0 && bodyCount % 4 === 0) withBlanks.push({ num: '', blank: true, indent: 0, tokens: [] });
    bodyCount++;
  }
  withBlanks.push(ln);
}
if (withBlanks.length !== LINES.length) {
  // renumber
  withBlanks.forEach((ln, i) => { ln.num = String(i + 1).padStart(2, '0'); });
  LINES.length = 0; LINES.push(...withBlanks);
} else {
  LINES.forEach((ln, i) => { ln.num = String(i + 1).padStart(2, '0'); });
}

// closing brace
LINES.push({
  num: String(LINES.length + 1).padStart(2, '0'), indent: 0, cursorColor: THEME.kw,
  tokens: [{ text: LANG.close.text, color: LANG.close.color, t0: Number(Math.max(prevEnd + 0.1, duration - 0.4).toFixed(2)), t1: Number(Math.max(prevEnd + 0.2, duration - 0.25).toFixed(2)) }],
});

// ---------- micro-UI features ----------
// helper: word tokens of a line
const wordToks = (ln) => (ln.tokens || []).filter(t => !t.glueDone && /^[A-Za-z"']/.test(t.text) && t.color !== 'comment');
const lastWord = (ln) => { const wts = wordToks(ln); return wts[wts.length - 1]; };

// hero bloom on last words of alternating lines (>= 4)
let heroI = 0;
for (let i = 0; i < bodyLines.length && heroI < MODE.heroCap; i++) {
  const lw = lastWord(bodyLines[i]);
  if (lw && !lw.hero) {
    lw.hero = HERO_VALS[heroI % HERO_VALS.length];
    heroI++;
    if (heroI >= 4 && i >= bodyLines.length - 1) break;
  }
}
if (heroI < 4) {
  // add hero to second-to-last words too
  for (const ln of bodyLines) {
    const wts = wordToks(ln);
    if (wts.length >= 2 && !wts[wts.length - 2].hero) {
      wts[wts.length - 2].hero = HERO_VALS[heroI % HERO_VALS.length];
      heroI++;
      if (heroI >= 4) break;
    }
  }
}

// selectAt on >= 6 tokens, lingering 0.8-1.6s
let selI = 0;
for (let i = 0; i < bodyLines.length && selI < 6; i++) {
  const lw = lastWord(bodyLines[i]);
  if (lw && lw.selectAt == null) {
    lw.selectAt = Number((lw.t0 + 0.08).toFixed(2));
    lw.selectUntil = Number(Math.min(duration - 0.05, lw.selectAt + 1.0 + rng() * 0.55).toFixed(2));
    if (lw.selectUntil - lw.selectAt < 0.8) lw.selectUntil = Number((lw.selectAt + 0.9).toFixed(2));
    lw.selectCol = SELECT_COLS[i % SELECT_COLS.length];
    selI++;
  }
}

// top-up: kalau selectAt masih kurang dari 4, ambil word token lain
{
  const countSel = () => bodyLines.reduce((n, ln) => n + (ln.tokens || []).filter((t) => t.selectAt != null).length, 0);
  for (const ln of bodyLines) {
    if (countSel() >= 6) break;
    for (const tk of ln.tokens || []) {
      if (countSel() >= 6) break;
      if (tk.selectAt != null || tk.color === 'comment' || !/^[A-Za-z"']/.test(tk.text)) continue;
      if (tk.t1 - tk.t0 < 0.18) continue;
      const t0 = Number((tk.t0 + 0.05).toFixed(2));
      let t1 = Number(Math.min(duration - 0.05, t0 + 0.95).toFixed(2));
      if (t1 - t0 < 0.8) t1 = Number((t0 + 0.85).toFixed(2));
      tk.selectAt = t0;
      tk.selectUntil = t1;
      tk.selectCol = SELECT_COLS[countSel() % SELECT_COLS.length];
    }
  }
}

// quote last word of some lines as gold strings (variety)
for (let i = 0; i < bodyLines.length; i += 3) {
  const lw = lastWord(bodyLines[i]);
  if (lw && !lw.text.startsWith('"')) { lw.text = '"' + lw.text + '"'; lw.color = (i % 6 === 0) ? 'strGold' : 'strGreen'; }
}

// autocomplete on the longest body line
let acLine = null, acWin = 0;
for (const ln of bodyLines) {
  const tStart = Math.min(...ln.tokens.map(t => t.t0));
  const tEnd = Math.max(...ln.tokens.map(t => t.t1));
  if (tEnd - tStart > acWin && wordToks(ln).length >= 3) { acWin = tEnd - tStart; acLine = ln; }
}
let acInfo = null;
if (acLine) {
  const wts = wordToks(acLine);
  const anchorWord = wts[Math.max(0, wts.length - 3)];
  const charsBefore = (acLine.indent || 0) + acLine.tokens.slice(0, acLine.tokens.indexOf(anchorWord)).reduce((s, t) => s + t.text.length, 0);
  const tStart = Math.min(...acLine.tokens.map(t => t.t0));
  const tEnd = Math.max(...acLine.tokens.map(t => t.t1));
  const tOpen = Number(Math.max(tStart + 0.4, tEnd - Math.max(1.0, acWin * 0.4)).toFixed(2));
  const tAccept = Number(Math.min(duration - 0.3, tEnd + 0.8).toFixed(2));
  acLine.autocomplete = {
    anchorChar: Math.min(24, Math.max(4, charsBefore)),
    tOpen, tSelect: Number((tOpen + 0.45).toFixed(2)), tAccept,
    items: [
      { kind: '\u0192', color: '#fbbf24', label: (wts[0] && wts[0].text.replace(/"/g, '')) || 'memory', sig: 'Recall' },
      { kind: '\u25A1', color: '#2dd4bf', label: (wts[1] && wts[1].text.replace(/"/g, '')) || 'echo', sig: 'Signal' },
      { kind: '\u25C7', color: '#fb7185', label: (wts[2] && wts[2].text.replace(/"/g, '')) || 'afterglow', sig: 'boolean' },
    ],
  };
  if (anchorWord) { anchorWord.snapIn = true; anchorWord.hero = anchorWord.hero || 1.3; }
  acInfo = { tOpen, tAccept };
}

// liveReplace: needs a line whose successor starts well after it ends
const nonBlankAll = LINES.filter(l => !l.blank && l.tokens && l.tokens.length);
const nextStartOf = (ln) => {
  const idx = nonBlankAll.indexOf(ln);
  const nxt = nonBlankAll[idx + 1];
  return nxt ? Math.min(...nxt.tokens.map(t => t.t0)) : duration + 1;
};
let lrLine = null, lrSlack = 0;
const lrCandidates = bodyLines.filter(l => l !== acLine);
const withSlack = lrCandidates.filter(l => {
  const lw = lastWord(l);
  return lw && (nextStartOf(l) - lw.t1) >= 0.85;
});
if (withSlack.length) lrLine = withSlack[Math.min(withSlack.length - 1, Math.floor(withSlack.length / 2))];
else if (bodyLines.length) lrLine = bodyLines[bodyLines.length - 1];
else lrLine = acLine;
let lrInfo = null;
if (lrLine) {
  const lw = lastWord(lrLine);
  if (lw) {
    const oldQuoted = '"' + lw.text.replace(/^"|"$/g, '') + '"';
    const tSelectStart = Number((lw.t1 + 0.06).toFixed(2));
    const tReplaceAt = Number(Math.min(duration - 0.2, tSelectStart + 0.25).toFixed(2));
    // replacement word: a different sung word from the song (stays verbatim)
    const laterWords = [];
    for (const pl of pieces) for (const w of pl.text.split(' ')) { const cw = cleanWord(w); if (cw && !laterWords.includes(cw)) laterWords.push(cw); }
    const replacement = laterWords.find(w => w.toLowerCase() !== lw.text.replace(/"/g, '').toLowerCase() && w.length >= 3) || laterWords[laterWords.length - 1] || lw.text;
    lrLine.liveReplace = {
      colStart: Math.min(20, (lrLine.indent || 0) + lrLine.tokens.slice(0, lrLine.tokens.indexOf(lw)).reduce((s, t) => s + t.text.length, 0)),
      oldText: oldQuoted, oldColor: 'orange',
      tOldStart: lw.t0, tOldEnd: lw.t1, tSelectStart, tReplaceAt,
    };
    // insert replacement token right after the old word
    const idx = lrLine.tokens.indexOf(lw);
    const repTok = { text: ' ' + replacement, color: 'strGreen', t0: Math.max(tReplaceAt, Number((lw.t1 + 0.02).toFixed(2))), t1: Number(Math.min(nextStartOf(lrLine) - 0.06, tReplaceAt + 0.25).toFixed(2)), snapIn: true, hero: 1.35 };
    if (repTok.t1 > repTok.t0) {
      lrLine.tokens.splice(idx + 1, 0, repTok);
      for (let k = idx + 2; k < lrLine.tokens.length; k++) {
        const tk = lrLine.tokens[k];
        if (tk.t0 < repTok.t1) {
          tk.t0 = repTok.t1;
          if (tk.t1 <= tk.t0) tk.t1 = Number((tk.t0 + 0.05).toFixed(2));
        }
      }
    }
    // sisipan liveReplace bisa memecah urutan waktu -> rapikan ulang baris ini
    {
      let prevT = 0;
      for (const tk of lrLine.tokens) {
        if (tk.t0 < prevT) tk.t0 = prevT;
        if (tk.t1 <= tk.t0) tk.t1 = Number((tk.t0 + 0.05).toFixed(2));
        prevT = tk.t1;
      }
    }
    lrInfo = { tReplaceAt };
  }
}

// ghostText >= 2 (hold >= 0.35s)
function addGhost(ln, text) {
  if (!ln || ln.ghostText) return false;
  const tEnd = Math.max(...ln.tokens.map(t => t.t1));
  const charsBefore = (ln.indent || 0) + ln.tokens.reduce((s, t) => s + t.text.length, 0);
  ln.ghostText = {
    colStart: Math.min(24, charsBefore),
    text: text || '"); // keep',
    tGhostStart: Number((tEnd - 0.15).toFixed(2)),
    tAccept: Number(Math.min(duration - 0.1, tEnd + 0.35).toFixed(2)),
  };
  if (ln.ghostText.tAccept - ln.ghostText.tGhostStart < 0.35) ln.ghostText.tAccept = Number((ln.ghostText.tGhostStart + 0.4).toFixed(2));
  return true;
}
const ghostTargets = [bodyLines[1], bodyLines[Math.min(4, bodyLines.length - 1)], LINES[0]].filter(Boolean);
let ghosts = 0;
for (const t of ghostTargets) { if (ghosts < 2 && addGhost(t)) ghosts++; }

// tooltip >= 2 (>= 1.2s)
function addTooltip(ln, label, typeText) {
  if (!ln || ln.tooltip) return false;
  const tStart = Math.min(...ln.tokens.map(t => t.t0));
  const tEnd = Math.max(...ln.tokens.map(t => t.t1));
  const t0 = Number(Math.max(tStart + 0.3, tEnd - 1.6).toFixed(2));
  ln.tooltip = {
    colStart: Math.min(18, ln.indent || 0),
    text: label, typeText: typeText || 'Memory[]',
    t0, t1: Number(Math.min(duration - 0.05, Math.max(t0 + 1.3, tEnd + 0.2)).toFixed(2)),
    borderCol: pick(['#2dd4bf', '#fbbf24', '#fb7185']),
    typeCol: pick(['#fb7185', '#fbbf24', '#2dd4bf']),
  };
  if (ln.tooltip.t1 - ln.tooltip.t0 < 1.2) ln.tooltip.t1 = Number((ln.tooltip.t0 + 1.3).toFixed(2));
  return true;
}
let tooltips = 0;
for (let i = 2; i < bodyLines.length && tooltips < 2; i += 3) { if (addTooltip(bodyLines[i], 'mood: ', pick(['Nostalgia[]', 'GoldenHour[]', 'Static[]']))) tooltips++; }
if (tooltips < 2) { if (addTooltip(LINES[0], 'fn: ', '(song) => Promise<Feelings>')) tooltips++; }
if (tooltips < 2 && LINES.length > 2) { if (addTooltip(LINES[LINES.length - 1], 'return: ', 'Longing')) tooltips++; }

// badge + squiggle on last body line (tStart >= tEnd - 1.5)
const badgeLine = bodyLines[bodyLines.length - 1] || LINES[0];
if (badgeLine) {
  const tEnd = Math.max(...badgeLine.tokens.map(t => t.t1));
  badgeLine.badge = { text: '\u2713 committed to memory', tStart: Number(Math.max(tEnd - 0.4, 0.5).toFixed(2)), color: '#ff4d6d' };
  badgeLine.squiggle = { startChar: 8, endChar: 16, tStart: Number(Math.max(tEnd - 1.2, 0.4).toFixed(2)), color: '#ff4d6d' };
}

// snapIn top-up moved to post-sanitize (tokens there are final)

// ---------- camera ----------
const shots = [];
// intro wide (excluded from macro checks: t <= 0.2)
shots.push({ t: 0.0, dist: 760, yaw: -0.34, pitch: 0.16, roll: -0.06, fov: 44, trackX: 0.28, panBiasX: 18, panBiasY: -40, curve: 'snapOut' });
let lastShotT = 0.0;
const addShot = (s) => {
  if (s.t <= lastShotT + 0.31) return false; // min pacing gap
  shots.push(s); lastShotT = s.t; return true;
};
const shotCurves = MODE.curves;
let bodyIdx = 0;
for (const bl of bodyLines) {
  const tStart = Math.min(...bl.tokens.map(t => t.t0));
  const tEnd = Math.max(...bl.tokens.map(t => t.t1));
  if (tStart >= duration - 4.5) break;
  if (bodyIdx % (1 + MODE.shotSkip) === 0) {
    addShot({
      t: Number(tStart.toFixed(2)),
      dist: Math.round(212 + rng() * 51),
      yaw: Number(((rng() < 0.5 ? -1 : 1) * (MODE.yawMin + rng() * (MODE.yawMax - MODE.yawMin))).toFixed(2)),
      pitch: Number(((rng() - 0.5) * (MODE.panSpread / 16) * 0.22).toFixed(2)),
      roll: Number(((rng() - 0.5) * (MODE.panSpread / 16) * 0.18).toFixed(2)),
      fov: 39 + Math.round(rng() * 7),
      trackX: Number((0.9 + rng() * 0.08).toFixed(2)),
      panBiasX: 10 + Math.round(rng() * MODE.panSpread),
      panBiasY: Math.max(-12, Math.min(12, Math.round(-10 + rng() * MODE.panSpread))),
      curve: shotCurves[Math.floor(rng() * shotCurves.length)],
    });
    // gila: extra cut inside long lines
    if (MODE.extraShot && tEnd - tStart > 3.2) {
      addShot({
        t: Number((tStart + (tEnd - tStart) * 0.55).toFixed(2)),
        dist: Math.round(220 + rng() * 40),
        yaw: Number(((rng() < 0.5 ? -1 : 1) * (MODE.yawMin + rng() * (MODE.yawMax - MODE.yawMin))).toFixed(2)),
        pitch: Number(((rng() - 0.5) * 0.12).toFixed(2)),
        roll: Number(((rng() - 0.5) * 0.14).toFixed(2)),
        fov: 40 + Math.round(rng() * 6),
        trackX: 0.92,
        panBiasX: Math.round(6 + rng() * MODE.panSpread),
        panBiasY: Math.max(-12, Math.min(12, Math.round(-6 + rng() * 14))),
        curve: shotCurves[Math.floor(rng() * shotCurves.length)],
      });
    }
  }
  bodyIdx++;
}
// autocomplete pullback (dist>=325, panBiasY<=-18) inside ac window — REQUIRED by lint
if (acInfo) {
  let tPb = Number(Math.max(acInfo.tOpen - 0.05, lastShotT + 0.35).toFixed(2));
  if (tPb > acInfo.tAccept + 0.3) tPb = Number(Math.max(acInfo.tOpen - 0.05, 0.5).toFixed(2));
  // remove conflicting shots within 0.35s of the pullback (pullback wins)
  for (let i = shots.length - 1; i >= 0; i--) if (Math.abs(shots[i].t - tPb) < 0.35) shots.splice(i, 1);
  shots.push({ t: tPb, dist: 355, yaw: -0.2, pitch: 0.03, roll: -0.02, fov: 42, trackX: 0.7, panBiasX: 24, panBiasY: -32, curve: 'float', pb: true });
  lastShotT = Math.max(...shots.map(s => s.t));
}
// wide flyover breather(s)
const wideAt = duration * 0.45;
if (wideAt > lastShotT + 0.4 && wideAt < duration - 5) {
  addShot({ t: Number(wideAt.toFixed(2)), dist: 560, yaw: 0.24, pitch: 0.14, roll: 0.04, fov: 42, trackX: 0.4, panBiasX: 0, panBiasY: -22, curve: 'snapOut' });
}
// terminal dive (final 6s, panBiasY <= -180)
const diveT = Math.max(lastShotT + 0.5, duration - 4.6);
addShot({ t: Number(diveT.toFixed(2)), dist: 255, yaw: -0.2, pitch: -0.03, roll: -0.05, fov: 40, trackX: 0.2, panBiasX: -40, panBiasY: -212, curve: 'whip' });
addShot({ t: Number((diveT + 0.9).toFixed(2)), dist: 246, yaw: 0.16, pitch: -0.01, roll: 0.03, fov: 41, trackX: 0.16, panBiasX: -30, panBiasY: -205, curve: 'float' });
// outro wides (excluded: t >= dur - 2.2)
shots.push({ t: Number(Math.max(lastShotT + 0.4, duration - 2.0).toFixed(2)), dist: 700, yaw: -0.18, pitch: 0.12, roll: -0.02, fov: 43, trackX: 0.25, panBiasX: 10, panBiasY: -35, curve: 'float' });
shots.push({ t: Number(Math.max(lastShotT + 0.75, duration - 0.9).toFixed(2)), dist: 790, yaw: -0.24, pitch: 0.15, roll: -0.02, fov: 44, trackX: 0.25, panBiasX: 10, panBiasY: -30, curve: 'float' });

// pacing fix: sort, ensure gaps 0.3..3.0 (drop jerks — never drop the ac pullback; insert fillers)
shots.sort((a, b) => a.t - b.t);
for (let pass = 0; pass < 40; pass++) {
  let changed = false;
  for (let i = 1; i < shots.length; i++) {
    const gap = shots[i].t - shots[i - 1].t;
    if (gap < 0.3) {
      const dropIdx = shots[i].pb ? i - 1 : i;
      shots.splice(dropIdx, 1); changed = true; i--;
    } else if (gap > MODE.fillGap && shots[i].t < duration - 2.0) {
      const mid = Number(((shots[i - 1].t + shots[i].t) / 2).toFixed(2));
      shots.splice(i, 0, { t: mid, dist: Math.round(218 + rng() * 40), yaw: Number(((rng() < 0.5 ? -1 : 1) * (MODE.yawMin + rng() * (MODE.yawMax - MODE.yawMin) * 0.8)).toFixed(2)), pitch: Number(((rng() - 0.5) * 0.1).toFixed(2)), roll: Number(((rng() - 0.5) * 0.12).toFixed(2)), fov: 40 + Math.round(rng() * 6), trackX: 0.92, panBiasX: 10 + Math.round(rng() * MODE.panSpread), panBiasY: Math.max(-12, Math.min(12, Math.round(-8 + rng() * MODE.panSpread))), curve: 'float' });
      changed = true;
    }
  }
  if (!changed) break;
  shots.sort((a, b) => a.t - b.t);
}
shots.forEach(s => { delete s.pb; });

// ---------- impacts ----------
// targets: body line starts, hero token t0s, liveReplace, terminal t0s
const targets = new Set();
for (const bl of bodyLines) targets.add(Number(Math.min(...bl.tokens.map(t => t.t0)).toFixed(2)));
for (const ln of LINES) for (const tk of (ln.tokens || [])) if (tk.hero >= 1.15) targets.add(Number(tk.t0.toFixed(2)));
if (lrInfo) targets.add(lrInfo.tReplaceAt);
const termT0 = Number((duration - 2.6).toFixed(2));
targets.add(termT0);
const targetList = [...targets].filter(t => t >= 0 && t <= duration - 0.3).sort((a, b) => a - b);
const impacts = [];
const maxImpacts = Math.min(MODE.maxImpacts, Math.max(5, targetList.length));
const stride = Math.max(1, Math.floor(targetList.length / maxImpacts));
for (let i = 0; i < targetList.length && impacts.length < maxImpacts; i += stride) {
  const frac = targetList[i] / duration;
  const s = Number((MODE.impactBase + frac * MODE.impactSlope + rng() * 0.06).toFixed(2));
  impacts.push({ t: targetList[i], s: Math.min(1.55, s) });
}
if (!impacts.length) impacts.push({ t: 1.0, s: 1.05 }, { t: duration * 0.5, s: 1.2 }, { t: duration - 2.6, s: 1.35 });

// glitch windows at the strongest impacts
const sortedImp = [...impacts].sort((a, b) => b.s - a.s);
const glitch = sortedImp.slice(0, MODE.glitch).map(im => ({ t0: Number(im.t.toFixed(2)), t1: Number((im.t + 0.2).toFixed(2)), strength: 0.82 + rng() * 0.13 }));

// ---------- final sanitize: guarantee no OVERLAP / over-length / degenerate tokens ----------
function sanitizeLines() {
  const nonBlank = LINES.filter(l => !l.blank && l.tokens && l.tokens.length);
  const cap = duration - 0.02;
  let prevEnd = 0;
  for (let i = 0; i < nonBlank.length; i++) {
    const ln = nonBlank[i];
    const next = nonBlank[i + 1];
    const nextStart = next ? Math.min(...next.tokens.map(t => t.t0)) : cap + 0.05;
    const lineCap = Math.min(cap, nextStart - 0.05);
    // 1. drop degenerate tokens (t1 <= t0)
    ln.tokens = ln.tokens.filter(t => t.t1 > t.t0);
    // 2. clamp ALL trailing tokens under lineCap (walk backward, no early break —
    //    inserted feature tokens can break time ordering)
    for (let k = ln.tokens.length - 1; k >= 0; k--) {
      const tk = ln.tokens[k];
      if (tk.t1 <= lineCap) continue;
      const minT1 = tk.t0 + 0.08;
      if (minT1 <= lineCap) tk.t1 = Number(lineCap.toFixed(2));
      else ln.tokens.splice(k, 1); // token can't fit — drop it
    }
    ln.tokens = ln.tokens.filter(t => t.t1 > t.t0);
    if (!ln.tokens.length) { ln.blank = true; ln.tokens = []; continue; }
    // 3. length fix: <= 42 total
    const len = () => (ln.indent || 0) + ln.tokens.reduce((s, t) => s + t.text.length, 0);
    let guard = 0;
    while (len() > 42 && guard++ < 12) {
      const t0 = ln.tokens[0];
      if (t0 && t0.color === 'kw' && t0.text.endsWith(' ')) { ln.tokens.shift(); continue; }
      const sep = ln.tokens.find(t => t.text.length >= 2 && t.text.trim() === '' || (t.text.length >= 3 && !/[A-Za-z0-9"]/.test(t.text)));
      if (sep) { sep.text = ' '; continue; }
      // drop last word token + its preceding separator
      const lastWordIdx = ln.tokens.map(t => /[A-Za-z"']/.test(t.text[0] || '') && t.color !== 'comment').lastIndexOf(true);
      if (lastWordIdx > 0) ln.tokens.splice(lastWordIdx - 1, 2);
      else if (lastWordIdx === 0) ln.tokens.splice(lastWordIdx, 1);
      else break;
    }
    prevEnd = Math.max(...ln.tokens.map(t => t.t1));
  }
  // drop lines that became blank markers in the middle of nonBlank logic
  for (const ln of LINES) if (ln.blank) { ln.tokens = []; }
  // snapIn recount + top-up (>= 2) on final tokens
  let snapCount = 0;
  for (const ln of LINES) for (const tk of (ln.tokens || [])) if (tk.snapIn) snapCount++;
  if (snapCount < 2) {
    for (const ln of nonBlank) {
      if (ln === LINES[0]) continue;
      const wts = (ln.tokens || []).filter(t => /[A-Za-z"']/.test((t.text || ' ')[0]) && t.color !== 'comment');
      const lw = wts[wts.length - 1];
      if (lw && !lw.snapIn) { lw.snapIn = true; snapCount++; if (snapCount >= 2) break; }
    }
  }
}
sanitizeLines();

// ---------- serialize ----------
const rawTitle = String(proj.title || 'song').replace(/\.(ts|js|py|go|rs|java|cpp|php|rb|swift|kt|txt)$/i, '');
const fileBase = (rawTitle.split(/[\[\(]/)[0].trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 42)) || 'song';
const fileTitle = `${fileBase}.${LANG.ext}`;
const slugTitle = fileTitle.replace(/'/g, "\\'");
const slugArtist = (proj.artist || 'Artist').replace(/'/g, "\\'");
const fnName = (proj.fnName || 'theSong').replace(/[^a-zA-Z0-9_]/g, '') || 'theSong';
const J = (v) => JSON.stringify(v);
const stripKeys = (s) => s.replace(/"([a-zA-Z_][a-zA-Z0-9_]*)":/g, '$1:').replace(/"color":/g, 'color:');

const out = `// AUTO-GENERATED choreography — lyric-studio-web (seed ${seed})
// Song: ${slugArtist} — ${slugTitle}
// Clip 0.00s-${duration.toFixed(2)}s @ ${fps}fps (bpm ${bpm.toFixed(1)})
export const META = {
  title: '${slugTitle}',
  artist: '${slugArtist}',
  author: '${WATERMARK}',
  brandTab: '${WATERMARK.toLowerCase().replace(/[^a-z0-9]/g, '') || 'studio'}.${LANG.ext}',
  fnName: '${fnName}',
  width: 1080,
  height: 1920,
  fps: ${fps},
  duration: ${duration.toFixed(2)},
  totalFrames: ${Math.round(duration * fps)},
  bpm: ${bpm.toFixed(2)},
  beatPhase: ${beatPhase.toFixed(3)},
  gitBumpAt: ${Number(lrInfo ? lrInfo.tReplaceAt : duration * 0.72).toFixed(2)},
  errorTimes: [${glitch.map(g => g.t0.toFixed(2)).join(', ')}],
  clearErrorAt: ${(duration - 0.6).toFixed(2)},
  fileIcon: '${LANG.icon}',
  langLabel: '${LANG.name}',
  tabIconCol: '${THEME.accent}',
  tab2IconCol: '${THEME.tab2}',
  accentCol: '${THEME.accent}',
  zoom: ${ZOOM},
  caretFlare: true,
  termTabs: ['PROBLEMS', 'OUTPUT', 'TERMINAL', 'DEBUG CONSOLE'],
  statusBarBg: '${THEME.statusBarBg}',
  statusBranchBg: 'rgba(0,0,0,0.18)',
  statusBarDarkText: ${THEME.statusDark},
  statusBranch: '\u2387 main*',
  moodShift: [${(duration * 0.7).toFixed(2)}, ${(duration * 0.85).toFixed(2)}],
  flareWindow: [${(duration * 0.6).toFixed(2)}, ${(duration * 0.68).toFixed(2)}, ${(duration * 0.8).toFixed(2)}, ${(duration * 0.9).toFixed(2)}],
  highlightWord: '',
  highlightAt: 9999,
  blurAmount: 0.6,
  monitorFx: 1.0,
  darkFx: 0.35,
  darkDesat: 0.0,
  camBold: 1.65,
  scrollKeepRow: 14,
  seed: ${seed},
};

export const PALETTE = {
  kw: '${THEME.kw}', fn: '${THEME.fn}', obj: '${THEME.obj}', strGold: '${THEME.strGold}', strGreen: '${THEME.strGreen}',
  teal: '${THEME.teal}', orange: '${THEME.orange}', danger: '${THEME.danger}', white: '#f1f5f9', punct: '#94a3b8',
  brGold: '${THEME.brGold}', brViolet: '${THEME.brViolet}', brCyan: '${THEME.brCyan}', comment: '#64748b', backing: '${THEME.strGold}',
  gutter: '#334155', gutterAct: '#94a3b8',
};

export const EXPLORER_FILES = [
  { indent: 1, icon: '\u25BE', iconCol: '${THEME.accent}', name: 'src', col: '#e2e8f0' },
  { indent: 2, icon: '${LANG.icon}', iconCol: '${LANG.iconCol}', name: META.title, col: '#ffffff', active: true, git: 'M' },
  { indent: 2, icon: '${LANG.icon}', iconCol: '${LANG.iconCol}', name: META.brandTab, col: '#94a3b8' },
  { indent: 1, icon: '{}', iconCol: '#fb923c', name: 'package.json', col: '#64748b' },
];

export const TERMINAL_LOGS = [
  { t0: ${(duration - 2.6).toFixed(2)}, t1: ${(duration - 2.25).toFixed(2)}, prefix: '~/song \u2192 ', pCol: '#2dd4bf', text: \`${LANG.run(fileTitle)}\`, col: '#ffffff' },
  { t0: ${(duration - 2.0).toFixed(2)}, t1: ${(duration - 1.6).toFixed(2)}, prefix: '\u2713 ', pCol: '#34d399', text: 'committed \u2014 0 errors', col: '#34d399' },
];

export const IMPACT_TIMES = ${J(impacts)};

export const ERROR_GLITCH_WINDOWS = ${J(glitch)};

export const RACK_FOCUS_WINDOWS = [
  { t0: 0.0, t1: 0.55, shift: 58.0, mode: 'intro' },
  { t0: ${(duration - 1.8).toFixed(2)}, t1: ${duration.toFixed(2)}, shift: 62.0, mode: 'outro' },
];

export const FLYOVER_TRANSITIONS = [];

const tok = (text, color, t0, t1, opts = {}) => ({ text, color, t0, t1, ...opts });

export const LINES = ${stripKeys(JSON.stringify(LINES))};

export const CAMERA_SHOTS = ${J(ZOOM === 1 ? shots : shots.map(s => ({ ...s, fov: Number((s.fov / ZOOM).toFixed(2)) })))};
`;

return out;

}
