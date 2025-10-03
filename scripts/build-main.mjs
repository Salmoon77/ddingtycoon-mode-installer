import fs from 'fs';
import path from 'path';
const root = process.cwd();
const out = path.join(root, 'dist');
fs.mkdirSync(out, { recursive: true });


function copyDir(src, dst) {
fs.mkdirSync(dst, { recursive: true });
for (const entry of fs.readdirSync(src)) {
const s = path.join(src, entry);
const d = path.join(dst, entry);
const stat = fs.statSync(s);
if (stat.isDirectory()) copyDir(s, d);
else fs.copyFileSync(s, d);
}
}
copyDir(path.join(root, 'electron'), path.join(out, 'electron'));
console.log('✓ Main/Preload copied to dist/electron');