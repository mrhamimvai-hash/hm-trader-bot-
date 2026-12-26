import '@fontsource/anek-bangla/bengali-500.css'; import '@fontsource/anek-bangla/bengali-800.css'; import '@fontsource/anek-bangla/latin-500.css'; import '@fontsource/anek-bangla/latin-800.css';
import './ui/style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { drawIcons } from './ui/icons.js';
import { Recoil } from './ui/recoil.js';
import { createMatch, step, cameraOf, aimPoint, forward, weaponOf, rayPerson, eyeH, windowNear } from './sim/match.js';
import { canSee } from './sim/bots.js'; import { carOf, specOf } from './sim/cars.js';
import { createWorld } from './sim/world.js'; import { makeNav } from './sim/nav.js';
import { CHARS, WEAPONS, ITEMS } from './sim/config.js';
import { loadAssets, loadTown, file } from './view/assets.js'; import { buildRoamView } from './view/roamview.js'; import { createRoam, recentre, callCar, nearestStreet, FLEET } from './sim/roam.js'; import { TownMap } from './ui/townmap.js'; import { makeSky, makeSun } from './view/env.js'; import { buildWorldView } from './view/worldview.js';
import { Actors } from './view/actors.js'; import { Effects } from './view/fx.js'; import { Cars, carLight } from './view/cars.js'; import { StreetLife } from './view/streetlife.js'; import { Rooms } from './view/rooms.js'; import { QUALITY } from './view/quality.js';
import { Controls } from './ui/controls.js'; import { Hud, paintMap } from './ui/hud.js'; import * as audio from './ui/audio.js'; import { Birdsong } from './ui/birds.js';
import { t, setLang, getLang, translatePage } from './ui/lang.js'; import { fresh, finishMatch } from './ui/profile.js'; import { buildLobby, openPage, today, COIN } from './ui/lobby.js'; import { curtain, enter, openGift } from './ui/entry.js'; import { Online } from './net/online.js'; import { Party } from './net/party.js'; import { buildFriends, why } from './ui/friends.js'; import { Stage } from './view/stage.js'; import { applyLayout, clean, openEditor } from './ui/hudedit.js';

const $ = s => document.querySelector(s), HZ = 60, STEP = 1 / HZ, KEY = 'dw_battle_zone_v1';
const save = { char: 'neel', sens: 1, sound: true, quality: matchMedia('(pointer: coarse)').matches ? 'mid' : 'high', matches: 0, wins: 0, kills: 0, lang: 'bn', map: 'city', town: 0, hud: {}, p: fresh(today()) };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage is blocked: play without saving */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* same */ } if (state === 'lobby' && save.acc?.token) net.store(); };
if (!['city', 'village'].includes(save.map)) save.map = 'city'; if (!CHARS[save.char]) save.char = 'neel'; if (!QUALITY[save.quality]) save.quality = 'mid'; save.p = { ...fresh(today()), ...save.p }; save.hud = clean(save.hud); setLang(save.lang); translatePage();

let renderer, scene, camera, composer, sun, view, actors, fx, rooms, hud, controls, assets, world, quality, match = null, mode = 'squad', cars, life = null, watchYaw = null, state = 'load', marker = null, time = 0, acc = 0, last = 0, shake = 0, board, stage, still, eyeY = null, stepT = {}, endT = 0, built = null, ratio = 1, fine = 3, slow = 0, deadCam = 0, song;

// ---------------------------------------------------------------- friends and accounts
/** phones play together when this is the same: change it when the rules of a match or its messages change, not with every version */
const RULES = '0.12.1';
const net = new Online({ url: __SERVER__, version: RULES, save, keep, card: () => ({ char: save.char, skin: save.p.skin, rp: save.p.rp, xp: save.p.xp }), profile: () => ({ p: save.p, char: save.char, matches: save.matches, wins: save.wins, kills: save.kills }), on: heard });
let party = null, inside = false, pals, going = 0, lastGame = { n: 0, dead: false }; const roomPlays = () => net.room?.state === 'play';
function heard(what, data) {
  if (what === 'frame') return party?.frame(data); if (what === 'room') party?.take(data); if (what === 'call' && state !== 'play') pals?.ring(data);
  if (what === 'account' && data?.known && data.prof?.p) { const q = data.prof; save.p = { ...fresh(today()), ...q.p }; for (const k of ['matches', 'wins', 'kills']) save[k] = Number(q[k]) || 0; if (CHARS[q.char]) save.char = q.char; } if (what === 'account' && save.acc) { save.p.name = save.acc.name; keep(); if (state === 'lobby') pick(save.char); }
  if (!inside) return; pals.lists(); if (state === 'lobby') board.draw(); if (what === 'room' && data) follow(data);
}
/** the host has pressed start (or I come back into a match that is on): off we go */
function follow(r) {
  const me = r.state === 'play' && r.cast.people.find(p => p.id === net.id); if (!me || me.left || party?.n === r.cast.n || going === r.cast.n) return;
  if (r.back && r.host === net.id && r.cast.people.some(p => p.id !== net.id && !p.left && r.people.some(q => q.id === p.id && q.on))) return net.say({ t: 'yield' }); // I was the host and have lost the match: it lives on in a friend's phone
  going = r.cast.n; $('#panel').hidden = $('#page').hidden = $('#settings').hidden = $('#gift').hidden = $('#editbar').hidden = true; pals.close(); pals.quiet(); audio.unlock(); const box = $('#wait'); box.hidden = false; setTimeout(() => { if (built !== wanted()) { newWorld(); buildScene(); resize(); } box.hidden = true; going = 0; if (roomPlays() && net.room.cast.n === r.cast.n) begin(net.room); else if (state !== 'lobby') lobby(); }, 60);
}
document.addEventListener('visibilitychange', () => { if (!party) return; if (!document.hidden) party.wake(); else if (net.boss) net.say({ t: 'yield' }); });
const back = location.host === 'final-rush.local' ? 'finalrush://login' : location.origin + location.pathname;
/** back from the login page in the browser of the phone */
window.__login = code => { if (inside) net.login(code).then(() => { $('#page').hidden = true; if (state === 'lobby') lobby(); toast(t('একাউন্ট যোগ হয়েছে')); }, e => toast(why(e))); else dispatchEvent(new CustomEvent('login', { detail: code })); };

