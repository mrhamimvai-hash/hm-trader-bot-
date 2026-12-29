// public/ এর সব ফাইল সার্ভারের কোডের ভেতরে ভরে src/assets.gen.js বানায়
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname } from 'node:path';
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.xml': 'application/xml; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const files = {};
for (const f of readdirSync('public', { recursive: true, withFileTypes: true })) {
  if (!f.isFile() || f.name === '_headers') continue;
  const path = `${f.parentPath}/${f.name}`, data = readFileSync(path), ext = extname(f.name);
  if (!TYPE[ext]) throw new Error('অজানা ফাইল: ' + path);
  // গুগলের মালিকানা যাচাইয়ের ফাইলটা .html সহ হুবহু নামে লাগে
  const url = path.replace(/^public/, '').replace(/\/index\.html$/, '/').replace(/(?<!^\/google\w+)\.html$/, '');
  files[url] = { type: TYPE[ext], etag: `"${createHash('sha256').update(data).digest('hex').slice(0, 20)}"`, data: data.toString('base64') };
}
// _headers: "/*" সবার জন্য, "/fonts/*" শুধু ওই ফোল্ডারের জন্য
const headers = [];
for (const line of readFileSync('public/_headers', 'utf8').split('\n')) {
  if (line.startsWith('/')) headers.push([line.trim().replace(/\*$/, ''), {}]);
  else if (line.trim()) { const i = line.indexOf(':'); headers.at(-1)[1][line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
}
writeFileSync('src/assets.gen.js', `export const files = ${JSON.stringify(files)};\nexport const headers = ${JSON.stringify(headers)};\n`);
