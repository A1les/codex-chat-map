// Local keyword search. Each turn is evaluated independently so that two
// unrelated turns cannot be merged into a single piece of evidence.
const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
const fold = (value) =>
  String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/([红黄绿蓝白黑紫橙灰粉棕青])色/g, '$1')
    .replace(/所?消耗的时间|(?:花了?|用了?|需要)?(?:多长时间|多少秒|多久|几秒)|用时|时长|耗时/g, '时间')
    .replace(/([红黄绿蓝白黑紫橙灰粉棕青])积木/g, '$1块')
    .replace(/抓取/g, '抓')
    .replace(/([0-9])\s*(毫秒|秒钟?|分钟|小时)/g, '$1$2 时间 ')
    .replace(/\b(timing|duration|elapsed|seconds?|milliseconds?)\b/g, '$& time');
export function keywords(query) {
  const terms = fold(query)
    .replace(/我想(看|知道|查|找)|请问/g, ' ')
    .replace(/[\p{Script=Han}]+/gu, (part) =>
      segmenter ? ' ' + [...segmenter.segment(part)].map((s) => s.segment).join(' ') + ' ' : part,
    )
    .split(/[\s,，。？！?!、]+/u)
    .filter(
      (s) =>
        s && !/^(的|了|是|所|要|吗|一下|多少|个|这|那个|请|how|long|did|it|take|the|a|for|to)$/u.test(s),
    );
  return [...new Set(terms.length ? terms : [fold(query).trim()])].filter(Boolean);
}
function clip(value, terms) {
  const line = String(value).replace(/\s+/g, ' ').trim();
  const positions = terms.map((s) => line.toLowerCase().indexOf(s)).filter((i) => i >= 0);
  const start = !positions.length || line.length <= 180 ? 0 : Math.max(0, Math.min(...positions) - 55);
  return (start ? '…' : '') + line.slice(start, start + 180) + (start + 180 < line.length ? '…' : '');
}

export function findChat(terms, chat, annotation = {}, summaries = {}, node = {}, raw = []) {
  if (!terms.length) return [];
  const a = annotation.analysis || {},
    keys = a.keyResults || [];
  const context = [
    chat.title,
    node.title,
    annotation.displayTitle,
    a.title,
    node.note,
    ...(node.topics || []),
  ];
  const header = fold(context.join(' '));
  const section = fold(chat.sectionName);
  const needed = terms.filter((s) => !section.includes(s));
  const words = needed.length ? needed : terms;
  const prefixes = new Map(
    words.filter((w) => /^[a-z]+$/.test(w)).map((w) => [w, new RegExp('(?:^|[^a-z])' + w)]),
  );
  const includes = (text, word) => prefixes.get(word)?.test(text) ?? text.includes(word);
  const missing = words.filter((s) => !includes(header, s));
  const records = new Map((annotation.rounds || []).map((r) => [r.id, r]));
  for (const r of raw) records.set(r.id, r);
  if (!records.size)
    for (const [id, s] of Object.entries(a.sources || {}))
      records.set(id, { ...s, id, sourceTurnIds: [id], excerpt: true });
  const hits = [];
  function check(fields, round, index) {
    let best = null,
      score = 0;
    const found = new Set();
    for (const value of fields) {
      if (!value) continue;
      const text = fold(value);
      const matches = words.filter((w) => includes(text, w));
      for (const w of matches) found.add(w);
      if (matches.length > score) {
        score = matches.length;
        best = value;
      }
    }
    if (!best || missing.some((w) => !found.has(w))) return;
    if (round && !missing.length && found.size < words.length) return;
    if (round && (round.reply || summaries[round.id]?.output)) {
      const answer = round.reply || summaries[round.id].output;
      const text = fold(answer);
      if (
        words.filter((w) => includes(text, w)).length >= Math.max(1, words.length - 1) &&
        !String(best).includes('/')
      )
        best = answer;
    }
    hits.push({
      id: round?.id,
      index,
      inherited: !!round?.inherited,
      snippet: clip(best, words),
      isOutput: Boolean(
        round &&
          (best === round.reply ||
            best === summaries[round.id]?.output ||
            (round.sourceTurnIds || [round.id]).some((id) => best === a.sources?.[id]?.reply)),
      ),
      score: (round ? 10 : 0) + (round?.inherited ? -20 : 0) + found.size + score / words.length,
    });
  }
  const files = (f) => [f.target, f.label, f.evidence];
  const keyFields = (k) => [k.description, k.label, ...(k.artifacts || []).flatMap(files)];
  const mapped = new Set();
  for (const [i, r] of [...records.values()].entries()) {
    const ids = r.sourceTurnIds || [r.id];
    ids.forEach((id) => mapped.add(id));
    const summary = summaries[r.id] || {};
    const sources = ids.map((id) => a.sources?.[id]).filter(Boolean);
    check(
      [
        r.reply,
        ...sources.map((s) => s.reply),
        summary.output,
        ...keys.filter((k) => k.turnIds?.some((id) => ids.includes(id))).flatMap(keyFields),
        summary.title,
        summary.action,
        summary.intent,
        r.request,
        ...sources.map((s) => s.request),
        ...(summary.artifacts || []).flatMap(files),
        ...(annotation.artifacts || []).filter((f) => ids.includes(f.turnId)).flatMap(files),
      ],
      r,
      r.excerpt ? undefined : i,
    );
  }
  if (!hits.length) {
    check([...context, node.text, a.outcome, annotation.summary], null);
    for (const k of keys) check(keyFields(k), null);
    for (const f of annotation.artifacts || []) if (!mapped.has(f.turnId)) check(files(f), null);
  }
  return hits.sort((x, y) => y.score - x.score || y.index - x.index);
}

export function searchOriginals(query, chats, transcripts) {
  const terms = keywords(query);
  const rows = [];
  let failed = 0;
  for (const chat of chats) {
    const transcript = transcripts.get(chat.id);
    if (!transcript || transcript.error) {
      failed++;
      continue;
    }
    const hits = findChat(terms, chat, {}, {}, {}, transcript.rounds).filter((h) => h.id);
    if (hits.length) rows.push({ chatId: chat.id, hits: hits.slice(0, 20) });
  }
  return { rows, failed };
}

// On a narrow card lead with a measurement only when the snippet contains
// a single unambiguous value. Keep the full sentence in the side panel.
export function shortMatch(hit) {
  if (
    !hit.isOutput ||
    /[?？]|\b(?:would|could|should|target|plan|estimate)\b|计划|预计|目标|希望/i.test(hit.snippet)
  )
    return hit.snippet;
  const values = hit.snippet.match(
    /(?:[−+-]?\d+(?:\.\d+)?)\s*(?:毫秒|秒钟?|分钟|小时|千米|毫米|厘米|米|帧|%|°[CF]|(?:ms|s|seconds?|milliseconds?|minutes?|hours?|fps|MB|GB|mm|cm|km|m)\b)/gi,
  );
  return values?.length === 1 && !/\b(?:not|never|failed)\b|未|不|失败|没有/i.test(hit.snippet)
    ? values[0]
    : hit.snippet;
}
