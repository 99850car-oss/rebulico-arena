// Interface/HUD — match overlay: name/health bars above fighters (blue = you and allies, red = enemies),
// your ammo and special charge, floating damage numbers (pooled), mode status (timer, score, remaining,
// crystals), alerts (gas, countdowns), boss bar, ability dock and FPS. Compact so it never covers the arena.
import * as THREE from 'three';

const _v = new THREE.Vector3();

const ICON = {
  special: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l3.6 8.2 8.9.8-6.7 5.9 2 8.7L16 22l-7.8 4.6 2-8.7L3.5 12l8.9-.8z" fill="#ffd23f" stroke="#1d1424" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  secondary: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4l10 4v7c0 7-5 11-10 13C11 26 6 22 6 15V8z" fill="#ffa23a" stroke="#1d1424" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  ultimate: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M18 3L7 18h8l-2 11 12-16h-8z" fill="#c77dff" stroke="#1d1424" stroke-width="2.2" stroke-linejoin="round"/></svg>',
  lock: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="8" y="14" width="16" height="12" rx="3" fill="#8a96a8" stroke="#1d1424" stroke-width="2.2"/><path d="M11 14v-3a5 5 0 0110 0v3" fill="none" stroke="#1d1424" stroke-width="2.4"/></svg>',
};

export class HUD {
  constructor(root) {
    this.root = root;
    this.layer = el('div', 'hud-layer', root);
    this.tags = new Map();
    this.numbers = [];
    for (let i = 0; i < 48; i++) {
      const d = el('div', 'dmg', this.layer);
      d.style.display = 'none';
      this.numbers.push({ el: d, active: false, t: 0, x: 0, y: 0, z: 0, dx: 0 });
    }
    this.toastEl = el('div', 'toast', root);
    this.toastTimer = 0;
    this.status = el('div', 'mode-status', root);
    this.statusTitle = el('div', 'ms-title', this.status);
    this.statusRow = el('div', 'ms-row', this.status);
    this.statusLines = el('div', 'ms-lines', this.status);
    this.alert = el('div', 'ms-alert', root);
    this.bossBar = el('div', 'boss-bar', root);
    el('span', 'boss-name', this.bossBar).textContent = 'TROMBAZORD';
    this.bossFill = el('i', '', el('div', 'boss-track', this.bossBar));
    this.bossBar.hidden = true;
    this.fpsEl = document.getElementById('fps');
    this.fpsAcc = 0; this.fpsFrames = 0;
    this.dock = null;
  }

  /** @param relation 'player' | 'ally' | 'enemy' | 'neutral' */
  addFighter(f, relation, heightFn) {
    if (f.def.id === 'boss') return; // the boss has its own bar
    const tag = el('div', `tag tag-${relation}`, this.layer);
    const name = el('div', 'tag-name', tag); name.textContent = f.name;
    const bar = el('div', 'tag-bar', tag);
    const lag = el('div', 'tag-lag', bar);
    const fill = el('div', 'tag-fill', bar);
    const shield = el('div', 'tag-shield', bar);
    const hp = el('div', 'tag-hp', bar);
    const badge = el('div', 'tag-badge', tag);
    let ammo = null, superBar = null;
    if (relation === 'player' && f.def.ammo.max > 0) {
      ammo = el('div', 'tag-ammo', tag);
      for (let i = 0; i < f.def.ammo.max; i++) el('div', 'ammo-seg', ammo).appendChild(document.createElement('i'));
      superBar = el('div', 'tag-super', tag); el('i', '', superBar);
    }
    if (f.def.structure && f.def.id !== 'turret') { name.textContent = ''; tag.classList.add('tag-small'); }
    this.tags.set(f.id, { f, tag, fill, lag, hp, ammo, shield, superBar, badge, lagValue: 1, lastHp: -1, heightFn, hidden: false });
  }

  removeFighter(id) { const t = this.tags.get(id); if (t) { t.tag.remove(); this.tags.delete(id); } }
  setHidden(id, hidden) { const t = this.tags.get(id); if (t) t.hidden = hidden; }

