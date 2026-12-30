import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import {
  BASE_PATH,
  DEPLOYMENT_URL,
  SOURCE_URL,
  TRANSFORMED_FILES,
} from '../site-meta.mjs';

const distributionRoot = resolve(process.argv[2] ?? 'dist');
const sourceRoot = process.argv[3] ? resolve(process.argv[3]) : null;
const manifestPath = join(distributionRoot, 'deployment-manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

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

function assertSafeRelativePath(path) {
  assert(typeof path === 'string' && path.length > 0, 'empty manifest path');
  assert(!path.startsWith('/'), `${path}: absolute path is not allowed`);
  assert(!path.split('/').includes('..'), `${path}: traversal is not allowed`);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

assert(manifest.version === 1, 'unsupported manifest version');
assert(manifest.sourceUrl === SOURCE_URL, 'unexpected manifest source URL');
assert(
  manifest.deploymentUrl === DEPLOYMENT_URL,
  'unexpected manifest deployment URL',
);
assert(manifest.basePath === BASE_PATH, 'unexpected deployment base path');
assert(Array.isArray(manifest.records), 'manifest has no file records');
assert(
  JSON.stringify([...manifest.transformedFiles].sort()) ===
    JSON.stringify([...TRANSFORMED_FILES].sort()),
  'transformed file list does not match deployment policy',
);

const actualFiles = (await walk(distributionRoot))
  .map((fullPath) =>
    relative(distributionRoot, fullPath).split(sep).join('/'),
  )
  .filter((path) => path !== 'deployment-manifest.json')
  .sort();
const recordedFiles = manifest.records.map((record) => record.path).sort();

assert(
  JSON.stringify(actualFiles) === JSON.stringify(recordedFiles),
  'dist file list does not match deployment-manifest.json',
);

if (sourceRoot) {
  const sourceFiles = (await walk(sourceRoot))
    .map((fullPath) => relative(sourceRoot, fullPath).split(sep).join('/'))
    .sort();
  assert(
    JSON.stringify(sourceFiles) === JSON.stringify(recordedFiles),
    'site file list does not match deployment-manifest.json',
  );
}

let totalServedBytes = 0;
for (const record of manifest.records) {
  assertSafeRelativePath(record.path);
  assertSafeRelativePath(record.sourcePath);
  assert(
    record.path === record.sourcePath,
    `${record.path}: source and deployment paths differ`,
  );

  const servedInfo = await stat(resolve(distributionRoot, record.path));
  const servedBytes = await readFile(resolve(distributionRoot, record.path));
  const servedSha256 = sha256(servedBytes);
  assert(
    servedInfo.size === record.servedBytes,
    `${record.path}: served byte count mismatch`,
  );
  assert(
    servedSha256 === record.servedSha256,
    `${record.path}: served SHA-256 mismatch`,
  );
  totalServedBytes += servedBytes.length;

  const expectedTransform = TRANSFORMED_FILES.includes(record.path)
    ? 'deployment-path-prefix'
    : 'unchanged';
  assert(
    record.transform === expectedTransform,
    `${record.path}: unexpected transform`,
  );

  if (sourceRoot) {
    const sourceInfo = await stat(resolve(sourceRoot, record.sourcePath));
    const sourceBytes = await readFile(
      resolve(sourceRoot, record.sourcePath),
    );
    const sourceSha256 = sha256(sourceBytes);
    assert(
      sourceInfo.size === record.sourceBytes,
      `${record.path}: source byte count mismatch`,
    );
    assert(
      sourceSha256 === record.sourceSha256,
      `${record.path}: source SHA-256 mismatch`,
    );
  }

  if (record.transform === 'unchanged') {
    assert(
      record.sourceSha256 === record.servedSha256,
      `${record.path}: unchanged file hashes differ`,
    );
    assert(
      record.sourceBytes === record.servedBytes,
      `${record.path}: unchanged file sizes differ`,
    );
  } else {
    assert(
      record.sourceSha256 !== record.servedSha256,
      `${record.path}: transformed file hash was not updated`,
    );
  }
}

assert(
  manifest.records.length === manifest.includedFiles,
  'manifest includedFiles count is inconsistent',
);
assert(
  totalServedBytes === manifest.totalServedBytes,
  'manifest totalServedBytes does not match file contents',
);

console.log(
  `verified ${manifest.records.length} deployed files (${totalServedBytes} bytes) in ${distributionRoot}`,
);
