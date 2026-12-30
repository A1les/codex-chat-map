import { SECTION_START, CARD_SIZE, arrangeSection, sectionCaption } from './section-flow.mjs';
import { t } from './i18n.mjs';
export const chatId = (id) => `chat:${id}`;
const overlap = (a, b, p = 24) =>
  a.x < b.x + b.w + p && a.x + a.w + p > b.x && a.y < b.y + b.h + p && a.y + a.h + p > b.y;
export function nextChatPosition(board, fromId) {
  const from = board.nodes[fromId],
    rect = { x: from.x + from.w + 101, y: from.y, ...CARD_SIZE };
  while (Object.values(board.nodes).some((n) => overlap(rect, n))) rect.y += rect.h + 32;
  return { x: rect.x, y: rect.y };
}

// A chat has exactly one identity on this board. Method-specific references
// remain useful as topics and evidence, never as duplicate conversation cards.
export function toChatGraph(previous, chats, layout = {}, plan = null, section = {}) {
  const board = structuredClone(previous || { version: 5, nodes: {}, edges: {}, suppressed: {} }),
    old = board.nodes;
  const upgrading = board.chatGraph?.version !== 2;
  const key = section.key || chats[0]?.sectionKey;
  const story = plan?.story || board.chatGraph?.story;
  const root = old[SECTION_START];
  const mapping = new Map(),
    nodes = {},
    retained = board.chatGraph?.retainedNotes || [];
  for (const n of Object.values(old)) if (n.type === 'chat') mapping.set(n.id, chatId(n.chatId));
  for (const n of Object.values(old)) {
    if (n.type === 'chat' || n.id === SECTION_START) continue;
    if (
      n.type === 'branch' ||
      n.origin === 'outline' ||
      (n.type === 'frame' && n.origin === 'semantic')
    ) {
      if (n.manual && !retained.some((x) => x.id === n.id))
        retained.push({ id: n.id, title: n.title, text: n.text });
      continue;
    }
    nodes[n.id] = n;
  }
  nodes[SECTION_START] = {
    id: SECTION_START,
    type: 'branch',
    origin: 'section-start',
    x: 32,
    y: 32,
    w: 176,
    h: 82,
    ...root,
    title: section.name || chats[0]?.sectionName || root?.title || t('分区', 'Section'),
    text: sectionCaption(layout.sectionNotes?.[key], story),
  };
  for (const [index, c] of [...chats].sort((a, b) => a.createdAt - b.createdAt).entries()) {
    if (board.suppressed?.[c.id]) continue;
    const id = chatId(c.id),
      refs = Object.values(old).filter((n) => n.type === 'chat' && n.chatId === c.id),
      existing = old[id];
    const topics = [
      ...new Set(
        refs
          .flatMap((n) => n.topics || [old[n.groupId || board.framework?.parents[n.id]]?.title])
          .filter(Boolean),
      ),
    ];
    const notes = refs
      .filter((n) => n.id !== id && n.manual)
      .map((n) => ({ title: n.title, text: n.text }));
    nodes[id] = {
      id,
      type: 'chat',
      chatId: c.id,
      x: 0,
      y: 0,
      ...CARD_SIZE,
      origin: 'chat-card',
      order: index,
      ...existing,
      topics,
      retainedNotes: [...(existing?.retainedNotes || []), ...notes],
    };
    if (upgrading && existing?.w === 336 && existing?.h === 224) Object.assign(nodes[id], CARD_SIZE);
    nodes[id].forkedFromId = c.forkedFromId || layout.annotations?.[c.id]?.forkedFromId || null;
    delete nodes[id].resultIndexes;
    delete nodes[id].turnIds;
    delete nodes[id].groupId;
    const value = plan?.chats?.find((n) => n.id === c.id);
    if (value)
      Object.assign(nodes[id], {
        autoTitle: value.title,
        autoSummary: value.summary,
        compactOutput: value.output || value.summary,
        status: value.status,
        topics: value.topics || [],
      });
  }
  for (const n of Object.values(nodes)) {
    if (n.groupId && !nodes[n.groupId]) delete n.groupId;
    if (mapping.has(n.ownerNodeId)) n.ownerNodeId = mapping.get(n.ownerNodeId);
  }
  const edges = {},
    seen = new Set();
  for (const e of Object.values(board.edges)) {
    if (
      e.origin === 'outline' ||
      (plan && ['framework-model', 'semantic', 'chat-model'].includes(e.origin) && !e.manual)
    )
      continue;
    const from = mapping.get(e.from) || e.from,
      to = mapping.get(e.to) || e.to;
    if (!nodes[from] || !nodes[to] || from === to) continue;
    const signature = `${from}|${to}|${e.type}|${e.label || ''}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    const automatic = ['framework-model', 'semantic'].includes(e.origin),
      id = automatic ? `chat-relation:${Object.keys(edges).length}:${from}:${to}` : e.id;
    edges[id] = { ...e, id, from, to, ...(automatic ? { origin: 'chat-model' } : {}) };
  }
  for (const [i, r] of (plan?.relationships || []).entries()) {
    const from = chatId(r.fromChatId),
      to = chatId(r.toChatId);
    if (!nodes[from] || !nodes[to] || from === to) continue;
    const id = `chat-model:${from}:${to}:${i}`;
    edges[id] = { ...r, id, from, to, route: 'curve', origin: 'chat-model' };
  }
  board.nodes = nodes;
  board.edges = edges;
  board.chatGraph = {
    mode: 'relations',
    showDependencies: true,
    ...board.chatGraph,
    version: 2,
    retainedNotes: retained,
    ...(story ? { story } : {}),
    ...(plan ? { model: plan.model, language: plan.language, generatedAt: plan.generatedAt } : {}),
  };
  if (upgrading) board.showForks = true;
  delete board.framework;
  delete board.semantic;
  if (upgrading || plan) layoutChatGraph(board, { preserveManual: true });
  validateChatGraph(board);
  return board;
}

export function validateChatGraph(board) {
  if (!board.chatGraph) return;
  const seen = new Set();
  for (const n of Object.values(board.nodes).filter((n) => n.type === 'chat')) {
    if (seen.has(n.chatId) || n.id !== chatId(n.chatId))
      throw Error(t('每个聊天只能对应一张卡片', 'Each chat must have exactly one card.'));
    seen.add(n.chatId);
    if (n.note != null && (typeof n.note !== 'string' || n.note.length > 600))
      throw Error(t('卡片备注最多 600 字', 'Card notes can contain up to 600 characters.'));
  }
  if (board.chatGraph.version === 2 && board.nodes[SECTION_START]?.origin !== 'section-start')
    throw Error(t('分区起点缺失', 'Missing section root.'));
  if (!['relations', 'grid'].includes(board.chatGraph.mode))
    throw Error(t('聊天布局不正确', 'Invalid chat layout.'));
}

export function layoutChatGraph(board, { preserveManual = false } = {}) {
  if (board.nodes[SECTION_START]) return arrangeSection(board, { preserveManual });
  const chats = Object.values(board.nodes)
    .filter((n) => n.type === 'chat')
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
  if (!chats.length) return board;
  const fixed = Object.values(board.nodes).filter((n) =>
    n.type === 'chat' ? preserveManual && n.positionManual : !n.groupId,
  );
  const pins = new Map(fixed.filter((n) => n.type === 'chat').map((n) => [n.id, { x: n.x, y: n.y }]));
  const width = Math.max(...chats.map((n) => n.w)) + 72,
    height = Math.max(...chats.map((n) => n.h)) + 32;
  const byId = new Map(chats.map((n) => [n.id, n])),
    parents = new Map(),
    children = new Map(chats.map((n) => [n.id, []]));
  if (board.chatGraph.mode === 'relations')
    for (const e of Object.values(board.edges)
      .filter((e) => e.type !== 'contains' && e.type !== 'fork' && byId.has(e.from) && byId.has(e.to))
      .sort((a, b) => Number(a.type === 'reference') - Number(b.type === 'reference'))) {
      if (parents.has(e.to)) continue;
      let p = e.from,
        cycle = false;
      while (p) {
        if (p === e.to) {
          cycle = true;
          break;
        }
        p = parents.get(p);
      }
      if (cycle) continue;
      parents.set(e.to, e.from);
      children.get(e.from).push(e.to);
    }
  const placed = new Set();
  let nextRow = 0;
  const leafCount = (id) =>
    Math.max(
      1,
      children.get(id).reduce((sum, c) => sum + leafCount(c), 0),
    );
  const place = (id, col, start) => {
    const n = byId.get(id),
      count = leafCount(id);
    n.x = 60 + col * width;
    n.y = 60 + (start + (count - 1) / 2) * height;
    placed.add(id);
    let row = start;
    for (const c of children.get(id)) {
      place(c, col + 1, row);
      row += leafCount(c);
    }
    return count;
  };
  for (const n of chats.filter((n) => !parents.has(n.id) && children.get(n.id).length)) {
    nextRow += place(n.id, 0, nextRow);
  }
  const occupied = [...placed].map((id) => byId.get(id));
  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(chats.length))));
  for (const n of chats.filter((n) => !placed.has(n.id))) {
    let slot = 0;
    do {
      n.x = 60 + (slot % cols) * width;
      n.y = 60 + Math.floor(slot / cols) * height;
      slot++;
    } while (occupied.some((o) => overlap(n, o)));
    occupied.push(n);
  }
  for (const [id, p] of pins) Object.assign(byId.get(id), p);
  // Explicitly positioned cards and free canvas objects survive model refresh.
  const held = [...fixed];
  for (const n of chats.filter((n) => !pins.has(n.id))) {
    let collision;
    while ((collision = held.find((o) => overlap(n, o)))) n.y = collision.y + collision.h + 32;
    held.push(n);
  }
  return board;
}

export function roundArtifacts(round, annotation, summary) {
  const ids = new Set(round.sourceTurnIds || [round.id]),
    found = new Map();
  for (const a of summary?.artifacts || [])
    if (ids.has(a.turnId) && a.status !== 'planned') found.set(a.target, a);
  for (const r of annotation?.analysis?.keyResults || [])
    for (const a of r.artifacts || [])
      if (ids.has(a.turnId) && a.status !== 'planned' && !found.has(a.target)) found.set(a.target, a);
  for (const a of annotation?.artifacts || [])
    if (ids.has(a.turnId) && a.status !== 'planned' && !found.has(a.target)) found.set(a.target, a);
  return [...found.values()];
}