  buildDock(f) {
    this.dock?.remove();
    this.dockFighter = f;
    this.dock = el('div', 'dock', this.root);
    const slot = (cls, key, icon, label) => {
      const d = el('div', `ab ${cls}`, this.dock);
      d.title = label;
      const ring = el('div', 'ab-ring', d);
      el('div', 'ab-icon', ring).innerHTML = icon;
      const cd = el('div', 'ab-cd', ring);
      el('kbd', 'ab-key', d).textContent = key;
      el('span', 'ab-label', d).textContent = label;
      return { d, ring, cd };
    };
    this.abSuper = slot('ab-special', 'Espaço', ICON.special, f.def.special.name);
    this.abSec = slot('ab-shield', 'E', ICON.secondary, f.def.secondary.name);
    this.abUlt = slot(`ab-ult ${f.ultUnlocked ? '' : 'locked'}`, 'Q', f.ultUnlocked ? ICON.ultimate : ICON.lock, f.ultUnlocked ? f.def.ultimate.name : 'Suprema (nível 7)');
  }

  removeAll() {
    for (const t of this.tags.values()) t.tag.remove();
    this.tags.clear();
    for (const n of this.numbers) { n.active = false; n.el.style.display = 'none'; }
    this.dock?.remove(); this.dock = null; this.dockFighter = null;
    this.status.hidden = true; this.alert.classList.remove('show'); this.bossBar.hidden = true;
    this.toastEl.classList.remove('show');
  }

  damageNumber(x, z, amount, kind, height = 2.1) {
    const n = this.numbers.find((q) => !q.active) ?? this.numbers[0];
    n.active = true; n.t = 0; n.x = x; n.y = height; n.z = z; n.dx = (Math.random() - 0.5) * 30;
    n.el.textContent = kind === 'heal' ? `+${amount}` : amount;
    n.el.className = `dmg dmg-${kind}`;
    n.el.style.display = 'block';
  }

  toast(text, seconds = 1.2, cls = '') {
    this.toastEl.textContent = text;
    this.toastEl.className = `toast show ${cls}`;
    this.toastTimer = seconds;
  }

  setStatus(s) {
    if (!s) { this.status.hidden = true; return; }
    this.status.hidden = false;
    this.statusTitle.textContent = s.title;
    let row = '';
    if (s.timer !== undefined) row += `<span class="ms-timer">${fmtTime(s.timer)}</span>`;
    if (s.score) row += `<span class="ms-score"><b class="blue">${s.score.blue}</b><i>x</i><b class="red">${s.score.red}</b></span>`;
    if (s.remaining !== undefined) row += `<span class="ms-remaining">${s.remaining}</span>`;
    if (row !== this.lastRow) { this.statusRow.innerHTML = row; this.lastRow = row; }
    let lines = (s.lines ?? []).join(' · ');
    if (document.body.classList.contains('touch-on')) lines = lines.replace('Teste ataques, especial (Espaço), E e Q', 'Toque em ATK para mirar sozinho · arraste para mirar');
    if (lines !== this.lastLines) { this.statusLines.textContent = lines; this.lastLines = lines; }
    if (s.alert) { this.alert.textContent = s.alert; this.alert.classList.add('show'); } else this.alert.classList.remove('show');
    if (s.boss) { this.bossBar.hidden = false; this.bossFill.style.width = `${(Math.max(0, s.boss.hp) / s.boss.maxHp * 100).toFixed(1)}%`; }
  }

  update(dt, camera, w, h) {
    // name tags shrink with the screen on short phones (same factor as the touch controls)
    const ts = document.body.classList.contains('touch-on') ? Math.max(0.62, Math.min(1, h / 390)) : 1;
    const sc = ts < 1 ? ` scale(${ts.toFixed(3)})` : '';
    for (const t of this.tags.values()) {
      const f = t.f;
      if (!f.alive || t.hidden) { t.tag.style.display = 'none'; continue; }
      t.tag.style.display = '';
      _v.set(f.pos.x, (t.heightFn ? t.heightFn() : 2.2) + (f.height ?? 0), f.pos.z).project(camera);
      const sx = (_v.x * 0.5 + 0.5) * w, sy = (-_v.y * 0.5 + 0.5) * h;
      t.tag.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)${sc} translate(-50%, -100%)`;
      const k = f.hp / f.maxHp;
      if (f.hp !== t.lastHp) { t.fill.style.width = `${(k * 100).toFixed(1)}%`; t.hp.textContent = Math.ceil(f.hp); t.lastHp = f.hp; }
      t.lagValue = t.lagValue > k ? Math.max(k, t.lagValue - dt * 0.6) : k;
      t.lag.style.width = `${(t.lagValue * 100).toFixed(1)}%`;
      t.tag.classList.toggle('immune', f.invulnTimer > 0);
      t.shield.style.width = f.shield.hp > 0 ? `${Math.min(100, (f.shield.hp / f.maxHp) * 100).toFixed(1)}%` : '0%';
      const badge = f.power > 0 ? `◆${f.power}` : f.carried > 0 ? `✦${f.carried}` : '';
      if (badge !== t.lastBadge) { t.badge.textContent = badge; t.badge.style.display = badge ? '' : 'none'; t.lastBadge = badge; }
      if (t.ammo) {
        const af = f.ammoFloat;
        const segs = t.ammo.children;
        for (let i = 0; i < segs.length; i++) {
          const fk = Math.max(0, Math.min(1, af - i));
          segs[i].firstChild.style.width = `${(fk * 100).toFixed(0)}%`;
          segs[i].classList.toggle('full', fk >= 1);
        }
        t.superBar.firstChild.style.width = `${(f.superCharge * 100).toFixed(1)}%`;
        t.superBar.classList.toggle('ready', f.superCharge >= 1);
      }
    }

    for (const n of this.numbers) {
      if (!n.active) continue;
      n.t += dt;
      if (n.t > 0.9) { n.active = false; n.el.style.display = 'none'; continue; }
      _v.set(n.x, n.y + n.t * 1.2, n.z).project(camera);
      const sx = (_v.x * 0.5 + 0.5) * w + n.dx * n.t, sy = (-_v.y * 0.5 + 0.5) * h;
      const s = n.t < 0.12 ? 0.6 + (n.t / 0.12) * 0.7 : 1.3 - Math.min(0.3, (n.t - 0.12) * 1.2);
      n.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(2)})`;
      n.el.style.opacity = n.t > 0.6 ? String(1 - (n.t - 0.6) / 0.3) : '1';
    }

