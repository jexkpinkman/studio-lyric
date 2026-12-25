export async function onRequestGet({ request }) {
  const u = new URL(request.url).searchParams.get('url') || '';
  let target;
  try { target = new URL(u); } catch { return new Response('url tidak valid', { status: 400 }); }
  if (!/(^|\.)jaky\.dev$/.test(target.hostname) && !/(^|\.)googlevideo\.com$/.test(target.hostname)) {
    return new Response('host tidak diizinkan', { status: 403 });
  }
  const r = await fetch(target.toString(), { headers: { 'User-Agent': 'lyric-studio-web/1.0' } });
  return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'audio/mpeg', 'Cache-Control': 'public, max-age=3600' } });
}
