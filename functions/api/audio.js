export async function onRequestGet({ request }) {
  const u = new URL(request.url).searchParams.get('url') || '';
  let target;
  try { target = new URL(u); } catch { return new Response('url tidak valid', { status: 400 }); }
  if (!/(^|\.)jaky\.dev$/.test(target.hostname) && !/(^|\.)googlevideo\.com$/.test(target.hostname)) {
    return new Response('host tidak diizinkan', { status: 403 });
  }
  const headers = { 'User-Agent': 'lyric-studio-web/1.0' };
  const range = request.headers.get('Range');
  if (range) headers.Range = range;
  const r = await fetch(target.toString(), { headers });
  const out = new Headers({
    'Content-Type': r.headers.get('Content-Type') || 'audio/mpeg',
    'Cache-Control': 'public, max-age=3600',
    'Access-Control-Allow-Origin': '*',
    'Accept-Ranges': 'bytes',
  });
  for (const h of ['Content-Length', 'Content-Range']) {
    const v = r.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(r.body, { status: r.status, headers: out });
}
