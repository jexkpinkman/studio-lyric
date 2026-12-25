export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams.get('query') || '';
  if (!q.trim()) return Response.json({ status: false, msg: 'query kosong' }, { status: 400 });
  if (!env.JAKY_KEY) return Response.json({ status: false, msg: 'JAKY_KEY belum dipasang' }, { status: 500 });
  const r = await fetch('https://api.jaky.dev/v1/download/play?query=' + encodeURIComponent(q), {
    headers: { 'x-jaky-key': env.JAKY_KEY },
  });
  const j = await r.json().catch(() => null);
  return Response.json(j || { status: false, msg: 'Jaky tidak balas JSON' }, { status: r.status });
}
