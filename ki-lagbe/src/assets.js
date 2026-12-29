import { files, headers } from './assets.gen.js';
const cache = new Map();
export function serveAsset(req) {
  const path = new URL(req.url).pathname, f = Object.hasOwn(files, path) && files[path];
  const h = new Headers();
  for (const [prefix, set] of headers) if (path.startsWith(prefix)) for (const k in set) h.set(k, set[k]);
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405, headers: h });
  if (!f) { h.set('content-type', 'text/plain; charset=utf-8'); return new Response('পাতাটা পাওয়া যায়নি', { status: 404, headers: h }); }
  h.set('content-type', f.type); h.set('etag', f.etag);
  if (!h.has('cache-control')) h.set('cache-control', 'no-cache');
  // Cloudflare পথে ছোট করে পাঠালে etag এর আগে W/ বসায়
  if ((req.headers.get('if-none-match') || '').replace(/^W\//, '') === f.etag) return new Response(null, { status: 304, headers: h });
  if (!cache.has(path)) cache.set(path, Uint8Array.from(atob(f.data), c => c.charCodeAt(0)));
  return new Response(req.method === 'HEAD' ? null : cache.get(path), { headers: h });
}
