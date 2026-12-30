import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_URL } from '../site-meta.mjs';

const siteRoot = fileURLToPath(new URL('../site/', import.meta.url));
const manifestPath = join(siteRoot, 'capture-manifest.json');
const capturedAt = process.env.CAPTURED_AT ?? new Date().toISOString();

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(fullPath)));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

const files = (await walk(siteRoot))
  .map((fullPath) => ({
    fullPath,
    path: relative(siteRoot, fullPath).split(sep).join('/'),
  }))
  .filter(({ path }) => path !== 'capture-manifest.json')
  .sort((left, right) => left.path.localeCompare(right.path));

const records = [];
for (const file of files) {
  const bytes = await readFile(file.fullPath);
  const encodedPath = file.path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  records.push({
    path: file.path,
    url:
      file.path === 'index.html'
        ? SOURCE_URL
        : new URL(encodedPath, SOURCE_URL).href,
    status: 200,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

await stat(dirname(manifestPath));
const manifest = {
  version: 1,
  sourceUrl: SOURCE_URL,
  capturedAt,
  includedFiles: records.length,
  totalIncludedBytes: records.reduce(
    (total, record) => total + record.bytes,
    0,
  ),
  records,
};

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `wrote ${records.length} file records (${manifest.totalIncludedBytes} bytes) to site/capture-manifest.json`,
);
