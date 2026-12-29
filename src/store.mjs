import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { codexHome } from './catalog.mjs';
import { mergeLayouts } from './merge.mjs';
import { validateBoard } from './board.mjs';

export const emptyLayout = () => ({
  canvasVersion: 4,
  folders: [],
  placements: {},
  positions: {},
  links: [],
  annotations: {},
  parents: {},
  sectionNotes: {},
  autoSummaries: {},
  boards: {},
  turnSummaries: {},
});
export function validateLayout(layout) {
  if (
    !layout ||
    !Array.isArray(layout.folders) ||
    !Array.isArray(layout.links) ||
    !layout.placements ||
    !layout.positions
  )
    throw new Error('布局格式不正确');
  if (JSON.stringify(layout).length > 8_000_000) throw new Error('布局过大');
  for (const board of Object.values(layout.boards || {})) validateBoard(board);
  for (const [id, p] of Object.entries(layout.parents || {})) {
    if (!p || (p.parent !== null && typeof p.parent !== 'string'))
      throw new Error('聊天父节点格式不正确');
    const seen = new Set([id]);
    let parent = p.parent;
    while (parent) {
      if (seen.has(parent)) throw new Error('聊天树不能形成循环');
      seen.add(parent);
      parent = layout.parents?.[parent]?.parent;
    }
  }
  for (const a of Object.values(layout.annotations || {})) {
    if (
      !a ||
      typeof a !== 'object' ||
      (a.summary != null && (typeof a.summary !== 'string' || a.summary.length > 12000))
    )
      throw new Error('摘要格式不正确');
  }
  const ids = new Set();
  for (const f of layout.folders) {
    if (
      typeof f.id !== 'string' ||
      !f.id.startsWith('folder:') ||
      ids.has(f.id) ||
      typeof f.name !== 'string' ||
      !f.name.trim() ||
      f.name.length > 120
    )
      throw new Error('文件夹格式不正确');
    ids.add(f.id);
  }
  for (const f of layout.folders) {
    let parent = f.parent;
    const seen = new Set([f.id]);
    while (parent) {
      if (!ids.has(parent) || seen.has(parent)) throw new Error('文件夹关系不能形成循环');
      seen.add(parent);
      parent = layout.folders.find((x) => x.id === parent).parent;
    }
  }
  for (const p of Object.values(layout.placements)) {
    if (!p || (p.parent != null && !ids.has(p.parent)) || !Number.isFinite(p.order))
      throw new Error('聊天排列格式不正确');
  }
  for (const p of Object.values(layout.positions)) {
    if (
      !p ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      Math.abs(p.x) > 100000 ||
      Math.abs(p.y) > 100000
    )
      throw new Error('节点位置不正确');
  }
  for (const l of layout.links)
    if (typeof l.from !== 'string' || typeof l.to !== 'string' || l.from === l.to)
      throw new Error('关联格式不正确');
  return layout;
}
export function createStore(path = join(codexHome, 'chat-map', 'layout.sqlite')) {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(
    'PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS layout (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL)',
  );
  db.exec('CREATE TABLE IF NOT EXISTS operations (id TEXT PRIMARY KEY, body TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO layout VALUES (1,0,?)').run(JSON.stringify(emptyLayout()));
  return {
    read() {
      const r = db.prepare('SELECT revision,body FROM layout WHERE id=1').get();
      return { revision: r.revision, layout: JSON.parse(r.body) };
    },
    save(layout, revision) {
      validateLayout(layout);
      const r = db
        .prepare('UPDATE layout SET body=?, revision=revision+1 WHERE id=1 AND revision=?')
        .run(JSON.stringify(layout), revision);
      if (!r.changes) throw new Error('地图已有新修改；请合并当前改动后保存。');
      return this.read();
    },
    merge(base, local) {
      validateLayout(base);
      validateLayout(local);
      db.exec('BEGIN IMMEDIATE');
      try {
        const current = this.read(),
          merged = mergeLayouts(base, local, current.layout);
        if (merged.conflicts.length) {
          db.exec('ROLLBACK');
          return { ...current, conflicts: merged.conflicts };
        }
        validateLayout(merged.layout);
        if (JSON.stringify(merged.layout) !== JSON.stringify(current.layout))
          db.prepare('UPDATE layout SET body=?, revision=revision+1 WHERE id=1').run(
            JSON.stringify(merged.layout),
          );
        db.exec('COMMIT');
        return { ...this.read(), conflicts: [] };
      } catch (e) {
        try {
          db.exec('ROLLBACK');
        } catch {}
        throw e;
      }
    },
    operation(id, value) {
      if (value !== undefined)
        db.prepare(
          'INSERT INTO operations VALUES (?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body',
        ).run(id, JSON.stringify(value));
      const r = db.prepare('SELECT body FROM operations WHERE id=?').get(id);
      return r ? JSON.parse(r.body) : null;
    },
    claimOperation(id, value, replace) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const existing = this.operation(id);
        const claimed = replace(existing);
        if (claimed) this.operation(id, value);
        db.exec('COMMIT');
        return { claimed, value: claimed ? value : existing };
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    drafts() {
      return db
        .prepare("SELECT body FROM operations WHERE id LIKE 'new-chat:%'")
        .all()
        .map((r) => JSON.parse(r.body))
        .filter((r) => r.status === 'completed')
        .map((r) => r.result);
    },
    close() {
      db.close();
    },
  };
}
