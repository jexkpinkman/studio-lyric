export async function onRequestGet({ request }) {
  const params = new URL(request.url).searchParams;
  const q = params.get('query') || '';
  const wantDur = Number(params.get('duration')) || 0;
  if (!q.trim()) return Response.json({ status: false, msg: 'query kosong' }, { status: 400 });
  const r = await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(q), {
    headers: { 'User-Agent': 'lyric-studio-web/1.0' },
  });
  const j = await r.json().catch(() => []);
  const rows = Array.isArray(j) ? j : [];
  const synced = rows.filter((x) => x.syncedLyrics);
  // Pilih lirik yang durasinya paling dekat dengan rekaman yang diunduh,
  // supaya tidak kena versi lain (intro beda = lirik geser dari awal).
  const hit = (synced.length ? synced : rows).slice().sort((a, b) => {
    if (!wantDur) return 0;
    return Math.abs((a.duration || 0) - wantDur) - Math.abs((b.duration || 0) - wantDur);
  })[0] || null;
  if (!hit) return Response.json({ status: false, msg: 'lirik tidak ketemu' }, { status: 404 });
  return Response.json({ status: true, result: { trackName: hit.trackName, artistName: hit.artistName, duration: hit.duration, syncedLyrics: hit.syncedLyrics || '', plainLyrics: hit.plainLyrics || '' } });
}
