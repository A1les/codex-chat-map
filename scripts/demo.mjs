// A loopback-only preview. The fixed allowlist excludes the MCP server and user files.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { nightSky } from '../examples/night-sky.mjs';

const port = Number(process.env.CHAT_MAP_PREVIEW_PORT ?? 43127);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid CHAT_MAP_PREVIEW_PORT');
const html = 'text/html',
  js = 'text/javascript';
const files = new Map([
  ['/', [html, '../examples/demo.html']],
  ['/demo.mjs', [js, '../examples/demo.mjs']],
  ['/preview.mjs', [js, '../examples/preview.mjs']],
  ['/ui', [html, '../plugins/chat-map/dist/ui.html']],
  ['/src/merge.mjs', [js, '../src/merge.mjs']],
]);
const routes = new Map();
for (const [path, [type, file]] of files) {
  try {
    routes.set(path, [type, await readFile(new URL(file, import.meta.url))]);
  } catch (error) {
    if (path === '/ui' && error.code === 'ENOENT')
      throw Error('Run npm run build before starting the demo.');
    throw error;
  }
}
for (const lang of ['en', 'zh'])
  routes.set('/data/' + lang, ['application/json', JSON.stringify(nightSky(lang))]);

const server = createServer((req, res) => {
  const path = req.url?.split('?')[0];
  const host = '127.0.0.1:' + server.address().port;
  if (req.headers.host !== host || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(403).end();
    return;
  }
  const route = routes.get(path);
  if (!route) {
    res.writeHead(path === '/favicon.ico' ? 204 : 404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': route[0] + '; charset=utf-8',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(route[1]);
});
server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log(
    'Chat Map demo · sample data only\nEnglish   ' +
      url +
      '/?lang=en\n简体中文  ' +
      url +
      '/?lang=zh\nCtrl+C to stop',
  );
});
