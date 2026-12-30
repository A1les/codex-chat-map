import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
  applyHostFonts,
} from '@modelcontextprotocol/ext-apps';
import { keywords, findChat } from './chat-search.mjs';
import { renderBoard } from './board-view.mjs';
import { tr } from './ui-labels.mjs';
import { language, setLanguage, setHostLocale, t } from './i18n.mjs';
import {
  localizedBoardText,
  initialBoard,
  addNewChats,
  arrangeBoard,
  removeNode,
  addEdge,
  expandRounds,
} from './board.mjs';
import { mergeLayouts } from './merge.mjs';
import {
  frameworkChildren,
  frameworkDescendants,
  frameworkVisible,
  toggleFrameworkBranch,
  layoutFramework,
  reparentFramework,
} from './framework.mjs';
import { toChatGraph, layoutChatGraph, roundArtifacts, nextChatPosition } from './chat-graph.mjs';
import {
  SECTION_START,
  cardCopy,
  setCardNote,
  sectionTree,
  treeProjection,
  setTreeParent,
  commitTreeEdit,
  sectionCaption,
  narrowSectionView,
  commitNarrowEdit,
} from './section-flow.mjs';
import { savedCatalog } from './saved-catalog.mjs';
import { fillModelMenu } from './model-menu.mjs';

const app = new App({ name: 'Chat Map', version: '0.11.0' }, {});
const root = document.getElementById('app');
root.dataset.version = '0.11.0';
function updateLabels() {
  document.documentElement.lang = language() === 'zh' ? 'zh-CN' : 'en';
  document.title = tr('聊天地图');
  if (!data) root.textContent = t('正在连接聊天地图…', 'Connecting to Chat Map…');
}
let data,
  layout,
  revision,
  scope = '',
  query = '',
  mode = 'canvas',
  selected = null,
  panel = null,
  tab = 'summary';
updateLabels();
let saving = false,
  dirty = false,
  conflict = false,
  analyzing = false,
  canvas = null,
  menu = null;
let baseLayout,
  savePromise,
  summaryJob = null,
  jobTimer,
  creating = false;
const cameras = new Map(),
  undo = [],
  redo = [];
let selectedNode = null,
  connectingFrom = null;
const transcripts = new Map();
function board() {
  layout.boards ||= {};
  const old = layout.boards[scope];
  if (old?.chatGraph?.version === 2) return old;
  const chats = allChats();
  return (layout.boards[scope] = toChatGraph(old || initialBoard(chats), chats, layout, null, {
    name: name(),
    key: scope,
  }));
}
const nodeTitle = (n) =>
  n.type === 'chat'
    ? cardCopy(
        n,
        annotation(n.chatId),
        data.chats.find((c) => c.id === n.chatId),
      ).title
    : localizedBoardText(n, 'title') || tr('未命名');
const nodeText = (n) =>
  n.type === 'chat'
    ? cardCopy(
        n,
        annotation(n.chatId),
        data.chats.find((c) => c.id === n.chatId),
      ).output
    : localizedBoardText(n, 'text') || '';
function nodeResults(n) {
  if (n.type === 'turn')
    return (layout.turnSummaries?.[n.turnId]?.artifacts || []).map((a) => ({
      ...a,
      description: a.target,
    }));
  const c = data.chats.find((c) => c.id === n.chatId);
  if (!c) return [];
  const results = resultsFor(c);
  if (!n.resultIndexes) return results;
  const chosen = n.resultIndexes.map((i) => analysis(c.id)?.keyResults[i]).filter(Boolean);
  if (chosen.length) return chosen;
  const ids = new Set(n.turnIds || []),
    seen = new Set();
  return (annotation(c.id).rounds || [])
    .filter((r) => r.sourceTurnIds.some((id) => ids.has(id)))
    .flatMap((r) =>
      (layout.turnSummaries?.[r.id]?.artifacts || [])
        .filter((a) => {
          if (seen.has(a.target)) return false;
          seen.add(a.target);
          return true;
        })
        .map((a) => ({
          label: a.label,
          kind: a.kind === 'link' || /\.html?$/i.test(a.target) ? 'demo' : 'finding',
          description: n.text,
          artifacts: [a],
          turnIds: r.sourceTurnIds,
        })),
    )
    .slice(0, 3);
}

let message = '',
  messageError = false,
  noticeTimer,
  viewTimer;
let savingModel = false;
const paths = {
  down: 'm6 9 6 6 6-6',
  check: 'm5 12 4 4L19 6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  tree: 'M3 10h5v4H3ZM16 3h5v4h-5ZM16 17h5v4h-5ZM8 12h4V5h4M12 12v7h4',
  close: 'm6 6 12 12M6 18 18 6',
  search: 'm20 20-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  fit: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  pointer: 'm5 3 14 9-7 1-3 7Z',
  hand: 'M8 12V6a2 2 0 0 1 4 0v5-7a2 2 0 0 1 4 0v8-5a2 2 0 0 1 4 0v9a6 6 0 0 1-6 6h-1a6 6 0 0 1-4-2L3 13a2 2 0 0 1 3-3l2 2',
  info: 'M12 11v6m0-10h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  external: 'M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5',
  edit: 'm15 5 4 4M4 20l4-1L20 7a2.1 2.1 0 0 0-3-3L5 16Z',
  copy: 'M9 9h12v12H9ZM15 5V3H3v12h2',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z',
  refresh: 'M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 2M5 16a8 8 0 0 0 13 2',
  output: 'M5 4v8a3 3 0 0 0 3 3h11m-4-4 4 4-4 4',
  back: 'm9 6-6 6 6 6M3 12h12a6 6 0 0 1 6 6',
  link: 'm10 13 4-4m-6 6-2 2a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m4 1 2-2a3.5 3.5 0 0 0-5-5L7 5',
};
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function button(label, action, cls = '') {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = action;
  return b;
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', paths[name] || paths.more);
  svg.append(p);
  return svg;
}
function iconButton(name, label, action) {
  const b = button('', action, 'icon-button');
  b.append(icon(name));
  b.title = label;
  b.setAttribute('aria-label', label);
  return b;
}
function localRead(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function localWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
const name = () => sections().find((s) => s.key === scope)?.name || tr('分区');
const allChats = () => data?.chats.filter((c) => c.sectionKey === scope) || [];
const annotation = (id) => layout.annotations[id] || {};
const analysis = (id) => annotation(id).analysis;
const inheritedOnly = (c) => {
  const coverage = analysis(c.id)?.coverage;
  return coverage?.turns > 0 && coverage.turns === coverage.inherited;
};
const displayTitle = (c) =>
  annotation(c.id).displayTitle ||
  (analysis(c.id)?.title ? `${analysis(c.id).title}${inheritedOnly(c) ? tr('（继承）') : ''}` : c.title);
const outcome = (c) => analysis(c.id)?.outcome || annotation(c.id).summary || tr('尚未总结');
const statusLabels = () => ({
  completed: tr('已完成'),
  partial: tr('部分完成'),
  planned: tr('待实现'),
  blocked: tr('受阻'),
  exploring: tr('探索中'),
});
function resultsFor(c) {
  const a = annotation(c.id),
    model = a.analysis?.keyResults || [],
    used = new Set(model.flatMap((r) => r.artifacts || []).map((f) => f.target)),
    pinned = (a.artifacts || [])
      .filter((f) => a.pinnedArtifacts?.includes(f.target) && !used.has(f.target))
      .slice(0, 3)
      .map((f) => ({
        label: f.label,
        kind: 'finding',
        description: tr('已手动标记为重点交付'),
        artifacts: [f],
        turnIds: [f.turnId],
      }));
  return [...model, ...pinned];
}
const cameraKey = () => `${scope}|${query}`;
function notify(text, error = false) {
  message = text;
  messageError = error;
  paintStatus();
  clearTimeout(noticeTimer);
  if (!error)
    noticeTimer = setTimeout(() => {
      message = '';
      paintStatus();
    }, 3000);
}
function paintStatus() {
  const n = document.getElementById('status');
  if (n) {
    n.textContent = message;
    n.classList.toggle('error', messageError);
  }
}
async function call(name, args = {}) {
  const r = await app.callServerTool({ name, arguments: args });
  if (r.isError) throw Error(r.content?.find((c) => c.type === 'text')?.text || tr('操作失败'));
  return r.structuredContent;
}
function ingest(result) {
  if (!Array.isArray(result?.chats) || !result.layout) throw Error(tr('无法读取聊天地图。'));
  scan = null;
  transcripts.clear();
  data = result;
  if (data.savedOnly) Object.assign(data, savedCatalog(result.layout));
  root.dataset.sectionFlowVersion = String(result.sectionFlowVersion || 1);
  layout = structuredClone(result.layout);
  revision = result.revision;
  for (const key of [
    'annotations',
    'parents',
    'sectionNotes',
    'autoSummaries',
    'boards',
    'turnSummaries',
  ])
    layout[key] ||= {};
  const available = sections();
  if (!scope) scope = localRead('chat-map-v3-section') || '';
  if (!available.some((s) => s.key === scope)) {
    scope =
      available.find((s) => s.count && layout.boards[s.key])?.key ||
      available.find((s) => s.count)?.key ||
      available[0]?.key ||
      '';
    selected = selectedNode = panel = null;
    mode = 'canvas';
    query = '';
  } else if (selected && !allChats().some((c) => c.id === selected)) {
    selected = selectedNode = panel = null;
  }
  baseLayout = structuredClone(result.layout);
  dirty = false;
  conflict = false;
  undo.length = 0;
  redo.length = 0;
  render();
  const jobId = localRead('chat-map-v4-job');
  if (!data.savedOnly && jobId && !summaryJob) void pollSummary(jobId);
  else if (scope) void autoAnalyze();
}
function sections() {
  const found = new Map();
  for (const s of data.sections || [])
    found.set(`section:${s.id}`, { key: `section:${s.id}`, name: s.name, count: 0 });
  for (const p of data.projects || [])
    found.set(`native-project:${p.id}`, { key: `native-project:${p.id}`, name: p.name, count: 0 });
  for (const c of data.chats) {
    if (
      !c.sectionKey ||
      (!c.sectionKey.startsWith('section:') && !c.sectionKey.startsWith('native-project:'))
    )
      continue;
    if (!found.has(c.sectionKey))
      found.set(c.sectionKey, { key: c.sectionKey, name: c.sectionName, count: 0 });
    found.get(c.sectionKey).count++;
  }
  return [...found.values()];
}
async function persist() {
  if (conflict) return false;
  dirty = true;
  if (saving) return savePromise;
  saving = true;
  savePromise = (async () => {
    try {
      while (dirty) {
        dirty = false;
        const sent = structuredClone(layout),
          before = baseLayout;
        const r = await call('merge_chat_map', { base: before, layout: sent });
        const displayedBoard = layout.boards?.[scope],
          merged = mergeLayouts(before, layout, r.layout, true).layout;
        layout = merged;
        if (displayedBoard && JSON.stringify(displayedBoard) === JSON.stringify(merged.boards?.[scope]))
          layout.boards[scope] = displayedBoard;
        else renderContent();
        baseLayout = structuredClone(r.layout);
        revision = r.revision;
        if (r.conflicts?.length) {
          conflict = true;
          dirty = true;
          notify(tr('同一内容有两份修改。本次草稿已保留，请选择要保存的版本。'), true);
          renderConflict();
          return false;
        }
        dirty = JSON.stringify(layout) !== JSON.stringify(baseLayout);
      }
      notify(tr('已保存'));
      return true;
    } catch (e) {
      dirty = true;
      notify(
        t(
          `暂未保存：${e.message}。可在更多操作中重试。`,
          `Could not save. Retry under More actions. ${e.message}`,
        ),
        true,
      );
      return false;
    } finally {
      saving = false;
    }
  })();
  return savePromise;
}
function renderConflict() {
  const d = el('dialog', 'editor');
  d.append(
    el('h2', '', tr('同一内容有两份修改')),
    el('p', 'summary-text', tr('本次编辑仍保留在画布中。请选择本次修改，或采用已经保存的内容。')),
  );
  const done = () => {
    d.close();
    d.remove();
  };
  const actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('采用已保存内容'), () => {
      layout = structuredClone(baseLayout);
      dirty = false;
      conflict = false;
      done();
      renderContent();
    }),
    button(
      tr('保留本次修改'),
      () => {
        conflict = false;
        done();
        void persist();
      },
      'solid',
    ),
  );
  d.append(actions);
  document.body.append(d);
  d.showModal();
}
async function syncState() {
  if (
    !data ||
    dirty ||
    saving ||
    savingModel ||
    document.querySelector('.canvas-viewport.dragging') ||
    document.querySelector('dialog[open]')
  )
    return;
  const previous = data.summaryModel;
  try {
    const r = await call('read_chat_map_state');
    if (dirty || saving || analyzing || savingModel) return;
    if (
      !menu &&
      previous === data.summaryModel &&
      Object.hasOwn(r, 'summaryModel') &&
      previous?.model !== r.summaryModel?.model
    ) {
      data.summaryModel = r.summaryModel;
      renderHeader();
    }
    if (r.revision > revision) {
      layout = structuredClone(r.layout);
      baseLayout = structuredClone(r.layout);
      revision = r.revision;
      renderContent();
    }
  } catch {}
}
let loadingIndex = false,
  startupAttempted = false;
