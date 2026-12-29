import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'plugins', 'chat-map', 'dist');
await mkdir(out, { recursive: true });
const bundle = (entry, options) =>
  build({
    absWorkingDir: root,
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    charset: 'utf8',
    metafile: true,
    ...options,
  });

const [server, browser, css] = await Promise.all([
  bundle('src/server.mjs', {
    platform: 'node',
    target: 'node24',
    banner: {
      js: `import {createRequire as __createRequire} from 'node:module'; const require=__createRequire(import.meta.url);`,
    },
  }),
  bundle('src/ui.mjs', { platform: 'browser', target: 'es2022' }),
  readFile(join(root, 'src', 'ui.css'), 'utf8'),
]);
const script = browser.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="en"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Chat Map</title><style>${css}</style></head>
<body><div id="app" role="main">Opening Chat Map…</div>
<script type="module">${script}</script></body></html>`;

// Derive distribution notices from bundled modules, never from the user's profile.
const packages = new Set();
for (const result of [server, browser]) {
  for (const file of Object.keys(result.metafile.inputs)) {
    const pkg = file.match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/);
    if (pkg) packages.add(pkg[0]);
  }
}
const notices = [];
for (const dir of [...packages].sort()) {
  const folder = join(root, dir);
  const { name, version, license } = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8'));
  const files = (await readdir(folder))
    .filter((f) => /^(licen[sc]e|notice|copying)(\b|[.-])/i.test(f))
    .sort();
  const texts = await Promise.all(files.map((file) => readFile(join(folder, file), 'utf8')));
  if (!files.length) console.warn('No bundled license file for', name);
  notices.push([name + ' ' + version + ' (' + license + ')', ...texts].join('\n\n'));
}
await Promise.all([
  writeFile(join(out, 'server.mjs'), server.outputFiles[0].contents),
  writeFile(join(out, 'ui.html'), html),
  writeFile(join(out, 'THIRD_PARTY_NOTICES.txt'), notices.join('\n\n---\n\n')),
]);
console.log('Built Chat Map in plugins/chat-map/dist');
