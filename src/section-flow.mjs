import { t } from './i18n.mjs';

export const SECTION_START = 'section:start';
export const CARD_SIZE = { w: 230, h: 76 };

const order = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id);
// The gap between cards is fixed. Keep the full label in the edge details.
function short(text, limit) {
  const value = String(text || '').trim();
  let prefix = '',
    width = 0;
  for (const char of value) {
    width += char.codePointAt(0) > 255 ? 2 : 1;
    if (width > limit) return prefix.trimEnd() + '…';
    prefix += char;
  }
  return value;
}

export function cardCopy(node, annotation = {}, chat = {}) {
  const analysis = annotation.analysis || {},
    rounds = annotation.rounds || [];
  const inherited = rounds.length > 0 && rounds.every((r) => r.inherited);
  const status = node.status || analysis.status;
  const title =
    node.title ||
    annotation.displayTitle ||
    node.autoTitle ||
    analysis.title ||
    chat.title ||
    t('新聊天', 'New chat');
  const result = analysis.keyResults?.find((r) => r.label)?.label;
  const fallback =
    status === 'blocked'
      ? t('待解决阻塞', 'Blocked')
      : status === 'planned'
        ? t('待实施', 'Planned')
        : t('待整理产出', 'No summary yet');
  const output =
    node.text ||
    node.compactOutput ||
    (inherited
      ? t('沿用上游成果 · 无新增', 'Inherited · No new results')
      : result || node.autoSummary || analysis.outcome || fallback);
  return { title, output };
}

export function setCardNote(node, value) {
  const note = String(value || '').trim();
  if (note.length > 600)
    throw Error(t('卡片备注最多 600 字', 'Card notes can contain up to 600 characters.'));
  if (note) {
    node.note = note;
    if (node.h < CARD_SIZE.h + 24) {
      node.noteHeightBefore = node.h;
      node.h = CARD_SIZE.h + 24;
    }
  } else {
    delete node.note;
    if (node.h === CARD_SIZE.h + 24 && node.noteHeightBefore) node.h = node.noteHeightBefore;
    delete node.noteHeightBefore;
  }
}

export function sectionCaption(notes, story) {
  return (
    story?.headline ||
    String(notes || '')
      .split('\n')
      .find((s) => s.trim())
      ?.replace(/^\s*(?:(?:分区)?目标|(?:section )?goal)\s*[：:]\s*/i, '')
      .trim() ||
    t('分区工作主线', 'Section overview')
  );
}

// Membership, native ancestry and work transferred between chats are independent facts.
// Group coincident endpoints for drawing, keep the underlying records for inspection.
export function sectionFlow(board) {
  const kinds = {
    flow: t('接续', 'Follows'),
    depends: t('依赖', 'Uses'),
    reference: t('参考', 'Refers to'),
    related: t('关联', 'Related'),
    contains: t('包含', 'Contains'),
    fork: 'Fork',
  };
  const chats = Object.values(board.nodes)
    .filter((n) => n.type === 'chat')
    .sort(order);
  const ids = new Set(chats.map((n) => n.id)),
    groups = new Map(),
    parents = new Map();
  function group(from, to) {
    const key = from + '>' + to;
    if (!groups.has(key)) groups.set(key, { id: 'trace:' + key, from, to, route: 'curve', records: [] });
    return groups.get(key);
  }
  for (const e of Object.values(board.edges)) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    if (e.type === 'fork' && !board.showForks) continue;
    if (e.origin === 'chat-model' && !board.chatGraph.showDependencies) continue;
    group(e.from, e.to).records.push(e);
  }
  if (board.showForks)
    for (const chat of chats) {
      const from = 'chat:' + chat.forkedFromId;
      if (chat.forkedFromId && ids.has(from) && from !== chat.id) group(from, chat.id).fork = true;
    }
  // Explicit tree edits are independent of the original links and native fork data.
  for (const c of chats) {
    const from = board.chatGraph?.treeParents?.[c.id];
    if (from === SECTION_START || (ids.has(from) && from !== c.id)) group(from, c.id).pinned = true;
  }
  for (const edge of groups.values()) {
    const record =
      edge.records.find((r) => r.type === 'flow' || r.type === 'depends') ||
      edge.records.find((r) => r.type !== 'fork');
    edge.fork = Boolean(edge.fork || edge.records.some((r) => r.type === 'fork'));
    edge.type = record?.type || (edge.fork ? 'fork' : 'contains');
    if (edge.from === SECTION_START) edge.membership = true;
    edge.route = record?.origin === 'manual' ? record.route || 'curve' : 'curve';
    const label =
      edge.pinned && !record ? t('手动', 'Manual') : record?.label || kinds[edge.type] || kinds.related;
    edge.label = edge.fork ? (record ? '⑂ Fork · ' + short(label, 8) : '⑂ Fork') : short(label, 15);
    edge.explanation = [
      edge.fork ? t('Codex 原生 Fork', 'Native Codex fork') : null,
      ...edge.records.map((e) => e.explanation || e.label || kinds[e.type]),
    ]
      .filter(Boolean)
      .join('\n');
  }
  // A real fork is the stable parent when evidence adds a second incoming arrow.
  const rank = (e) =>
    e.pinned
      ? -1
      : e.fork
        ? 0
        : e.records.some((r) => r.origin === 'manual')
          ? 1
          : e.type === 'reference' || e.type === 'related'
            ? 3
            : 2;
  for (const e of [...groups.values()].sort((a, b) => rank(a) - rank(b))) {
    if (parents.has(e.to)) continue;
    // A comparison alone is not a parent/child relationship.
    if (!e.fork && !e.pinned && ['reference', 'related'].includes(e.type)) continue;
    let p = e.from;
    while (p && p !== e.to) p = parents.get(p);
    if (p === e.to) continue;
    parents.set(e.to, e.from);
    e.primary = true;
  }
  for (const c of chats)
    if (!parents.has(c.id)) {
      parents.set(c.id, SECTION_START);
      const edge = group(SECTION_START, c.id);
      Object.assign(edge, {
        primary: true,
        membership: true,
        type: 'contains',
        label: '',
        explanation: t('直属聊天', 'Chat in this section'),
      });
    }
  const children = new Map([SECTION_START, ...ids].map((id) => [id, []]));
  for (const c of chats) children.get(parents.get(c.id)).push(c.id);
  return { edges: [...groups.values()], parents, children };
}