const fail = msg => { $('#load').hidden = false; $('#studio').classList.add('off'); $('#loadtext').textContent = msg; };
async function boot() {
  curtain(file('ui/cover.webp'), __VERSION__);
  const canvas = $('#view');
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { return fail(t('এই ব্রাউজারে 3D চলছে না। Chrome আপডেট করে আবার চেষ্টা করো।')); }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  camera = new THREE.PerspectiveCamera(62, 1, 0.08, 1500); controls = new Controls(document, canvas); hud = new Hud(); audio.setSound(save.sound); controls.sens = save.sens; controls.onRest = () => applyLayout(save.hud); applyLayout(save.hud); document.body.classList.toggle('touch', controls.touch);
  try { [assets, still] = await Promise.all([loadAssets(p => { $('#loadbar').style.width = p * 90 + '%'; $('#loadtext').textContent = `${t('গেম লোড হচ্ছে')} ${Math.round(p * 90)}%`; }), new THREE.TextureLoader().loadAsync(file('ui/stage.webp'))]); } catch (e) { console.error(e); return fail(t('ফাইল নামেনি। নেট দেখে পেজটা রিফ্রেশ করো।')); }
  await Promise.all([document.fonts.load('800 40px "Anek Bangla"', 'গ্রাম'), document.fonts.load('500 20px "Anek Bangla"', 'গ্রাম')]).catch(() => {});
  $('#loadtext').textContent = t('ম্যাপ সাজানো হচ্ছে'); await new Promise(r => setTimeout(r, 30));
  newWorld(); audio.engineFiles(Object.fromEntries(['bike', 'sport', 'diesel'].map(k => [k, file(`audio/engine_${k}.mp3`)]))); audio.birdFile(file('audio/birds.mp3')); audio.gunFiles(Object.fromEntries(audio.GUN_SOUNDS.map(k => [k, file(`audio/g_${k}.mp3`)]))); buildScene(); bindUi(); lobby(); { const code = /^#login=([\w-]+)$/.exec(location.hash)?.[1]; if (code) { history.replaceState(null, '', location.pathname + location.search); await net.login(code).catch(e => console.warn('login', e.why)); } } addEventListener('resize', resize); resize(); renderer.compile(scene, camera); $('#loadbar').style.width = '100%'; net.site().catch(() => {}); enter({ save, keep, play, net, why, back }).then(() => { inside = true; board.draw(); net.start(() => document.hidden, () => !!match); if (net.room) follow(net.room); }); requestAnimationFrame(n => { last = n; requestAnimationFrame(loop); });
}
let district = null, tmap, calls = 0; const wanted = () => (roomPlays() ? net.room.opts.map : mode === 'roam' ? 'roam' : save.map);
function newWorld() { built = wanted(); if (built === 'roam') { world = createRoam(district.town, district.town.towns[save.town] || district.town.towns[0]); song = new Birdsong(world); return; } world = createWorld(built === 'city' ? 'city' : 7); song = new Birdsong(world); if (world.parking) world.nav = makeNav(world); }
function buildScene() {
  scene?.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); view?.mask?.texture.dispose(); view?.mask?.depth.dispose(); quality = QUALITY[save.quality]; scene = new THREE.Scene(); makeSky(renderer, scene, assets.tex.sky); sun = makeSun(scene, quality); view = world.kind === 'roam' ? buildRoamView(scene, world, assets.tex, district, quality) : buildWorldView(scene, world, assets.tex, quality); actors = new Actors(scene, assets.people, quality.near); rooms = new Rooms(scene, world, assets.rooms, quality.shadowRange < 30 ? 24 : 34); fx = new Effects(scene, assets.tex); carLight(scene.userData.round, save.quality !== 'low'); cars = new Cars(scene, assets.cars); life = world.kind === 'roam' ? new StreetLife(scene, district.street, scene.userData.round) : null; if (view.mask) hud.img = paintMap(world, view.mask); composer = null; stage?.dispose(); stage = new Stage(assets.people, still, scene.environment, quality); ratio = Math.min(devicePixelRatio || 1, quality.ratio);
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(sharp()); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); fx.pu.h.value = h * ratio * 0.8; stage.resize(w, h);
  if (quality.bloom) { composer?.dispose(); const rt = new THREE.WebGLRenderTarget(w * ratio, h * ratio, { type: THREE.HalfFloatType, samples: 4 }); composer = new EffectComposer(renderer, rt); composer.setPixelRatio(ratio); composer.setSize(w, h); composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.16, 0.6, 1.1)); composer.addPass(new OutputPass()); } else composer = null;
}

