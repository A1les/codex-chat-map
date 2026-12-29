import { t } from './i18n.mjs';

const key = (s) => encodeURIComponent(s).replaceAll('%', '_');
export const ROOT_ID = 'framework:root';
export function frameworkChildren(board, id) {
  return Object.entries(board.framework?.parents || {})
    .filter(([, p]) => p === id)
    .map(([id]) => board.nodes[id])
    .filter(Boolean)
    .sort((a, b) => (a.order ?? 1e6) - (b.order ?? 1e6) || a.id.localeCompare(b.id));
}
export function frameworkDescendants(board, id) {
  const result = [],
    seen = new Set([id]);
  const visit = (id) => {
    for (const n of frameworkChildren(board, id)) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      result.push(n.id);
      visit(n.id);
    }
  };
  visit(id);
  return result;
}
export function validateFramework(board) {
  const f = board.framework;
  if (!f) return;
  if (!board.nodes[f.rootId] || !['mindmap', 'tree'].includes(f.mode) || !f.parents || !f.collapsed)
    throw Error(t('结构图配置不正确', 'Invalid outline settings.'));
  for (const [id, parent] of Object.entries(f.parents)) {
    if (
      id === f.rootId ||
      !board.nodes[id] ||
      !board.nodes[parent] ||
      board.nodes[parent].type !== 'branch'
    )
      throw Error(t('结构图上级分支不存在', 'Parent branch not found.'));
    const seen = new Set([id]);
    let p = parent;
    while (p) {
      if (seen.has(p)) throw Error(t('结构图不能形成循环', 'An outline cannot contain a cycle.'));
      seen.add(p);
      p = f.parents[p];
    }
  }
}
export function frameworkVisible(board, query = '') {
  const f = board.framework;
  if (!f) return new Set(Object.keys(board.nodes));
  if (query) {
    const current = frameworkVisible(board),
      q = query.toLocaleLowerCase(),
      ids = new Set();
    for (const n of Object.values(board.nodes).filter((n) =>
      `${n.title || ''} ${n.text || ''}`.toLocaleLowerCase().includes(q),
    )) {
      const id = visibleAncestor(board, n.id, current);
      if (!id) continue;
      ids.add(id);
      if (n.type === 'branch')
        frameworkDescendants(board, n.id)
          .filter((x) => current.has(x))
          .forEach((x) => ids.add(x));
      let p = f.parents[id];
      while (p) {
        ids.add(p);
        p = f.parents[p];
      }
    }
    return ids;
  }
  const ids = new Set();
  for (const n of Object.values(board.nodes)) {
    let p = f.parents[n.id],
      hidden = false;
    while (p) {
      if (f.collapsed[p]) {
        hidden = true;
        break;
      }
      p = f.parents[p];
    }
    if (!hidden) ids.add(n.id);
  }
  return ids;
}
export function visibleAncestor(board, id, visible) {
  let at = id;
  const seen = new Set();
  while (at && !visible.has(at) && !seen.has(at)) {
    seen.add(at);
    at = board.framework?.parents[at];
  }
  return visible.has(at) ? at : null;
}
export function syncFrameworkEdges(board) {
  if (!board.framework) return;
  for (const [id, e] of Object.entries(board.edges)) if (e.origin === 'outline') delete board.edges[id];
  for (const [to, from] of Object.entries(board.framework.parents)) {
    const id = `outline:${to}`;
    board.edges[id] = {
      id,
      from,
      to,
      type: 'contains',
      route: 'curve',
      label: '',
      origin: 'outline',
      meaning: t('主题归属', 'Topic membership'),
    };
  }
}
export function layoutFramework(board, { preserveManual = true, query = '' } = {}) {
  const f = board.framework;
  if (!f) return board;
  validateFramework(board);
  const visible = frameworkVisible(board, query),
    children = (id) => frameworkChildren(board, id).filter((n) => visible.has(n.id)),
    spans = new Map(),
    gap = 14;
  const measure = (id) => {
    const n = board.nodes[id],
      list = children(id),
      height = Math.max(
        n.h,
        list.reduce((sum, c) => sum + measure(c.id), 0) + Math.max(0, list.length - 1) * gap,
      );
    spans.set(id, height);
    return height;
  };
  const root = board.nodes[f.rootId];
  measure(root.id);
  const original = new Map(
    Object.values(board.nodes)
      .filter((n) => preserveManual && n.positionManual)
      .map((n) => [n.id, { x: n.x, y: n.y }]),
  );
  const place = (id, edgeX, centerY, side) => {
    const n = board.nodes[id];
    n.x = side > 0 ? edgeX : edgeX - n.w;
    n.y = centerY - n.h / 2;
    n.treeSide = side;
    const list = children(id),
      height = list.reduce((sum, c) => sum + spans.get(c.id), 0) + Math.max(0, list.length - 1) * gap;
    let y = centerY - height / 2;
    for (const c of list) {
      const span = spans.get(c.id);
      place(c.id, side > 0 ? n.x + n.w + 64 : n.x - 64, y + span / 2, side);
      y += span + gap;
    }
  };
  root.x = -root.w / 2;
  root.y = -root.h / 2;
  root.treeSide = 0;
  const roots = children(root.id);
  f.sides ||= {};
  if (f.mode === 'tree') {
    let y = -spans.get(root.id) / 2;
    for (const child of roots) {
      const span = spans.get(child.id);
      place(child.id, root.w / 2 + 64, y + span / 2, 1);
      y += span + gap;
    }
  } else {
    // Assign whole research directions to either side; keep these sides stable
    // when opening a method so the diagram does not flip unexpectedly.
    const weights = { 1: 0, '-1': 0 };
    for (const c of [...roots].sort((a, b) => spans.get(b.id) - spans.get(a.id))) {
      const side = f.sides[c.id] || (weights[1] <= weights[-1] ? 1 : -1);
      f.sides[c.id] = side;
      weights[side] += spans.get(c.id) + 32;
    }
    for (const side of [1, -1]) {
      const list = roots.filter((n) => f.sides[n.id] === side),
        total = list.reduce((sum, n) => sum + spans.get(n.id), 0) + Math.max(0, list.length - 1) * 32;
      let y = -total / 2;
      for (const n of list) {
        const span = spans.get(n.id);
        place(n.id, side > 0 ? root.w / 2 + 64 : -root.w / 2 - 64, y + span / 2, side);
        y += span + 32;
      }
    }
  }
  const depth = (id) => {
    let n = 0;
    while (f.parents[id]) {
      id = f.parents[id];
      n++;
    }
    return n;
  };
  for (const [id, p] of [...original].sort((a, b) => depth(a[0]) - depth(b[0]))) {
    const n = board.nodes[id],
      dx = p.x - n.x,
      dy = p.y - n.y;
    Object.assign(n, p);
    for (const child of frameworkDescendants(board, id)) {
      board.nodes[child].x += dx;
      board.nodes[child].y += dy;
    }
  }
  return board;
}
export function toggleFrameworkBranch(board, id, expanded) {
  if (!board.framework || !frameworkChildren(board, id).length) return;
  const old = Boolean(board.framework.collapsed[id]);
  board.framework.collapsed[id] = expanded === undefined ? !old : !expanded;
  layoutFramework(board);
}
export function reparentFramework(board, id, parent) {
  const f = board.framework;
  if (
    !f ||
    id === f.rootId ||
    id === parent ||
    frameworkDescendants(board, id).includes(parent) ||
    board.nodes[parent]?.type !== 'branch'
  )
    throw Error(t('不能移动到自己的下级分支', 'A branch cannot move under one of its descendants.'));
  f.parents[id] = parent;
  f.collapsed[parent] = false;
  delete board.nodes[id].groupId;
  delete board.nodes[id].positionManual;
  board.nodes[id].outlineManual = true;
  syncFrameworkEdges(board);
  layoutFramework(board);
  validateFramework(board);
}
export function validateFrameworkPlan(raw, board, layout) {
  const methods = new Map(
    Object.values(board.nodes)
      .filter((n) => (n.origin === 'semantic' && n.type === 'frame') || n.branchRole === 'method')
      .map((n) => [n.title, n.id]),
  );
  const covered = new Set(),
    directions = [];
  for (const group of (raw?.directions || []).slice(0, 6)) {
    const members = (group.methods || []).filter((m) => methods.has(m) && !covered.has(m));
    if (!members.length) continue;
    members.forEach((m) => covered.add(m));
    directions.push({
      title: String(group.title || t('研究方向', 'Topic')).slice(0, 60),
      description: String(group.description || '').slice(0, 500),
      methods: members,
    });
  }
  const missing = [...methods.keys()].filter((m) => !covered.has(m));
  if (missing.length)
    directions.push({
      title: t('其他方向', 'Other topics'),
      description: t('尚未归入现有方向的方法。', 'Methods awaiting classification.'),
      methods: missing,
    });
  const relations = [];
  for (const e of raw?.relations || []) {
    if (
      !board.nodes[e.from] ||
      !board.nodes[e.to] ||
      e.from === e.to ||
      !['flow', 'depends', 'reference'].includes(e.type)
    )
      continue;
    const chat = layout.annotations?.[e.sourceChatId],
      valid = new Set((chat?.rounds || []).flatMap((r) => r.sourceTurnIds)),
      turnIds = (e.turnIds || []).filter((id) => valid.has(id));
    if (!turnIds.length) continue;
    relations.push({
      from: e.from,
      to: e.to,
      type: e.type,
      label: String(e.label || '').slice(0, 100),
      explanation: String(e.explanation || '').slice(0, 1000),
      sourceChatId: e.sourceChatId,
      turnIds,
    });
  }
  return { directions, relations };
}
export function buildFramework(
  board,
  plan,
  { sectionName = t('分区', 'Section'), model, generatedAt } = {},
) {
  const f = board.framework || {
    version: 1,
    rootId: ROOT_ID,
    mode: 'mindmap',
    parents: {},
    collapsed: {},
    sides: {},
    showDependencies: false,
  };
  const priorParents = { ...f.parents },
    parents = {},
    wanted = new Set([ROOT_ID]);
  const methods = Object.values(board.nodes).filter(
      (n) => (n.origin === 'semantic' && n.type === 'frame') || n.branchRole === 'method',
    ),
    byTitle = new Map(methods.map((n) => [n.title, n]));
  const directions = plan.directions || [],
    covered = new Set();
  for (const [index, direction] of directions.entries()) {
    const id = `direction:${key(direction.title)}`,
      old = board.nodes[id];
    wanted.add(id);
    board.nodes[id] = {
      id,
      type: 'branch',
      branchRole: 'direction',
      title: direction.title,
      text: direction.description,
      w: 156,
      h: 66,
      x: 0,
      y: 0,
      origin: 'outline',
      order: index,
      ...(old?.manual ? old : {}),
    };
    parents[id] = ROOT_ID;
    for (const [order, title] of direction.methods.entries()) {
      const n = byTitle.get(title);
      if (!n || covered.has(n.id)) continue;
      covered.add(n.id);
      wanted.add(n.id);
      parents[n.id] = id;
      const refs = Object.values(board.nodes).filter(
        (c) => c.type === 'chat' && (c.groupId === n.id || priorParents[c.id] === n.id),
      );
      Object.assign(n, {
        type: 'branch',
        branchRole: 'method',
        ...(n.positionManual ? {} : { w: 244, h: 60 }),
        order,
        methodDescription: n.methodDescription || n.text,
      });
      if (!n.manual)
        n.text =
          (refs.filter((c) => !/继承|\binherited\b/i.test(c.title)).at(-1) || refs.at(-1))?.title ||
          n.methodDescription;
      delete n.groupId;
      if (!Object.hasOwn(f.collapsed, n.id)) f.collapsed[n.id] = true;
      for (const c of refs) {
        parents[c.id] = n.id;
        delete c.groupId;
      }
    }
  }
  for (const n of methods)
    if (!covered.has(n.id)) {
      wanted.add(n.id);
      parents[n.id] = ROOT_ID;
      const refs = Object.values(board.nodes).filter(
        (c) => c.groupId === n.id || priorParents[c.id] === n.id,
      );
      Object.assign(n, { type: 'branch', branchRole: 'method', w: 244, h: 60 });
      f.collapsed[n.id] ??= true;
      for (const c of refs) {
        parents[c.id] = n.id;
        delete c.groupId;
      }
    }
  for (const [id, n] of Object.entries(board.nodes))
    if (n.origin === 'outline' && n.type === 'branch' && !wanted.has(id) && !n.manual)
      delete board.nodes[id];
  for (const [id, parent] of Object.entries(priorParents))
    if (board.nodes[id]?.outlineManual && board.nodes[parent]) parents[id] = parent;
  // Other manually attached nodes keep their chosen branch.
  for (const n of Object.values(board.nodes))
    if (!parents[n.id] && n.type !== 'branch' && priorParents[n.id] && board.nodes[priorParents[n.id]])
      parents[n.id] = priorParents[n.id];
  const chats = new Set(
    Object.values(board.nodes)
      .filter((n) => n.type === 'chat')
      .map((n) => n.chatId),
  );
  const counts = t(
    `${chats.size} 聊天 · ${methods.length} 方法`,
    `${chats.size} chat${chats.size === 1 ? '' : 's'} · ${methods.length} method${methods.length === 1 ? '' : 's'}`,
  );
  board.nodes[ROOT_ID] = {
    id: ROOT_ID,
    type: 'branch',
    branchRole: 'section',
    title: sectionName,
    text: counts,
    x: -82,
    y: -37,
    w: 164,
    h: 74,
    origin: 'outline',
    ...(board.nodes[ROOT_ID]?.manual ? board.nodes[ROOT_ID] : {}),
  };
  board.framework = { ...f, parents, plan: { directions, model, generatedAt } };
  for (const n of Object.values(board.nodes))
    if (n.type === 'chat' && !parents[n.id] && !n.groupId) parents[n.id] = ROOT_ID;
  for (const [id, e] of Object.entries(board.edges))
    if (e.origin === 'framework-model' && !e.manual) delete board.edges[id];
  for (const e of plan.relations || []) {
    const id = `dependency:${e.from}:${e.to}`;
    if (!board.edges[id]?.manual)
      board.edges[id] = { ...e, id, route: 'curve', origin: 'framework-model' };
  }
  syncFrameworkEdges(board);
  layoutFramework(board);
  validateFramework(board);
  return board;
}