async function refresh() {
  if (loadingIndex || saving || savingModel || analyzing || conflict) return;
  if (dirty && !(await persist())) return;
  const before = data;
  loadingIndex = true;
  try {
    notify(tr('正在刷新…'));
    const fresh = await call('refresh_chat_map', { language: language() });
    if (data !== before || saving || dirty || savingModel || analyzing || fresh.revision < revision)
      return;
    ingest(fresh);
    notify(tr('已刷新'));
  } catch (e) {
    notify(data?.savedOnly ? tr('暂时无法连接聊天索引，请稍后重试。') : e.message, true);
  } finally {
    loadingIndex = false;
  }
}
async function openChat(id) {
  const c = data.chats.find((c) => c.id === id);
  if (!c) return;
  try {
    const r = await app.openLink({ url: c.url });
    if (r?.isError) throw Error(tr('客户端未能打开聊天'));
  } catch (e) {
    notify(e.message, true);
  }
}
function treeState() {
  return board().chatGraph.collapsed || {};
}
function expandPath(id) {
  if (mode !== 'canvas' || query || !id) return;
  const b = board(),
    closed = b.chatGraph.collapsed;
  if (!closed) return;
  let changed = false;
  const { parents } = sectionTree(b);
  for (let p = parents.get(id); p; p = parents.get(p)) {
    if (closed[p]) {
      delete closed[p];
      changed = true;
    }
  }
  if (changed) {
    void persist();
    renderContent();
  }
}
function refreshTree(fn) {
  const b = board();
  const before = structure();
  fn(b);
  // A hidden selection would leave an unrelated details panel on screen.
  const flow = sectionTree(b);
  for (let p = flow.parents.get(selectedNode); p; p = flow.parents.get(p)) {
    if (b.chatGraph.collapsed?.[p]) {
      selected = selectedNode = panel = null;
      break;
    }
  }
  remember(before);
  void persist();
  renderHeader();
  renderContent();
  requestAnimationFrame(() => canvas?.home?.());
}
function foldAll(folded) {
  refreshTree((b) => {
    const closed = (b.chatGraph.collapsed = {});
    if (folded)
      for (const [id, children] of sectionTree(b).children)
        if (id !== SECTION_START && children.length) closed[id] = true;
  });
}
function toggleChatTree(id) {
  refreshTree((b) => {
    const closed = (b.chatGraph.collapsed ||= {});
    if (closed[id]) delete closed[id];
    else closed[id] = true;
  });
  requestAnimationFrame(() => {
    const rect = canvas?.rectFor?.(id);
    if (rect) canvas.ensureVisible(rect);
  });
}
function editTreeParent(id) {
  const b = board(),
    { parents } = sectionTree(b),
    parent = parents.get(id);
  const d = el('dialog', 'editor tree-editor'),
    form = el('form'),
    select = el('select');
  const close = () => {
    d.close();
    d.remove();
  };
  const heading = t('调整上级聊天', 'Change parent');
  select.setAttribute('aria-label', heading);
  select.append(
    new Option(t('自动判断', 'Automatic'), ''),
    new Option(t('直接连接分区', 'Directly under the section'), SECTION_START),
  );
  for (const n of Object.values(b.nodes)) {
    if (n.type !== 'chat' || n.id === id) continue;
    let p = n.id;
    while (p && p !== id) p = parents.get(p);
    if (!p) select.append(new Option(nodeTitle(n), n.id));
  }
  select.value = b.chatGraph.treeParents?.[id] || '';
  const actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('取消'), close),
    button(tr('保存'), () => form.requestSubmit(), 'solid'),
  );
  form.append(
    el('h2', '', heading),
    el('p', '', nodeTitle(b.nodes[id])),
    el(
      'p',
      'muted',
      t('当前上级 · ', 'Current parent · ') + (b.nodes[parent] ? nodeTitle(b.nodes[parent]) : name()),
    ),
    select,
    el(
      'p',
      'muted',
      t(
        '只调整树中的位置，原生 Fork 和引用保留在关系图中。',
        'This changes the tree only. The graph keeps the original fork and references.',
      ),
    ),
    actions,
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    const target = select.value || null;
    close();
    query = '';
    mode = 'canvas';
    refreshTree((value) => {
      if (!setTreeParent(value, id, target)) return;
      const { parents } = sectionTree(value);
      for (let p = parents.get(id); p; p = parents.get(p)) {
        if (value.chatGraph.collapsed) delete value.chatGraph.collapsed[p];
      }
      if (value.chatGraph.treePositions) delete value.chatGraph.treePositions[id];
      if (value.chatGraph.treePortrait) delete value.chatGraph.treePortrait[id];
    });
  };
  d.append(form);
  document.body.append(d);
  d.oncancel = () => d.remove();
  d.showModal();
  select.focus();
}
function switchView(key) {
  mode = key;
  if (key === 'chat' && !selected) selected = allChats()[0]?.id;
  if (key === 'canvas') {
    if (panel === 'node') panel = selected = selectedNode = null;
    if (panel === 'chat') expandPath(selectedNode);
  }
  renderHeader();
  renderContent();
  if (panel === 'chat') keepSelectionVisible();
}