    const f = this.dockFighter;
    if (f && document.body.classList.contains('touch-on')) {
      this.tb ??= { sp: document.querySelector('.astick.special'), sec: document.querySelector('.tbtn.sec'), ult: document.querySelector('.astick.ultimate'), fire: document.querySelector('.astick.fire') };
      const { sp, sec, ult } = this.tb;
      if (sp) { sp.style.setProperty('--p', `${(f.superCharge * 100).toFixed(0)}%`); sp.classList.toggle('ready', f.superCharge >= 1); }
      if (sec) { sec.style.setProperty('--p', `${((1 - f.secondaryCooldown / f.def.secondary.cooldown) * 100).toFixed(0)}%`); sec.classList.toggle('ready', f.secondaryCooldown <= 0); }
      if (this.tb.fire) this.tb.fire.style.setProperty('--p', `${(Math.min(1, f.ammoFloat / f.def.ammo.max) * 100).toFixed(0)}%`);
      if (ult) { ult.classList.toggle('locked', !f.ultUnlocked); ult.style.setProperty('--p', f.ultUnlocked ? `${((1 - f.ultCooldown / f.def.ultimate.cooldown) * 100).toFixed(0)}%` : '100%'); ult.classList.toggle('ready', f.ultUnlocked && f.ultCooldown <= 0); }
    }
    if (f) {
      this.abSuper.ring.style.setProperty('--p', `${(f.superCharge * 100).toFixed(1)}%`);
      this.abSuper.d.classList.toggle('ready', f.superCharge >= 1 && f.alive);
      this.abSuper.cd.textContent = f.superCharge >= 1 ? '' : `${Math.floor(f.superCharge * 100)}%`;
      const sc = f.def.secondary, active = f.shield.hp > 0 || f.status.invis > 0 || f.status.harden > 0;
      this.abSec.ring.style.setProperty('--p', `${((1 - f.secondaryCooldown / sc.cooldown) * 100).toFixed(1)}%`);
      this.abSec.d.classList.toggle('ready', f.secondaryCooldown <= 0 && f.alive);
      this.abSec.d.classList.toggle('active', active);
      this.abSec.cd.textContent = f.secondaryCooldown > 0 ? Math.ceil(f.secondaryCooldown) : '';
      if (f.ultUnlocked) {
        const u = f.def.ultimate;
        this.abUlt.ring.style.setProperty('--p', `${((1 - f.ultCooldown / u.cooldown) * 100).toFixed(1)}%`);
        this.abUlt.d.classList.toggle('ready', f.ultCooldown <= 0 && f.alive);
        this.abUlt.cd.textContent = f.ultCooldown > 0 ? Math.ceil(f.ultCooldown) : '';
      }
    }

    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.classList.remove('show'); }
    this.fpsAcc += dt; this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      if (this.fpsEl) this.fpsEl.textContent = `${this.fps} FPS`;
      this.fpsAcc = 0; this.fpsFrames = 0;
    }
  }

  activeNumbers() { return this.numbers.filter((n) => n.active).length; }
}

export function fmtTime(s) { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

export function el(tag, cls, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent?.appendChild(e);
  return e;
}
