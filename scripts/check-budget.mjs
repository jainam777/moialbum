import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const MAX_JS_GZIP_BYTES = 40 * 1024;
const MAX_CSS_GZIP_BYTES = 8 * 1024;

const assetsDir = path.resolve('apps/web/dist/assets');
const entries = await fs.readdir(assetsDir, { withFileTypes: true });

let jsGzip = 0;
let cssGzip = 0;

for (const entry of entries) {
  if (!entry.isFile()) continue;
  const fullPath = path.join(assetsDir, entry.name);
  const raw = await fs.readFile(fullPath);
  const gz = gzipSync(raw).length;

  if (entry.name.endsWith('.js')) jsGzip += gz;
  if (entry.name.endsWith('.css')) cssGzip += gz;
}

const fmtKb = (b) => `${(b / 1024).toFixed(2)} KB`;
console.log(
  `Bundle budget: JS ${fmtKb(jsGzip)} / 40.00 KB gzip, CSS ${fmtKb(cssGzip)} / 8.00 KB gzip`
);

if (jsGzip > MAX_JS_GZIP_BYTES) {
  console.error(`JS gzip budget exceeded: ${fmtKb(jsGzip)} > 40.00 KB`);
  process.exit(1);
}
if (cssGzip > MAX_CSS_GZIP_BYTES) {
  console.error(`CSS gzip budget exceeded: ${fmtKb(cssGzip)} > 8.00 KB`);
  process.exit(1);
}