function selectChat(id) {
  selected = id;
  selectedNode = id
    ? Object.values(board().nodes).find((n) => n.type === 'chat' && n.chatId === id)?.id
    : null;
  expandPath(selectedNode);
  panel = id === '__section__' ? 'section' : id ? 'chat' : null;
  tab = 'summary';
  renderInspector();
  canvas?.select?.(selectedNode);
  renderHeader();
  keepSelectionVisible();
}
function keepSelectionVisible() {
  requestAnimationFrame(() => {
    const rect = canvas?.rectFor(selectedNode);
    if (query && hitsByChat.size === 1 && !window.matchMedia('(max-width: 740px)').matches)
      canvas?.fit?.();
    else if (rect) canvas.ensureVisible(rect);
  });
}
function selectNode(id) {
  if (connectingFrom && id) {
    const from = connectingFrom;
    connectingFrom = null;
    changeStructure(() => addEdge(board(), from, id));
    return;
  }
  expandPath(id);
  selectedNode = id;
  const n = board().nodes[id];
  selected = n?.chatId || null;
  panel = id === SECTION_START ? 'section' : n ? (n.type === 'chat' ? 'chat' : 'node') : null;
  tab = 'summary';
  renderInspector();
  canvas?.select?.(id);
  renderHeader();
  keepSelectionVisible();
}
function setScope(key) {
  scope = key;
  scan = null;
  connectingFrom = null;
  query = '';
  selected = null;
  selectedNode = null;
  panel = null;
  tab = 'summary';
  mode = 'canvas';
  localWrite('chat-map-v3-section', scope);
  render();
  void autoAnalyze();
}
function editText(title, text, onSave) {
  const d = el('dialog', 'editor'),
    form = el('form'),
    input = el('textarea');
  input.value = text || '';
  input.rows = 9;
  input.maxLength = 12000;
  input.setAttribute('aria-label', title);
  const close = () => {
    d.close();
    d.remove();
  };
  const actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('取消'), close),
    button(tr('保存'), () => form.requestSubmit(), 'solid'),
  );
  form.append(el('h2', '', title), input, actions);
  form.onsubmit = (e) => {
    e.preventDefault();
    onSave(input.value.trim());
    close();
  };
  d.append(form);
  document.body.append(d);
  d.addEventListener('cancel', () => d.remove());
  d.showModal();
  input.focus();
}
function structure() {
  return { key: scope, board: structuredClone(board()) };
}
function remember(before) {
  undo.push({ before, after: structure() });
  if (undo.length > 30) undo.shift();
  redo.length = 0;
}
function changeStructure(fn) {
  const before = structure();
  fn();
  remember(before);
  void persist();
  renderContent();
}
function restore(direction) {
  if (conflict) return;
  const source = direction === 'undo' ? undo : redo,
    target = direction === 'undo' ? redo : undo,
    item = source.pop();
  if (!item) return;
  const state = item[direction === 'undo' ? 'before' : 'after'];
  layout.boards[state.key] = structuredClone(state.board);
  target.push(item);
  void persist();
  renderContent();
}
async function autoAnalyze() {
  if (data.savedOnly || !layout.autoSummaries[`model:${scope}`] || analyzing) return;
  const ids = allChats()
    .filter((c) => !analysis(c.id) || analysis(c.id).sourceUpdatedAt < c.updatedAt)
    .map((c) => c.id);
  if (ids.length) await summarize(ids);
}
const summarize = (ids) => organize('summary', ids);
async function pollSummary(id) {
  clearTimeout(jobTimer);
  try {
    const r = await call('chat_map_summary_status', { jobId: id });
    if (!r.job) {
      localWrite('chat-map-v4-job', null);
      analyzing = false;
      summaryJob = null;
      renderHeader();
      return;
    }
    const changed = summaryJob?.done !== r.job.done;
    summaryJob = r.job;
    analyzing = r.job.status === 'running';
    if (!saving && !dirty && r.revision !== revision) {
      layout = structuredClone(r.layout);
      baseLayout = structuredClone(r.layout);
      revision = r.revision;
      if (changed || !analyzing) renderContent();
    }
    renderHeader();
    notify(
      analyzing
        ? `${r.job.model || tr('模型总结')} ${r.job.done}/${r.job.total} · ${r.job.message}`
        : r.job.message,
      Boolean(r.job.errors?.length) || r.job.status === 'failed',
    );
    if (analyzing) jobTimer = setTimeout(() => pollSummary(id), 4000);
    else {
      localWrite('chat-map-v4-job', null);
      if (r.job.errors?.length) notify(`${r.job.message}：${r.job.errors[0].message}`, true);
    }
  } catch (e) {
    analyzing = false;
    notify(t(`读取总结进度失败：${e.message}`, `Could not read progress. ${e.message}`), true);
    renderHeader();
  }
}
function newChat(at, fromNodeId) {
  if (creating) return;
  const key = scope,
    d = el('dialog', 'editor'),
    form = el('form'),
    input = el('input');
  input.value = '';
  input.placeholder = tr('新聊天');
  input.maxLength = 120;
  input.setAttribute('aria-label', tr('新聊天标题'));
  input.style.width = '100%';
  const project = data.projects?.find((p) => `native-project:${p.id}` === key),
    directory = project?.roots?.[0]?.path || allChats()[0]?.cwd || '';
  const cwd = el('input');
  cwd.value = directory;
  cwd.placeholder = tr('工作目录');
  cwd.setAttribute('aria-label', tr('工作目录'));
  cwd.style.width = '100%';
  cwd.readOnly = Boolean(directory);
  const requestId = crypto.randomUUID(),
    error = el('p', 'muted', tr('创建后打开 Codex 输入框；发送首条消息后显示在原生聊天列表中。')),
    actions = el('div', 'dialog-actions'),
    create = button(tr('创建并打开'), () => form.requestSubmit(), 'solid');
  if (fromNodeId)
    error.textContent = t(
      `关联到「${nodeTitle(board().nodes[fromNodeId])}」。新聊天使用独立上下文，创建后打开 Codex 输入框。`,
      `Linked to “${nodeTitle(board().nodes[fromNodeId])}”. Codex will open a draft with its own context.`,
    );
  const close = () => {
    d.close();
    d.remove();
  };
  actions.append(button(tr('取消'), close), create);
  form.append(
    el('h2', '', t(`新聊天 · ${name()}`, `New chat · ${name()}`)),
    input,
    el('p', 'field-label', tr('工作目录')),
    cwd,
    error,
    actions,
  );
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (creating) return;
    creating = true;
    create.disabled = true;
    error.textContent = tr('正在同步到 Codex…');
    try {
      const r = await call('create_chat_map_chat', {
        language: language(),
        sectionKey: key,
        title: input.value.trim() || tr('新聊天'),
        requestId,
        cwd: cwd.value,
      });
      const chat = r.chat;
      if (!data.chats.some((c) => c.id === chat.id)) data.chats.unshift(chat);
      layout.boards ||= {};
      layout.boards[key] ||= toChatGraph(initialBoard([]), [], layout, null, {
        key,
        name: chat.sectionName,
      });
      addNewChats(layout.boards[key], [chat]);
      if (at)
        Object.assign(layout.boards[key].nodes[`chat:${chat.id}`], { ...at, positionManual: true });
      if (fromNodeId && fromNodeId !== SECTION_START && layout.boards[key].nodes[fromNodeId])
        addEdge(layout.boards[key], fromNodeId, `chat:${chat.id}`);
      await persist();
      close();
      render();
      selectNode(`chat:${chat.id}`);
      requestAnimationFrame(() => focusBranch(`chat:${chat.id}`));
      notify(tr('已在 Codex 分区中新建聊天'));
      await openChat(chat.id);
    } catch (e) {
      error.textContent = e.message;
    } finally {
      creating = false;
      create.disabled = false;
    }
  };
  d.append(form);
  document.body.append(d);
  d.addEventListener('cancel', () => d.remove());
  d.showModal();
  input.focus();
}
async function organize(kind = 'section', ids) {
  if (analyzing || savingModel) return;
  if (data.savedOnly) {
    notify(tr('请先重新连接聊天索引。'), true);
    return;
  }
  const chats = ids ? allChats().filter((c) => ids.includes(c.id)) : allChats();
  if (!chats.length) {
    notify(tr('当前分区还没有聊天。'));
    return;
  }
  if (chats.length > 100) {
    notify(
      t(
        '一次最多整理 100 个聊天。请点开单张卡片，单独总结该聊天。',
        'A job can cover up to 100 chats. Open a card to summarize just that chat.',
      ),
      true,
    );
    return;
  }
  const args = {
    language: language(),
    ids: chats.map((c) => c.id),
    model: data.summaryModel?.model || '',
  };
  if (kind === 'summary') args.force = Boolean(ids);
  else args.kind = kind;
  analyzing = true;
  summaryJob = null;
  renderHeader();
  try {
    if (dirty && !(await persist())) {
      analyzing = false;
      renderHeader();
      return;
    }
    notify(tr('正在准备总结…'));
    const r = await call(kind === 'summary' ? 'summarize_chat_map' : 'organize_chat_map', args);
    summaryJob = r.job;
    localWrite('chat-map-v4-job', r.job.id);
    renderHeader();
    void pollSummary(r.job.id);
  } catch (e) {
    analyzing = false;
    renderHeader();
    notify(e.message, true);
  }
}
function closeMenu() {
  if (menu?.classList.contains('model-menu'))
    document.querySelector('.model-button')?.setAttribute('aria-expanded', 'false');
  if (menu?.classList.contains('action-menu'))
    document.querySelector('.more-actions')?.setAttribute('aria-expanded', 'false');
  menu?.remove();
  menu = null;
}
window.addEventListener('resize', () => {
  if (menu?.classList.contains('model-menu')) closeMenu();
});
function modelButton() {
  const active = analyzing && summaryJob ? summaryJob.model || '' : data.summaryModel?.model || '';
  const label = active && active === data.summaryModel?.model ? data.summaryModel.displayName : active;
  const b = button('', () => openModelMenu(b), 'quiet model-button');
  b.append(el('span', '', label || tr('模型')), icon('down'));
  b.disabled = analyzing || savingModel;
  b.title = tr('总结模型 · ') + (active || tr('跟随 Codex 默认'));
  b.setAttribute('aria-label', tr('选择总结模型'));
  b.setAttribute('aria-haspopup', 'menu');
  b.setAttribute('aria-expanded', 'false');
  b.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!menu) openModelMenu(b);
    }
    if (e.key === 'Escape' || e.key === 'Tab') closeMenu();
  };
  return b;
}
async function chooseModel(model) {
  if (analyzing || savingModel) return;
  closeMenu();
  if ((data.summaryModel?.model || '') !== model) {
    savingModel = true;
    renderHeader();
    try {
      const r = await call('set_chat_map_model', { model, language: language() });
      data.summaryModel = r.summaryModel;
      notify(
        model
          ? tr('已选择 ') + (r.summaryModel.displayName || model) + tr('，点击「整理」开始总结。')
          : tr('总结模型已跟随 Codex 默认设置。'),
      );
    } catch (e) {
      notify(tr('未能切换模型。') + e.message, true);
    } finally {
      savingModel = false;
      renderHeader();
    }
  }
  document.querySelector('.model-button')?.focus();
}
function openModelMenu(anchor) {
  if (menu?.classList.contains('model-menu')) {
    closeMenu();
    return;
  }
  closeMenu();
  menu = el('div', 'popover model-menu');
  void fillModelMenu(menu, anchor, {
    el,
    button,
    icon,
    closeMenu,
    chooseModel,
    current: data.summaryModel?.model || '',
    load: Object.hasOwn(data, 'summaryModel')
      ? () => call('list_chat_map_models', { language: language() })
      : null,
    retry: () => {
      closeMenu();
      openModelMenu(anchor);
    },
  });
}
function relabel() {
  updateLabels();
  if (!data) return;
  if (data.savedOnly) Object.assign(data, savedCatalog(layout));
  if (!messageError) message = '';
  // Keep edits, the selected chat and the current camera. Changing the
  // language must not run a model or trigger another catalog request.
  render();
}
function menuKeyboard(box, anchor) {
  const choices = () => [...box.querySelectorAll('button:enabled')];
  box.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      closeMenu();
      anchor?.focus?.({ preventScroll: true });
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const items = choices(),
      i = items.indexOf(document.activeElement);
    const next = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : next]?.focus();
  };
  choices()[0]?.focus({ preventScroll: true });
}
function openMenu(anchor) {
  if (menu?.classList.contains('action-menu')) {
    closeMenu();
    return;
  }
  closeMenu();
  menu = el('div', 'popover action-menu');
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', tr('更多操作'));
  anchor.setAttribute('aria-expanded', 'true');
  const item = (label, action, disabled = false) => {
    const b = button(
      label,
      () => {
        closeMenu();
        action();
      },
      'menu-item',
    );
    b.disabled = disabled;
    b.setAttribute('role', 'menuitem');
    menu.append(b);
  };
  item(t('English', '简体中文'), () => {
    setLanguage(language() === 'zh' ? 'en' : 'zh');
    relabel();
    document.querySelector('.more-actions')?.focus();
  });
  menu.lastElementChild.lang = language() === 'zh' ? 'en' : 'zh-CN';
  menu.append(el('hr'));
  if (!scope) {
    item(tr('刷新'), refresh);
    anchor.parentElement.append(menu);
    menuKeyboard(menu, anchor);
    return;
  }
  item(tr('整理聊天卡片与关系'), () => organize(), analyzing);
  item(tr('更新聊天总览摘要'), () => summarize(), analyzing);
  item(tr('整理每轮对话与产出'), () => organize('rounds'), analyzing);
  if (analyzing && summaryJob)
    item(tr('停止总结'), async () => {
      await call('cancel_chat_map_summary', { jobId: summaryJob.id });
      void pollSummary(summaryJob.id);
    });
  item(
    layout.autoSummaries[`model:${scope}`] ? tr('关闭进入分区时总结') : tr('进入分区时自动总结'),
    () => {
      layout.autoSummaries[`model:${scope}`] = !layout.autoSummaries[`model:${scope}`];
      void persist();
      void autoAnalyze();
    },
  );
  menu.append(el('hr'));
  if (mode === 'canvas') {
    item(t('重新排列树状图', 'Rearrange tree'), () =>
      refreshTree((b) => {
        delete b.chatGraph.treePositions;
        delete b.chatGraph.treePortrait;
      }),
    );
    item(t('展开全部', 'Expand all'), () => foldAll(false));
    item(t('只看主干', 'Top level'), () => foldAll(true));
  }
  if (mode === 'graph') {
    item(tr('重新排列节点'), () => {
      changeStructure(() => arrangeBoard(board()));
      requestAnimationFrame(() => canvas?.fit());
    });
    if (board().chatGraph) {
      item(tr('按聊天关系排列'), () => setChatLayout('relations'));
      item(tr('紧凑排列'), () => setChatLayout('grid'));
      item(board().chatGraph.showDependencies ? tr('隐藏成果关系') : tr('显示成果关系'), () =>
        toggleChatLayer('results'),
      );
    }
    if (board().framework) {
      item(tr('双向结构图'), () => setFrameworkMode('mindmap'));
      item(tr('单向树形图'), () => setFrameworkMode('tree'));
      item(tr('收起到方法层'), () => collapseFramework());
      item(board().framework.showDependencies ? tr('隐藏成果依赖') : tr('显示成果依赖'), () =>
        changeStructure(
          () => (board().framework.showDependencies = !board().framework.showDependencies),
        ),
      );
    }
    item(board().showForks ? tr('隐藏 Fork 来源连线') : tr('显示 Fork 来源连线'), () =>
      toggleChatLayer('fork'),
    );
  }
  item(mode === 'list' ? t('树状图', 'Tree') : tr('列表视图'), () =>
    switchView(mode === 'list' ? 'canvas' : 'list'),
  );
  item(tr('撤销'), () => restore('undo'), !undo.length);
  item(tr('重做'), () => restore('redo'), !redo.length);
  menu.append(el('hr'));
  if (dirty) item(tr('重试保存'), () => (conflict ? renderConflict() : persist()), saving);
  item(tr('刷新'), refresh, saving || analyzing || dirty);
  anchor.parentElement.append(menu);
  menuKeyboard(menu, anchor);
}
function renderHeader() {
  closeMenu();
  const header = document.getElementById('toolbar');
  if (!header) return;
  header.replaceChildren();
  const select = el('select', 'section-select');
  select.setAttribute('aria-label', tr('选择分区'));
  for (const s of sections()) select.append(new Option(s.name, s.key));
  if (!scope) {
    select.append(new Option(tr('选择分区'), ''));
    select.disabled = true;
  }
  select.value = scope;
  select.onchange = () => setScope(select.value);
  select.title = tr('选择分区');
  const identity = el('div', 'section-identity');
  identity.append(select, el('span', 'section-count', String(allChats().length)));
  header.append(identity);
  const views = el('nav', 'view-tabs');
  views.setAttribute('aria-label', tr('工作视图'));
  for (const [key, label] of [
    ['canvas', t('树状图', 'Tree')],
    ['graph', t('关系图', 'Graph')],
    ['chat', tr('聊天内容')],
  ]) {
    const b = button(label, () => switchView(key), mode === key ? 'active' : '');
    b.dataset.view = key;
    b.setAttribute('aria-pressed', String(mode === key));
    views.append(b);
  }
  const original = button(tr('原聊天'), () => openChat(selected), 'original-chat-tab');
  original.disabled = !selected;
  original.title = selected ? tr('在 Codex 原生聊天界面中继续') : tr('选择一个聊天卡片后打开原聊天');
  views.append(original);
  header.append(views);
  const controls = el('div', 'header-controls'),
    search = el('label', 'search-box'),
    input = el('input');
  input.type = 'search';
  input.placeholder = tr('搜索本分区');
  input.setAttribute('aria-label', tr('搜索本分区'));
  input.value = query;
  input.maxLength = 256;
  input.title = t(
    '搜标题、逐轮产出或文件名，按回车选中首项',
    'Search titles, turns or files. Press Enter to select the first match.',
  );
  input.oninput = () => {
    query = input.value.trim();
    scan = null;
    if (mode === 'chat') {
      mode = 'canvas';
      header.querySelectorAll('.view-tabs button[aria-pressed]').forEach((b, i) => {
        b.setAttribute('aria-pressed', String(i === 0));
        b.classList.toggle('active', i === 0);
      });
    }
    if (query) {
      panel = selected = selectedNode = null;
      original.disabled = true;
    }
    renderContent();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && query) {
      const first = visibleChats()[0];
      if (first) selectChat(first.id);
    }
  };
  search.append(icon('search'), input);
  const overview = button(
    tr('概览'),
    () => selectNode(panel === 'section' ? null : SECTION_START),
    'quiet',
  );
  overview.setAttribute('aria-label', tr('分区概览'));
  const more = iconButton('more', tr('更多操作'), () => openMenu(more));
  more.setAttribute('aria-haspopup', 'menu');
  more.classList.add('more-actions');
  more.setAttribute('aria-expanded', 'false');
  more.onkeydown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openMenu(more);
    }
  };
  const organizeButton = button(tr('整理'), () => organize(), 'quiet organize-button');
  organizeButton.disabled = analyzing || savingModel;
  organizeButton.title = tr('总结每个聊天、逐轮产出和成果关系');
  controls.append(
    search,
    modelButton(),
    organizeButton,
    button(tr('新聊天'), () => newChat(canvas?.center?.() || { x: 60, y: 60 }), 'quiet new-chat-button'),
    overview,
    more,
  );
  if (analyzing) {
    const progress = el(
      'span',
      'summary-progress',
      `${summaryJob?.done || 0}/${summaryJob?.total || allChats().length}`,
    );
    progress.title = summaryJob?.message || tr('模型正在总结');
    controls.append(progress);
  }
  if (!scope) {
    views.hidden = true;
    controls.replaceChildren(more);
  } else {
    controls.querySelector('.new-chat-button').disabled = !!data.savedOnly;
    organizeButton.disabled ||= !!data.savedOnly || !allChats().length;
  }
  header.append(controls);
}
function render() {
  canvas?.destroy();
  canvas = null;
  closeMenu();
  root.replaceChildren();
  const header = el('header', 'toolbar');
  header.id = 'toolbar';
  const area = el('main', 'workarea'),
    content = el('div', 'content');
  content.id = 'content';
  const inspector = el('aside', 'inspector');
  inspector.id = 'inspector';
  const splitter = el('div', 'inspector-splitter');
  splitter.id = 'inspector-splitter';
  splitter.setAttribute('role', 'separator');
  splitter.setAttribute('aria-orientation', 'vertical');
  splitter.setAttribute('aria-label', tr('调整详情栏宽度'));
  splitter.tabIndex = 0;
  area.append(content, splitter, inspector);
  root.append(header, area);
  setupSplitter(splitter, inspector, area);
  if (data.savedOnly) {
    const notice = el('div', 'saved-catalog-notice');
    notice.setAttribute('role', 'status');
    notice.append(
      el(
        'span',
        '',
        data.chats.length
          ? tr('聊天索引暂时不可用，正在显示已保存的地图。')
          : tr('聊天索引暂时不可用，本机尚无已保存的地图。'),
      ),
      button(tr('重新连接'), refresh, 'quiet'),
    );
    header.after(notice);
  }
  renderHeader();
  renderContent();
}
let hitsByChat = new Map(),
  scan = null;