// ---------------------------------------------------------------- lobby
const spot = { x: -1, z: 21 }, play = n => { audio.unlock(); audio.play(n); }, face = id => file(`ui/${id}.webp`);
const ctx = { save, keep, play, face, file, net, why, get mode() { return net.room ? net.room.opts.mode : mode; }, set mode(m) { if (net.room) net.say({ t: 'opts', opts: { ...net.room.opts, mode: m } }); else mode = m; }, get map() { return net.room ? net.room.opts.map : save.map; }, set map(m) { save.map = m; if (net.room) net.say({ t: 'opts', opts: { ...net.room.opts, map: m } }); }, get pals() { return pals; }, opts: () => ({ mode: mode === 'br' ? 'br' : 'squad', map: save.map }), note: s => toast(s), redraw: () => { if (state === 'lobby') board.draw(); }, signIn: async way => { location.href = await net.loginPage(way, back); }, signOut: async gone => { await (gone ? net.erase() : net.out()); const { lang, sens, sound, quality, hud, map } = save; localStorage.setItem(KEY, JSON.stringify({ lang, sens, sound, quality, hud, map })); location.reload(); }, canReturn: () => net.room?.cast && !(lastGame.n === net.room.cast.n && lastGame.dead), pick: id => pick(id), gift: () => openGift(save, keep, play, () => board.draw()), profile: tab => { play('ui'); openPage(ctx, tab, k => board.openPanel(k)); } };
function lobby() { if (party) { const me = match.players[0]; lastGame = { n: party.n, dead: !me.alive || match.phase === 'over' }; party.end(); party = null; } audio.engine(null); state = 'lobby'; match = null; marker = null; controls.enabled = false; controls.release(); document.exitPointerLock?.(); actors.clear(); cars.clear(); life?.clear(); $('#page').hidden = $('#panel').hidden = $('#editbar').hidden = true; fx.reset(); audio.air(0, 0); $('#hud').hidden = $('#result').hidden = $('#map').hidden = $('#tmap').hidden = true; $('#lobby').hidden = false; camera.position.set(spot.x, world.height(spot.x, spot.z) + 1.3, spot.z); camera.rotation.set(0, 0, 0); pick(save.char); }
function pick(id) { save.char = id; keep(); stage?.show(id, save.p.skin); board.draw(); }
function bindUi() {
  pals = buildFriends(ctx); board = buildLobby(ctx); addEventListener('purse', board.draw); { let x = null; const v = $('#view'); v.addEventListener('pointerdown', e => { x = state === 'lobby' ? e.clientX : null; }); addEventListener('pointermove', e => { if (x === null) return; stage.drag(e.clientX - x); x = e.clientX; }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { x = null; }); }
  $('#start').onclick = () => start(); $('#again').onclick = () => start(); $('#tolobby').onclick = lobby; $('#leave').onclick = e => { const b = e.target; if (b.dataset.sure) { clearTimeout(+b.dataset.sure); calm(b); lobby(); } else { b.textContent = t('সত্যিই বের হবে?'); b.dataset.sure = setTimeout(calm, 2500, b); } };
  $('#nick').oninput = e => { save.p.name = e.target.value.trim(); if (save.acc && save.p.name) save.acc.name = save.p.name; keep(); board.draw(); };
  const edit = () => { $('#settings').hidden = true; if (match) return; openEditor(save.hud, l => { save.hud = clean(l); keep(); }); hud.demo(); }; $('#m-hud').onclick = $('#edithud').onclick = edit;
  const speak = l => { save.lang = l; setLang(l); keep(); translatePage(); hud.last = {}; for (const b of $('#lset').children) b.classList.toggle('on', b.dataset.l === getLang()); for (const b of $('#qset').children) b.textContent = t(QUALITY[b.dataset.id].name); if (state === 'lobby') board.draw(); };
  for (const b of $('#lset').children) b.onclick = () => speak(b.dataset.l); $('#langs').onclick = () => speak(getLang() === 'bn' ? 'en' : 'bn');
  $('#opensettings').onclick = () => { play('ui'); $('#nick').value = save.p.name; $('#settings').hidden = false; }; $('#closesettings').onclick = () => { $('#settings').hidden = true; };
  for (const [id, q] of Object.entries(QUALITY)) { const b = document.createElement('button'); b.dataset.id = id; b.textContent = t(q.name); b.classList.toggle('on', id === save.quality); b.onclick = () => { save.quality = id; keep(); for (const o of $('#qset').children) o.classList.toggle('on', o === b); buildScene(); resize(); pick(save.char); }; $('#qset').append(b); }
  drawIcons();
  speak(save.lang); $('#sens').value = save.sens; $('#sens').oninput = e => { controls.sens = save.sens = +e.target.value; keep(); }; $('#sound').checked = save.sound; $('#sound').onchange = e => { save.sound = e.target.checked; audio.unlock(); audio.setSound(save.sound); keep(); };
  $('#mini').onclick = toggleMap; $('#closemap').onclick = toggleMap; $('#map canvas').onpointerdown = e => { const r = e.target.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * world.half * 2 - world.half, z = ((e.clientY - r.top) / r.height) * world.half * 2 - world.half; marker = marker && Math.hypot(marker.x - x, marker.z - z) < 9 ? null : { x, z, y: Math.max(0, world.height(x, z)) }; fx.mark(marker); audio.play('ui'); };
}
const calm = b => { delete b.dataset.sure; b.textContent = t('বের হও'); };
function toggleMap() { if (match?.mode === 'roam') return $('#tmap').hidden ? openTown() : tmap.close(); const m = $('#map'); m.hidden = !m.hidden; if (!m.hidden) { document.exitPointerLock?.(); controls.release(); } }

