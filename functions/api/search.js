export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams.get('query') || '';
  if (!q.trim()) return Response.json({ status: false, msg: 'query kosong' }, { status: 400 });
  if (!env.JAKY_KEY) return Response.json({ status: false, msg: 'JAKY_KEY belum dipasang' }, { status: 500 });
  const r = await fetch('https://api.jaky.dev/v1/search/youtube?query=' + encodeURIComponent(q) + '&limit=20', {
    headers: { 'x-jaky-key': env.JAKY_KEY },
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.status) return Response.json(j || { status: false, msg: 'Jaky tidak balas JSON' }, { status: r.status });
  const raw = Array.isArray(j.result) ? j.result : (j.result && j.result.results) || j.results || [];
  const results = raw.map((x) => ({
    id: x.id || x.videoId || '',
    title: x.title || '',
    channel: x.author || x.channel || x.uploader || '',
    duration: x.durationSeconds || x.duration || 0,
    source: 'youtube',
    url: x.url || (x.id ? 'https://www.youtube.com/watch?v=' + x.id : ''),
    thumbnail: x.thumbnailUrl || x.thumbnail || '',
  })).filter((x) => x.title);
  return Response.json({ status: true, via: 'jaky', results });
}
