const UA = { 'User-Agent': 'lyric-studio-web/1.0' };

function clean(s) {
  return String(s || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:official|lyric|audio|video|music|visualizer|hd|4k)[^)]*\)/gi, ' ')
    .replace(/\b(?:official\s+(?:music\s+)?(?:video|audio|lyric\s+video)|lyric\s+video|music\s+video|visualizer|audio\s+only)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function search(q) {
  const r = await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(q), { headers: UA });
  const j = await r.json().catch(() => []);
  return Array.isArray(j) ? j : [];
}

export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  const raw = params.get('query') || '';
  const wantDur = Number(params.get('duration')) || 0;
  if (!raw.trim()) return Response.json({ status: false, msg: 'query kosong' }, { status: 400 });

  // Query dari shim bisa membawa nama channel/label (mis. SUMERIAN) yang
  // membuat pencarian LRCLIB kosong. Coba varian bersih berurutan.
  const base = clean(raw);
  const parts = base.split(/\s+[-–—]\s+/).map((s) => s.trim()).filter(Boolean);
  const variants = [];
  const add = (v) => { v = clean(v); if (v && !variants.includes(v)) variants.push(v); };
  if (parts.length >= 2) {
    add(parts[0] + ' ' + parts.slice(1).join(' '));
    add(parts.slice(1).join(' ') + ' ' + parts[0]);
  }
  add(base.replace(/\s+[-–—]\s+/g, ' '));
  let words = base.replace(/\s+[-–—]\s+/g, ' ').split(' ');
  while (words.length > 2) { words = words.slice(0, -1); add(words.join(' ')); }
  if (parts.length >= 2) add(parts.slice(1).join(' '));

  let rows = [];
  for (const v of variants) {
    rows = await search(v);
    if (rows.some((x) => x.syncedLyrics)) break;
  }
  const synced = rows.filter((x) => x.syncedLyrics);
  const hit = (synced.length ? synced : rows).slice().sort((a, b) => {
    if (!wantDur) return 0;
    return Math.abs((a.duration || 0) - wantDur) - Math.abs((b.duration || 0) - wantDur);
  })[0] || null;
  if (!hit) return Response.json({ status: false, msg: 'lirik tidak ketemu, tempel manual di tahap 03' }, { status: 404 });
  return Response.json({ status: true, result: { trackName: hit.trackName, artistName: hit.artistName, duration: hit.duration, syncedLyrics: hit.syncedLyrics || '', plainLyrics: hit.plainLyrics || '' } });
}
