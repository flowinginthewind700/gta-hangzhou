import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import {
  BASE_PATH,
  DEPLOYMENT_URL,
  SOURCE_URL,
  TRANSFORMED_FILES,
} from '../site-meta.mjs';

const distributionRoot = resolve(process.argv[2] ?? 'dist');
const sourceRoot = resolve(process.argv[3] ?? 'site');
const manifestPath = join(distributionRoot, 'deployment-manifest.json');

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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const transformed = new Set(TRANSFORMED_FILES);
const files = (await walk(distributionRoot))
  .map((fullPath) => ({
    fullPath,
    path: relative(distributionRoot, fullPath).split(sep).join('/'),
  }))
  .filter(({ path }) => path !== 'deployment-manifest.json')
  .sort((left, right) => left.path.localeCompare(right.path));

const records = [];
for (const file of files) {
  const sourcePath = resolve(sourceRoot, file.path);
  const sourceInfo = await stat(sourcePath);
  const servedInfo = await stat(file.fullPath);
  const sourceBytes = await readFile(sourcePath);
  const servedBytes = await readFile(file.fullPath);
  const sourceSha256 = sha256(sourceBytes);
  const servedSha256 = sha256(servedBytes);
  const changed = transformed.has(file.path);

  if (changed) {
    assert(
      sourceSha256 !== servedSha256,
      `${file.path}: expected deployment transform but bytes are unchanged`,
    );
  } else {
    assert(
      sourceSha256 === servedSha256,
      `${file.path}: bytes changed outside the deployment transform allowlist`,
    );
  }

  records.push({
    path: file.path,
    sourcePath: file.path,
    sourceBytes: sourceInfo.size,
    sourceSha256,
    servedBytes: servedInfo.size,
    servedSha256,
    transform: changed ? 'deployment-path-prefix' : 'unchanged',
  });
}

const manifest = {
  version: 1,
  sourceUrl: SOURCE_URL,
  deploymentUrl: DEPLOYMENT_URL,
  basePath: BASE_PATH,
  includedFiles: records.length,
  transformedFiles: records
    .filter((record) => record.transform !== 'unchanged')
    .map((record) => record.path),
  totalSourceBytes: records.reduce(
    (total, record) => total + record.sourceBytes,
    0,
  ),
  totalServedBytes: records.reduce(
    (total, record) => total + record.servedBytes,
    0,
  ),
  records,
};

await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `wrote ${records.length} deployment records (${manifest.totalServedBytes} bytes) to dist/deployment-manifest.json`,
);
