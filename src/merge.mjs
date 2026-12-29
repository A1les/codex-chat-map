const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const object = (v) => v && typeof v === 'object' && !Array.isArray(v);
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
const clone = (v) => (v === undefined ? undefined : structuredClone(v));

// Three-way merge: a stale view may only write fields it actually changed.
// A graph edge is an independent entity, so concurrent edge additions survive.
export function mergeLayouts(base, local, remote, preferLocal = false) {
  const conflicts = [];
  function merge(a, b, c, path = []) {
    if (same(a, b)) return clone(c);
    if (same(a, c) || same(b, c)) return clone(b);
    if ((object(a) || a === undefined) && object(b) && object(c)) {
      const result = {};
      for (const key of new Set([...Object.keys(a || {}), ...Object.keys(b), ...Object.keys(c)])) {
        if (forbidden.has(key)) throw Error('不支持的字段');
        const value = merge(a?.[key], b[key], c[key], [...path, key]);
        if (value !== undefined) result[key] = value;
      }
      return result;
    }
    if (path.length === 1 && ['links', 'folders'].includes(path[0]) && [a, b, c].every(Array.isArray)) {
      const key = (x) => x.id || `${x.from}|${x.to}|${x.type || 'reference'}`;
      const map = (x) => Object.fromEntries(x.map((v) => [key(v), v]));
      return Object.values(merge(map(a), map(b), map(c), [...path, 'items']));
    }
    conflicts.push(path.join('.'));
    return clone(preferLocal ? b : c);
  }
  return { layout: merge(base, local, remote), conflicts };
}
