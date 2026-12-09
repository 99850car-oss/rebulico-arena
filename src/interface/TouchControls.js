// Interface/TouchControls — mobile controls following the arena-shooter convention:
//  • left half of the screen: floating movement joystick (appears where the thumb lands)
//  • bottom-right: attack stick — drag to aim (trajectory shown), release to fire; quick tap = auto-aim
//  • special stick next to it (same gesture, glows when charged), ultimate (Q) and secondary (E) buttons
//  • pause button top-left. Only shown on touch devices.

const DEAD = 0.22;

export class TouchControls {
  constructor(root) {
    this.enabled = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.move = { x: 0, z: 0 };
    this.aiming = null;       // {kind:'fire'|'special'|'ultimate', x, z, k}
    this.events = [];
    this.el = document.createElement('div');
    this.el.className = 'touch';
    this.el.hidden = true;
    this.el.innerHTML = `
      <div class="move-zone" data-zone="move"></div>
      <div class="float-stick" hidden><i></i></div>
      <div class="astick fire" data-kind="fire"><span class="ring"></span><i></i><b>ATK</b></div>
      <div class="astick special" data-kind="special"><span class="ring"></span><i></i><b>ESP</b></div>
      <div class="astick ultimate" data-kind="ultimate"><span class="ring"></span><i></i><b>Q</b></div>
      <button class="tbtn sec" data-btn="secondary" aria-label="Habilidade E"><span class="ring"></span><b>E</b></button>
      <button class="tbtn tpause" data-btn="pause" aria-label="Pausa">II</button>`;
    root.appendChild(this.el);
    this.bindMove();
    for (const s of this.el.querySelectorAll('.astick')) this.bindAimStick(s);
    for (const b of this.el.querySelectorAll('.tbtn')) b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.events.push({ type: b.dataset.btn }); });
    if (this.enabled) document.body.classList.add('touch-on');
    this.fit();
    window.addEventListener('resize', () => this.fit());
  }

  /** Controls are sized for a 390 px tall screen and shrink on shorter ones (down to 62%) so the
   *  buttons never run off the bottom edge; exposed as --ts for the CSS and used for drag radii. */
  fit() {
    this.ts = Math.max(0.62, Math.min(1, window.innerHeight / 390));
    document.documentElement.style.setProperty('--ts', this.ts.toFixed(4));
  }

  /** Floating joystick: centre where the finger first touches the left half of the screen. */
  bindMove() {
    const zone = this.el.querySelector('.move-zone'), stick = this.el.querySelector('.float-stick'), knob = stick.querySelector('i');
    let id = null, cx = 0, cy = 0, R = 56;
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId; zone.setPointerCapture(id);
      R = 56 * this.ts;
      cx = e.clientX; cy = e.clientY;
      stick.hidden = false;
      stick.style.left = `${cx}px`; stick.style.top = `${cy}px`;
      knob.style.transform = '';
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > R) { // the base follows the thumb when dragged far (like most mobile shooters)
        cx += (dx / l) * (l - R); cy += (dy / l) * (l - R);
        stick.style.left = `${cx}px`; stick.style.top = `${cy}px`;
        dx = e.clientX - cx; dy = e.clientY - cy;
      }
      const k = Math.min(1, Math.hypot(dx, dy) / R);
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const n = Math.hypot(dx, dy) || 1;
      this.move = k > 0.15 ? { x: (dx / n) * Math.min(1, k * 1.25), z: (dy / n) * Math.min(1, k * 1.25) } : { x: 0, z: 0 };
    });
    const end = (e) => { if (e.pointerId !== id) return; id = null; stick.hidden = true; this.move = { x: 0, z: 0 }; };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  /** Aim sticks: drag = aim (indicator), release = use it; a tap uses auto-aim. */
  bindAimStick(el) {
    const kind = el.dataset.kind, knob = el.querySelector('i');
    // A real finger tap always wobbles a few pixels: it only counts as a drag (manual aim) after
    // DRAG_PX of travel; a short touch that stayed within TAP_PX is always a tap (auto-aim).
    const DRAG_PX = 22, TAP_PX = 30, TAP_MS = 320;
    let id = null, cx = 0, cy = 0, moved = false, R = 46, t0 = 0, maxL = 0;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId; el.setPointerCapture(id);
      const r = el.getBoundingClientRect();
      cx = e.clientX; cy = e.clientY; moved = false; t0 = performance.now(); maxL = 0;
      this.aiming = null;
      R = (kind === 'fire' ? 58 : 46) * this.ts;
      el.classList.add('held');
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - cx, dy = e.clientY - cy, l = Math.hypot(dx, dy), k = Math.min(1, l / R);
      maxL = Math.max(maxL, l);
      if (!moved && l < DRAG_PX) return; // still a tap: no aim line, no knob movement
      knob.style.transform = `translate(${(dx / (l || 1)) * k * R * 0.7}px, ${(dy / (l || 1)) * k * R * 0.7}px)`;
      if (l >= DRAG_PX) { moved = true; this.aiming = { kind, x: dx / l, z: dy / l, k: Math.min(1, Math.max(0.15, (l - DRAG_PX * 0.5) / (R * 1.6))) }; }
      else if (moved && k < DEAD) this.aiming = { kind, cancel: true };
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; knob.style.transform = ''; el.classList.remove('held');
      const a = this.aiming;
      this.aiming = null;
      const quickTap = performance.now() - t0 < TAP_MS && maxL < TAP_PX;
      if (!moved || quickTap) this.events.push({ type: kind, auto: true });
      else if (a && !a.cancel && a.kind === kind) this.events.push({ type: kind, aim: a });
      // dragged back to the centre and released = cancelled
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  show(v) {
    this.el.hidden = !(v && this.enabled);
    if (!v) { this.move = { x: 0, z: 0 }; this.aiming = null; this.events.length = 0; this.el.querySelector('.float-stick').hidden = true; }
  }

  consume() { const e = this.events; this.events = []; return e; }
}
