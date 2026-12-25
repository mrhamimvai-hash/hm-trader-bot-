const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** the buttons for driving: to the side, forward; the brake goes backwards once the car stands */
const PEDALS = { left: [-1, 0], right: [1, 0], gas: [0, 1], brake: [0, -1] };
/** touch, mouse and keyboard, all turned into one input object for the rules */
export class Controls {
  constructor(root, canvas) {
    this.touch = matchMedia('(pointer: coarse)').matches; this.canvas = canvas; this.yaw = 0; this.pitch = 0; this.sens = 1; this.zoom = 1; this.keys = new Set(); this.once = {}; this.stick = { x: 0, y: 0 }; this.firing = new Set(); this.pedals = new Map(); /* finger -> left, right, gas or brake */ this.lookT = 0; this.ads = false; this.crouch = this.prone = this.run = false; this.enabled = false; this.wasTouch = this.touch;
    addEventListener('keydown', e => { if (!this.enabled) return; const k = e.code; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(k)) e.preventDefault(); if (e.repeat) return; this.keys.add(k); const a = { Space: 'jump', KeyR: 'reload', KeyH: 'heal', KeyG: 'wall', KeyQ: 'skill', KeyF: 'pickup', KeyM: 'map', Tab: 'map', KeyV: 'call' }[k]; if (a) this.press(a); if (k === 'Digit1') this.once.slot = 0; if (k === 'Digit2') this.once.slot = 1; if (k === 'KeyC') this.kneel(); if (k === 'KeyZ' || k === 'KeyX') this.lie(); if (k === 'ShiftLeft') this.dash(); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.release());
    canvas.addEventListener('mousedown', e => { if (!this.enabled || this.touch) return; if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.()?.catch?.(() => {}); return; } if (e.button === 0) this.firing.add('mouse'); if (e.button === 2) this.ads = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.firing.delete('mouse'); if (e.button === 2 && !this.touch) this.ads = false; }); addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { // the first move after the mouse is caught is a jump from where it was on the screen, not a look around
      if (document.pointerLockElement !== canvas) { this.held = false; return; } const x = e.movementX, y = e.movementY; if (!x && !y) return; const first = !this.held; this.held = true; if (first && Math.hypot(x, y) > 80) return; if (this.enabled) this.look(x * 0.0022, y * 0.0022);
    });
    addEventListener('wheel', () => { if (this.enabled) this.once.swap = true; }, { passive: true });
    this.bindTouch(root);
  }
  press(a) { this.once[a] = true; if (a === 'jump') this.crouch = this.prone = false; }
  /** sit down or stand up; from the ground up to one knee */
  kneel() { this.run = false; this.crouch = this.prone || !this.crouch; this.prone = false; }
  /** lie down, and the second time up to one knee */
  lie() { this.run = false; this.prone = !this.prone; this.crouch = true; }
  /** keep running without the stick; a second time, or the stick pulled back, stops it */
  dash() { this.run = !this.run; if (this.run) this.crouch = this.prone = false; }
  look(dx, dy) { this.lookT = performance.now(); const k = this.sens * this.zoom; this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k, -1.3, 1.3); }
  release() { this.keys.clear(); this.firing.clear(); this.pedals.clear(); this.stick.x = this.stick.y = 0; if (!this.touch) this.ads = false; }
  bindTouch(root) {
    const pad = root.querySelector('#pad'), knob = root.querySelector('#knob'), base = root.querySelector('#base'), looks = new Map(); let id = null, ox = 0, oy = 0; const R = 52;
    const drag = (e, el) => { looks.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
    const move = e => { const l = looks.get(e.pointerId); if (!l) return; this.look((e.clientX - l[0]) * 0.0058, (e.clientY - l[1]) * 0.0048); l[0] = e.clientX; l[1] = e.clientY; };
    pad.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return; this.touch = this.wasTouch = true; e.preventDefault();
      if (e.clientX < innerWidth * 0.42 && id === null && !root.querySelector('#hud.driver')) { id = e.pointerId; ox = e.clientX; oy = e.clientY; base.style.left = ox + 'px'; base.style.top = oy + 'px'; base.style.right = base.style.bottom = 'auto'; base.classList.add('on'); try { pad.setPointerCapture(id); } catch { /* pointer already gone */ } } else drag(e, pad);
    });
    pad.addEventListener('pointermove', e => { if (e.pointerId !== id) return move(e); let x = e.clientX - ox, y = e.clientY - oy; const d = Math.hypot(x, y), m = Math.min(1, R / (d || 1)); x *= m; y *= m; this.stick.x = x / R; this.stick.y = y / R; knob.style.transform = `translate(${x}px,${y}px)`; });
    const end = e => { looks.delete(e.pointerId); if (e.pointerId === id) { id = null; this.stick.x = this.stick.y = 0; knob.style.transform = ''; base.classList.remove('on'); this.onRest?.(); } }; pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); if (a === 'fire') { this.firing.add(e.pointerId); drag(e, b); } else if (PEDALS[a]) { this.pedals.set(e.pointerId, a); try { b.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } } else if (a === 'ads') this.ads = !this.ads; else if (a === 'crouch') this.kneel(); else if (a === 'prone') this.lie(); else if (a === 'run') this.dash(); else if (a === 'slot0' || a === 'slot1') this.once.slot = +a[4]; else this.press(a); });
      b.addEventListener('pointermove', PEDALS[a] ? e => { // the thumb slides from one arrow to the other without being lifted
        if (!this.pedals.has(e.pointerId)) return; const o = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-act]'); if (!o || !PEDALS[o.dataset.act] || o.dataset.act === this.pedals.get(e.pointerId)) return; this.pedals.set(e.pointerId, o.dataset.act); this.lightPedals(root); } : move); const up = e => { b.classList.remove('down'); this.firing.delete(e.pointerId); if (this.pedals.delete(e.pointerId)) this.lightPedals(root); looks.delete(e.pointerId); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
  }
  lightPedals(root) { const on = new Set(this.pedals.values()); for (const b of root.querySelectorAll('.pedal')) b.classList.toggle('down', on.has(b.dataset.act)); }
  /** what is pressed now; one-off presses are handed out once */
  read() {
    const k = this.keys, ax = (a, b) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0); let mx = ax('KeyD', 'KeyA') + this.stick.x, mz = ax('KeyW', 'KeyS') - this.stick.y; for (const a of new Set(this.pedals.values())) { mx += PEDALS[a][0]; mz += PEDALS[a][1]; } const o = this.once; this.once = {}; if (this.run && mz < -0.35) this.run = false; if (this.run && Math.hypot(mx, mz) < 0.35) mz = 1;
    return { mx: clamp(mx, -1, 1), mz: clamp(mz, -1, 1), yaw: this.yaw, pitch: this.pitch, fire: this.firing.size > 0, ads: this.ads, brake: k.has('Space'), crouch: this.crouch || k.has('ControlLeft'), prone: this.prone, ...o };
  }
}
