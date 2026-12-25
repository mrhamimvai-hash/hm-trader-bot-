// The server on this computer: PG=postgres://... node dev.mjs [port]. Its login page takes any name instead of asking Google.
import { makeServer } from './lib/app.js';
const port = +process.argv[2] || 5600, s = makeServer({ url: process.env.PG, check: async b => ({ way: b.way, sub: String(b.proof), name: b.proof }), site: { login: ['google', 'facebook'] } });
const [api] = s.listeners('request'); s.removeAllListeners('request');
s.on('request', (q, r) => { if (q.url.startsWith('/login.html')) { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(`<form><input name=n><button>go</button></form><script>const u=new URL(location),q=k=>u.searchParams.get(k);document.forms[0].onsubmit=async e=>{e.preventDefault();const r=await(await fetch('/api/server',{method:'POST',body:JSON.stringify({a:'code',way:q('way'),challenge:q('c'),proof:document.forms[0].n.value})})).json();location=q('back')+'#login='+r.code}</script>`); } api(q, r); });
s.listen(port, '127.0.0.1', () => console.log('server on ' + port));