export function arrangeSection(
  board,
  { preserveManual = false, gutter = 120, rowGap = 32, graph = sectionFlow(board) } = {},
) {
  const root = board.nodes[SECTION_START];
  if (!root) return board;
  const chats = Object.values(board.nodes)
    .filter((n) => n.type === 'chat')
    .sort(order);
  const fixed = Object.values(board.nodes).filter((n) =>
    n.id === SECTION_START || n.type === 'chat' ? preserveManual && n.positionManual : !n.groupId,
  );
  const pins = new Map(fixed.map((n) => [n.id, { x: n.x, y: n.y }]));
  const widths = [],
    depths = new Map(),
    spans = new Map();
  const visit = (id, depth) => {
    const n = board.nodes[id];
    depths.set(id, depth);
    widths[depth] = Math.max(widths[depth] || 0, n.w);
    const children = graph.children.get(id) || [];
    const h =
      children.reduce((sum, c) => sum + visit(c, depth + 1), 0) +
      Math.max(0, children.length - 1) * rowGap;
    const span = Math.max(h, n.h);
    spans.set(id, span);
    return span;
  };
  visit(SECTION_START, 0);
  const columns = [32];
  for (let i = 1; i < widths.length; i++) columns.push(columns[i - 1] + widths[i - 1] + gutter);
  const place = (id, top) => {
    const n = board.nodes[id],
      children = graph.children.get(id) || [],
      center = top + spans.get(id) / 2;
    n.x = columns[depths.get(id)];
    n.y = center - n.h / 2;
    const childHeight =
      children.reduce((sum, c) => sum + spans.get(c), 0) + Math.max(0, children.length - 1) * rowGap;
    let next = center - childHeight / 2;
    for (const c of children) {
      place(c, next);
      next += spans.get(c) + rowGap;
    }
  };
  if (board.chatGraph.mode === 'grid') {
    root.x = 32;
    root.y = 32;
    const cols = Math.max(2, Math.ceil(Math.sqrt(chats.length))),
      width = Math.max(CARD_SIZE.w, ...chats.map((n) => n.w)) + gutter,
      height = Math.max(CARD_SIZE.h, ...chats.map((n) => n.h)) + rowGap;
    chats.forEach((n, i) => {
      n.x = root.x + root.w + gutter + (i % cols) * width;
      n.y = 32 + Math.floor(i / cols) * height;
    });
  } else place(SECTION_START, 32);
  for (const [id, p] of pins) Object.assign(board.nodes[id], p);
  const held = [...fixed],
    overlaps = (a, b) =>
      a.x < b.x + b.w + 16 && a.x + a.w + 16 > b.x && a.y < b.y + b.h + 16 && a.y + a.h + 16 > b.y;
  for (const n of [root, ...chats].filter((n) => !pins.has(n.id))) {
    let other;
    while ((other = held.find((o) => overlaps(n, o)))) n.y = other.y + other.h + rowGap;
    held.push(n);
  }
  return board;
}

