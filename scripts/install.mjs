// This installer also ships in the binary release. Keep it dependency-free.
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveCodexCli } from '../src/codex-cli.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'plugins', 'chat-map');
const manifest = JSON.parse(await readFile(join(source, '.codex-plugin', 'plugin.json'), 'utf8'));
const home = resolve(process.env.CODEX_HOME || join(homedir(), '.codex'));
const market = join(home, 'chat-map', 'marketplace');
const plugin = join(market, 'plugins', 'chat-map');
const override = process.env.CHAT_MAP_CODEX_BIN?.trim();
if (override && !isAbsolute(override))
  throw Error('Set CHAT_MAP_CODEX_BIN to an absolute path or leave it unset for automatic detection.');
const cli = resolveCodexCli();
if (override && override !== cli) throw Error('CHAT_MAP_CODEX_BIN does not point to an existing file.');

function codex(...args) {
  const r = spawnSync(cli, args, {
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, CODEX_HOME: home },
  });
  if (r.error)
    throw new Error('Cannot run Codex. Set CHAT_MAP_CODEX_BIN to the Codex executable.', {
      cause: r.error,
    });
  if (r.status !== 0) throw new Error('Codex did not complete ' + args.slice(0, 3).join(' '));
}
if (Number(process.versions.node.split('.')[0]) < 24)
  throw Error('Chat Map requires Node.js 24 or newer.');
codex('--version');
// Absolute paths are generated *on the installing machine*. Keeping the
// bundle here lets people move or remove the extracted download later.
for (const dir of [
  join(market, '.agents', 'plugins'),
  join(plugin, '.codex-plugin'),
  join(plugin, 'dist'),
])
  await mkdir(dir, { recursive: true });
for (const file of ['server.mjs', 'ui.html', 'THIRD_PARTY_NOTICES.txt'])
  await copyFile(join(source, 'dist', file), join(plugin, 'dist', file));
await copyFile(join(root, 'LICENSE'), join(plugin, 'LICENSE'));
await copyFile(
  join(source, '.codex-plugin', 'plugin.json'),
  join(plugin, '.codex-plugin', 'plugin.json'),
);
await copyFile(
  join(root, 'scripts', 'marketplace.json'),
  join(market, '.agents', 'plugins', 'marketplace.json'),
);
const mcp = {
  mcpServers: {
    'chat-map': {
      command: process.execPath,
      args: [join(plugin, 'dist', 'server.mjs')],
      cwd: plugin,
      // Preserve explicit paths only. Auto-detected Desktop binaries move on update.
      env: { CHAT_MAP_CODEX_HOME: home, ...(override ? { CHAT_MAP_CODEX_BIN: cli } : {}) },
    },
  },
};
await writeFile(join(plugin, '.mcp.json'), JSON.stringify(mcp, null, 2) + '\n');
codex('plugin', 'marketplace', 'add', market, '--json');
codex('plugin', 'add', 'chat-map@chat-map-community', '--json');
console.log(
  'Chat Map ' +
    manifest.version +
    ' installed. Reopen the map in Codex. / 已安装，请在 Codex 中重新打开聊天地图。',
);