function updateMatches() {
  hitsByChat = new Map();
  if (!query) return;
  const terms = keywords(query);
  const nodes = new Map(
    Object.values(board().nodes)
      .filter((n) => n.type === 'chat')
      .map((n) => [n.chatId, n]),
  );
  for (const chat of allChats()) {
    const saved = findChat(
      terms,
      chat,
      annotation(chat.id),
      layout.turnSummaries,
      nodes.get(chat.id),
      transcripts.get(chat.id)?.rounds,
    );
    const original =
      scan?.query === query && scan.scope === scope ? scan.results.get(chat.id) || [] : [];
    const hits = original.length
      ? [...original, ...saved.filter((h) => h.id && !original.some((r) => r.id === h.id))]
      : saved;
    if (hits.length) hitsByChat.set(chat.id, hits);
  }
}
function visibleChats() {
  const chats = allChats();
  return query
    ? chats
        .filter((c) => hitsByChat.has(c.id))
        .sort((a, b) => hitsByChat.get(b.id)[0].score - hitsByChat.get(a.id)[0].score)
    : chats;
}
async function scanSection() {
  const ids = allChats().map((c) => c.id);
  const job = (scan = { scope, query, done: 0, failed: 0, results: new Map(), running: true });
  renderContent();
  for (let i = 0; i < ids.length; i += 8) {
    const batch = ids.slice(i, i + 8);
    try {
      const response = await call('search_chat_map_turns', {
        sectionKey: scope,
        ids: batch,
        query,
        language: language(),
      });
      if (scan !== job) return;
      for (const r of response.rows) job.results.set(r.chatId, r.hits);
      job.failed += response.failed;
    } catch {
      job.failed += batch.length;
    }
    if (scan !== job) return;
    job.done += batch.length;
    if (job.done < ids.length) renderContent();
  }
  job.running = false;
  renderContent();
}
function searchInfo(content) {
  const bar = el('div', 'search-info');
  const count = hitsByChat.size;
  const label = el(
    'span',
    '',
    count
      ? t('匹配 ' + count + ' 个聊天', count === 1 ? '1 matching chat' : count + ' matching chats')
      : t('未找到匹配的聊天', 'No matching chats'),
  );
  label.setAttribute('role', 'status');
  bar.append(label);
  if (count > 1) {
    const matches = visibleChats();
    const next = button(
      t('下一个', 'Next chat'),
      () => {
        const i = matches.findIndex((c) => c.id === selected);
        selectChat(matches[(i + 1) % matches.length].id);
      },
      'quiet',
    );
    bar.append(next);
  }
  if (!data.savedOnly && allChats().length) {
    if (scan?.running) {
      bar.append(
        el('span', 'muted', scan.done + ' / ' + allChats().length),
        button(
          t('停止', 'Stop'),
          () => {
            scan = null;
            renderContent();
          },
          'quiet',
        ),
      );
    } else if (scan && !scan.failed) {
      bar.append(el('span', 'muted', t('已查本分区原文', 'Searched original turns')));
    } else {
      if (scan?.failed)
        bar.append(el('span', 'muted', t(scan.failed + ' 个聊天读取失败', scan.failed + ' unread')));
      const more = button(
        t('查本分区原文', 'Search original turns'),
        scanSection,
        'quiet search-originals',
      );
      more.title = t(
        '在本机查找本分区各轮用户请求和最终回复，不调用模型',
        'Search requests and final replies locally in this section. No model call.',
      );
      bar.append(more);
    }
  }
  bar.append(
    iconButton('close', t('清空搜索', 'Clear search'), () => {
      query = '';
      scan = null;
      renderHeader();
      renderContent();
    }),
  );
  content.append(bar);
}
function showMatches(body, chat) {
  const matches = hitsByChat.get(chat.id);
  if (!query || !matches?.length) return;
  const box = el('section', 'turn-match');
  let index = 0;
  function show() {
    const hit = matches[index];
    const top = el('div', 'match-heading');
    const title =
      hit.index != null
        ? t('命中第 ' + (hit.index + 1) + ' 轮', 'Match in turn ' + (hit.index + 1))
        : t('匹配内容', 'Match');
    top.append(el('strong', '', title + (hit.inherited ? tr(' · 继承') : '')));
    if (matches.length > 1)
      top.append(
        button(
          t('下一条', 'Next') + ' ' + (index + 1) + '/' + matches.length,
          () => {
            index = (index + 1) % matches.length;
            show();
          },
          'quiet',
        ),
      );
    box.replaceChildren(top, el('p', '', hit.snippet));
    const row = el('div', 'match-actions');
    if (hit.id) {
      row.append(
        button(
          t('查看本轮原文', 'View original turn'),
          () => showRoundSource(chat, hit),
          'quiet view-match',
        ),
      );
      const a = annotation(chat.id);
      const round = a.rounds?.find((r) => r.id === hit.id) || { id: hit.id };
      const files = roundArtifacts(round, a, layout.turnSummaries?.[hit.id]);
      const file =
        files.find((f) => f.target === hit.snippet || f.label === hit.snippet) ||
        files.find((f) => f.target.toLowerCase().includes(query.toLowerCase())) ||
        files[0];
      if (file) {
        const b = button(fileName(file.target), () => openArtifact(chat, file), 'quiet match-file');
        b.title = file.target;
        row.append(b);
      }
    }
    box.append(row, el('small', 'muted', t('原聊天 · ', 'Original chat · ') + chat.title));
  }
  show();
  body.append(box);
}
function renderContent() {
  canvas?.destroy();
  canvas = null;
  closeMenu();
  const content = document.getElementById('content');
  if (!content) return;
  content.replaceChildren();
  const hidden = !panel || mode === 'chat';
  document.getElementById('inspector').hidden = hidden;
  document.getElementById('inspector-splitter').hidden = hidden;
  if (!query) scan = null;
  if (scope && mode !== 'chat') updateMatches();
  if (!scope) {
    const box = el('section', 'empty-state');
    box.append(
      el('h2', '', t('从一个分区开始', 'Start with a section')),
      el(
        'p',
        '',
        data.savedOnly
          ? t('重新连接后即可选择分区。', 'Reconnect to choose a section.')
          : t(
              '在 Codex 中创建项目或分区并添加聊天，然后刷新地图。',
              'Create a project or section in Codex, add a chat, then refresh the map.',
            ),
      ),
      button(tr('刷新'), refresh, 'quiet'),
    );
    const status = el('div', 'canvas-status');
    status.id = 'status';
    content.append(box, status);
    paintStatus();
  } else if (mode === 'chat') renderChatView(content);
  else if (mode === 'list') {
    renderList(content, visibleChats());
    const status = el('div', 'canvas-status');
    status.id = 'status';
    content.append(status);
    paintStatus();
  } else renderCanvas(content, allChats());
  if (query && mode !== 'chat' && scope) searchInfo(content);
  renderInspector();
}
function renderList(content, chats) {
  const list = el('div', 'chat-list');
  for (const c of chats) {
    const row = button('', () => selectChat(c.id), 'chat-row');
    row.dataset.chatId = c.id;
    const a = annotation(c.id);
    row.append(
      el('span', 'row-title', displayTitle(c)),
      el('p', 'row-summary', hitsByChat.get(c.id)?.[0]?.snippet || outcome(c)),
      el(
        'span',
        'row-meta',
        resultsFor(c)
          .map((r) => r.label)
          .join(' · ') || tr('待整理关键结果'),
      ),
    );
    list.append(row);
  }
  content.append(list);
}
function renderCanvas(content, chats) {
  let value = board();
  const byChat = new Map(chats.map((c) => [c.id, c]));
  const changed = Object.values(value.nodes).some(
    (n) =>
      n.type === 'chat' &&
      (!byChat.has(n.chatId) ||
        n.forkedFromId !==
          (byChat.get(n.chatId).forkedFromId || annotation(n.chatId).forkedFromId || null)),
  );
  if (changed) {
    value = layout.boards[scope] = toChatGraph(value, chats, layout, null, { name: name(), key: scope });
    layoutChatGraph(value, { preserveManual: true });
  }
  addNewChats(value, chats);
  value.nodes[SECTION_START].title = name();
  value.nodes[SECTION_START].text = sectionCaption(layout.sectionNotes[scope], value.chatGraph.story);
  const tree = mode === 'canvas';
  const narrow =
    window.matchMedia('(max-width: 740px)').matches && (tree || value.chatGraph.mode === 'relations');
  const collapsed = treeState();
  const projection = tree
    ? treeProjection(value, {
        matches: query ? [...hitsByChat.keys()].map((id) => 'chat:' + id) : null,
        collapsed,
        width: narrow ? root.clientWidth : 0,
      })
    : null;
  const view = projection?.view || (narrow ? narrowSectionView(value, root.clientWidth) : value);
  const key =
      (tree ? 'section-tree:' : 'section-flow:') +
      (narrow ? 'vertical' : 'horizontal') +
      ':' +
      value.chatGraph.mode +
      ':' +
      cameraKey(),
    initial = query || tree ? undefined : cameras.get(key) || localRead('chat-map-v5-camera:' + key);
  canvas = renderBoard({
    content,
    board: view,
    chats,
    selected: selectedNode,
    query,
    initial,
    narrow,
    helpers: {
      el,
      button,
      icon,
      iconButton,
      hitsByChat,
      tree: projection?.graph,
      collapsed,
      foldAll,
      titleFor: nodeTitle,
      textFor: nodeText,
      resultsFor: nodeResults,
      statusNames: statusLabels(),
      annotation,
      analysis,
    },
    onView: (c) => {
      if (query || tree) return;
      cameras.set(key, c);
      clearTimeout(viewTimer);
      viewTimer = setTimeout(() => localWrite(`chat-map-v5-camera:${key}`, c), 250);
    },
    onSelect: selectNode,
    onOpen: (id) => {
      selectNode(id);
      const n = board().nodes[id];
      if (id === SECTION_START) return;
      if (n?.chatId) {
        mode = 'chat';
        renderHeader();
        renderContent();
      } else if (n?.type === 'branch') toggleBranch(id);
      else editNode(id);
    },
    onNote: editCardNote,
    onTrace: (id) => {
      selectNode(id);
      tab = 'relations';
      renderInspector();
    },
    onToggle: tree ? toggleChatTree : toggleBranch,
    onLayout: chatLayoutMenu,
    onContext: nodeMenu,
    onBlank: blankMenu,
    onEdge: editEdge,
    onAdd: addNode,
    onNewChat: newLinkedChat,
    onResults: (id, label) => {
      selectNode(id);
      tab = 'files';
      renderInspector();
      if (label)
        [...document.querySelectorAll('.result-card')]
          .find((e) => e.dataset.resultLabel === label)
          ?.scrollIntoView({ block: 'start' });
    },
    onStatus: notify,
    onCommit: (before) => {
      const prior = tree || narrow ? structure() : { key: scope, board: before };
      if (tree) commitTreeEdit(value, before, view, narrow);
      else if (narrow) commitNarrowEdit(value, before, view);
      remember(prior);
      void persist();
      if (Object.keys(before.edges).length !== Object.keys(view.edges).length) renderContent();
      else renderInspector();
    },
  });
  paintStatus();
}
let previousWidth = root.clientWidth,
  resizeSidebar;
