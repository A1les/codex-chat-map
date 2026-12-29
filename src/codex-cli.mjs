import { readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function executableTime(path) {
  if (!path) return null;
  try {
    const file = statSync(path);
    return file.isFile() ? file.mtimeMs : null;
  } catch {
    return null;
  }
}

// Desktop upgrades rotate the version directory. Resolve at launch so an
// installed manifest or a long-running MCP server can outlive that directory.
export function resolveCodexCli(env = process.env, platform = process.platform) {
  const configured = env.CHAT_MAP_CODEX_BIN?.trim();
  const runtime = env.CODEX_APP_RUNTIME_CLI_PATH?.trim();
  if (executableTime(configured) !== null) return configured;
  if (executableTime(runtime) !== null) return runtime;
  if (configured && !/[\\/]/.test(configured)) return configured;
  if (platform !== 'win32') return 'codex';

  const local = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  const bin = join(local, 'OpenAI', 'Codex', 'bin');
  let entries = [];
  try {
    entries = readdirSync(bin, { withFileTypes: true });
  } catch {
    // Standalone installations may only provide the CLI on PATH.
  }
  let latest;
  let lastModified = -1;
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[0-9a-f]{16}$/i.test(entry.name)) continue;
    const path = join(bin, entry.name, 'codex.exe');
    const modified = executableTime(path);
    if (modified !== null && modified > lastModified) {
      latest = path;
      lastModified = modified;
    }
  }
  if (latest) return latest;
  const standalone = join(local, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe');
  if (executableTime(standalone) !== null) return standalone;
  const unversioned = join(bin, 'codex.exe');
  return executableTime(unversioned) !== null ? unversioned : 'codex.exe';
}