// ---------------------------------------------------------------- match
function start() {
  if (net.room) { if (roomPlays()) { net.say({ t: 'back' }); return; } if (net.boss) net.say({ t: 'start' }); return; }
  audio.unlock(); if (built === wanted() && built !== 'roam') return begin(); if (wanted() === 'roam') return visit();
  const box = $('#wait'); box.hidden = false; setTimeout(() => { newWorld(); buildScene(); resize(); box.hidden = true; begin(); }, 60); // the other map was chosen: build it first
}
/** off to the real district: load it the first time, stand somewhere, wait until what is close is built */
async function visit(at) {
  const box = $('#wait'), say = s => { box.textContent = s; }; if (!box.hidden) return; say(t('ময়মনসিংহ জেলা সাজানো হচ্ছে')); box.hidden = false; $('#tmap').hidden = true; await rest(60);
  try { district = await loadTown(); } catch (e) { console.error(e); say(t('ফাইল নামেনি। নেট দেখে আবার চেষ্টা করো।')); await rest(2200); box.hidden = true; say(t('ম্যাপ সাজানো হচ্ছে')); if (state !== 'lobby') lobby(); return; }
  mode = 'roam'; if (built !== 'roam') { newWorld(); buildScene(); resize(); } world.goTo(at || district.town.towns[save.town] || district.town.towns[0]); const all = Math.min(view.fill({ x: 0, y: 2, z: 0 }), 40); for (let left = all, n = 0; left > 0 && n < all; n++) { left = view.fill({ x: 0, y: 2, z: 0 }); if (n % 4 === 0) { say(`${t('ময়মনসিংহ জেলা সাজানো হচ্ছে')} ${Math.round((n / all) * 100)}%`); await rest(0); } }
  begin(); box.hidden = true; say(t('ম্যাপ সাজানো হচ্ছে'));
}
let toastT; /** a line over everything, for a moment */
function toast(s) { const e = $('#toast'); e.textContent = s; e.hidden = !s; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 3500); }
let toldMap = false; const rest = ms => new Promise(r => setTimeout(r, ms));
/** the real map: me and my marker are told to it in places of the district */
function openTown() { const me = match.players[0]; document.exitPointerLock?.(); controls.release(); tmap ||= new TownMap($('#tmap'), { close: () => tmap.close(), mark: p => { marker = p ? { x: p.x - world.ox, z: p.z - world.oz, y: Math.max(0, world.height(p.x - world.ox, p.z - world.oz)) } : null; fx.mark(marker); audio.play('ui'); }, go: (x, z) => { const s = nearestStreet(world.town, x, z); if (!s) return hud.note(t('কাছে কোনো রাস্তা নেই')); tmap.close(); visit(s); } }); tmap.open(world.town, { x: me.x + world.ox, z: me.z + world.oz, yaw: me.yaw }, marker && { x: marker.x + world.ox, z: marker.z + world.oz }); }
function begin(room) {
  party = null;   stage.dispose(); gunKills = {}; actors.clear(); cars.clear(); life?.clear(); fx.reset(); marker = null; watchYaw = null; eyeY = null; stepT = {}; acc = 0; shake = 0; recoil.clear(); endT = 0; deadCam = 0;
  const kind = room ? room.opts.mode : mode, roam = kind === 'roam'; match = room ? createMatch({ mode: 'br', squad: kind === 'squad' ? 4 : 1, bots: kind === 'squad' ? 19 : 9, seed: room.cast.seed, people: room.cast.people, me: room.cast.people.findIndex(p => p.id === net.id), world }) : createMatch({ mode: mode === 'training' || roam ? mode : 'br', traffic: quality.traffic, slow: quality.slow, folk: quality.folk, squad: mode === 'squad' ? 4 : 1, bots: mode === 'squad' ? 19 : 9, seed: (Math.random() * 1e9) | 0, char: save.char, name: save.p.name || t('খেলোয়াড়'), world }); if (!room) match.players[0].skin = save.p.skin; if (kind === 'training') match.players.slice(1).forEach((b, i) => { b.name = t('টার্গেট {0}', i + 1); }); for (const p of match.players) p.was = { x: p.x, y: p.y, z: p.z }; for (const c of match.cars) c.was = { x: c.x, y: c.y, z: c.z, yaw: c.yaw };
  if (room) party = new Party(net, match); $('#again').hidden = !!room; const me = match.players[0]; controls.yaw = me.yaw; controls.pitch = me.pitch; controls.crouch = controls.prone = controls.ads = controls.run = false; controls.once = {}; controls.enabled = true; document.body.classList.toggle('touch', controls.touch);
  state = 'play'; $('#lobby').hidden = $('#result').hidden = $('#settings').hidden = true; $('#hud').hidden = false; hud.reset(match);
  if (controls.touch) { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } else $('#view').requestPointerLock?.()?.catch?.(() => {});
  if (roam) { if (!toldMap) hud.note(t('ম্যাপে চাপ দিয়ে যেকোনো থানায় যাও, পাশেই পাঁচটা গাড়ি আছে'), 6000); toldMap = true; } else if (!(room && (room.back || lastGame.n === room.cast.n))) hud.note(t(kind !== 'training' ? (controls.touch ? 'লাফ বাটন চেপে প্লেন থেকে নামো' : 'Space চেপে প্লেন থেকে নামো') : 'টার্গেটে গুলি করো, পাশেই সব গান আছে'), 5000);
}
function finish(win) {
  if (state !== 'play') return; state = 'done'; const me = match.players[0]; controls.enabled = false; controls.release(); document.exitPointerLock?.(); save.matches++; save.kills += me.kills; if (win) save.wins++; const gain = finishMatch(save.p, { win, kills: me.kills, dealt: me.dealt, place: win ? 1 : me.place * (match.squad > 1 ? 2 : 1), shown: win ? 1 : me.place, squad: match.squad > 1, guns: Object.fromEntries(Object.entries(gunKills).filter(([k]) => WEAPONS[k])), time: match.time, mode: match.mode }, today()); keep(); $('#rgain').innerHTML = `${COIN}<b>+${gain.coins}</b> <span>+${gain.xp} XP</span>${gain.rp ? ` <span>${t('র‍্যাঙ্ক')} ${gain.rp > 0 ? '+' : ''}${gain.rp}</span>` : ''}`; audio.play(win ? 'win' : 'lose'); $('#map').hidden = true;
  const s = Math.round(match.time), r = $('#result'); r.hidden = false; r.classList.toggle('win', win); $('#rsmall').textContent = win ? t(match.squad > 1 ? 'তোমার দল শেষ পর্যন্ত টিকে গেছে' : 'শেষ পর্যন্ত টিকে গেছ') : match.squad > 1 ? t('তোমার দলের সবাই শেষ') : me.hitBy != null && match.time - me.lastHit < 6 ? t('{0} তোমাকে হারিয়েছে', match.players[me.hitBy].name) : t('জোন তোমাকে হারিয়েছে'); $('#rplace').textContent = win ? t('ফাইনাল জয়!') : t('{0} নম্বর', me.place); $('#rstats').innerHTML = [[me.kills, 'কিল'], [Math.round(me.dealt), 'ড্যামেজ'], [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 'টিকে ছিলে']].map(([a, b]) => `<div><b>${a}</b><span>${t(b)}</span></div>`).join('');
}

const lerp = (a, b, t) => a + (b - a) * t;
const pos = p => { const k = acc / STEP, w = p.was || p; return away({ x: lerp(w.x, p.x, k), y: lerp(w.y, p.y, k), z: lerp(w.z, p.z, k) }, p.off); };
/** what the host has put right is shown bit by bit */
const away = (q, o) => { if (o) { q.x += o.x; q.y += o.y; q.z += o.z; } return q; };
const ear = p => { const dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = Math.hypot(dx, dz), y = camera.rotation.y; return { d, pan: d < 0.5 ? 0 : (dx * Math.cos(y) - dz * Math.sin(y)) / d }; };

