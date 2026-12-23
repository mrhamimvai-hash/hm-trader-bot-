// Packs dist/ into one offline page: dist/DEAT-WISH-Battle-Zone.html
import fs from 'node:fs'; import path from 'node:path';
const D = 'dist', TYPE = { webp: 'image/webp', glb: 'model/gltf-binary', woff2: 'font/woff2', png: 'image/png' }, uri = f => `data:${TYPE[f.split('.').pop()]};base64,${fs.readFileSync(path.join(D, f)).toString('base64')}`;
let html = fs.readFileSync(`${D}/index.html`, 'utf8'); const css = html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1], js = html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1];
const style = fs.readFileSync(`${D}/${css}`, 'utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\([^)]*\)/g, '').replace(/url\(["']?\.\/([^)"']+\.woff2)["']?\)/g, (_, f) => `url(${uri('assets/' + f)})`);
const files = {}; for (const d of ['tex', 'models']) for (const f of fs.readdirSync(`${D}/${d}`)) files[`${d}/${f}`] = uri(`${d}/${f}`);
const code = fs.readFileSync(`${D}/${js}`, 'utf8').replace(/<\/script/gi, '<\\/script');
html = html.replace(/<script type="module"[^>]*><\/script>/, '').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${style}</style>`).replace(/<link rel="manifest"[^>]*>/, '').replace('href="icon.png"', () => `href="${uri('icon.png')}"`).replace('</body>', () => `<script>window.__FILES=${JSON.stringify(files)}</script><script type="module">${code}</script></body>`);
fs.writeFileSync(`${D}/DEAT-WISH-Battle-Zone.html`, html); console.log((html.length / 1e6).toFixed(1) + ' MB');
