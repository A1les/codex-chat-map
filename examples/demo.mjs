import { searchOriginals } from '../src/chat-search.mjs';
import { mergeLayouts } from '../src/merge.mjs';
import { showFile, showChat } from './preview.mjs';

const params = new URLSearchParams(location.search);
const lang = /^zh(?:-|$)/i.test(params.get('lang') || navigator.language) ? 'zh' : 'en';
const theme = params.get('theme') === 'light' ? 'light' : 'dark';
const t = (en, zh) => (lang === 'zh' ? zh : en);
const frame = document.querySelector('iframe');
const label = (selector, text) => (document.querySelector(selector).textContent = text);
document.documentElement.lang = lang;
document.documentElement.style.colorScheme = theme;
document.title = t('Chat Map · Demo', '聊天地图 · 演示');
label('#name', document.title);
label('#notice', t('Fictional project · Offline', '虚构项目 · 离线演示'));
label('#reset', t('Reset', '重置'));
label('#language', t('简体中文', 'English'));
document.querySelector('#language').href = '?lang=' + t('zh', 'en') + '&theme=' + theme;
document.querySelector('#language').title = t('Reload the sample in Chinese', '重新加载英文示例');
document.querySelector('#reset').onclick = () => location.reload();
document.querySelector('#close-preview').ariaLabel = t('Close', '关闭');
document.querySelector('#close-preview').onclick = () => document.querySelector('dialog').close();
label(
  '.caption',
  t(
    'Fictional chats, measurements and files. Simulation uses Hiwonder LanderPi models.',
    '聊天、数值和文件均为虚构。仿真使用 Hiwonder LanderPi 模型。',
  ),
);

// Only reset preferences in this demo origin. Canvas edits never touch disk.
try {
  for (const key of Object.keys(localStorage)) {
    if (
      key.startsWith('chat-map-v5-camera:') ||
      ['chat-map-v4-job', 'chat-map-round-order', 'chat-map-v5-sidebar-width'].includes(key)
    )
      localStorage.removeItem(key);
  }
  localStorage.setItem('chat-map-language', lang);
} catch {
  /* The app also reads the host locale. */
}

const embedded = globalThis.chatMapExample;
const { transcripts, ...sample } = embedded
  ? embedded[lang]
  : await (await fetch('/data/' + lang)).json();