let gunKills = {}, edgeT = -9;
function handle(events) {
  const me = match.players[0];
  for (const e of events) {
    const p = e.id !== undefined ? match.players[e.id] : null, own = e.id === 0;
    switch (e.t) {
      case 'shot': { const a = actors.list.get(e.id), from = e.w !== 'fist' && a && p.weapons[p.cur] ? a.muzzle.clone() : new THREE.Vector3(p.x, p.y + 1.4, p.z); if (from.distanceTo(p) > 4) from.set(p.x, p.y + 1.4, p.z); if (own && me.scoped) { const f = forward(p.yaw, p.pitch); from.set(p.x + f.x * 1.2, p.y + eyeH(p) - 0.35 + f.y * 1.2, p.z + f.z * 1.2); } fx.shot(from, e, own); view.scare?.(p.x, p.z); audio.play(e.w === 'fist' ? 'fist' : 'gun-' + e.w, own ? { d: 0, pan: 0 } : ear(p)); if (e.w !== 'fist') song.scare(own ? 0 : ear(p).d); if (a) { a.kick = 1; if (e.w === 'fist') { a.punch(); } } if (own) { const k = WEAPONS[e.w].kick * (p.ads ? 0.75 : 1) * (p.crouch ? 0.8 : 1); recoil.add(k, controls.zoom); if (!me.scoped) shake = Math.min(1, shake + k * 9); } break; }
      case 'hit': if (e.by === 0 && !own) { hud.hit(e, project(e.at)); audio.play(e.head ? 'head' : 'hit'); } if (own) { const by = match.players[e.by]; audio.play('hurt'); shake = 0.6; hud.hurt(controls.yaw - Math.atan2(me.x - by.x, me.z - by.z)); } break;
      case 'kill': hud.kill(match, e); if (e.by === 0) { if (e.w && e.id !== 0) gunKills[e.w] = (gunKills[e.w] || 0) + 1; audio.play('kill'); hud.shout(t(e.head ? 'হেডশট! {0} কিল' : '{0} কিল', me.kills)); } break;
      case 'down': if (e.by !== null) hud.line(t('{0} ফেলে দিয়েছে {1}-কে', match.players[e.by].name, p.name), e.by === 0 || p.team === me.team); if (own) { audio.play('down'); shake = 1; } else if (p.team === me.team) { audio.play('down'); hud.note(t('{0} পড়ে গেছে, গিয়ে তোলো', p.name), 3000); } else if (e.by === 0) { audio.play('kill'); hud.shout(t('ফেলে দিয়েছ!')); } break;
      case 'up': if (p.team === me.team) { audio.play('up'); hud.note(own ? t('{0} তোমাকে তুলেছে', match.players[e.by].name) : t('{0} উঠে দাঁড়িয়েছে', p.name)); } break;
      case 'enter': case 'leave': audio.play('door', own ? undefined : ear(p)); if (own) controls.pedals.clear(); if (own && e.t === 'enter') { controls.ads = controls.crouch = controls.prone = controls.run = false; controls.yaw = match.cars.find(c => c.id === e.car).yaw; controls.pitch = -0.08; if (!controls.touch) hud.note(t('WASD চালাও, Space ব্রেক, F নামো'), 3500); } break;
      case 'crash': audio.play('crash', ear(e)); fx.puff(e.x, e.y, e.z, 10, [1, 0.75, 0.3, 1], { spread: 3, size: 0.06, life: 0.4, grav: 9 }); if (me.state === 'car' && carOf(match, me)?.hurt) shake = 1; break;
      case 'boom': audio.play('boom', ear(e)); song.scare(ear(e).d); view.scare?.(e.x, e.z); fx.boom(e.x, e.y, e.z); shake = Math.max(shake, 1 - ear(e).d / 40); break;
      case 'pickup': if (own) { audio.play('pickup'); hud.note(t('{0} পেলে', t(ITEMS[e.item])), 1300); } break;
      case 'load': audio.play('load-' + e.s, own ? undefined : ear(p)); break;
      case 'empty': if (own) { audio.play('empty'); hud.note(t('গুলি শেষ'), 900); } break;
      case 'land': audio.play('land', ear(p)); fx.puff(p.x, p.y + 0.1, p.z, 10, [0.5, 0.42, 0.3, 0.5], { up: 0.5, size: 0.35 }); if (own && e.first) hud.note(t('বাড়ির ভেতর গান খোঁজো'), 3000); break;
      case 'chute': case 'jump': audio.play('chute', ear(p)); break;
      case 'heal': if (own) audio.play('heal'); break;
      case 'skill': audio.play('skill', own ? undefined : ear(p)); if (own) hud.note(t(CHARS[e.char].skill), 1500); fx.puff(p.x, p.y + 1, p.z, 18, [...new THREE.Color(CHARS[e.char].color).toArray(), 0.8], { up: 1.2, grav: -1, size: 0.2, life: 0.8 }); break;
      case 'wall': audio.play('wall', ear(p)); break;
      case 'dropcall': if (match.mode !== 'training') { audio.play('drop'); hud.note(t('এয়ারড্রপ আসছে, ম্যাপে লাল বাক্স দেখো'), 4000); } break;
      case 'droplet': audio.play('chute', ear(e)); break;
      case 'splash': audio.play('splash', own ? undefined : ear(p)); fx.ripple(p.x, p.z, 2.6); fx.puff(p.x, 0.1, p.z, 22, [0.85, 0.92, 0.95, 0.6], { spread: 1.3, up: 2.6, size: 0.12, life: 0.7, grav: 7 }); if (own && !swum) { swum = true; hud.note(t('সাঁতার কাটছ, পানিতে গুলি করা যায় না'), 2500); } break;
      case 'dropland': audio.play('land', ear(e)); fx.puff(e.x, e.y + 0.2, e.z, 26, [0.5, 0.42, 0.3, 0.6], { spread: 3, up: 0.8, size: 0.7, life: 1.1, grav: 0.4 }); break;
      case 'dropopen': audio.play('open', own ? undefined : ear(p)); hud.line(t('{0} এয়ারড্রপ খুলেছে', p.name), p.team === me.team); break;
      case 'zone': if (e.shrinking) { audio.play('zone'); hud.note(t('জোন ছোট হচ্ছে, সাদা বৃত্তে যাও')); } break;
    }
  }
}
const MOTOR = { bike: ['bike', 0.7, 0.05], super: ['sport', 0.6, 0.042], jeep: ['diesel', 0.75, 0.05], pickup: ['diesel', 0.68, 0.045], amphi: ['diesel', 0.6, 0.055] };
/** the engine I sit on, or else the loudest one near me */
function motorSound(mine) { let best = mine, d = 0; if (!mine) { d = 70; for (const c of match.cars) if (!c.dead && MOTOR[c.kind] && (c.seats[0] !== null || c.ai)) { const q = Math.hypot(c.x - camera.position.x, c.z - camera.position.z); if (q < d) { d = q; best = c; } } } if (!best || best.dead) return audio.engine(null); const [name, idle, k] = MOTOR[best.kind], v = Math.abs(best.v), gas = best.inp?.mz ? 0.12 : 0; audio.engine(name, (mine ? 0.3 + Math.min(0.25, v * 0.015) + gas : 0.45) * (1 - d / 70) ** 2, idle + v * k + gas); }
const pv = new THREE.Vector3();
function project(p) { if (!p) return null; pv.set(p.x, p.y, p.z).project(camera); return pv.z > 1 ? null : { x: (pv.x * 0.5 + 0.5) * innerWidth, y: (-pv.y * 0.5 + 0.5) * innerHeight }; }

