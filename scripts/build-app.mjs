// Build script for the Capacitor app shell: builds index.html then copies web assets into www/.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const www = path.join(root, 'www');

execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'icons'), { recursive: true });
fs.mkdirSync(path.join(www, 'vendor'), { recursive: true });
for (const file of ['index.html', 'manifest.webmanifest']) {
  fs.copyFileSync(path.join(root, file), path.join(www, file));
}
for (const file of fs.readdirSync(path.join(root, 'icons'))) {
  fs.copyFileSync(path.join(root, 'icons', file), path.join(www, 'icons', file));
}
const vendorFile = path.join(root, 'vendor', 'workbuddy-cloud-sdk.js');
if (!fs.existsSync(vendorFile)) throw new Error('vendor/workbuddy-cloud-sdk.js is missing — the cloud SDK must be self-hosted.');
fs.copyFileSync(vendorFile, path.join(www, 'vendor', 'workbuddy-cloud-sdk.js'));
const kb = (fs.statSync(path.join(www, 'index.html')).size / 1024).toFixed(1);
console.log(`Copied app web assets to www/ (index.html ${kb} KB, + local cloud SDK)`);