new ResizeObserver(() => {
  const width = root.clientWidth,
    old = previousWidth;
  previousWidth = width;
  if (!data || width <= 0) return;
  resizeSidebar?.();
  if (mode !== 'canvas' && mode !== 'graph') return;
  if (old !== width && (width <= 740 || old <= 740)) renderContent();
  if (selectedNode) keepSelectionVisible();
}).observe(root);
function newLinkedChat(id) {
  if (board().nodes[id]) newChat(nextChatPosition(board(), id), id);
}
function setChatLayout(mode) {
  changeStructure(() => {
    const b = board();
    b.chatGraph.mode = mode;
    layoutChatGraph(b);
  });
  requestAnimationFrame(() => canvas?.home());
}
function toggleChatLayer(layer) {
  changeStructure(() => {
    const b = board();
    if (layer === 'fork') b.showForks = !b.showForks;
    else b.chatGraph.showDependencies = !b.chatGraph.showDependencies;
    if (b.chatGraph.mode === 'relations') layoutChatGraph(b, { preserveManual: true });
  });
}
function chatLayoutMenu(e) {
  if (mode === 'canvas') {
    showContext(
      [
        [t('只看主干', 'Top level'), () => foldAll(true)],
        [t('展开全部', 'Expand all'), () => foldAll(false)],
        [
          t('重新排列树状图', 'Rearrange tree'),
          () =>
            refreshTree((b) => {
              delete b.chatGraph.treePositions;
              delete b.chatGraph.treePortrait;
            }),
        ],
        [t('查看全部连线', 'Show all links'), () => switchView('graph')],
      ],
      e,
    );
    return;
  }
  const g = board().chatGraph;
  if (!g) return frameworkMenu(e);
  showContext(
    [
      [tr('按聊天关系排列'), () => setChatLayout('relations')],
      [tr('紧凑排列'), () => setChatLayout('grid')],
      null,
      [g.showDependencies ? tr('隐藏成果关系') : tr('显示成果关系'), () => toggleChatLayer('results')],
      [board().showForks ? tr('隐藏 Fork 来源') : tr('显示 Fork 来源'), () => toggleChatLayer('fork')],
    ],
    e,
  );
}
function focusBranch(id) {
  if (board().chatGraph) {
    const { children } = sectionTree(board()),
      ids = new Set([id]);
    for (const item of ids) for (const child of children.get(item) || []) ids.add(child);
    const rects = [...ids].map((x) => canvas?.rectFor?.(x)).filter(Boolean);
    if (rects.length) canvas?.focus?.(rects);
    return;
  }
  const b = board(),
    visible = frameworkVisible(b, query),
    ids = [id, ...frameworkDescendants(b, id)].filter((id) => visible.has(id));
  canvas?.focus?.(ids.map((id) => canvas?.rectFor(id)).filter(Boolean));
}
function revealNode(id) {
  const f = board().framework;
  let changed = false;
  if (f) {
    let p = f.parents[id];
    while (p) {
      if (f.collapsed[p]) {
        f.collapsed[p] = false;
        changed = true;
      }
      p = f.parents[p];
    }
    if (changed) {
      layoutFramework(board());
      void persist();
      renderContent();
    }
  }
  selectNode(id);
  requestAnimationFrame(() => focusBranch(id));
}
function toggleBranch(id) {
  query = '';
  const collapsing = !board().framework.collapsed[id];
  changeStructure(() => toggleFrameworkBranch(board(), id));
  renderHeader();
  requestAnimationFrame(() => (collapsing ? canvas?.fit() : focusBranch(id)));
}
function setFrameworkMode(mode) {
  if (!board().framework) return;
  changeStructure(() => {
    board().framework.mode = mode;
    layoutFramework(board(), { preserveManual: false });
  });
  requestAnimationFrame(() => canvas?.fit());
}
function collapseFramework() {
  if (!board().framework) return;
  query = '';
  changeStructure(() => {
    const f = board().framework;
    for (const n of Object.values(board().nodes))
      if (n.type === 'branch') f.collapsed[n.id] = n.branchRole === 'method';
    layoutFramework(board());
  });
  selectNode(null);
  renderHeader();
  requestAnimationFrame(() => canvas?.fit());
}
function frameworkMenu(e) {
  const f = board().framework;
  if (!f) return;
  showContext(
    [
      [tr('双向结构图'), () => setFrameworkMode('mindmap')],
      [tr('单向树形图'), () => setFrameworkMode('tree')],
      null,
      [tr('收起到方法层'), collapseFramework],
      [
        tr('展开所有聊天结果'),
        () => {
          changeStructure(() => {
            board().framework.collapsed = {};
            layoutFramework(board());
          });
          requestAnimationFrame(() => canvas?.fit());
        },
      ],
      null,
      [
        f.showDependencies ? tr('隐藏成果依赖') : tr('显示成果依赖'),
        () =>
          changeStructure(
            () => (board().framework.showDependencies = !board().framework.showDependencies),
          ),
      ],
    ],
    e,
  );
}
function showContext(items, event) {
  closeMenu();
  menu = el('div', 'popover context-menu');
  menu.setAttribute('role', 'menu');
  for (const item of items) {
    if (!item) {
      menu.append(el('hr'));
      continue;
    }
    const b = button(
      item[0],
      () => {
        closeMenu();
        item[1]();
      },
      'menu-item',
    );
    b.setAttribute('role', 'menuitem');
    b.disabled = Boolean(item[2]);
    menu.append(b);
  }
  document.body.append(menu);
  const r = event?.currentTarget?.getBoundingClientRect?.();
  let x = event?.clientX || r?.left || 40,
    y = event?.clientY || r?.bottom || 80;
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
  menuKeyboard(menu, event?.currentTarget || document.activeElement);
}
function blankMenu(at, e) {
  showContext(
    [
      [tr('添加步骤'), () => addNode('process', at)],
      [tr('添加判断'), () => addNode('decision', at)],
      [tr('添加文本'), () => addNode('note', at)],
      [tr('添加分组框'), () => addNode('frame', at)],
      null,
      [tr('在此新建聊天'), () => newChat(at)],
    ],
    e,
  );
}
function nodeMenu(id, e) {
  selectNode(id);
  const n = board().nodes[id];
  if (!n) return;
  if (id === SECTION_START) {
    showContext(
      [
        [tr('分区概览'), () => selectNode(id)],
        [tr('在此分区新建聊天'), () => newLinkedChat(id)],
        [tr('整理分区主线'), () => organize(), analyzing],
      ],
      e,
    );
    return;
  }
  const items = [
    [tr('查看详情'), () => selectNode(id)],
    [tr('编辑卡片'), () => editNode(id)],
  ];
  if (n.type === 'branch')
    items.push(
      [board().framework.collapsed[id] ? tr('展开此分支') : tr('收起此分支'), () => toggleBranch(id)],
      [tr('聚焦此分支'), () => focusBranch(id)],
    );
  if (n.chatId)
    items.push(
      [tr('在 Codex 中打开原聊天'), () => openChat(n.chatId)],
      [
        tr('查看聊天内容'),
        () => {
          mode = 'chat';
          renderHeader();
          renderContent();
        },
      ],
    );
  if (n.type === 'chat') {
    items.push(
      [t('调整上级聊天…', 'Change parent…'), () => editTreeParent(id)],
      [tr('聚焦此分支'), () => focusBranch(id)],
    );
    items.push([tr('编辑备注'), () => editCardNote(id)], [tr('新建关联聊天'), () => newLinkedChat(id)]);
    if (annotation(n.chatId).rounds?.length)
      items.push([tr('展开逐轮流程到画布'), () => expandChat(id)]);
    items.push([tr('整理此聊天的每轮产出'), () => organize('rounds', [n.chatId]), analyzing]);
  }
  if (n.type !== 'frame')
    items.push([
      tr('连接到…'),
      () => {
        connectingFrom = id;
        notify(tr('点击目标节点建立流程连线'));
      },
    ]);
  if (!['frame', 'branch', 'chat'].includes(n.type))
    items.push([
      tr('复制卡片'),
      () => {
        const copy = structuredClone(n);
        copy.title = nodeTitle(n);
        copy.text = nodeText(n);
        copy.id = `node:${crypto.randomUUID()}`;
        copy.x += 40;
        copy.y += 40;
        copy.manual = true;
        copy.origin = 'manual';
        changeStructure(() => (board().nodes[copy.id] = copy));
        selectNode(copy.id);
      },
    ]);
  items.push(null, [
    tr('从画布移除'),
    () => {
      changeStructure(() => {
        removeNode(board(), id);
        if (board().framework) layoutFramework(board());
      });
      selectNode(null);
    },
    id === board().framework?.rootId,
  ]);
  showContext(items, e);
}
function addNode(type, at) {
  if (mode === 'canvas') {
    mode = 'graph';
    renderHeader();
  }
  const id = `node:${crypto.randomUUID()}`,
    labels = { process: tr('新步骤'), decision: tr('判断条件'), note: tr('文本'), frame: tr('新分组') };
  changeStructure(
    () =>
      (board().nodes[id] = {
        id,
        type,
        title: labels[type],
        text: '',
        x: at.x,
        y: at.y,
        w: type === 'frame' ? 440 : 336,
        h: type === 'frame' ? 360 : 180,
        origin: 'manual',
      }),
  );
  selectNode(id);
  editNode(id);
}
function editCardNote(id) {
  const n = board().nodes[id];
  if (n?.type !== 'chat') return;
  const anchor = document.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  const d = el('dialog', 'editor note-editor'),
    form = el('form'),
    input = el('textarea'),
    heading = el('h2', '', tr('卡片备注'));
  input.value = n.note || '';
  input.rows = 3;
  input.maxLength = 600;
  input.setAttribute('aria-label', tr('卡片备注'));
  d.setAttribute('aria-label', tr('编辑卡片备注'));
  const close = () => d.close(),
    actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('取消'), close),
    button(tr('保存'), () => form.requestSubmit(), 'solid'),
  );
  form.append(heading, input, actions);
  d.append(form);
  document.body.append(d);
  form.onsubmit = (e) => {
    e.preventDefault();
    const note = input.value.trim();
    close();
    if (note === (n.note || '')) return;
    changeStructure(() => {
      const node = board().nodes[id];
      if (node) setCardNote(node, note);
    });
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  d.addEventListener(
    'close',
    () => {
      d.remove();
      requestAnimationFrame(() =>
        document.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }),
      );
    },
    { once: true },
  );
  d.showModal();
  if (anchor) {
    const pad = 10;
    d.style.left = Math.max(pad, Math.min(anchor.left, window.innerWidth - d.offsetWidth - pad)) + 'px';
    d.style.top =
      Math.max(pad, Math.min(anchor.bottom + 5, window.innerHeight - d.offsetHeight - pad)) + 'px';
  }
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
function editNode(id) {
  const n = board().nodes[id];
  if (!n) return;
  const d = el('dialog', 'editor'),
    form = el('form'),
    title = el('input'),
    text = el('textarea');
  title.value = nodeTitle(n);
  title.maxLength = 160;
  title.setAttribute('aria-label', tr('卡片标题'));
  text.value = nodeText(n);
  text.rows = 6;
  text.maxLength = 12000;
  text.setAttribute('aria-label', tr('卡片内容'));
  const close = () => {
      d.close();
      d.remove();
    },
    actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('取消'), close),
    button(tr('保存'), () => form.requestSubmit(), 'solid'),
  );
  form.append(
    el('h2', '', tr('编辑卡片')),
    title,
    el('p', 'field-label', tr('内容 / 产出')),
    text,
    actions,
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    changeStructure(() =>
      Object.assign(board().nodes[id], {
        title: title.value.trim() || tr('未命名'),
        text: text.value.trim(),
        manual: true,
      }),
    );
    close();
  };
  d.append(form);
  document.body.append(d);
  d.showModal();
  title.focus();
  title.select();
}
function editEdge(id) {
  const edge = board().edges[id];
  if (!edge) return;
  const d = el('dialog', 'editor'),
    form = el('form'),
    label = el('input'),
    type = el('select'),
    route = el('select');
  label.value = localizedBoardText(edge, 'label') || '';
  label.maxLength = 80;
  label.setAttribute('aria-label', tr('连线说明'));
  type.setAttribute('aria-label', tr('箭头类型'));
  route.setAttribute('aria-label', tr('连接线形状'));
  for (const [value, name] of [
    ['flow', tr('→ 流程')],
    ['depends', tr('◆ 依赖')],
    ['reference', tr('⇢ 参考')],
    ['related', tr('↔ 双向关联')],
    ['contains', tr('— 无箭头')],
  ])
    type.append(new Option(name, value));
  type.value = edge.type;
  for (const [v, routeName] of [
    ['elbow', tr('折线')],
    ['curve', tr('曲线')],
    ['straight', tr('直线')],
  ])
    route.append(new Option(routeName, v));
  route.value = edge.route || 'elbow';
  form.append(el('h2', '', tr('编辑连线')));
  if (edge.explanation)
    form.append(
      el('p', 'scope-note', edge.explanation),
      el(
        'p',
        'muted',
        t(
          `依据：${edge.turnIds?.length || 0} 个对话回合`,
          `Source turns · ${edge.turnIds?.length || 0}`,
        ),
      ),
    );
  const close = () => {
      d.close();
      d.remove();
    },
    actions = el('div', 'dialog-actions');
  actions.append(
    button(tr('删除连线'), () => {
      changeStructure(() => delete board().edges[id]);
      close();
    }),
    button(tr('取消'), close),
    button(tr('保存'), () => form.requestSubmit(), 'solid'),
  );
  form.append(
    el('p', 'field-label', tr('类型')),
    type,
    el('p', 'field-label', tr('形状')),
    route,
    el('p', 'field-label', tr('说明')),
    label,
    actions,
  );
  form.onsubmit = (e) => {
    e.preventDefault();
    changeStructure(() =>
      Object.assign(board().edges[id], {
        type: type.value,
        route: route.value,
        label: label.value.trim(),
        manual: true,
      }),
    );
    close();
  };
  d.append(form);
  document.body.append(d);
  d.showModal();
}
function expandChat(id) {
  const n = board().nodes[id],
    rounds = annotation(n.chatId).rounds || [];
  if (!rounds.length) return;
  const own = rounds.filter((r) => !r.inherited),
    chosen = own.length ? own : rounds;
  query = '';
  mode = 'graph';
  changeStructure(() => expandRounds(board(), id, chosen, layout.turnSummaries || {}));
  renderHeader();
  notify(
    t(
      `已在独立分组框中展开 ${chosen.length} 轮对话`,
      `Turns expanded in a new frame · ${chosen.length}`,
    ),
  );
  requestAnimationFrame(() => {
    const f = board().nodes[`rounds:${id}`];
    if (f) canvas?.focus?.([{ x: f.x, y: f.y, width: f.w, height: Math.min(900, f.h) }]);
  });
}
function setupSplitter(handle, aside, area) {
  let active = false,
    preferred = Number(localRead('chat-map-v5-sidebar-width')) || 400;
  const apply = (width, remember = true) => {
    const max = Math.max(280, area.clientWidth - (area.clientWidth <= 600 ? 30 : 308)),
      w = Math.max(280, Math.min(max, width));
    aside.style.width = `${w}px`;
    root.style.setProperty('--sidebar-width', `${w}px`);
    handle.setAttribute('aria-valuemin', '280');
    handle.setAttribute('aria-valuemax', String(max));
    handle.setAttribute('aria-valuenow', String(Math.round(w)));
    if (remember) {
      preferred = w;
      localWrite('chat-map-v5-sidebar-width', w);
      if (selectedNode) keepSelectionVisible();
    }
  };
  resizeSidebar = () => apply(preferred, false);
  resizeSidebar();
  handle.onpointerdown = (e) => {
    if (e.button !== 0) return;
    active = true;
    handle.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-sidebar');
    e.preventDefault();
  };
  handle.onpointermove = (e) => {
    if (active) apply(area.getBoundingClientRect().right - e.clientX);
  };
  const end = () => {
    active = false;
    document.body.classList.remove('resizing-sidebar');
  };
  handle.onpointerup = end;
  handle.onpointercancel = end;
  handle.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      apply(aside.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 24 : -24));
    }
  };
}
function renderInspector() {
  const aside = document.getElementById('inspector');
  if (!aside) return;
  aside.replaceChildren();
  aside.hidden = !panel || mode === 'chat';
  document.getElementById('inspector-splitter').hidden = aside.hidden;
  if (aside.hidden) return;
  if (panel === 'node') {
    renderNodeInspector(aside);
    return;
  }
  const isSection = panel === 'section',
    c = isSection ? null : data.chats.find((c) => c.id === selected);
  if (!isSection && !c) {
    aside.hidden = true;
    return;
  }
  const header = el('div', 'inspector-header');
  header.append(
    el(
      'h2',
      '',
      isSection
        ? name()
        : board().nodes[selectedNode]
          ? nodeTitle(board().nodes[selectedNode])
          : displayTitle(c),
    ),
  );
  if (c) header.append(iconButton('external', tr('打开原聊天'), () => openChat(c.id)));
  header.append(iconButton('close', tr('关闭详情'), () => selectChat(null)));
  aside.append(header);
  const tabs = el('nav', 'panel-tabs');
  tabs.setAttribute('aria-label', tr('详情分类'));
  for (const [key, label] of [
    ['summary', isSection ? tr('概览') : tr('逐轮摘要')],
    ['files', tr('文件与结果')],
    ...(!isSection ? [['relations', tr('关系')]] : []),
  ]) {
    const b = button(
      label,
      () => {
        tab = key;
        renderInspector();
      },
      tab === key ? 'active' : '',
    );
    b.setAttribute('aria-pressed', String(tab === key));
    tabs.append(b);
  }
  aside.append(tabs);
  const body = el('div', 'inspector-body');
  aside.append(body);
  if (tab === 'files') {
    renderResults(body, isSection ? allChats() : [c]);
    return;
  }
  if (tab === 'relations') {
    renderRelations(body, c);
    return;
  }
  const a = c ? annotation(c.id) : null;
  if (c) {
    showMatches(body, c);
    renderProcess(body, c);
    return;
  }
  renderSectionOverview(body);
}
function renderSectionOverview(body) {
  const b = board(),
    story = b.chatGraph.story,
    flow = sectionTree(b),
    notes = layout.sectionNotes[scope] || '';
  const lead = el('div', 'story-intro');
  lead.append(el('h3', 'subheading', tr('分区主线')));
  const summary = story?.throughline || notes || tr('点击「整理」可根据本分区对话生成总体脉络。');
  lead.append(el('p', 'summary-text', summary));
  body.append(lead);
  const makeRow = (n) => {
    const row = button('', () => selectNode(n.id), 'stage-chat');
    row.append(el('span', '', nodeTitle(n)), el('span', '', nodeText(n)));
    return row;
  };
  const outline = el('section', 'story-stage tree-outline');
  outline.append(el('h3', 'subheading', t('分区结构', 'Section tree')));
  const visit = (id, depth) => {
    const n = b.nodes[id],
      row = makeRow(n);
    row.style.marginInlineStart = Math.min(depth, 6) * 14 + 'px';
    row.style.width = 'calc(100% - ' + Math.min(depth, 6) * 14 + 'px)';
    if (depth) row.classList.add('subchat');
    outline.append(row);
    for (const child of flow.children.get(id) || []) visit(child, depth + 1);
  };
  for (const child of flow.children.get(SECTION_START) || []) visit(child, 0);
  body.append(outline);
  const details = el('details', 'source');
  details.append(el('summary', '', tr('分区说明')));
  if (notes) details.append(el('p', 'summary-text', notes));
  details.append(
    button(
      tr('编辑分区说明'),
      () =>
        editText(tr('分区说明'), notes, (value) => {
          layout.sectionNotes[scope] = value;
          void persist();
          renderContent();
        }),
      'quiet',
    ),
  );
  body.append(details);
}
function sourceDetails(c, turnIds) {
  const box = el('details', 'source');
  box.append(el('summary', '', tr('依据')));
  for (const id of turnIds || []) {
    const source = analysis(c.id)?.sources?.[id];
    if (source) {
      if (source.inherited) box.append(el('p', 'muted', tr('继承自父聊天')));
      if (source.request) box.append(el('p', '', source.request));
      if (source.reply) box.append(el('p', '', source.reply));
    } else box.append(el('p', '', t(`回合 ${id.slice(0, 8)}`, `Turn ${id.slice(0, 8)}`)));
  }
  box.append(button(tr('回到原聊天'), () => openChat(c.id), 'quiet'));
  return box;
}
function renderProcess(body, c) {
  const a = annotation(c.id),
    v = analysis(c.id),
    top = el('div', 'panel-section-heading');
  top.append(
    el(
      'span',
      'muted',
      v
        ? t(`${statusLabels()[v.status]} · 模型总结`, `${statusLabels()[v.status]} · Model summary`)
        : tr('尚未进行模型总结'),
    ),
    iconButton('edit', tr('编辑显示标题'), () =>
      editText(tr('显示标题'), displayTitle(c), (value) => {
        layout.annotations[c.id] = { ...annotation(c.id), displayTitle: value.slice(0, 80) };
        void persist();
        renderContent();
      }),
    ),
  );
  const overview = el('details', 'chat-overview');
  overview.append(
    el('summary', '', tr('聊天概况与来源')),
    el('p', 'summary-text', outcome(c)),
    el('p', 'chat-source-title', t(`原聊天：${c.title}`, `Original chat · ${c.title}`)),
  );
  body.append(top, overview);
  const current = board().nodes[selectedNode];
  if (current?.topics?.length) overview.append(el('p', 'chat-topics', current.topics.join(' · ')));
  if (current?.note) {
    const note = el('button', 'inspector-note');
    note.type = 'button';
    note.onclick = () => editCardNote(current.id);
    note.append(icon('edit'), el('span', '', current.note));
    body.append(note);
  }
  if (current?.retainedNotes?.length) {
    const notes = el('details', 'source');
    notes.append(el('summary', '', tr('保留的卡片说明')));
    for (const n of current.retainedNotes) notes.append(el('p', '', n.title), el('p', '', n.text));
    overview.append(notes);
  }
  if (v?.scopeNote) overview.append(el('p', 'scope-note', v.scopeNote));
  renderRounds(body, c);
  if (v?.flow?.length) {
    const aggregate = el('details', 'iterations');
    aggregate.append(el('summary', '', tr('关键阶段概览')));
    body.append(aggregate);
    const mainBody = body;
    body = aggregate;
    body.append(el('h3', 'subheading', tr('关键阶段')));
    const flow = el('ol', 'process-flow');
    for (const [index, step] of v.flow.entries()) {
      const node = el('li', 'process-step'),
        title = el('div', 'process-step-title');
      title.append(el('span', 'step-index', String(index + 1)), el('span', '', step.title));
      node.append(title, el('p', '', step.detail), sourceDetails(c, step.turnIds));
      flow.append(node);
    }
    body.append(flow);
    if (v.iterations?.length) {
      const early = el('details', 'iterations');
      early.append(
        el(
          'summary',
          '',
          t(`前期讨论与调整 · ${v.iterations.length}`, `Earlier iterations · ${v.iterations.length}`),
        ),
      );
      for (const s of v.iterations) {
        const row = el('div', 'iteration');
        row.append(
          el('h3', '', s.title),
          el('p', 'summary-text', s.detail),
          sourceDetails(c, s.turnIds),
        );
        early.append(row);
      }
      body.append(early);
    }
    if (v.limitations?.length) {
      body.append(el('h3', 'subheading', tr('结果边界')));
      for (const s of v.limitations) body.append(el('p', 'scope-note', s));
    }
    body = mainBody;
  }

  const actions = el('div', 'panel-actions'),
    update = button(
      analyzing ? tr('正在总结…') : v ? tr('重新总结此聊天') : tr('总结此聊天'),
      () => summarize([c.id]),
      'quiet',
    );
  update.disabled = analyzing;
  actions.append(update);
  body.append(actions);
  const info = el('details', 'source');
  info.append(
    el('summary', '', tr('标题与来源')),
    el('p', '', t(`原始标题：${c.title}`, `Original title · ${c.title}`)),
  );
  if (v) {
    const stamp = new Date(v.generatedAt).toLocaleString(language());
    info.append(el('p', '', t(`模型 · ${v.model} · ${stamp}`, `Model · ${v.model} · ${stamp}`)));
    const cv = v.coverage;
    if (cv)
      info.append(
        el(
          'p',
          '',
          t(
            `共 ${cv.turns} 轮，含 ${cv.inherited} 轮继承历史。包含用户请求与最终回复，不含工具日志。${cv.shortened ? `已节选 ${cv.shortened} 个长回合。` : ''}`,
            `Turns · ${cv.turns} total, ${cv.inherited} inherited. Includes requests and final replies. Tool logs are excluded.${cv.shortened ? ` Shortened turns · ${cv.shortened}` : ''}`,
          ),
        ),
      );
  }
  info.append(
    button(
      tr('编辑补充说明'),
      () =>
        editText(tr('聊天摘要'), a.summary, (value) => {
          layout.annotations[c.id] = { ...annotation(c.id), summary: value, manual: true };
          void persist();
          renderInspector();
        }),
      'quiet',
    ),
  );
  if (a.manual) info.append(el('p', '', a.summary));
  body.append(info);
}
async function openArtifact(c, a) {
  try {
    if (a.kind === 'link') await app.openLink({ url: a.target });
    else if (a.exists) {
      await call('open_chat_map_artifact', { language: language(), chatId: c.id, target: a.target });
      notify(tr('已打开结果'));
    } else {
      await navigator.clipboard.writeText(a.target);
      notify(tr('路径已复制'));
    }
  } catch (e) {
    notify(e.message, true);
  }
}
function renderResults(body, chats) {
  let count = 0;
  for (const c of chats) {
    const n = chats.length === 1 ? board().nodes[selectedNode] : null,
      results = n?.type === 'chat' && n.chatId === c.id ? nodeResults(n) : resultsFor(c);
    if (!results.length) continue;
    if (chats.length > 1)
      body.append(button(displayTitle(c), () => selectChat(c.id), 'result-chat-title'));
    for (const r of results) {
      count++;
      const row = el('section', 'result-card');
      row.dataset.resultLabel = r.label;
      row.append(
        el(
          'span',
          'muted',
          {
            code: tr('代码'),
            demo: tr('展示效果'),
            report: tr('报告'),
            model: tr('模型'),
            data: tr('数据'),
            finding: tr('结论'),
          }[r.kind] || tr('结果'),
        ),
        el('h3', '', r.label),
        el('p', 'summary-text', r.description),
      );
      for (const a of r.artifacts || []) {
        const action = button('', () => openArtifact(c, a), 'artifact-action');
        action.append(
          icon(a.kind === 'link' || a.exists ? 'external' : 'copy'),
          el('span', '', a.label),
        );
        action.title = a.target;
        row.append(action);
        row.append(el('code', 'artifact-filename', fileName(a.target)));
        const path = el('details', 'source artifact-path');
        path.append(
          el(
            'summary',
            '',
            a.kind === 'link'
              ? tr('链接地址')
              : a.exists
                ? tr('本机文件')
                : tr('远端或本机未找到 · 点击复制路径'),
          ),
          el('code', 'file-path', a.target),
        );
        row.append(path);
      }
      row.append(sourceDetails(c, r.turnIds));
      body.append(row);
    }
  }
  if (!count)
    body.append(
      el(
        'p',
        'empty-note',
        tr('尚无明确的关键交付。模型总结会区分实际成果与计划；也可在历史引用中手动标记重点。'),
      ),
    );
  const history = el('details', 'history-files');
  history.append(el('summary', '', tr('历史文件与引用')));
  const files = el('div');
  renderFiles(files, chats);
  history.append(files);
  body.append(history);
}
function renderFiles(body, chats) {
  const entries = new Map();
  for (const c of chats)
    for (const a of annotation(c.id).artifacts || []) {
      const key = a.target
          .replace(/:\d+(?::\d+)?$/, '')
          .replaceAll('\\', '/')
          .toLowerCase(),
        pin = annotation(c.id).pinnedArtifacts?.includes(a.target);
      if (!entries.has(key) || pin) entries.set(key, { ...a, chat: c, pin });
    }
  const files = [...entries.values()].sort((a, b) => Number(Boolean(b.pin)) - Number(Boolean(a.pin)));
  body.append(
    el(
      'p',
      'muted',
      t(
        `${files.length} 个文件与链接 · 含历史引用`,
        `Files and links · ${files.length} including earlier references`,
      ),
    ),
  );
  if (!files.length) body.append(el('p', 'empty-note', tr('暂无文件链接。')));
  for (const a of files) {
    const row = el('div', 'file-row'),
      top = el('div', 'file-title');
    const pin = iconButton('star', a.pin ? tr('取消重点') : tr('标为重点交付'), () => {
      const old = annotation(a.chat.id),
        pins = new Set(old.pinnedArtifacts || []);
      if (pins.has(a.target)) pins.delete(a.target);
      else pins.add(a.target);
      layout.annotations[a.chat.id] = { ...old, pinnedArtifacts: [...pins] };
      void persist();
      renderContent();
    });
    pin.classList.toggle('pinned', Boolean(a.pin));
    pin.setAttribute('aria-pressed', String(Boolean(a.pin)));
    top.append(el('span', '', a.label), pin);
    row.append(top, el('code', 'file-path', a.target));
    const bottom = el('div', 'file-actions');
    bottom.append(
      el(
        'span',
        'muted',
        a.status === 'planned'
          ? tr('计划项')
          : a.kind === 'link'
            ? tr('链接')
            : a.exists
              ? tr('本机存在')
              : tr('本机未找到 / 远端路径'),
      ),
    );
    bottom.append(
      iconButton(
        a.kind === 'link' ? 'external' : 'copy',
        a.kind === 'link' ? tr('打开链接') : tr('复制路径'),
        async () => {
          try {
            if (a.kind === 'link') await app.openLink({ url: a.target });
            else await navigator.clipboard.writeText(a.target);
            notify(a.kind === 'link' ? '' : tr('路径已复制'));
          } catch {
            notify(tr('可选中路径复制，或从原聊天查看。'), true);
          }
        },
      ),
    );
    if (chats.length > 1) bottom.append(button(tr('原聊天'), () => selectChat(a.chat.id), 'quiet'));
    row.append(bottom);
    const source = el('details', 'source');
    source.append(el('summary', '', tr('来源')), el('p', '', a.evidence));
    row.append(source);
    body.append(row);
  }
}
function renderRelations(body, c) {
  const b = board(),
    n = b.nodes[selectedNode];
  if (!n) return;
  const fork = c.forkedFromId || annotation(c.id).forkedFromId;
  if (fork) {
    const parent = b.nodes['chat:' + fork];
    body.append(
      el('h3', 'subheading', parent ? tr('⑂ Fork 来源') : tr('⑂ 分区外 Fork 来源')),
      button(
        parent ? nodeTitle(parent) : data.chats.find((x) => x.id === fork)?.title || tr('打开来源聊天'),
        () => (parent ? selectNode(parent.id) : app.openLink({ url: `codex://threads/${fork}` })),
        'fork-parent',
      ),
    );
  }
  body.append(button(t('调整上级聊天…', 'Change parent…'), () => editTreeParent(n.id), 'quiet'));
  for (const e of sectionTree(b).edges.filter((e) => e.from === n.id || e.to === n.id)) {
    const incoming = e.to === n.id,
      other = b.nodes[incoming ? e.from : e.to];
    const entry = el('section', 'story-stage');
    entry.append(
      el('p', 'field-label', e.membership ? tr('分区归属') : incoming ? tr('上游') : tr('下游')),
      button(nodeTitle(other), () => selectNode(other.id), 'branch-result-title'),
    );
    if (e.fork) entry.append(el('p', 'muted', tr('⑂ 原生 Fork')));
    for (const record of e.records) {
      entry.append(
        el(
          'p',
          'stage-summary',
          record.explanation || localizedBoardText(record, 'label') || tr('手动关系'),
        ),
      );
      if (record.turnIds?.length)
        entry.append(sourceDetails({ id: record.sourceChatId || c.id }, record.turnIds));
    }
    body.append(entry);
  }
  renderNodeRelations(body, n);
}
function renderNodeRelations(body, n) {
  if (board().framework && n.id !== board().framework.rootId) {
    const parents = el('select');
    parents.setAttribute('aria-label', tr('上级分支'));
    for (const b of Object.values(board().nodes).filter(
      (b) => b.type === 'branch' && b.id !== n.id && !frameworkDescendants(board(), n.id).includes(b.id),
    ))
      parents.append(new Option(nodeTitle(b), b.id));
    parents.value = board().framework.parents[n.id] || board().framework.rootId;
    parents.onchange = () => {
      try {
        changeStructure(() => reparentFramework(board(), n.id, parents.value));
      } catch (e) {
        notify(e.message, true);
      }
    };
    body.append(el('p', 'field-label', tr('上级分支')), parents);
  }
  if (n.type !== 'frame' && n.type !== 'branch') {
    const groups = el('select');
    groups.setAttribute('aria-label', tr('所属分组'));
    groups.append(new Option(tr('不分组'), ''));
    for (const f of Object.values(board().nodes).filter((x) => x.type === 'frame'))
      groups.append(new Option(nodeTitle(f), f.id));
    groups.value = n.groupId || '';
    groups.onchange = () =>
      changeStructure(() => {
        if (groups.value) n.groupId = groups.value;
        else delete n.groupId;
        n.manual = true;
      });
    body.append(el('p', 'field-label', tr('所属分组')), groups);
  }
  body.append(
    button(
      tr('连接到其他节点'),
      () => {
        connectingFrom = n.id;
        notify(tr('点击画布上的目标节点'));
      },
      'quiet',
    ),
  );
  for (const edge of Object.values(board().edges).filter(
    (e) => e.origin !== 'outline' && (e.from === n.id || e.to === n.id),
  )) {
    const other = board().nodes[edge.from === n.id ? edge.to : edge.from],
      row = button(
        `${localizedBoardText(edge, 'label') || tr('流程')} · ${nodeTitle(other)}`,
        () => editEdge(edge.id),
        'relation-row',
      );
    body.append(row);
  }
}
function renderNodeInspector(aside) {
  const n = board().nodes[selectedNode];
  if (!n) {
    aside.hidden = true;
    document.getElementById('inspector-splitter').hidden = true;
    return;
  }
  const header = el('div', 'inspector-header');
  header.append(
    el('h2', '', nodeTitle(n)),
    iconButton('edit', tr('编辑卡片'), () => editNode(n.id)),
    iconButton('close', tr('关闭详情'), () => selectNode(null)),
  );
  const body = el('div', 'inspector-body');
  aside.append(header, body);
  if (n.type === 'branch') {
    body.append(
      el('p', 'summary-text', n.methodDescription || n.text || ''),
      button(
        board().framework.collapsed[n.id] ? tr('在画布展开结果') : tr('收起画布分支'),
        () => toggleBranch(n.id),
        'quiet',
      ),
    );
    for (const child of frameworkChildren(board(), n.id)) {
      const section = el('section', 'branch-detail-result');
      section.append(
        button(nodeTitle(child), () => revealNode(child.id), 'branch-result-title'),
        el('p', 'summary-text', nodeText(child)),
      );
      if (child.type === 'chat') {
        for (const result of nodeResults(child).slice(0, 2))
          section.append(
            button(
              result.label,
              () => {
                revealNode(child.id);
                tab = 'files';
                renderInspector();
              },
              'artifact-action',
            ),
          );
      }
      body.append(section);
    }
  } else if (n.type === 'turn') {
    const c = data.chats.find((c) => c.id === n.chatId),
      r = annotation(n.chatId).rounds?.find((r) => r.id === n.turnId);
    if (c && r) appendRound(body, c, r, 0);
    else body.append(el('p', 'summary-text', nodeText(n)));
  } else body.append(el('p', 'summary-text', nodeText(n) || tr('可编辑此卡片的内容。')));
  if (n.type === 'frame') {
    for (const child of Object.values(board().nodes).filter((x) => x.groupId === n.id))
      body.append(
        button(
          nodeTitle(child),
          () => {
            selectNode(child.id);
            canvas?.focus?.([{ x: child.x, y: child.y, width: child.w, height: child.h }]);
          },
          'digest-row',
        ),
      );
  }
  body.append(el('hr'));
  renderNodeRelations(body, n);
}
async function loadTranscript(id) {
  if (transcripts.has(id)) return;
  transcripts.set(id, { loading: true });
  try {
    const r = await call('read_chat_map_chat', { id, language: language() });
    transcripts.set(id, r);
  } catch (e) {
    transcripts.set(id, { error: e.message });
  }
  if (selected === id) {
    if (mode === 'chat') renderContent();
    else renderInspector();
  }
}
let pendingTurn = null;
function showRoundSource(c, r) {
  selected = c.id;
  pendingTurn = { chatId: c.id, id: r.id };
  if (scan?.results.has(c.id)) transcripts.delete(c.id);
  mode = 'chat';
  renderHeader();
  renderContent();
}
function appendRound(container, c, r, index) {
  const s = layout.turnSummaries?.[r.id],
    raw = transcripts.get(c.id)?.rounds?.find((x) => x.id === r.id),
    node = el('li', 'process-step round-step');
  node.dataset.roundId = r.id;
  const title = el('div', 'process-step-title');
  title.append(
    el('span', 'step-index', String(index + 1)),
    el('span', '', s?.title || t(`第 ${index + 1} 轮对话`, `Turn ${index + 1}`)),
  );
  node.append(title);
  const output = el('p', 'round-field round-output');
  output.append(
    el('span', 'round-label', tr('产出')),
    document.createTextNode(s?.output || raw?.reply?.slice(0, 300) || tr('尚未整理本轮产出')),
  );
  node.append(output);
  const files = roundArtifacts(r, annotation(c.id), s),
    artifacts = el('div', 'round-artifacts');
  for (const a of files) {
    const row = el('div', 'round-file'),
      b = button('', () => openArtifact(c, a), 'artifact-action');
    b.append(icon(a.kind === 'link' || a.exists ? 'external' : 'copy'), el('span', '', a.label));
    b.title = a.target;
    row.append(b, el('code', 'artifact-filename', fileName(a.target)));
    const path = el('details', 'source artifact-path');
    path.append(el('summary', '', tr('完整路径')), el('code', 'file-path', a.target));
    row.append(path);
    artifacts.append(row);
  }
  if (!files.length) artifacts.append(el('p', 'muted no-round-files', tr('本轮未记录交付文件')));
  node.append(artifacts);
  const detail = el('details', 'round-inputs');
  detail.append(el('summary', '', tr('需求与处理')));
  for (const [label, value] of [
    [tr('需求'), s?.intent || raw?.request],
    [tr('处理'), s?.action],
  ])
    if (value) {
      const p = el('p', 'round-field');
      p.append(el('span', 'round-label', label), document.createTextNode(value));
      detail.append(p);
    }
  node.append(detail);
  const foot = el('div', 'round-footer');
  foot.append(
    el(
      'span',
      'muted',
      `${s ? statusLabels()[s.status] || tr('已整理') : tr('原文摘录')}${r.inherited ? tr(' · 继承回合') : ''}`,
    ),
    button(tr('查看对话'), () => showRoundSource(c, r), 'quiet'),
  );
  node.append(foot);
  container.append(node);
}
function fileName(path) {
  return (
    String(path || '')
      .replaceAll('\\', '/')
      .split('/')
      .filter(Boolean)
      .at(-1) || path
  );
}
function renderRounds(body, c) {
  const state = transcripts.get(c.id),
    indexed = annotation(c.id).rounds;
  const rounds = indexed?.length ? indexed : state?.rounds || [];
  const top = el('div', 'panel-section-heading round-heading'),
    update = button(
      analyzing ? tr('整理中…') : t('用模型总结', 'Summarize with model'),
      () => organize('rounds', [c.id]),
      'quiet',
    );
  update.disabled = analyzing;
  top.append(
    el('h3', 'subheading', t(`逐轮对话 · ${rounds.length}`, `Turns · ${rounds.length}`)),
    update,
  );
  const order = el('select');
  order.setAttribute('aria-label', tr('对话顺序'));
  order.append(new Option(tr('最新在前'), 'latest'), new Option(tr('时间顺序'), 'time'));
  order.value = localRead('chat-map-round-order') || 'latest';
  order.onchange = () => {
    localWrite('chat-map-round-order', order.value);
    renderInspector();
  };
  top.append(order);
  body.append(top);
  if (!rounds.length) {
    body.append(
      el(
        'p',
        'muted',
        state?.error || (state?.rounds ? tr('这条聊天还没有对话。') : tr('正在读取对话…')),
      ),
    );
    if (!state) void loadTranscript(c.id);
    if (state?.error)
      body.append(
        button(tr('重试'), () => {
          transcripts.delete(c.id);
          renderInspector();
        }),
      );
    return;
  }
  const own = rounds.filter((r) => !r.inherited),
    inherited = rounds.filter((r) => r.inherited),
    sort = (items) => (order.value === 'latest' ? [...items].reverse() : items),
    flow = el('ol', 'process-flow round-flow chat-round-list');
  sort(own).forEach((r) => appendRound(flow, c, r, rounds.indexOf(r)));
  body.append(flow);
  if (!own.length && inherited.length)
    body.append(el('p', 'scope-note', tr('此聊天尚无新增对话；下面保留继承历史的逐轮摘要与文件。')));
  if (inherited.length) {
    const history = el('details', 'iterations');
    history.open = !own.length;
    history.append(
      el(
        'summary',
        '',
        t(`继承的历史 · ${inherited.length} 轮`, `Inherited turns · ${inherited.length}`),
      ),
    );
    const list = el('ol', 'process-flow round-flow chat-round-list');
    sort(inherited).forEach((r) => appendRound(list, c, r, rounds.indexOf(r)));
    history.append(list);
    body.append(history);
  }
  if (indexed?.length && selectedNode && board().nodes[selectedNode]?.type === 'chat')
    body.append(button(tr('展开逐轮流程到画布'), () => expandChat(selectedNode), 'quiet'));
}
function renderChatView(content) {
  const c = data.chats.find((c) => c.id === selected),
    view = el('div', 'transcript-view'),
    bar = el('div', 'transcript-bar'),
    select = el('select');
  select.setAttribute('aria-label', tr('查看聊天内容'));
  for (const chat of allChats()) select.append(new Option(displayTitle(chat), chat.id));
  select.value = c?.id || '';
  select.onchange = () => {
    pendingTurn = null;
    selected = select.value;
    selectedNode = Object.values(board().nodes).find(
      (n) => n.type === 'chat' && n.chatId === selected,
    )?.id;
    panel = selectedNode ? 'chat' : null;
    tab = 'summary';
    renderHeader();
    renderContent();
  };
  const resume = button(tr('在 Codex 中继续'), () => openChat(selected), 'quiet');
  resume.disabled = !c;
  bar.append(select, resume);
  view.append(bar);
  content.append(view);
  if (!c) {
    view.append(el('p', 'empty-note', tr('请先选择一个聊天。')));
    return;
  }
  view.append(
    el('p', 'muted transcript-note', tr('用户请求与最终回复。发送消息请在 Codex 原聊天中继续。')),
  );
  const state = transcripts.get(c.id);
  if (!state) {
    void loadTranscript(c.id);
    view.append(el('p', 'empty-note', tr('正在读取对话…')));
    return;
  }
  if (state.loading || state.error) {
    view.append(el('p', 'empty-note', state.error || tr('正在读取对话…')));
    if (state.error)
      view.append(
        button(tr('重试'), () => {
          transcripts.delete(c.id);
          renderContent();
        }),
      );
    return;
  }
  for (const [i, r] of state.rounds.entries()) {
    const section = el('section', 'transcript-round');
    section.id = `source-round:${r.id}`;
    if (pendingTurn?.id === r.id && pendingTurn.chatId === c.id) section.classList.add('matched-source');
    section.append(
      el(
        'h2',
        '',
        `${i + 1} · ${layout.turnSummaries?.[r.id]?.title || tr('对话')}${r.inherited ? tr(' · 继承') : ''}`,
      ),
    );
    if (r.request) {
      const request = el('div', 'transcript-request');
      request.append(el('span', 'muted', tr('你')), el('pre', '', r.request));
      section.append(request);
    }
    section.append(
      el('div', 'muted', 'Codex'),
      el('pre', 'transcript-answer', r.reply || tr('本轮尚无最终回复')),
    );
    view.append(section);
  }
  if (!state.rounds.length) view.append(el('p', 'empty-note', tr('这条聊天还没有对话。')));
  if (pendingTurn?.chatId === c.id) {
    const target = document.getElementById(`source-round:${pendingTurn.id}`);
    if (target) target.scrollIntoView({ block: 'center' });
    else
      view.prepend(
        el(
          'p',
          'muted',
          t('原轮次已变化，请刷新后重新搜索。', 'Turn unavailable. Refresh and search again.'),
        ),
      );
    pendingTurn = null;
  }
}
function theme(ctx) {
  const before = language();
  setHostLocale(ctx?.locale);
  if (before !== language()) relabel();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
    document.documentElement.dataset.hostVariables = String(Object.keys(ctx.styles.variables).length);
  }
  if (ctx?.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}
