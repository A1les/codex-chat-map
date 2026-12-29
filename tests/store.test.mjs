import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { createStore, emptyLayout, validateLayout } from '../src/store.mjs';
import { toChatGraph } from '../src/chat-graph.mjs';
import { setCardNote } from '../src/section-flow.mjs';

test('personal card note survives a simultaneous section summary and database reopen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-map-note-')),
    path = join(dir, 'layout.sqlite');
  let store = createStore(path);
  try {
    const chats = [{ id: 'a', sectionName: 'Geometry' }],
      layout = emptyLayout();
    layout.boards.geometry = toChatGraph(null, chats, layout);
    store.save(layout, 0);
    const base = store.read().layout,
      notes = structuredClone(base),
      organized = structuredClone(base);
    setCardNote(notes.boards.geometry.nodes['chat:a'], '复核这一版查看器');
    organized.boards.geometry = toChatGraph(organized.boards.geometry, chats, organized, {
      chats: [{ id: 'a', title: '重建公寓', output: '公寓查看器', status: 'completed', topics: [] }],
      relationships: [],
    });
    assert.deepEqual(store.merge(base, organized).conflicts, []);
    assert.deepEqual(store.merge(base, notes).conflicts, []);
    store.close();
    store = createStore(path);
    const node = store.read().layout.boards.geometry.nodes['chat:a'];
    assert.equal(node.note, '复核这一版查看器');
    assert.equal(node.compactOutput, '公寓查看器');
  } finally {
    store.close();
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith('chat-map-note-'));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('layout survives reopening and rejects stale writes from another window', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-map-test-'));
  const path = join(dir, 'layout.sqlite');
  let a = createStore(path),
    b = createStore(path);
  try {
    const initial = a.read();
    const layout = emptyLayout();
    layout.folders.push({ id: 'folder:one', name: '实验', parent: null });
    layout.placements['thread-1'] = { parent: 'folder:one', order: 0 };
    layout.positions['all|thread-1'] = { x: 99, y: 47 };
    layout.links.push({ from: 'thread-1', to: 'thread-2' });
    assert.equal(a.save(layout, initial.revision).revision, 1);
    assert.throws(() => b.save(emptyLayout(), 0), /合并/);
    a.close();
    a = createStore(path);
    assert.deepEqual(a.read(), { revision: 1, layout });
  } finally {
    a.close();
    b.close();
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith('chat-map-test-'));
    rmSync(dir, { recursive: true, force: true });
  }
});
test('stale views merge different fields, model results and edge additions without losing edits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chat-map-test-')),
    path = join(dir, 'layout.sqlite'),
    a = createStore(path),
    b = createStore(path);
  try {
    const base = a.read().layout,
      first = structuredClone(base),
      second = structuredClone(base);
    first.positions['scope|chat'] = { x: -20, y: 100 };
    first.annotations.chat = { analysis: { title: '模型标题' }, summary: '保留说明' };
    first.links.push({ id: 'e1', from: 'a', to: 'b' });
    second.annotations.chat = { pinnedArtifacts: ['result.html'] };
    second.links.push({ id: 'e2', from: 'b', to: 'c' });
    assert.equal(a.merge(base, first).conflicts.length, 0);
    const result = b.merge(base, second);
    assert.equal(result.conflicts.length, 0);
    assert.equal(result.layout.annotations.chat.analysis.title, '模型标题');
    assert.deepEqual(result.layout.annotations.chat.pinnedArtifacts, ['result.html']);
    assert.equal(result.layout.positions['scope|chat'].x, -20);
    assert.equal(result.layout.links.length, 2);
    const rev = result.revision;
    assert.equal(b.merge(base, second).revision, rev, 'replayed saves are idempotent');
    const older = result.layout,
      one = structuredClone(older),
      two = structuredClone(older);
    one.annotations.chat.summary = '远端编辑';
    two.annotations.chat.summary = '本地编辑';
    a.merge(older, one);
    const conflict = b.merge(older, two);
    assert.deepEqual(conflict.conflicts, ['annotations.chat.summary']);
    assert.equal(a.read().layout.annotations.chat.summary, '远端编辑');
  } finally {
    a.close();
    b.close();
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith('chat-map-test-'));
    rmSync(dir, { recursive: true, force: true });
  }
});
test('reject cyclic and orphaned folder relationships without writing', () => {
  const layout = emptyLayout();
  layout.folders = [
    { id: 'folder:a', name: 'A', parent: 'folder:b' },
    { id: 'folder:b', name: 'B', parent: 'folder:a' },
  ];
  assert.throws(() => validateLayout(layout), /循环/);
  layout.folders[1].parent = null;
  assert.equal(validateLayout(layout), layout);
  layout.placements.x = { parent: 'folder:missing', order: 0 };
  assert.throws(() => validateLayout(layout), /排列/);
});
