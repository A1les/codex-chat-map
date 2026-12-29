import { t } from './i18n.mjs';

export function family(title) {
  return title.replace(/\s*[（(]\d+[）)]/g, '').trim();
}
export function suggestTree(chats, annotations = {}) {
  const ids = new Set(chats.map((c) => c.id));
  const sorted = [...chats].sort((a, b) => a.createdAt - b.createdAt);
  const parents = {};
  for (const c of sorted) {
    const fork = annotations[c.id]?.forkedFromId || c.forkedFromId;
    if (fork && ids.has(fork) && fork !== c.id)
      parents[c.id] = { parent: fork, source: 'fork', label: t('真实分支', 'Native fork') };
    else {
      const previous = sorted
        .filter((x) => x.createdAt < c.createdAt && family(x.title) === family(c.title))
        .at(-1);
      if (previous)
        parents[c.id] = {
          parent: previous.id,
          source: 'suggested',
          label: t('同主题续聊建议', 'Suggested follow-up'),
        };
    }
  }
  return parents;
}
export function canParent(parents, id, parent) {
  const seen = new Set([id]);
  while (parent) {
    if (seen.has(parent)) return false;
    seen.add(parent);
    parent = parents[parent]?.parent;
  }
  return true;
}
export function buildTree(chats, annotations, existing = {}) {
  const parents = { ...existing };
  for (const chat of chats) if (parents[chat.id]?.source !== 'manual') delete parents[chat.id];
  for (const [id, relation] of Object.entries(suggestTree(chats, annotations))) {
    if (parents[id]?.source !== 'manual' && canParent(parents, id, relation.parent))
      parents[id] = relation;
  }
  return parents;
}
export function mergeInsight(current, generated) {
  if (generated.error) return { ...current, error: generated.error };
  const artifacts = [
    ...(generated.artifacts || []),
    ...(current?.artifacts || []).filter(
      (a) =>
        current?.pinnedArtifacts?.includes(a.target) &&
        !generated.artifacts?.some((b) => b.target === a.target),
    ),
  ];
  return {
    ...current,
    ...generated,
    artifacts,
    ...(current?.manual ? { summary: current.summary, manual: true } : {}),
    ...(current?.pinnedArtifacts ? { pinnedArtifacts: current.pinnedArtifacts } : {}),
  };
}

export function treePositions(chats, parents) {
  chats = [...chats].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const ids = new Set(chats.map((c) => c.id)),
    points = new Map(),
    visiting = new Set();
  let leaf = 0;
  function place(chat, depth) {
    if (points.has(chat.id)) return points.get(chat.id).y;
    if (visiting.has(chat.id)) return 40 + leaf++ * 260;
    visiting.add(chat.id);
    const children = chats.filter((c) => parents[c.id]?.parent === chat.id);
    const ys = children.map((c) => place(c, depth + 1));
    const y = ys.length ? (ys[0] + ys.at(-1)) / 2 : 40 + leaf++ * 260;
    points.set(chat.id, { x: 310 + depth * 420, y });
    visiting.delete(chat.id);
    return y;
  }
  chats.filter((c) => !ids.has(parents[c.id]?.parent)).forEach((c) => place(c, 0));
  chats.forEach((c) => {
    if (!points.has(c.id)) place(c, 0);
  });
  return points;
}

export function canvasPositions(chats, parents, positions, scope) {
  const defaults = treePositions(chats, parents),
    result = new Map();
  for (const c of chats) {
    const p = positions[`${scope}|${c.id}`];
    if (p) result.set(c.id, { ...p });
  }
  for (const [id, initial] of defaults) {
    if (result.has(id)) continue;
    const p = { ...initial };
    let collision;
    while (
      (collision = [...result.values()].find(
        (q) => p.x < q.x + 360 && p.x + 360 > q.x && p.y < q.y + 248 && p.y + 248 > q.y,
      ))
    )
      p.y = collision.y + 260;
    result.set(id, p);
  }
  return result;
}