/** touch players get a gentle pull towards an enemy who is already near the crosshair */
function assist(me, dt) {
  if (!controls.wasTouch || !controls.touch || me.state !== 'ground' || !(controls.firing.size || me.ads) || weaponOf(me).melee) return; let best = null, bs = 0.13;
  for (const e of match.players) { if (e.team === me.team || !e.alive || e.state === 'plane' || Math.hypot(e.x - me.x, e.z - me.z) > 90) continue; const a = aimPoint(match, me, e), dy = Math.atan2(Math.sin(a.yaw - controls.yaw), Math.cos(a.yaw - controls.yaw)), dp = a.pitch - controls.pitch, s = Math.hypot(dy, dp); if (s < bs && canSee(match, me, e)) { bs = s; best = [dy, dp]; } }
  if (best) { const k = Math.min(1, dt * (me.scoped ? 2.5 : 7)); controls.yaw += best[0] * k; controls.pitch += best[1] * k * 0.8; }
}

function simulate(dt) {
  const me = match.players[0]; assist(me, dt); const kick = recoil.step(dt); controls.pitch = Math.min(1.3, controls.pitch + kick.pitch); controls.yaw += kick.yaw; acc += dt; let first = true;
  while (acc >= STEP) {
    acc -= STEP; const inp = first && me.alive && state === 'play' ? controls.read() : { ...held, yaw: controls.yaw, pitch: controls.pitch }; if (first) { const { mx, mz, fire, ads, crouch, prone, brake } = inp; held = { mx, mz, fire, ads, crouch, prone, brake }; if (inp.map) toggleMap(); if (inp.call && match.mode === 'roam' && me.state === 'ground' && !me.swim) { const c = callCar(match, FLEET[calls++ % FLEET.length]); hud.note(c ? t('{0} এসেছে', t(specOf(c).name)) : t('এখানে গাড়ি আসার রাস্তা নেই'), 1800); audio.play('ui'); } if (inp.swap) inp.slot = me.cur > 1 ? me.last || 0 : 1 - me.cur; first = false; } if (state !== 'play') { inp.mx = inp.mz = 0; inp.fire = false; }
    for (const p of match.players) { p.was.x = p.x; p.was.y = p.y; p.was.z = p.z; } for (const c of match.cars) Object.assign(c.was, { x: c.x, y: c.y, z: c.z, yaw: c.yaw }); handle(step(match, STEP, inp)); party?.step(STEP);
  }
  if (party) { const s = party.waiting ? 'বন্ধুদের জন্য অপেক্ষা' : party.stuck ? 'নেট দুর্বল, আবার জোড়া লাগছে' : ''; if (s !== party.told) { party.told = s; $('#line').textContent = s && t(s); $('#line').hidden = !s; } } else if (!$('#line').hidden) $('#line').hidden = true;
  if (match.mode === 'roam') { const d = recentre(match); if (d) { camera.position.x -= d.x; camera.position.z -= d.z; if (marker) { marker.x -= d.x; marker.z -= d.z; } actors.clear(); fx.reset(); fx.mark(marker); } if (world.edge) { world.edge = false; if (time - edgeT > 4) { edgeT = time; hud.note(t('ময়মনসিংহ জেলা এখানেই শেষ')); } } }
  for (const p of match.players) { // a step is heard when a foot comes down; nobody hears people who are not drawn, except me in my own scope
    if (p.swim) { const k = p.id + 'w', v = Math.hypot(p.vx, p.vz); if ((stepT[k] = (stepT[k] ?? 0.3) - dt * (v > 1 ? 1 : 0.45)) <= 0) { stepT[k] = 0.62; const f = v > 1 ? 0.75 : 0; fx.ripple(p.x + p.vx / (v || 1) * f, p.z + p.vz / (v || 1) * f, v > 1 ? 1.5 : 1.1); if (v > 1) { fx.puff(p.x - p.vx / v * 0.9, 0.05, p.z - p.vz / v * 0.9, 5, [0.85, 0.92, 0.95, 0.5], { spread: 0.5, up: 1.1, size: 0.09, life: 0.5, grav: 7 }); audio.play('stroke', p.id === 0 ? { d: 5, pan: 0 } : ear(p)); } } continue; }
    if (!p.alive || p.down || p.state !== 'ground' || !p.grounded) continue; const v = Math.hypot(p.vx, p.vz), a = actors.list.get(p.id), n = a?.root.visible ? a.gait.steps : (stepT[p.id + 'd'] = (stepT[p.id + 'd'] || 0) + v * dt / 1.6) | 0; if (n === stepT[p.id]) continue; const quiet = stepT[p.id] === undefined || v < 1; stepT[p.id] = n; if (quiet) continue;
    audio.play('step', p.id === 0 ? { d: v < 3 ? 14 : 6, pan: 0 } : ear(p)); if (p.y < -0.05 && match.world.floor(p.x, p.z, p.y) < -0.05) { fx.ripple(p.x, p.z, 0.9); fx.puff(p.x, 0.04, p.z, 4, [0.85, 0.92, 0.95, 0.5], { spread: 0.6, up: 1.2, size: 0.08, life: 0.45, grav: 7 }); audio.play('stroke', p.id === 0 ? { d: 10, pan: 0 } : ear(p)); } else if (v > 5) fx.puff(p.x, p.y + 0.05, p.z, 2, [0.5, 0.42, 0.3, 0.25], { spread: 0.4, up: 0.3, size: 0.25, grav: 0.4 });
  }
  if (state === 'play' && !endT && match.mode === 'br' && (match.phase === 'over' || !match.players.some(p => p.team === me.team && p.alive))) endT = me.alive ? 1.6 : 2.2;
  if (endT > 0 && (endT -= dt) <= 0) finish(match.winTeam === me.team);
}
/** whom the camera follows: me, or after I am out, a mate who is still playing */
const star = () => { const me = match.players[0]; return me.alive || deadCam < 2 ? me : match.players.find(p => p.team === me.team && p.alive) || me; };
const carPose = c => { const k = acc / STEP, w = c.was || c; return away({ x: lerp(w.x, c.x, k), y: lerp(w.y, c.y, k), z: lerp(w.z, c.z, k), yaw: w.yaw + Math.atan2(Math.sin(c.yaw - w.yaw), Math.cos(c.yaw - w.yaw)) * k }, c.off); };
/** somebody of the street; the road lies a little higher than the ground */
const manPose = p => { const q = carPose(p); q.y += world.roadDist(q.x, q.z) > 0 ? 0 : 0.03; return q; };
const rideOf = p => { const c = carOf(match, p), g = cars.get(c.id); return { kind: c.kind, yaw: carPose(c).yaw, pitch: g.rotation.x, roll: g.rotation.z, seat: c.seats.indexOf(p.id), wheel: g.userData.ring, car: g, at: specOf(c).seats[c.seats.indexOf(p.id)] }; };
let held = {}, swum = false;

