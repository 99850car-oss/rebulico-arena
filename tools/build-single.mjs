// Builds dist/rebulico-single.html: the whole game in ONE file (Three.js still from the CDN).
// Module sources are embedded and linked at load time through blob: URLs, so the exact same
// ES modules run unchanged — useful for opening the game without a dev server.
// Usage: node tools/build-single.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const srcDir = path.join(root, 'src');
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
  }
})(srcDir);

const modules = {};
for (const f of files) modules[path.relative(root, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8');

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
html = html.replace('<link rel="stylesheet" href="./styles.css">', `<style>\n${css}\n</style>`);

const loader = `
<script type="application/json" id="modules">${JSON.stringify(modules).replace(/</g, '\\u003c')}</script>
<script type="module">
const sources = JSON.parse(document.getElementById('modules').textContent);
const urls = {};
const resolve = (from, spec) => {
  const parts = from.split('/'); parts.pop();
  for (const seg of spec.split('/')) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); }
  return parts.join('/');
};
const visiting = new Set();
function link(id) {
  if (urls[id]) return urls[id];
  if (!(id in sources)) throw new Error('Módulo não encontrado: ' + id);
  if (visiting.has(id)) throw new Error('Dependência circular: ' + id);
  visiting.add(id);
  const code = sources[id].replace(/(from\\s+|import\\s+)(['"])(\\.{1,2}\\/[^'"]+)\\2/g, (m, kw, q, spec) => kw + q + link(resolve(id, spec)) + q);
  visiting.delete(id);
  return (urls[id] = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
}
await import(link('src/main.js'));
</script>`;
html = html.replace('<script type="module" src="./src/main.js"></script>', loader);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const out = path.join(root, 'dist', 'rebulico-single.html');
fs.writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(0)} KB, ${files.length} modules)`);
