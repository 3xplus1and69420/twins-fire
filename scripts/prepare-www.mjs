// Prepara la carpeta www/ limpia para Capacitor Android (sin api/, docs/ ni archivos de desarrollo)
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
const include = [
  'index.html',
  'manifest.json',
  'sw.js',
  'styles.css',
  'styles',
  'js',
  'data',
  'assets'
];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const entry of include) {
  const src = path.join(root, entry);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(out, entry), { recursive: true });
}

console.log('www/ listo para Capacitor:', include.filter((e) => fs.existsSync(path.join(out, e))).join(', '));
