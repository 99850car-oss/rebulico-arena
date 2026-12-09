// Core/Input — raw keyboard/mouse state. Converted to simulation commands by the PlayerController.
// Uses physical key codes (KeyW...) so WASD works on any keyboard layout.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, ndcX: 0, ndcY: 0, left: false, right: false, inside: false };
    this.pressed = []; // edge events consumed once per frame: {type:'leftDown'|'rightDown'|'rightUp'|'escape'}
    this.enabled = true;
    this.handlers = [];

    const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); this.handlers.push([target, type, fn, opts]); };
    on(window, 'keydown', (e) => {
      if (e.code === 'Escape') { this.pressed.push({ type: 'escape' }); e.preventDefault(); return; }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.push({ type: 'key', code: e.code });
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.code); this.pressed.push({ type: 'keyUp', code: e.code }); });
    on(window, 'blur', () => this.releaseAll());
    on(document, 'visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    on(canvas, 'pointermove', (e) => this.updatePointer(e));
    on(canvas, 'pointerdown', (e) => {
      this.updatePointer(e);
      canvas.setPointerCapture?.(e.pointerId);
      if (e.button === 0) { this.mouse.left = true; this.pressed.push({ type: 'leftDown' }); }
      if (e.button === 2) { this.mouse.right = true; this.pressed.push({ type: 'rightDown' }); }
    });
    on(canvas, 'pointerup', (e) => {
      this.updatePointer(e);
      if (e.button === 0) this.mouse.left = false;
      if (e.button === 2 && this.mouse.right) { this.mouse.right = false; this.pressed.push({ type: 'rightUp' }); }
    });
    on(canvas, 'pointerleave', () => { this.mouse.inside = false; });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
  }

  updatePointer(e) {
    const r = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - r.left;
    this.mouse.y = e.clientY - r.top;
    this.mouse.ndcX = (this.mouse.x / r.width) * 2 - 1;
    this.mouse.ndcY = -(this.mouse.y / r.height) * 2 + 1;
    this.mouse.inside = true;
  }

  releaseAll() {
    if (this.keys.has('Space')) this.pressed.push({ type: 'keyCancel', code: 'Space' });
    this.keys.clear();
    if (this.mouse.right) this.pressed.push({ type: 'rightCancel' });
    this.mouse.left = this.mouse.right = false;
  }

  /** Movement vector in screen-aligned world axes (camera never rotates, so W = -Z). */
  moveVector() {
    let x = 0, z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    const l = Math.hypot(x, z);
    return l > 0 ? { x: x / l, z: z / l } : { x: 0, z: 0 };
  }

  consume() { const p = this.pressed; this.pressed = []; return p; }

  dispose() { for (const [t, type, fn, opts] of this.handlers) t.removeEventListener(type, fn, opts); this.handlers = []; }
}
