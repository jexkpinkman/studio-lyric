export async function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams.get('query') || '';
  if (!q.trim()) return Response.json({ status: false, msg: 'query kosong' }, { status: 400 });
  const r = await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(q), {
    headers: { 'User-Agent': 'lyric-studio-web/1.0' },
  });
  const j = await r.json().catch(() => []);
  const hit = Array.isArray(j) ? j.find((x) => x.syncedLyrics) || j[0] : null;
  if (!hit) return Response.json({ status: false, msg: 'lirik tidak ketemu' }, { status: 404 });
  return Response.json({ status: true, result: { trackName: hit.trackName, artistName: hit.artistName, duration: hit.duration, syncedLyrics: hit.syncedLyrics || '', plainLyrics: hit.plainLyrics || '' } });
}
