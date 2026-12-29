import {
  buildFramework,
  layoutFramework,
  validateFramework,
  syncFrameworkEdges,
  frameworkDescendants,
} from './framework.mjs';
import { layoutChatGraph, validateChatGraph } from './chat-graph.mjs';
import { SECTION_START, CARD_SIZE } from './section-flow.mjs';
import { t } from './i18n.mjs';
const idFor = (s) => encodeURIComponent(s).replaceAll('%', '_');
export const emptyBoard = () => ({ version: 5, nodes: {}, edges: {}, suppressed: {}, showForks: false });
export const chatNodeId = (id) => `chat:${id}`;
export function initialBoard(chats) {
  const board = emptyBoard();
  [...chats]
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((c, i) => {
      const id = chatNodeId(c.id);
      board.nodes[id] = {
        id,
        type: 'chat',
        chatId: c.id,
        x: 60 + (i % 3) * 390,
        y: 60 + Math.floor(i / 3) * 270,
        w: 336,
        h: 224,
        origin: 'catalog',
      };
    });
  return board;
}
export function addNewChats(board, chats) {
  let added = false;
  for (const c of chats) {
    if (
      board.suppressed[c.id] ||
      Object.values(board.nodes).some((n) => n.type === 'chat' && n.chatId === c.id)
    )
      continue;
    const bottom = Math.max(40, ...Object.values(board.nodes).map((n) => n.y + n.h));
    const id = chatNodeId(c.id);
    board.nodes[id] = {
      id,
      type: 'chat',
      chatId: c.id,
      x: 60,
      y: bottom + 50,
      ...(board.chatGraph?.version === 2 ? CARD_SIZE : { w: 336, h: 224 }),
      forkedFromId: c.forkedFromId || null,
      origin: board.chatGraph ? 'chat-card' : 'catalog',
      order: Date.now(),
    };
    added = true;
    if (board.framework) {
      board.framework.parents[id] = board.framework.rootId;
      syncFrameworkEdges(board);
    }
  }
  if (added && board.chatGraph?.version === 2) layoutChatGraph(board, { preserveManual: true });
  return board;
}
export function validateBoard(board) {
  if (!board || !board.nodes || !board.edges || Object.keys(board.nodes).length > 3000)
    throw Error(t('画布节点格式不正确', 'Invalid canvas nodes.'));
  const types = new Set(['chat', 'frame', 'note', 'process', 'decision', 'turn', 'branch']);
  for (const [id, n] of Object.entries(board.nodes)) {
    if (
      id !== n.id ||
      !types.has(n.type) ||
      !['x', 'y', 'w', 'h'].every((k) => Number.isFinite(n[k])) ||
      Math.abs(n.x) > 100000 ||
      Math.abs(n.y) > 100000 ||
      n.w < 80 ||
      n.h < 40 ||
      n.w > (n.type === 'frame' ? 100000 : 10000) ||
      n.h > 10000
    )
      throw Error(t('画布节点尺寸或类型不正确', 'Invalid node dimensions or type.'));
    if (n.title != null && (typeof n.title !== 'string' || n.title.length > 500))
      throw Error(t('节点标题过长', 'Node title is too long.'));
    if (n.text != null && (typeof n.text !== 'string' || n.text.length > 12000))
      throw Error(t('节点内容过长', 'Node text is too long.'));
    if (
      n.groupId &&
      (!board.nodes[n.groupId] || board.nodes[n.groupId].type !== 'frame' || n.groupId === id)
    )
      throw Error(t('分组框不存在', 'Group frame not found.'));
    const seen = new Set([id]);
    let p = n.groupId;
    while (p) {
      if (seen.has(p)) throw Error(t('分组不能形成循环', 'Groups cannot form a cycle.'));
      seen.add(p);
      p = board.nodes[p]?.groupId;
    }
  }
  for (const [id, e] of Object.entries(board.edges))
    if (
      id !== e.id ||
      !board.nodes[e.from] ||
      !board.nodes[e.to] ||
      e.from === e.to ||
      !['flow', 'depends', 'reference', 'related', 'contains', 'fork'].includes(e.type)
    )
      throw Error(t('画布连线不正确', 'Invalid canvas connection.'));
  validateFramework(board);
  validateChatGraph(board);
  return board;
}
export function descendants(board, id) {
  const children = [],
    seen = new Set([id]);
  const visit = (p) => {
    for (const n of Object.values(board.nodes))
      if (n.groupId === p || board.framework?.parents[n.id] === p) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        children.push(n.id);
        visit(n.id);
      }
  };
  visit(id);
  return children;
}
export function removeNode(board, id) {
  const node = board.nodes[id];
  if (!node || id === SECTION_START) return;
  if (node.type === 'frame')
    for (const n of Object.values(board.nodes)) if (n.groupId === id) delete n.groupId;
  delete board.nodes[id];
  for (const [key, e] of Object.entries(board.edges))
    if (e.from === id || e.to === id) delete board.edges[key];
  if (board.framework) {
    const f = board.framework;
    if (id === f.rootId) {
      for (const [key, e] of Object.entries(board.edges))
        if (e.origin === 'outline') delete board.edges[key];
      delete board.framework;
    } else {
      const parent = f.parents[id] || f.rootId;
      for (const [child, p] of Object.entries(f.parents)) if (p === id) f.parents[child] = parent;
      delete f.parents[id];
      delete f.collapsed[id];
      delete f.sides[id];
      syncFrameworkEdges(board);
    }
  }
  if (node.chatId && !Object.values(board.nodes).some((n) => n.chatId === node.chatId))
    board.suppressed[node.chatId] = true;
}
export function addEdge(board, from, to, options = {}) {
  if (from === to || !board.nodes[from] || !board.nodes[to]) return null;
  const type = options.type || 'flow';
  if (Object.values(board.edges).some((e) => e.from === from && e.to === to && e.type === type))
    return null;
  const id = options.id || `edge:${globalThis.crypto.randomUUID()}`;
  board.edges[id] = { id, from, to, type, route: 'elbow', label: '', origin: 'manual', ...options };
  return id;
}
export function arrangeBoard(board) {
  if (board.chatGraph) return layoutChatGraph(board);
  if (board.framework) return layoutFramework(board, { preserveManual: false });
  const frames = Object.values(board.nodes)
    .filter((n) => n.type === 'frame' && !n.groupId)
    .sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6) || a.id.localeCompare(b.id));
  let rowY = 60,
    rowHeight = 0;
  for (const [i, frame] of frames.entries()) {
    if (i && i % 3 === 0) {
      rowY += rowHeight + 80;
      rowHeight = 0;
    }
    const children = Object.values(board.nodes)
      .filter(
        (n) =>
          n.groupId === frame.id &&
          (n.type !== 'turn' || board.nodes[n.ownerNodeId]?.groupId !== frame.id),
      )
      .sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6));
    frame.x = 60 + (i % 3) * 460;
    frame.y = rowY;
    frame.w = 408;
    let y = frame.y + 78;
    for (const child of children) {
      child.x = frame.x + 36;
      child.y = y;
      y += child.h + 36;
      const rounds = Object.values(board.nodes)
        .filter((n) => n.type === 'turn' && n.ownerNodeId === child.id)
        .sort((a, b) => a.order - b.order);
      for (const r of rounds) {
        r.x = child.x;
        r.y = y;
        y += r.h + 36;
      }
    }
    frame.h = Math.max(180, y - frame.y);
    rowHeight = Math.max(rowHeight, frame.h);
  }
  const loose = Object.values(board.nodes).filter((n) => n.type !== 'frame' && !n.groupId);
  let y = frames.length ? rowY + rowHeight + 80 : 60;
  loose
    .sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6))
    .forEach((n, i) => {
      n.x = 60 + (i % 3) * 390;
      n.y = y + Math.floor(i / 3) * 290;
    });
  return board;
}
export function arrangeGenerated(board) {
  const protectedIds = new Set();
  for (const n of Object.values(board.nodes))
    if (n.manual || n.origin === 'manual') {
      protectedIds.add(n.id);
      let p = n.groupId;
      while (p) {
        protectedIds.add(p);
        p = board.nodes[p]?.groupId;
      }
    }
  for (const id of [...protectedIds])
    if (board.nodes[id]?.type === 'frame') descendants(board, id).forEach((id) => protectedIds.add(id));
  const fixed = [...protectedIds].map((id) => structuredClone(board.nodes[id]));
  arrangeBoard(board);
  for (const n of fixed) board.nodes[n.id] = n;
  const occupied = fixed.filter((n) => !protectedIds.has(n.groupId)),
    overlaps = (a, b) =>
      a.x < b.x + b.w + 36 && a.x + a.w + 36 > b.x && a.y < b.y + b.h + 36 && a.y + a.h + 36 > b.y;
  for (const frame of Object.values(board.nodes).filter(
    (n) => n.type === 'frame' && !n.groupId && !protectedIds.has(n.id),
  )) {
    const oldY = frame.y;
    let collision;
    while ((collision = occupied.find((n) => overlaps(frame, n))))
      frame.y = collision.y + collision.h + 80;
    const dy = frame.y - oldY;
    for (const id of descendants(board, frame.id)) board.nodes[id].y += dy;
    occupied.push(frame);
  }
  return board;
}
export function applySemanticMap(previous, groups, chats, { model, generatedAt } = {}) {
  const board = structuredClone(previous || emptyBoard()),
    oldSemantic = new Set(
      Object.values(board.nodes)
        .filter((n) => n.origin === 'semantic' && !n.manual)
        .map((n) => n.id),
    );
  const suppressed = structuredClone(board.suppressed || {});
  const desired = new Set();
  const desiredEdges = new Set();
  for (const [gi, g] of groups.entries()) {
    const groupId = `method:${idFor(g.label)}`;
    desired.add(groupId);
    const old = board.nodes[groupId];
    board.nodes[groupId] = old?.manual
      ? old
      : {
          id: groupId,
          type: 'frame',
          title: g.label,
          text: g.description,
          x: 60,
          y: 60,
          w: 408,
          h: 400,
          origin: 'semantic',
          order: gi,
          ...(old ? { x: old.x, y: old.y, w: old.w, h: old.h } : {}),
        };
    for (const [i, entry] of g.entries.entries()) {
      if (suppressed[entry.chatId]) continue;
      const id = `ref:${idFor(g.label)}:${entry.chatId}`;
      desired.add(id);
      const existing = board.nodes[id];
      if (existing?.manual) continue;
      board.nodes[id] = {
        id,
        type: 'chat',
        chatId: entry.chatId,
        groupId,
        title: entry.title,
        text: entry.outcome,
        status: entry.status,
        turnIds: entry.turnIds,
        resultIndexes: entry.resultIndexes,
        origin: 'semantic',
        order: i,
        x: 96,
        y: 138 + i * 260,
        w: 336,
        h: 224,
        ...(existing ? { x: existing.x, y: existing.y, w: existing.w, h: existing.h } : {}),
      };
    }
    for (const r of g.relationships || []) {
      const from = `ref:${idFor(g.label)}:${r.fromChatId}`,
        to = `ref:${idFor(g.label)}:${r.toChatId}`,
        id = `semantic-edge:${idFor(g.label)}:${r.fromChatId}:${r.toChatId}`;
      if (!board.nodes[from] || !board.nodes[to]) continue;
      desiredEdges.add(id);
      if (!board.edges[id]?.manual)
        board.edges[id] = {
          id,
          from,
          to,
          type: r.type,
          route: 'elbow',
          label: r.label,
          turnIds: r.turnIds,
          origin: 'semantic',
        };
    }
  }
  for (const [id, e] of Object.entries(board.edges))
    if (e.origin === 'semantic' && !e.manual && !desiredEdges.has(id)) delete board.edges[id];
  for (const id of oldSemantic) if (!desired.has(id)) removeNode(board, id);
  for (const [id, n] of Object.entries(board.nodes))
    if (
      n.origin === 'catalog' &&
      Object.values(board.nodes).some(
        (other) => other.origin === 'semantic' && other.chatId === n.chatId,
      )
    )
      removeNode(board, id);
  board.suppressed = suppressed;
  addNewChats(board, chats);
  board.semantic = { model, generatedAt, groups: groups.map((g) => g.label) };
  // Reflow generated groups while preserving manually placed nodes and their groups.
  if (board.framework) {
    const plan = {
      directions: board.framework.plan.directions,
      relations: Object.values(board.edges).filter((e) => e.origin === 'framework-model'),
    };
    buildFramework(board, plan, {
      sectionName: board.nodes[board.framework.rootId]?.title || t('分区', 'Section'),
      model,
      generatedAt,
    });
  } else arrangeGenerated(board);
  return validateBoard(board);
}
// Resolve placeholders at render time. A saved title or note belongs to the
// author, even when its text happens to match one of our placeholders.
export function localizedBoardText(item, field) {
  const value = item[field] ?? '';
  if (field === 'label' && item.id?.startsWith('round-edge:') && !item.manual && !value) {
    return item.from?.startsWith('turn:') ? t('下一轮', 'Next turn') : t('展开对话', 'Chat timeline');
  }
  // Dragging a node also marks it as manual. Keep its placeholders when
  // moved, but respect an empty string explicitly saved in the editor.
  if (item[field] != null) return value;
  if (item.type === 'frame' && item.id?.startsWith('rounds:')) {
    if (field === 'title') return t('对话流程', 'Chat timeline');
    if (field === 'text') return t('逐轮需求与产出', 'Requests and results by turn');
  }
  if (item.type === 'turn') {
    const number = (item.order ?? 0) + 1;
    if (field === 'title') return t(`第 ${number} 轮`, `Turn ${number}`);
    if (field === 'text') return t('等待整理本轮产出', 'No summary for this turn yet');
  }
  return value;
}
export function expandRounds(board, nodeId, rounds, summaries) {
  const parent = board.nodes[nodeId];
  if (!parent?.chatId) return [];
  // Keep long conversations within the frame height limit. Fixed columns also
  // preserve existing card positions when new turns arrive.
  const rows = 32;
  const groupId = `rounds:${nodeId}`;
  if (!board.nodes[groupId]) {
    const x = Math.max(60, ...Object.values(board.nodes).map((n) => n.x + n.w)) + 80;
    board.nodes[groupId] = {
      id: groupId,
      type: 'frame',
      title: null,
      text: parent.title || null,
      x,
      y: 60,
      w: 408,
      h: 180,
      origin: 'manual',
    };
  }
  const group = board.nodes[groupId],
    ids = [];
  let from = nodeId;
  for (const [i, r] of rounds.entries()) {
    const id = `turn:${nodeId}:${r.id}`,
      summary = summaries[r.id];
    ids.push(id);
    if (!board.nodes[id])
      board.nodes[id] = {
        id,
        type: 'turn',
        chatId: parent.chatId,
        turnId: r.id,
        ownerNodeId: nodeId,
        groupId,
        title: summary?.title || null,
        text: summary?.output || null,
        x: group.x + 36 + Math.floor(i / rows) * 408,
        y: group.y + 78 + (i % rows) * 258,
        w: 336,
        h: 210,
        origin: 'manual',
        order: i,
      };
    const edgeId = `round-edge:${nodeId}:${r.id}`;
    if (!board.edges[edgeId]) addEdge(board, from, id, { id: edgeId, type: 'flow', origin: 'manual' });
    from = id;
  }
  group.w = Math.max(group.w, Math.ceil(rounds.length / rows) * 408);
  group.h = Math.max(group.h, Math.min(rounds.length, rows) * 258 + 98);
  return ids;
}
