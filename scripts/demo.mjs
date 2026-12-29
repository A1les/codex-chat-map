// A loopback-only preview. The fixed allowlist excludes the MCP server and user files.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { robotProject } from '../examples/robot.mjs';

const port = Number(process.env.CHAT_MAP_PREVIEW_PORT ?? 43127);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid CHAT_MAP_PREVIEW_PORT');
const html = 'text/html',
  js = 'text/javascript';
const files = new Map([
  ['/', [html, '../examples/demo.html']],
  ['/demo.mjs', [js, '../examples/demo.mjs']],
  ['/preview.mjs', [js, '../examples/preview.mjs']],
  ['/media/first-try.webp', ['image/webp', '../examples/media/first-try.webp']],
  ['/media/grip.webp', ['image/webp', '../examples/media/grip.webp']],
  ['/media/stack.mp4', ['video/mp4', '../examples/media/stack.mp4']],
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
  routes.set('/data/' + lang, ['application/json', JSON.stringify(robotProject(lang))]);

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
  // Browsers request MP4 byte ranges when scrubbing a local preview.
  const range = route[0] === 'video/mp4' && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  let data = route[1];
  if (route[0] === 'video/mp4') res.setHeader('Accept-Ranges', 'bytes');
  if (range) {
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    if (start > end) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + data.length }).end();
      return;
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + data.length);
    data = data.subarray(start, end + 1);
  }
  res.writeHead(range ? 206 : 200, {
    'Content-Length': Buffer.byteLength(data),
    'Content-Type': route[0] + (route[0].startsWith('text/') ? '; charset=utf-8' : ''),
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(data);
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