const before = document.querySelector('#before');
const toggle = document.querySelector('#toggle');
label('#project span', sample.chats[0].sectionName);
label('#eyebrow', t('A week later · 9 chats, one project', '一周后 · 同一项目，9 个聊天'));
label('#problem h1', t('How long did it take to pick up the red block?', '抓红块用了多久？'));
label(
  '#hint',
  t(
    'You remember measuring it. Was it in “Try again”, “Keep going” or another chat?',
    '记得上周测过，可哪条聊天里有结果？',
  ),
);
label('#start', t('See these chats on a map  →', '把这些聊天放到地图上  →'));
for (const chat of [...sample.chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
  const row = document.createElement('button');
  row.dataset.original = chat.id;
  const when = document.createElement('small');
  when.textContent = new Date(chat.updatedAt * 1000).toISOString().slice(11, 16);
  row.append(chat.title, when);
  row.onclick = () => showChat(chat, transcripts[chat.id].rounds, t);
  document.querySelector('#chats').append(row);
}
function showMap(active) {
  before.hidden = active;
  frame.hidden = !active;
  toggle.textContent = active ? t('Original list', '原始列表') : t('Map', '地图');
  label(
    '#notice',
    active
      ? t(
          'Sample data · Search “red block time” or explore a branch',
          '虚构数据 · 试搜「红块 耗时」，也可以沿分支找',
        )
      : t('Fictional project · Offline', '虚构项目 · 离线演示'),
  );
  if (active && !frame.hasAttribute('srcdoc') && !frame.hasAttribute('src')) {
    if (embedded) frame.srcdoc = embedded.ui;
    else frame.src = '/ui';
  }
}
toggle.onclick = () => showMap(!before.hidden);
document.querySelector('#start').onclick = () => showMap(true);
showMap(params.get('view') === 'map');
const models = [
  { model: 'demo-quick', displayName: t('Demo · Quick', '演示 · 快速') },
  { model: 'demo-detailed', displayName: t('Demo · Detailed', '演示 · 详细') },
];
const state = () => ({
  layout: sample.layout,
  revision: sample.revision,
  summaryModel: sample.summaryModel,
});
let job;
function call(name, args) {
  switch (name) {
    case 'load_chat_map':
    case 'refresh_chat_map':
      return sample;
    case 'read_chat_map_state':
      return state();
    case 'merge_chat_map': {
      const { layout, conflicts } = mergeLayouts(args.base, args.layout, sample.layout);
      if (!conflicts.length) {
        sample.layout = layout;
        sample.revision++;
      }
      return { ...state(), conflicts };
    }
    case 'search_chat_map_turns':
      return searchOriginals(
        args.query,
        sample.chats.filter((c) => c.sectionKey === args.sectionKey && args.ids.includes(c.id)),
        new Map(Object.entries(transcripts)),
      );
    case 'read_chat_map_chat':
      return transcripts[args.id] || { id: args.id, rounds: [] };
    case 'open_chat_map_artifact': {
      const artifact = sample.layout.annotations[args.chatId]?.artifacts?.find(
        (a) => a.target === args.target,
      );
      if (!artifact) throw Error(t('Unknown sample file.', '未知的示例文件。'));
      showFile(artifact, t);
      return { action: 'preview' };
    }
    case 'create_chat_map_chat': {
      const id = crypto.randomUUID();
      const chat = {
        ...sample.chats[0],
        title: args.title,
        id,
        createdAt: Date.now() / 1000,
        updatedAt: Date.now() / 1000,
        forkedFromId: null,
        url: 'codex://threads/' + id,
      };
      sample.chats.push(chat);
      transcripts[id] = { id, rounds: [] };
      return { chat };
    }
    case 'list_chat_map_models':
      return { models, defaultModel: models[0].model };
    case 'set_chat_map_model':
      sample.summaryModel = models.find((m) => m.model === args.model) || null;
      return { summaryModel: sample.summaryModel };
    case 'organize_chat_map':
    case 'summarize_chat_map':
      job = {
        id: crypto.randomUUID(),
        total: args.ids.length,
        done: args.ids.length,
        status: 'completed',
        model: args.model,
        message: t(
          'Demo uses prepared summaries. No model was called.',
          '演示使用预设摘要，没有调用模型。',
        ),
      };
      return { job };
    case 'cancel_chat_map_summary':
    case 'chat_map_summary_status':
      return { job: job?.id === args.jobId ? job : null, ...state() };
    default:
      throw Error(t('This action is unavailable in the demo.', '演示中暂不支持此操作。'));
  }
}

window.addEventListener('message', (event) => {
  const m = event.data;
  if (
    event.source !== frame.contentWindow ||
    (!embedded && event.origin !== location.origin) ||
    m?.jsonrpc !== '2.0'
  )
    return;
  const send = (message) =>
    event.source.postMessage({ jsonrpc: '2.0', ...message }, embedded ? '*' : event.origin);
  const reply = (result) => send({ id: m.id, result });
  if (m.method === 'ui/initialize') {
    reply({
      protocolVersion: m.params.protocolVersion,
      hostInfo: { name: 'Chat Map Demo', version: '1.0.0' },
      hostCapabilities: { openLinks: {}, serverTools: {} },
      hostContext: { theme, locale: lang, displayMode: 'fullscreen' },
    });
  } else if (m.method === 'ui/notifications/initialized') {
    send({ method: 'ui/notifications/tool-result', params: { content: [], structuredContent: sample } });
  } else if (m.method === 'tools/call') {
    try {
      reply({ content: [], structuredContent: call(m.params.name, m.params.arguments || {}) });
    } catch (error) {
      reply({ isError: true, content: [{ type: 'text', text: error.message }] });
    }
  } else if (m.method === 'ui/open-link') {
    const chat = sample.chats.find((c) => c.url === m.params.url);
    if (chat) showChat(chat, transcripts[chat.id].rounds, t);
    reply({ isError: !chat });
  } else if (m.id != null) reply({});
});
