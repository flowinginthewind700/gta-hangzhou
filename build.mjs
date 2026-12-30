import { execFileSync } from 'node:child_process';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { BASE_PATH } from './site-meta.mjs';

const htmlPath = 'dist/index.html';
const bundlePath = 'dist/assets/index-DPJqlXo8.js';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function replaceExactly(text, from, to, expectedCount) {
  const count = text.split(from).length - 1;
  assert(
    count === expectedCount,
    `${from}: expected ${expectedCount} occurrences, found ${count}`,
  );
  return text.split(from).join(to);
}

execFileSync(process.execPath, ['tools/verify-site.mjs', 'site'], {
  stdio: 'inherit',
});

await rm('dist', { recursive: true, force: true });
await cp('site', 'dist', { recursive: true });

let html = await readFile(htmlPath, 'utf8');
html = replaceExactly(
  html,
  'src="/assets/index-DPJqlXo8.js"',
  `src="${BASE_PATH}assets/index-DPJqlXo8.js"`,
  1,
);
await writeFile(htmlPath, html);

const expectedLiteralCounts = new Map([
  ['/city.json', 1],
  ['/models/astronaut-anim/astronaut-rigged.glb', 1],
  ['/models/astronaut.glb', 1],
  ['/models/cars/', 2],
  ['/models/fp-arms/arm.glb', 1],
  ['/models/meshy/', 5],
  ['/models/meshy/pav-huxinting-75lp.glb', 1],
  ['/models/meshy/pav-square-75lp.glb', 1],
  ['/models/ped/ped.glb', 1],
  ['/models/trees/', 1],
]);

let bundle = await readFile(bundlePath, 'utf8');
bundle = replaceExactly(bundle, 'xd(`/`)', `xd(\`${BASE_PATH}\`)`, 1);
for (const [literal, expectedCount] of expectedLiteralCounts) {
  bundle = replaceExactly(
    bundle,
    `\`${literal}\``,
    `\`${BASE_PATH}${literal.slice(1)}\``,
    expectedCount,
  );
}
await writeFile(bundlePath, bundle);

execFileSync(
  process.execPath,
  ['tools/generate-deployment-manifest.mjs', 'dist', 'site'],
  { stdio: 'inherit' },
);
execFileSync(
  process.execPath,
  ['tools/verify-deployment.mjs', 'dist', 'site'],
  { stdio: 'inherit' },
);

console.log(
  `built ${BASE_PATH} with 17 deterministic deployment-path substitutions`,
);
