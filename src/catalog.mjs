import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { resolveCodexCli } from './codex-cli.mjs';
import { t } from './i18n.mjs';

export const codexHome =
  process.env.CHAT_MAP_CODEX_HOME || process.env.CODEX_HOME || join(homedir(), '.codex');
export async function withAppServer(action, { signal, modelOnly = false, language } = {}) {
  const bin = resolveCodexCli();
  const args = ['app-server', '--stdio'];
  if (modelOnly)
    args.push(
      '-c',
      'features.shell_tool=false',
      '-c',
      'features.unified_exec=false',
      '-c',
      'features.multi_agent=false',
      '-c',
      'features.apps=false',
      '-c',
      'web_search="disabled"',
    );
  const child = spawn(bin, args, {
    windowsHide: true,
    env: { ...process.env, CODEX_HOME: codexHome },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const pending = new Map();
  const listeners = new Set();
  let nextId = 1;
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout });
  let failure;
  const fail = (e) => {
    failure ||= e;
    for (const p of pending.values()) p.reject(e);
    pending.clear();
  };
  child.on('error', fail);
  child.stdin.on('error', fail);
  child.on('exit', () =>
    fail(new Error(t('聊天索引服务已退出', 'Codex stopped serving the chat index.', language))),
  );
  lines.on('line', (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.method) {
      if (msg.id != null)
        child.stdin.write(
          JSON.stringify({
            id: msg.id,
            error: { code: -32601, message: 'Summary service does not execute tools or approvals' },
          }) + '\n',
        );
      else for (const listener of listeners) listener(msg.method, msg.params);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  });
  function rpc(method, params, timeoutMs = 30000) {
    if (failure) return Promise.reject(failure);
    return new Promise((resolve, reject) => {
      const id = nextId++;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(t(`Codex 请求超时：${method}`, `Codex timed out during ${method}.`, language)));
      }, timeoutMs);
      pending.set(id, {
        resolve: (v) => {
          clearTimeout(timeout);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timeout);
          reject(e);
        },
      });
      child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
    });
  }
  const abort = () => {
    fail(new Error(t('操作已取消', 'Operation cancelled.', language)));
    child.kill();
  };
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  try {
    await rpc('initialize', {
      clientInfo: { name: 'chat_map', version: '0.11.0' },
      capabilities: { experimentalApi: true },
    });
    child.stdin.write('{"method":"initialized"}\n');
    return await action(rpc, (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    });
  } finally {
    signal?.removeEventListener('abort', abort);
    lines.close();
    child.stdin.end();
    // Let app-server shut down its own MCP children before enforcing a timeout.
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          child.kill();
          resolve();
        }, 1500);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    child.stdout.destroy();
    child.stderr.destroy();
    child.stdin.destroy();
  }
}
export async function listChats(language) {
  return withAppServer(
    async (rpc) => {
      const chats = [];
      let cursor;
      do {
        const result = await rpc('thread/list', {
          limit: 100,
          cursor,
          sortKey: 'updated_at',
          useStateDbOnly: true,
          modelProviders: [],
          sourceKinds: ['cli', 'vscode', 'appServer'],
        });
        for (const t of result.data)
          chats.push({
            id: t.id,
            title: t.name?.trim() || (language === 'en' ? 'Untitled chat' : '未命名聊天'),
            cwd: t.cwd || '',
            updatedAt: t.updatedAt,
            createdAt: t.createdAt,
            url: `codex://threads/${encodeURIComponent(t.id)}`,
            forkedFromId: t.forkedFromId || null,
            projectId: t.projectId || null,
            section: t.section || null,
          });
        cursor = result.nextCursor;
      } while (cursor && chats.length < 10000);
      let projects = [],
        sections = [],
        legacy = {};
      try {
        projects = (await rpc('project/list', {})).data || [];
      } catch {}
      try {
        sections = (await rpc('threadSection/list', {})).data || [];
      } catch {}
      try {
        legacy = JSON.parse(await readFile(join(codexHome, '.codex-global-state.json'), 'utf8'));
      } catch {}
      const norm = (x) => {
        const path = x || '';
        return (process.platform === 'win32' ? path.replaceAll('\\', '/').toLowerCase() : path).replace(
          /\/$/,
          '',
        );
      };
      for (const c of chats) {
        const old = legacy['local-projects']?.[legacy['thread-project-assignments']?.[c.id]?.projectId];
        const project =
          projects.find((p) => c.projectId && p.id === c.projectId) ||
          projects.find(
            (p) => old?.rootPaths?.[0] && norm(p.roots?.[0]?.path) === norm(old.rootPaths[0]),
          ) ||
          projects.find((p) => c.cwd && p.roots?.some((root) => norm(root.path) === norm(c.cwd)));
        c.sectionKey = c.section
          ? `section:${c.section.id}`
          : project
            ? `native-project:${project.id}`
            : `project:${c.cwd}`;
        c.sectionName =
          c.section?.name ||
          project?.name ||
          c.cwd.split(/[\\/]/).filter(Boolean).at(-1) ||
          (language === 'en' ? 'No project' : '无项目');
        c.membershipSource = c.section
          ? 'native-section'
          : c.projectId || old
            ? 'native-project'
            : 'directory-fallback';
      }
      return { chats, projects, sections, truncated: Boolean(cursor), fetchedAt: Date.now() };
    },
    { language },
  );
}

export async function readChats(ids, language) {
  return withAppServer(
    async (rpc) => {
      const results = [];
      for (const id of ids) {
        try {
          const response = await rpc('thread/read', { threadId: id, includeTurns: true });
          const t = response.thread;
          const inherited = new Set();
          if (t.forkedFromId) {
            try {
              const p = await rpc('thread/read', { threadId: t.forkedFromId, includeTurns: true });
              for (const turn of p.thread.turns || []) inherited.add(turn.id);
            } catch {}
          }
          results.push({
            id,
            forkedFromId: t.forkedFromId || null,
            turns: (t.turns || []).map((turn) => ({
              id: turn.id,
              inherited: inherited.has(turn.id),
              status: turn.status,
              requests: (turn.items || [])
                .filter((i) => i.type === 'userMessage')
                .flatMap((i) => (i.content || []).filter((x) => x.type === 'text').map((x) => x.text)),
              messages: (turn.items || [])
                .filter((i) => i.type === 'agentMessage' && i.text)
                .map((i) => ({ text: i.text, phase: i.phase || 'final_answer' })),
            })),
          });
        } catch (e) {
          results.push({ id, error: e.message });
        }
      }
      return results;
    },
    { language },
  );
}
