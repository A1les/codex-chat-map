import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, utimesSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveCodexCli } from '../src/codex-cli.mjs';
import { savedCatalog } from '../src/saved-catalog.mjs';

test('a retired Codex path in the installed plugin falls back to the desktop runtime', () => {
  const env = {
    CHAT_MAP_CODEX_BIN: join(tmpdir(), 'retired-cli', 'codex.exe'),
    CODEX_APP_RUNTIME_CLI_PATH: process.execPath,
  };
  assert.equal(resolveCodexCli(env, 'win32'), process.execPath);
  assert.equal(
    resolveCodexCli(
      { ...env, CHAT_MAP_CODEX_BIN: process.execPath, CODEX_APP_RUNTIME_CLI_PATH: '' },
      'win32',
    ),
    process.execPath,
  );
});

test('runtime discovery handles an update between two calls and ignores directories containing only helper tools', (t) => {
  const local = mkdtempSync(join(tmpdir(), 'chat-map-cli-'));
  t.after(() => rmSync(local, { recursive: true, force: true }));
  const bin = join(local, 'OpenAI', 'Codex', 'bin');
  const add = (name, filename = 'codex.exe') => {
    const dir = join(bin, name);
    mkdirSync(dir, { recursive: true });
    const path = join(dir, filename);
    writeFileSync(path, '');
    return path;
  };
  const old = add('0123456789abcdef');
  utimesSync(old, 100, 100);
  add('ffffffffffffffff', 'rg.exe');
  const env = { LOCALAPPDATA: local };
  assert.equal(resolveCodexCli(env, 'win32'), old);
  const current = add('aaaaaaaaaaaaaaaa');
  assert.equal(resolveCodexCli(env, 'win32'), current);
  unlinkSync(old);
  assert.equal(resolveCodexCli({ ...env, CHAT_MAP_CODEX_BIN: old }, 'win32'), current);
  unlinkSync(current);
  assert.equal(resolveCodexCli(env, 'win32'), 'codex.exe');
});

test('saved startup preserves section membership and notes without including stray annotations or duplicate cards', () => {
  const layout = {
    boards: {
      'native-project:p': {
        nodes: {
          'section:start': { title: 'Geometry' },
          a: { type: 'chat', chatId: 'a', note: 'My note', autoTitle: 'Result' },
          turn: { type: 'turn', chatId: 'a' },
        },
      },
      'section:s': {
        nodes: {
          'section:start': { title: 'Tests' },
          b: { type: 'chat', chatId: 'b' },
          copy: { type: 'chat', chatId: 'b' },
        },
      },
    },
    annotations: {
      b: { forkedFromId: 'a', analysis: { title: 'Comparison' } },
      other: { analysis: { title: 'Unrelated' } },
    },
  };
  const before = structuredClone(layout);
  const catalog = savedCatalog(layout);
  assert.deepEqual(layout, before);
  assert.equal(catalog.savedOnly, true);
  assert.deepEqual(
    catalog.chats.map((c) => [c.id, c.sectionKey, c.title, c.forkedFromId]),
    [
      ['a', 'native-project:p', 'Result', null],
      ['b', 'section:s', 'Comparison', 'a'],
    ],
  );
  assert.equal(catalog.projects[0].name, 'Geometry');
  assert.equal(catalog.sections[0].name, 'Tests');
  assert.deepEqual(savedCatalog({}).chats, []);
});
