// A standalone demo with a fixed, synthetic catalog and no server process.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { robotProject } from '../examples/robot.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => readFile(join(root, name), 'utf8');
const [shell, ui, licenses, host] = await Promise.all([
  read('examples/demo.html'),
  read('plugins/chat-map/dist/ui.html'),
  read('plugins/chat-map/dist/THIRD_PARTY_NOTICES.txt'),
  build({
    absWorkingDir: root,
    entryPoints: ['examples/demo.mjs'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    charset: 'utf8',
  }),
]);
const media = {};
for (const name of ['first-try.webp', 'grip.webp', 'stack.mp4']) {
  const mime = name.endsWith('.mp4') ? 'video/mp4' : 'image/webp';
  media[name] =
    'data:' + mime + ';base64,' + (await readFile(join(root, 'examples', 'media', name), 'base64'));
}
const demo = { ui, media, zh: robotProject('zh'), en: robotProject('en') };
const script = 'globalThis.chatMapExample=' + JSON.stringify(demo) + ';\n' + host.outputFiles[0].text;
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const credits = escape(
  (await read('LICENSE')) + '\n\n' + (await read('examples/media/NOTICE.md')) + '\n\n' + licenses,
);
const html = shell.replace(
  /<script\s+type="module"\s+src="\.?\/demo\.mjs"\s*><\/script>/,
  () =>
    '<template id="notices">' +
    credits +
    '</template><script type="module">' +
    script.replace(/<\/script/gi, '<\\/script') +
    '</script>',
);
if (!html.includes('globalThis.chatMapExample=')) throw Error('Failed to embed demo');
await mkdir(join(root, 'output'), { recursive: true });
await writeFile(join(root, 'output', 'chat-map-demo.html'), html);
console.log('Offline demo ready at output/chat-map-demo.html');
