// Core/App — owns the renderer, input, audio, save/profile, the menus and the current match.
// One requestAnimationFrame loop drives either the 3D menu or a match.
import { Stage } from './Stage.js';
import { CameraRig } from './CameraRig.js';
import { Input } from './Input.js';
import { Match } from './Match.js';
import { AudioSystem } from '../audio/AudioSystem.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { Profile } from '../progression/Profile.js';
import { HUD } from '../interface/HUD.js';
import { Screens } from '../interface/Screens.js';
import { MenuScene } from '../interface/MenuScene.js';
import { TouchControls } from '../interface/TouchControls.js';
import { QUALITY } from './Stage.js';
import { runSelfTest } from '../debug/SelfTest.js';
import { ULT_UNLOCK_LEVEL } from '../characters/CharacterDefs.js';

const SHOP_OFFSET = 2.4; // world units: moves the preview to the right of the compact shop list

export class App {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ui = ui;
    this.consoleErrors = 0;
    this.save = new SaveSystem();
    this.profile = new Profile(this.save);
    // antialiasing is chosen at start-up (WebGL cannot change it later); the light preset skips it
    this.stage = new Stage(canvas, { antialias: this.save.settings.quality !== 'low' });
    this.rig = new CameraRig({ viewHeight: 15.5, pitchDeg: 56 });
    this.input = new Input(canvas);
    this.audio = new AudioSystem();
    this.hud = new HUD(ui);
    this.hud.status.hidden = true;
    this.screens = new Screens(ui, this);
    this.screens.bindInputs();
    this.menuScene = new MenuScene(this.stage);
    this.touch = new TouchControls(ui);
    if (this.touch.enabled) {
      this.rig.margin = 4.5; // on phones the camera may pass the map edge so the hero is never under the thumbs
      this.rig.viewHeight = 14; // ~10% closer than on PC (15.5): bigger heroes and readable attacks on a small screen
    }
    this.match = null;
    this.paused = false;
    this.particleBudget = 320;

    const s = this.save.settings;
    this.applySetting('quality', s.quality, false);
    this.applySetting('sfxVolume', s.sfxVolume, false);
    this.applySetting('musicVolume', s.musicVolume, false);
    this.applySetting('showFps', s.showFps, false);

    this.onResize = () => {
      const { w, h } = this.stage.resize();
      this.rig.resize(w, h);
      this.menuScene.resize(w, h);
      this.size = { w, h };
    };
    window.addEventListener('resize', this.onResize);
    this.onResize();

