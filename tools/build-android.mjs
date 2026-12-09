// Builds www/ — the offline web bundle packaged inside the Android app (Capacitor).
// Three.js and fonts are copied locally so the game works without internet.
// Usage: node tools/build-android.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const www = path.join(root, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'vendor'), { recursive: true });
fs.cpSync(path.join(root, 'src'), path.join(www, 'src'), { recursive: true });
fs.cpSync(path.join(root, 'resources', 'fonts'), path.join(www, 'fonts'), { recursive: true });
fs.copyFileSync(path.join(root, 'vendor', 'three.module.js'), path.join(www, 'vendor', 'three.module.js'));
fs.copyFileSync(path.join(root, 'vendor', 'THREE-LICENSE.txt'), path.join(www, 'vendor', 'THREE-LICENSE.txt'));
fs.copyFileSync(path.join(root, 'styles.css'), path.join(www, 'styles.css'));
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js', './vendor/three.module.js');
html = html.replace(/<link rel="preconnect"[^>]*>\s*/g, '').replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>\s*/g, '');
html = html.replace('<html lang="pt-BR">', '<html lang="pt-BR" class="app">');
if (/https?:\/\//.test(html.replace(/xmlns="[^"]*"/g, ''))) {
  const ext = html.match(/https?:\/\/[^"' )]+/g);
  throw new Error(`www/index.html still references the network: ${ext}`);
}
fs.writeFileSync(path.join(www, 'index.html'), html);
const count = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(path.join(d, e.name)) : 1), 0);
console.log(`www/ ready (${count(www)} files, offline)`);