document.addEventListener('pointerdown', (e) => {
  if (
    menu &&
    !menu.contains(e.target) &&
    !e.target.closest(menu.classList.contains('model-menu') ? '.model-button' : '.more-actions')
  )
    closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (
    e.target.closest('input,textarea,select,[contenteditable]') ||
    document.querySelector('dialog[open]')
  )
    return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    restore(e.shiftKey ? 'redo' : 'undo');
  }
  if (e.key === 'Escape') {
    connectingFrom = null;
    closeMenu();
  }
});
async function receiveMap(r) {
  if (dirty || saving || analyzing || savingModel) return;
  // The public entry point carries no chat data. A standalone demo can
  // supply its own in-memory catalog without any provider connection.
  const supplied = r?.structuredContent;
  if (Array.isArray(supplied?.chats) && supplied.layout) {
    if (!data || supplied.revision > revision) ingest(supplied);
    return;
  }
  if (data || loadingIndex) return;
  startupAttempted = true;
  loadingIndex = true;
  updateLabels();
  try {
    const fresh = await call('load_chat_map', { language: language() });
    if (!data) ingest(fresh);
  } catch {
    if (data) return;
    try {
      const state = await call('read_chat_map_state');
      if (!data) ingest({ ...state, ...savedCatalog(state.layout) });
    } catch {
      if (!data)
        root.replaceChildren(
          el('p', 'empty-note', tr('无法读取聊天地图。')),
          button(tr('重新连接'), () => receiveMap({}), 'quiet'),
        );
    }
  } finally {
    loadingIndex = false;
  }
}
app.ontoolresult = receiveMap;
app.onhostcontextchanged = theme;
try {
  await app.connect();
  theme(app.getHostContext());
  if (!data && !startupAttempted)
    setTimeout(() => {
      if (!data && !startupAttempted) void receiveMap({});
    }, 6000);
} catch (e) {
  root.textContent = t(`无法连接聊天地图：${e.message}`, `Could not connect to Chat Map. ${e.message}`);
}
setInterval(() => {
  if (document.visibilityState === 'visible' && !analyzing) void syncState();
}, 8000);