// Keep the saved wide map in world coordinates. Narrow panels get their own
// reading order and manual positions, so opening the sidebar cannot move the main map.
export function narrowSectionView(board, width, graph = sectionFlow(board)) {
  const view = structuredClone(board),
    saved = board.chatGraph.narrowPositions || {};
  let y = 16;
  function visit(id, depth) {
    const n = view.nodes[id],
      indent = 14 * Math.min(depth, 5);
    n.x = 16 + indent;
    n.y = y;
    n.w = Math.min(n.w, Math.max(156, (width || 359) - 36 - indent));
    Object.assign(n, saved[id]);
    if (n.note) n.h = Math.max(n.h, CARD_SIZE.h + 24);
    y += n.h + 34;
    for (const child of graph.children.get(id) || []) visit(child, depth + 1);
  }
  visit(SECTION_START, 0);
  for (const n of Object.values(view.nodes))
    if (n.id !== SECTION_START && n.type !== 'chat' && saved[n.id]) Object.assign(n, saved[n.id]);
  return view;
}

export function commitNarrowEdit(board, before, view) {
  for (const n of Object.values(view.nodes)) {
    const old = before.nodes[n.id],
      target = board.nodes[n.id];
    if (!old || !target) continue;
    if (['x', 'y', 'w', 'h'].some((k) => old[k] !== n[k])) {
      board.chatGraph.narrowPositions ||= {};
      board.chatGraph.narrowPositions[n.id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
    if (old.groupId !== n.groupId) {
      if (n.groupId) target.groupId = n.groupId;
      else delete target.groupId;
    }
  }
  for (const [id, edge] of Object.entries(view.edges)) if (!before.edges[id]) board.edges[id] = edge;
}

// Graph visibility switches only change the drawing of the free canvas.
export function sectionTree(board) {
  return sectionFlow({
    ...board,
    showForks: true,
    chatGraph: { ...board.chatGraph, showDependencies: true },
  });
}

// The tree is a read-through view of the graph. Folding or filtering must never
// remove underlying chats, change notes, or replace saved free-canvas positions.
export function treeProjection(board, { matches, collapsed = {}, width } = {}) {
  const graph = sectionTree(board);
  const visible = new Set([SECTION_START]);
  if (matches) {
    for (let id of matches) {
      while (id && !visible.has(id)) {
        visible.add(id);
        id = graph.parents.get(id);
      }
    }
  } else {
    for (const parent of visible) {
      if (parent !== SECTION_START && collapsed[parent]) continue;
      for (const child of graph.children.get(parent) || []) visible.add(child);
    }
  }
  const view = structuredClone(board);
  view.chatGraph.mode = 'relations';
  for (const [id, n] of Object.entries(view.nodes)) {
    if (!visible.has(id)) {
      delete view.nodes[id];
      continue;
    }
    delete n.groupId;
    delete n.positionManual;
    if (id === SECTION_START) {
      n.w = 196;
      n.h = 96;
    } else {
      n.w = 236;
      n.h = n.note ? 95 : 72;
    }
  }
  for (const [id, edge] of Object.entries(view.edges)) {
    if (!view.nodes[edge.from] || !view.nodes[edge.to]) delete view.edges[id];
  }
  const primary = graph.edges.filter((e) => e.primary && visible.has(e.from) && visible.has(e.to));
  const pruned = { children: new Map() };
  for (const id of visible)
    pruned.children.set(
      id,
      (graph.children.get(id) || []).filter((c) => visible.has(c)),
    );
  view.chatGraph.narrowPositions = {};
  const projected = width
    ? narrowSectionView(view, width, pruned)
    : arrangeSection(view, { gutter: 94, rowGap: 23, graph: pruned });
  const positions = width ? board.chatGraph.treePortrait : board.chatGraph.treePositions;
  if (!matches)
    for (const [id, p] of Object.entries(positions || {})) {
      const n = projected.nodes[id];
      if (n && Number.isFinite(p?.x) && Number.isFinite(p.y)) {
        n.x = p.x;
        n.y = p.y;
        if (Number.isFinite(p.w) && p.w >= 120) n.w = p.w;
        if (Number.isFinite(p.h)) n.h = Math.max(n.h, p.h);
      }
    }
  return { view: projected, graph: { ...graph, edges: primary }, visible };
}
export function setTreeParent(board, id, parent) {
  if (board.nodes[id]?.type !== 'chat') return false;
  if (parent == null) {
    if (board.chatGraph.treeParents) delete board.chatGraph.treeParents[id];
    return true;
  }
  if (parent !== SECTION_START && board.nodes[parent]?.type !== 'chat') return false;
  const { parents } = sectionTree(board);
  for (let p = parent; p; p = parents.get(p)) if (id === p) return false;
  (board.chatGraph.treeParents ||= {})[id] = parent;
  return true;
}
export function commitTreeEdit(board, before, view, narrow = false) {
  const key = narrow ? 'treePortrait' : 'treePositions';
  for (const [id, n] of Object.entries(view.nodes)) {
    const old = before.nodes[id];
    if (!old || !board.nodes[id]) continue;
    if (['x', 'y', 'w', 'h'].some((k) => old[k] !== n[k])) {
      (board.chatGraph[key] ||= {})[id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
  }
  for (const [id, edge] of Object.entries(view.edges)) {
    if (!before.edges[id]) board.edges[id] = edge;
  }
}