function placeCamera(dt) {
  const me = match.players[0], q = pos(me), yaw = controls.yaw, pitch = controls.pitch; let fov = 62; me.scoped = false;
  const w = star();
  if (!me.alive && w !== me) { // watching a mate from behind
    deadCam += dt; const s = pos(w), c = w.state === 'car', to = c ? carOf(match, w).yaw : w.yaw; watchYaw = watchYaw === null ? to : watchYaw + Math.atan2(Math.sin(to - watchYaw), Math.cos(to - watchYaw)) * Math.min(1, dt * 4); const v = orbit(s, watchYaw, -0.16, c ? 6.5 : 4.2, w.down ? 1 : 1.7); camera.position.set(v.x, v.y, v.z); camera.rotation.set(-0.16, watchYaw, 0, 'YXZ'); fov = 62;
  } else if (!me.alive) { deadCam += dt; const a = me.yaw + deadCam * 0.25, x = q.x + Math.sin(a) * 4.5, z = q.z + Math.cos(a) * 4.5; camera.position.set(x, Math.max(world.height(x, z) + 0.6, q.y + 2.6), z); camera.lookAt(q.x, q.y + 0.6, q.z); }
  else if (me.state === 'car') {
    const c = carOf(match, me), a = carPose(c); if (performance.now() - controls.lookT > 900 && Math.abs(c.v) > 1.5) { const k = Math.min(1, dt * 2.6); controls.yaw += Math.atan2(Math.sin(a.yaw - controls.yaw), Math.cos(a.yaw - controls.yaw)) * k; controls.pitch += (-0.08 - controls.pitch) * k; }
    const tilt = pitch - 0.14, v = orbit(a, yaw, tilt, 6.4, 1.9); camera.position.set(v.x, v.y, v.z); camera.rotation.set(tilt, yaw, 0, 'YXZ'); fov = 62 + Math.abs(c.v) * 0.7; eyeY = null; shake = Math.max(shake, Math.abs(c.v) * 0.008);
  } else if (me.state !== 'ground') { const f = forward(yaw, pitch), d = me.state === 'plane' ? 30 : 7.5, y = me.state === 'plane' ? 5 : 1.6; camera.position.set(q.x - f.x * d, Math.max(q.y + y - f.y * d, Math.max(0, world.height(q.x - f.x * d, q.z - f.z * d)) + 0.7), q.z - f.z * d); camera.rotation.set(pitch, yaw, 0, 'YXZ'); fov = 68; eyeY = null; }
  else {
    eyeY = eyeY === null ? q.y : lerp(eyeY, q.y, Math.min(1, dt * 22)); const sp = weaponOf(me), ghost = { ...me, x: q.x, y: eyeY, z: q.z }; crouchK += ((me.crouch ? 1 : 0) - crouchK) * Math.min(1, dt * 12); proneK += ((me.prone ? 1 : 0) - proneK) * Math.min(1, dt * 9); adsK += ((me.ads ? 1 : 0) - adsK) * Math.min(1, dt * 14); ghost.crouch = ghost.prone = false; vaultK += ((me.vault ? Math.sin(Math.PI * me.vault.t) : 0) - vaultK) * Math.min(1, dt * 20); ghost.y -= 0.45 * crouchK + 0.42 * proneK + 0.85 * vaultK; const a = cameraOf(match, ghost, yaw, pitch, false), b = cameraOf(match, ghost, yaw, pitch, true);
    camera.position.set(lerp(a.x, b.x, adsK), lerp(a.y, b.y, adsK), lerp(a.z, b.z, adsK)); camera.rotation.set(pitch, yaw, 0, 'YXZ'); me.scoped = !!(me.ads && sp.scope && adsK > 0.7); fov = me.scoped ? 17 : lerp(62, 46, adsK); const v = Math.hypot(me.vx, me.vz); if (v > 7) fov += 6;
  }
  camera.fov = me.scoped ? fov : lerp(camera.fov < 30 ? fov : camera.fov, fov, Math.min(1, dt * 14)); camera.updateProjectionMatrix(); controls.zoom = Math.min(1, camera.fov / 62); shake = Math.max(0, shake - dt * 3.2); if (shake > 0 && !me.scoped) { camera.rotation.z += Math.sin(time * 71) * shake * 0.008; camera.rotation.x += Math.sin(time * 93) * shake * 0.004; } $('#hud').classList.toggle('scoped', me.scoped);
}
let crouchK = 0, proneK = 0, adsK = 0, vaultK = 0; const recoil = new Recoil();
/** a camera spot behind something, `up` metres above it, that never goes through walls or the ground */
function orbit(q, yaw, pitch, d, up) { const f = forward(yaw, pitch), h = match.world.raycast(q.x, q.y + up, q.z, -f.x, -f.y, -f.z, d + 0.3), k = Math.max(0.4, Math.min(d, h.t - 0.3)), x = q.x - f.x * k, z = q.z - f.z * k; return { x, y: Math.max(q.y + up - f.y * k, world.height(x, z) + 0.35, 0.3), z }; }

