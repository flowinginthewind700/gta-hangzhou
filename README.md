# GTA Hangzhou static mirror

Live demo: https://flowinginthewind700.github.io/gta-hangzhou/

A source-faithful static capture of https://gta-hangzhou-v022.vercel.app/.
The published production JavaScript bundle, Three.js runtime, OSM city data,
terrain, water, original HTML and every GLB, PNG and JSON model referenced by
the bundle are preserved without rebuilding or replacing the scene.

## Captured source

- `site/`: 72 original application files published by the source site
- `site/assets/index-DPJqlXo8.js`: the complete production entry bundle
- `site/capture-manifest.json`: source URL, response status, byte count and
  SHA-256 digest for every captured application file
- `tools/verify-site.mjs`: verifies the complete file list and every digest

Every captured URL returned HTTP 200. The source files total 280,881,216 bytes.
The entry document and bundle match the source bytes:

```text
df1d7dbb63e82bd0613dfc98160f2e47ecbf3abbdb75db245061ccb7739f4bd2  index.html
560a948e2225dba11f2db99dead9979ce6c750ce03cf3e97a4d59a187fd3313e  assets/index-DPJqlXo8.js
```

The bundle and the complete reachable model set were enumerated directly from
the published minified JavaScript. The capture contains the default Meshy
assets and the alternate Tripo modes selected by `?cars=tripo` and
`?ped=tripo`, including the five fallback tree sets, rig variants, boats, LOD
models, pagodas, pavilions, vehicles, pedestrians, astronaut and first-person
arm. The original site did not publish a source map.

## Deployment path adjustment

The original HTML and JavaScript use root-absolute URLs such as `/city.json`
and `/models/...`. GitHub Pages serves this repository from `/gta-hangzhou/`,
so `build.mjs` performs only these deterministic changes in `dist/`:

- prefix the single module script in `index.html`
- prefix the 16 confirmed root-absolute resource literals plus the single
  terrain URL base in the entry bundle

All JSON, BIN, GLB and PNG files remain byte-for-byte unchanged. The build
rejects missing or unexpected occurrences, then writes
`dist/deployment-manifest.json` with source and served sizes and SHA-256
digests for every deployed file. The manifest makes the narrow path-only
transform explicit and auditable.

## Verify locally

```sh
npm ci
npm run verify
npm run build
npm run verify:deployment
npm run preview
```

Open http://127.0.0.1:4191/gta-hangzhou/.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`. GitHub Actions
verifies the untouched capture, builds the project-path distribution, verifies
every source and served digest again, uploads `dist/` and deploys it to GitHub
Pages.

## Attribution

GTA Hangzhou, its city data, models, artwork and published application code
remain the work of their original authors. This repository only preserves and
statically hosts their publicly published production files. The MIT license
applies only to the packaging scripts and workflow files.
