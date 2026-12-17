// Build script: inline src/styles.css + src/*.js into root index.html (single-file app).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const read = (p) => fs.readFileSync(p, 'utf8');

const shell = read(path.join(srcDir, 'shell.html'));
if (!fs.existsSync(path.join(root, 'vendor', 'workbuddy-cloud-sdk.js'))) throw new Error('vendor/workbuddy-cloud-sdk.js is missing — the cloud SDK must be self-hosted.');
const css = read(path.join(srcDir, 'styles.css'));
const jsFiles = ['app-data.js', 'app-core.js', 'app-views.js', 'app-actions.js'];
const js = jsFiles.map((f) => `/* ===== ${f} ===== */\n${read(path.join(srcDir, f))}`).join('\n\n');

if (/<\/script/i.test(js)) throw new Error('JS source contains a literal </script — it would break the inline script.');
if (/<\/style/i.test(css)) throw new Error('CSS source contains a literal </style — it would break the inline style.');
if (!shell.includes('/*__CSS__*/') || !shell.includes('/*__JS__*/')) throw new Error('shell.html placeholders missing.');

const out = shell.split('/*__CSS__*/').join(css).split('/*__JS__*/').join(js);
fs.writeFileSync(path.join(root, 'index.html'), out, 'utf8');

// Stamp the service worker cache name with a content hash so every new build
// invalidates the old cache and triggers a fresh install.
const hash = crypto.createHash('sha1').update(out).digest('hex').slice(0, 10);
const swPath = path.join(root, 'sw.js');
const sw = read(swPath);
if (!/const CACHE = '[^']*';/.test(sw)) throw new Error('sw.js CACHE declaration not found.');
const swNext = sw.replace(/const CACHE = '[^']*';/, `const CACHE = 'shike-shell-${hash}';`);
if (swNext !== sw) fs.writeFileSync(swPath, swNext, 'utf8');

const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1);
console.log(`Built index.html (${kb} KB) from ${jsFiles.length} JS files + ${(css.length / 1024).toFixed(1)} KB CSS · sw cache shike-shell-${hash}`);
