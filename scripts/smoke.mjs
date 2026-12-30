// Exercise the distributed server through MCP without opening a user's index.
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = async (file) => JSON.parse(await readFile(join(root, file), 'utf8'));
const pkg = await json('package.json');
const offline = await readFile(join(root, 'output/chat-map-demo.html'), 'utf8');
assert.match(offline, /Copyright \(c\) 2026 Hiwonder/);
assert.match(offline, /data:video\/mp4;base64,/);
assert.equal(offline.match(/data:image\/webp;base64,/g)?.length, 2);
const manifest = await json('plugins/chat-map/.codex-plugin/plugin.json');
assert.equal(manifest.version, pkg.version);
const dir = await mkdtemp(join(tmpdir(), 'chat-map-smoke-'));
const client = new Client({ name: 'chat-map-check', version: pkg.version });
try {
  // Running node app-server --stdio here reads the fixture, never a real profile.
  await copyFile(join(root, 'tests/fixtures/search-server.cjs'), join(dir, 'app-server'));
  const transport = new StdioClientTransport({
    cwd: dir,
    command: process.execPath,
    args: [join(root, 'plugins', 'chat-map', 'dist', 'server.mjs')],
    env: { CODEX_HOME: dir, CHAT_MAP_CODEX_HOME: dir, CHAT_MAP_CODEX_BIN: process.execPath },
  });
  await client.connect(transport);
  assert.equal(client.getServerVersion().version, pkg.version);
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.filter((t) => t._meta?.ui?.visibility?.includes('model')).map((t) => t.name),
    ['open_chat_map'],
  );
  const launch = await client.callTool({ name: 'open_chat_map', arguments: {} });
  assert.deepEqual(launch.structuredContent, { openCanvas: true });
  const uri = tools.find((t) => t.name === 'open_chat_map')._meta.ui.resourceUri;
  assert.ok(uri.includes(pkg.version));
  const { contents } = await client.readResource({ uri });
  const html = contents[0].text;
  assert.ok(
    html.includes(pkg.version) && html.includes('model-button') && html.includes('load_chat_map'),
  );
  assert.doesNotMatch(html, /local-section-review|CHAT_MAP_CODEX_HOME|file:\/\/\//);
  const search = (ids) =>
    client.callTool({
      name: 'search_chat_map_turns',
      arguments: { sectionKey: 'section:alpha', ids, query: 'import latency', language: 'en' },
    });
  const match = (await search(['alpha'])).structuredContent;
  assert.equal(match.failed, 0);
  assert.equal(match.rows.length, 1);
  assert.equal(match.rows[0].hits[0].id, 'alpha-1');
  assert.match(match.rows[0].hits[0].snippet, /135 ms/);
  assert.equal((await search(['alpha', 'beta'])).isError, true);
  const state = await client.callTool({ name: 'read_chat_map_state', arguments: {} });
  assert.equal(state.structuredContent.revision, 0);
  assert.deepEqual(state.structuredContent.layout.boards, {});
  console.log('Packaged MCP entry, UI and isolated store passed.');
} finally {
  await client.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
