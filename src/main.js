// Entry point. Errors are shown on screen and kept in the console — never silenced.
import { App } from './core/App.js';

const errorBox = document.getElementById('error');
function showError(msg) {
  errorBox.hidden = false;
  errorBox.textContent = `Erro: ${msg}`;
}

let app = null;
const origError = console.error.bind(console);
console.error = (...args) => { if (app) app.consoleErrors++; origError(...args); };
window.addEventListener('error', (e) => { if (app) app.consoleErrors++; showError(e.message); });
window.addEventListener('unhandledrejection', (e) => { if (app) app.consoleErrors++; showError(String(e.reason?.message ?? e.reason)); });

const loading = document.getElementById('loading');
try {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL não está disponível neste navegador.');
  app = new App(document.getElementById('game'), document.getElementById('ui'));
  window.__rebulico = app; // handle for automated in-browser tests
  // Android app (Capacitor): hardware back button and pausing when the app goes to the background
  const capApp = window.Capacitor?.Plugins?.App;
  if (capApp) {
    capApp.addListener('backButton', () => { if (!app.handleBack()) capApp.exitApp(); });
    capApp.addListener('appStateChange', ({ isActive }) => { if (!isActive && app.match && !app.paused) app.setPaused(true); app.audio.ctx?.[isActive ? 'resume' : 'suspend'](); });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && app.match && !app.paused && !app.match.ended) app.setPaused(true); });
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 600);
} catch (err) {
  loading.remove();
  showError(err.message);
  throw err;
}