    const unlock = () => { this.audio.unlock(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    // drag to rotate the character in menus
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { if (!this.match) drag = e.clientX; });
    window.addEventListener('pointermove', (e) => { if (drag !== null && !this.match) { this.menuScene.rotateBy(e.clientX - drag); drag = e.clientX; } });
    window.addEventListener('pointerup', () => { drag = null; });
    document.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.match && this.screens.current && this.screens.current !== 'home') this.screens.show('home'); });

    this.goHome();
    this.last = performance.now();
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ navigation
  goHome() {
    this.state = 'menu';
    this.stage.attachLights(this.menuScene.scene);
    this.menuScene.setCharacter(this.profile.selected, this.profile.char(this.profile.selected).skin);
    this.audio.playMusic('menu');
    this.screens.show('home');
  }

  onScreen(name, data) {
    if (name === 'pause' || (name === 'settings' && data.inMatch) || name === 'results' || name === 'perks') return;
    if (this.match) return;
    const shopPick = name === 'shop' && this.screens.compact ? this.screens.shopPick : null;
    const sel = shopPick ? shopPick.id : name === 'chars' ? data.id ?? this.profile.selected : this.profile.selected;
    const c = this.profile.char(sel);
    this.menuScene.setCharacter(sel, shopPick ? shopPick.skin : c.skin, name === 'chars' || !!shopPick);
    if (name === 'shop' && this.screens.compact) { this.menuScene.setLayout(SHOP_OFFSET); return; }
    const wide = this.size?.w > 900 && !this.screens.compact;
    this.menuScene.setLayout(name === 'chars' ? (wide ? -1.3 : 0) : name === 'home' ? 0 : wide ? -2.2 : 0);
  }

  startMatch({ mode, character }) {
    const p = this.profile.data;
    const id = character ?? p.selected;
    const c = this.profile.char(id);
    if (!c.unlocked) { this.screens.notify('Este personagem ainda está bloqueado.'); return; }
    this.disposeMatch();
    this.screens.hide();
    const opts = {
      mode, character: id, level: c.level, skin: c.skin, theme: p.lastTheme, difficulty: p.difficulty,
      playerName: p.name, ultUnlocked: c.level >= ULT_UNLOCK_LEVEL,
    };
    this.lastMatchOpts = { mode, character: id };
    this.match = new Match(this, opts);
    this.state = 'match';
    this.paused = false;
    this.touch.show(true);
    this.input.consume();
  }

  showResults(result, rewards) {
    this.touch.show(false);
    this.screens.show('results', { result, rewards, stats: this.match.player.stats });
  }

  /** Arena Infinita: show the 3 upgrade cards; the match logic waits until one is picked. */
  showPerks({ options, wave }) {
    if (!this.match) return;
    this.touch.show(false);
    this.screens.show('perks', { options, wave, owned: { ...this.match.logic.mode.perks } });
  }

  pickPerk(i) {
    const mode = this.match?.logic.mode;
    if (!mode?.awaitingChoice) return;
    mode.choosePerk(i);
    this.screens.hide();
    this.touch.show(true);
    this.input.consume();
  }

  quitMatch() {
    const m = this.match;
    if (m && !m.ended && m.opts.mode !== 'training') {
      const of = m.logic.mode.duo ? 5 : 10;
      const placement = m.opts.mode === 'showdown' || m.opts.mode === 'duo' ? of : undefined;
      this.profile.applyMatch({ mode: m.opts.mode, won: false, placement, of }, m.opts.character, { damageDealt: m.player.stats.damageDealt, kills: m.player.stats.kills });
    }
    this.disposeMatch();
    this.paused = false;
    this.goHome();
  }

  disposeMatch() {
    if (!this.match) return;
    this.match.dispose();
    this.match = null;
    this.touch.show(false);
  }

  togglePause() { this.setPaused(!this.paused); }

  /** Android back button: pause in a match, go back in menus, leave the app from the home screen. */
  handleBack() {
    if (!this.screens.modal.hidden) { this.screens.closeModal(); return true; }
    if (this.match) {
      if (this.match.resultsShown) { this.quitMatch(); return true; }
      if (this.screens.current === 'perks') return true; // choose a card first
      this.togglePause();
      return true;
    }
    if (this.screens.current && this.screens.current !== 'home') { this.screens.show('home'); return true; }
    return false;
  }

  setPaused(v) {
    if (!this.match) return;
    if (this.match.resultsShown) return;
    if (this.match.logic.mode.awaitingChoice) return; // upgrade cards are on screen
    this.paused = v;
    this.input.releaseAll();
    this.input.consume();
    this.touch.show(!v);
    if (v) this.screens.show('pause', { training: this.match.opts.mode === 'training' });
    else { this.screens.hide(); this.last = performance.now(); }
  }

  toast(t) { this.hud.toast(t, 1.4, 'ready'); }

  applySetting(field, value, persist = true) {
    if (persist) this.save.setSetting(field, value);
    const s = this.save.settings;
    switch (field) {
      case 'quality': case 'shadows': case 'resolution': {
        const preset = this.stage.applyQuality(s.quality, s.shadows, s.resolution, this.match?.scene ?? this.menuScene?.scene);
        this.particleBudget = preset.particles;
        this.match?.effects.setMaxParticles(preset.particles);
        this.onResize?.();
        break;
      }
      case 'sfxVolume': this.audio.setVolume(value); break;
      case 'musicVolume': this.audio.setMusicVolume(value); break;
      case 'showFps': document.getElementById('fps').hidden = !value; break;
      default: break;
    }
  }

  async runSelfTest(out) {
    if (!out) return;
    out.hidden = false;
    out.textContent = 'Executando…';
    const r = await runSelfTest(this);
    const el = this.ui.querySelector('.selftest') ?? out;
    el.hidden = false;
    el.textContent = r.text;
    return r;
  }

  /**
   * Automatic graphics: measures the frame rate during matches; if it stays under 32 fps for two
   * 3-second windows in a row it steps down one notch (shadows → quality → resolution) and tells
   * the player. Phones therefore start pretty and only lose detail when they really need to.
   */
  watchPerformance(dt) {
    const w = (this.perf ??= { t: 0, frames: 0, slow: 0 });
    w.t += dt; w.frames++;
    if (w.t < 3) return;
    const fps = w.frames / w.t;
    w.t = 0; w.frames = 0;
    w.slow = fps < 32 ? w.slow + 1 : 0;
    if (w.slow < 2) return;
    w.slow = 0;
    const s = this.save.settings;
    if (s.shadows) this.applySetting('shadows', false);
    else if (s.quality === 'high') this.applySetting('quality', 'medium');
    else if (s.quality === 'medium') this.applySetting('quality', 'low');
    else if (s.resolution > 0.75) this.applySetting('resolution', 0.75);
    else return;
    this.toast?.('Gráficos ajustados para o jogo ficar fluido');
  }

  // ------------------------------------------------------------------ loop
  frame(now) {
    requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 0.1);
    const r = this.stage.renderer;
    if (this.match) {
      if (!this.paused) this.watchPerformance(dt);
      if (this.paused) for (const e of this.input.consume()) { if (e.type === 'escape') this.setPaused(false); }
      this.match.frame(dt, this.paused);
      this.rig.applyShake(this.paused ? 0 : dt);
      this.hud.update(this.paused ? 0 : dt, this.rig.camera, this.size.w, this.size.h);
      r.render(this.match.scene, this.rig.camera);
    } else {
      this.input.consume();
      this.menuScene.update(dt);
      this.menuScene.render();
      this.hud.update(dt, this.rig.camera, this.size.w, this.size.h);
    }
  }
}

export { QUALITY };