function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000, dt = Math.min(0.1, raw); last = t; if (document.hidden || window.__dw.manual) return; time += dt; frame(dt); adapt(raw);
}
function frame(dt) {
  if (match) {
    simulate(dt); if (!match) return; const me = match.players[0]; placeCamera(dt); camera.updateMatrixWorld(); cars.sync(match, carPose, dt, fx, camera.position); life?.sync(match, carPose, manPose, dt, camera.position, forward(camera.rotation.y, 0)); const near = camera.position.distanceTo(pv.set(me.x, me.y + 1.2, me.z)) < 0.75;
    actors.sync(match.players, { pos, car: rideOf, ground: (x, z, y) => Math.max(-1.15, world.groundAt(x, z, y)), eye: camera.position, hide: me.scoped || (near && me.alive && me.state !== 'car') ? 0 : -1 }, dt, match.time); fx.eye = camera.position; fx.update(match, dt, time, camera); const w = star(), c = pos(w), jeep = carOf(match, me);
    const f = forward(w === me ? controls.yaw : camera.rotation.y, 0); sun.userData.follow(c, f); view.update(time, w.state === 'ground' || w.state === 'car' ? c : camera.position, camera.position); rooms.update(camera.position, time); scene.fog.density = lerp(view.fog || (world.kind === 'city' ? 0.0034 : 0.0042), view.fog || 0.0017, Math.min(1, Math.max(0, camera.position.y - 25) / 90)); audio.air(me.state === 'fall' ? 1 : me.state === 'chute' ? 0.4 : jeep ? Math.abs(jeep.v) * 0.012 : 0, me.state === 'plane' ? 1 : jeep ? 0 : Math.max(0, ...match.drops.map(d => (d.s < 330 ? 0.7 - Math.hypot(d.x + d.dx * d.s - camera.position.x, 70, d.z + d.dz * d.s - camera.position.z) / 330 : 0))), 1); motorSound(jeep);
    let hot = false; if (me.alive && !me.down && me.state === 'ground') { const cam = cameraOf(match, me), wall = match.world.raycast(cam.x, cam.y, cam.z, cam.f.x, cam.f.y, cam.f.z, 150); hot = match.players.some(p => p.team !== me.team && p.alive && p.state !== 'plane' && rayPerson(p, cam.x, cam.y, cam.z, cam.f, wall.t)); }
    const sp = weaponOf(me); hud.running = controls.run; hud.climb = me.state === 'ground' && me.grounded && !!windowNear(match, me); hud.team(match, w, headOf); hud.update(match, w, dt, marker, hot, sp.spread * (sp.pellets > 1 ? 1 : me.ads ? 0.1 : 1) * (Math.hypot(me.vx, me.vz) > 2 ? 1.35 : 1) + me.heat * 0.02);
  } else stage.frame(dt, time);
  const l = camera.position, ground = Math.max(0, world.height(l.x, l.z)); audio.birds(song.step(dt, { x: l.x, z: l.z, up: Math.max(0, l.y - ground - 3), car: match?.players[0].state === 'car', on: !!match }));
  if (quiet) return; if (renderer.getPixelRatio() !== sharp()) resize(); renderer.toneMapping = match ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = match ? 1 : 1.12; if (!match) return renderer.render(stage.scene, stage.camera); composer ? composer.render() : renderer.render(scene, camera);
}
const headOf = p => { const q = pos(p); return project({ x: q.x, y: q.y + (p.down ? 0.8 : p.state === 'car' ? 1.5 : 2.05), z: q.z }); };
/** Eagle's skill: a red marker over enemies, visible through walls */
/** the lobby is one person before a picture: every point of the screen is used there */
const sharp = () => (match ? ratio : Math.min(devicePixelRatio || 1, fine));
/** lower the resolution when a phone cannot keep up */
function adapt(raw) { if (raw > 0.5) return; slow = slow * 0.97 + (raw > 0.034 ? 1 : 0) * 0.03; if (slow > 0.72 && !match && fine > 1.2) { fine = Math.min(fine, devicePixelRatio || 1) - 0.4; slow = 0; return resize(); } if (slow > 0.72 && match && ratio > 0.65 && !window.__dw?.fixed) { ratio = Math.max(0.65, ratio - 0.2); slow = 0; resize(); } }

/** hooks for test/smoke.mjs: it steps the game itself instead of waiting for a slow software renderer */
window.__dw = { manual: false, net, get party() { return party; }, render() { renderer.render(scene, camera); }, get match() { return match; }, get state() { return state; }, get controls() { return controls; }, get camera() { return camera; }, get cars() { return cars; }, get stage() { return stage; }, get song() { return song; }, get world() { return world; }, get view() { return view; }, get life() { return life; }, get scene() { return scene; }, birds: audio.birdState, guns: audio.gunState, get motor() { return audio.engineState(); }, get info() { return renderer.info.render; }, start(m) { mode = m; start(); }, visit, frame(dt, draw) { time += dt; quiet = !draw; frame(dt); quiet = false; } };
let quiet = false;
/** the back button of a phone; true when it closed or asked something here */
window.__back = () => { for (const [box, button] of [['#call', '#cno'], ['#gift', '#gclose'], ['#editbar', '#eexit'], ['#panel', '#pclose'], ['#settings', '#closesettings'], ['#page', '#pagex'], ['#map', '#closemap'], ['#tmap', '#tclose'], ['#result', '#tolobby']]) if (!$(box).hidden) { $(button).click(); return true; } if (state === 'play') { $('#leave').click(); return true; } return false; };
boot();
