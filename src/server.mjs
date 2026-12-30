import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { searchOriginals } from './chat-search.mjs';
import { readFile } from 'node:fs/promises';
import { listChats, readChats } from './catalog.mjs';
import { createStore } from './store.mjs';
import { extractInsight } from './insights.mjs';
import { createSummaryJobs } from './model-summary.mjs';
import { createNativeChat, nativeDrafts } from './native-chat.mjs';
import { openArtifactFile } from './artifacts.mjs';
import { collectRounds, detailedWorker } from './section-design.mjs';
import { savedCatalog } from './saved-catalog.mjs';
import { listSummaryModels, resolveSummaryModel } from './summary-models.mjs';

const URI = 'ui://chat-map/canvas-0.11.0.html';
const server = new McpServer({ name: 'Chat Map', version: '0.11.0' });
const store = createStore();
const previous = store.read();
if (previous.layout.canvasVersion !== 4) {
  const next = structuredClone(previous.layout);
  next.canvasVersion = 4;
  for (const [id, p] of Object.entries(next.positions)) {
    p.y = 40 + ((p.y - 40) * 260) / 145;
    if (!id.endsWith('|__section__')) p.x = 310 + ((p.x - 360) * 420) / 330;
  }
  store.merge(previous.layout, next);
}
const jobs = createSummaryJobs(store, { detailedWorker });
const summaryModel = () => store.operation('summary-model') || null;
const languageArg = z.enum(['en', 'zh']).optional();
const catalogs = new Map(),
  loading = new Map();
async function data(refresh = false, language = 'zh') {
  if (!catalogs.has(language) || refresh) {
    if (!loading.has(language)) {
      const request = listChats(language)
        .then(async (catalog) => {
          catalog.chats.push(...(await nativeDrafts(store, catalog)));
          catalogs.set(language, catalog);
        })
        .finally(() => loading.delete(language));
      loading.set(language, request);
    }
    await loading.get(language);
  }
  return {
    ...catalogs.get(language),
    ...store.read(),
    summaryModel: summaryModel(),
    sectionFlowVersion: 2,
  };
}
const result = (payload) => ({
  content: [
    {
      type: 'text',
      text: Array.isArray(payload.chats) ? `Chat Map · ${payload.chats.length} chats` : 'Chat Map',
    },
  ],
  structuredContent: payload,
});
server.registerResource('Chat Map', URI, { mimeType: 'text/html;profile=mcp-app' }, async () => ({
  contents: [
    {
      uri: URI,
      mimeType: 'text/html;profile=mcp-app',
      text: await readFile(new URL('./ui.html', import.meta.url), 'utf8'),
      _meta: {
        ui: { prefersBorder: false },
        'openai/ui': {
          preferredDisplayMode: 'fullscreen',
          availableDisplayModes: ['inline', 'fullscreen', 'pip'],
        },
      },
    },
  ],
}));
server.registerTool(
  'open_chat_map',
  {
    title: 'Chat Map',
    description:
      'Open Chat Map to explore a section, inspect summaries and files, and edit links. 打开聊天地图，查看分区摘要与文件并调整关系。',
    inputSchema: {},
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    _meta: {
      ui: { resourceUri: URI, visibility: ['app', 'model'] },
      'openai/outputTemplate': URI,
      'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] },
    },
  },
  // Keep conversation metadata, notes and saved summaries out of the
  // model-visible launch result. Only the embedded app loads the catalog.
  async () => ({
    content: [{ type: 'text', text: 'Chat Map opened. 已打开聊天地图。' }],
    structuredContent: { openCanvas: true },
  }),
);
const appOnly = { ui: { visibility: ['app'] } };
server.registerTool(
  'load_chat_map',
  {
    title: 'Load the chat catalog and map',
    inputSchema: { language: languageArg },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ language }) => {
    try {
      return result(await data(true, language));
    } catch (error) {
      console.error('Chat index unavailable.', error.code || 'Using the saved map.');
      const state = store.read();
      return result({ ...state, ...savedCatalog(state.layout, language), summaryModel: summaryModel() });
    }
  },
);
server.registerTool(
  'refresh_chat_map',
  {
    title: 'Refresh Chat Map',
    description: 'Reload local chats and the saved layout.',
    inputSchema: { language: languageArg },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ language }) => result(await data(true, language)),
);
server.registerTool(
  'save_chat_map',
  {
    title: 'Save Chat Map',
    description: 'Save the map layout, summaries, notes and links.',
    inputSchema: {
      layout: z.record(z.string(), z.unknown()),
      revision: z.number().int().nonnegative(),
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      openWorldHint: false,
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ layout, revision }) => ({
    content: [{ type: 'text', text: 'Layout saved' }],
    structuredContent: store.save(layout, revision),
  }),
);
server.registerTool(
  'analyze_chat_map',
  {
    title: 'Extract summaries and file references',
    description:
      'Extract summaries and file links from selected chats without resuming them or calling a model. 仅读取选定聊天，不启动模型。',
    inputSchema: { ids: z.array(z.string()).min(1).max(12), language: languageArg },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ ids, language }) => {
    const current = await data(false, language);
    const selected = ids.map((id) => current.chats.find((c) => c.id === id));
    if (selected.some((c) => !c))
      throw new Error(
        language === 'zh' ? '只能读取当前索引中的聊天。' : 'Only indexed chats can be read.',
      );
    const transcripts = await readChats(ids, language);
    const insights = Object.fromEntries(
      transcripts.map((t) => [
        t.id,
        extractInsight(
          selected.find((c) => c.id === t.id),
          t,
          language,
        ),
      ]),
    );
    return {
      content: [
        { type: 'text', text: `Extracted summaries and file references for ${ids.length} chats.` },
      ],
      structuredContent: { insights },
    };
  },
);
const localWrite = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
server.registerTool(
  'merge_chat_map',
  {
    title: 'Merge map changes',
    description: 'Merge only fields changed in this view.',
    inputSchema: { base: z.record(z.string(), z.unknown()), layout: z.record(z.string(), z.unknown()) },
    annotations: localWrite,
    _meta: appOnly,
  },
  async ({ base, layout }) => result(store.merge(base, layout)),
);
server.registerTool(
  'read_chat_map_state',
  {
    title: 'Read map state',
    inputSchema: {},
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async () => result({ ...store.read(), summaryModel: summaryModel() }),
);
const modelId = z.string().trim().max(200);
server.registerTool(
  'list_chat_map_models',
  {
    title: 'List summary models',
    inputSchema: { language: languageArg },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ language }) => ({ content: [], structuredContent: await listSummaryModels(language) }),
);
server.registerTool(
  'set_chat_map_model',
  {
    title: 'Choose a summary model for Chat Map',
    inputSchema: { model: modelId, language: languageArg },
    annotations: localWrite,
    _meta: appOnly,
  },
  async ({ model, language }) => {
    const choice = await resolveSummaryModel(model, listSummaryModels, language);
    const selected = choice.model ? { model: choice.model, displayName: choice.displayName } : null;
    store.operation('summary-model', selected);
    return { content: [], structuredContent: { summaryModel: selected } };
  },
);
const summaryArgs = {
  ids: z.array(z.string()).min(1).max(100),
  force: z.boolean().optional(),
  model: modelId.optional(),
  language: languageArg,
};
async function startSummary({ ids, force, kind = 'summary', model, language = 'zh' }) {
  const d = await data(true, language);
  const chats = ids.map((id) => d.chats.find((c) => c.id === id));
  if (chats.some((c) => !c))
    throw Error(
      language === 'en'
        ? 'A chat is missing from the index. Refresh and try again.'
        : '聊天已不在当前索引中，请刷新。',
    );
  const choice = await resolveSummaryModel(model ?? d.summaryModel?.model, listSummaryModels, language);
  return result({ job: jobs.start(chats, force, kind, { ...choice, language }) });
}
server.registerTool(
  'summarize_chat_map',
  {
    title: 'Summarize chats',
    description: 'Generate titles, outcomes, deliverables and steps in the requested language.',
    inputSchema: summaryArgs,
    annotations: localWrite,
    _meta: appOnly,
  },
  startSummary,
);
server.registerTool(
  'organize_chat_map',
  {
    title: 'Organize a section or summarize rounds',
    inputSchema: { ...summaryArgs, kind: z.enum(['section', 'rounds']) },
    annotations: localWrite,
    _meta: appOnly,
  },
  startSummary,
);
server.registerTool(
  'search_chat_map_turns',
  {
    title: 'Find turns in a section',
    inputSchema: {
      sectionKey: z.string(),
      ids: z.array(z.string()).min(1).max(8),
      query: z.string().trim().min(1).max(256),
      language: languageArg,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ sectionKey, ids, query, language }) => {
    const catalog = await data(false, language);
    const chats = catalog.chats.filter((c) => c.sectionKey === sectionKey && ids.includes(c.id));
    if (chats.length !== ids.length)
      throw Error(language === 'en' ? 'Refresh this section.' : '请刷新本分区。');
    const records = await readChats(ids, language);
    const sources = new Map(records.map((r) => [r.id, r.error ? r : { rounds: collectRounds(r) }]));
    return result(searchOriginals(query, chats, sources));
  },
);
server.registerTool(
  'read_chat_map_chat',
  {
    title: 'Read chat rounds',
    inputSchema: { id: z.string(), language: languageArg },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ id, language }) => {
    const d = await data(false, language);
    if (!d.chats.some((c) => c.id === id))
      throw Error(language === 'en' ? 'Chat not found.' : '未找到聊天。');
    const [transcript] = await readChats([id], language);
    if (transcript.error) throw Error(transcript.error);
    return result({ id, rounds: collectRounds(transcript) });
  },
);
server.registerTool(
  'chat_map_summary_status',
  {
    title: 'Read summary progress',
    inputSchema: { jobId: z.string() },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ jobId }) => result({ job: jobs.get(jobId), ...store.read() }),
);
server.registerTool(
  'cancel_chat_map_summary',
  {
    title: 'Stop summaries',
    inputSchema: { jobId: z.string() },
    annotations: localWrite,
    _meta: appOnly,
  },
  async ({ jobId }) => result({ job: jobs.cancel(jobId) }),
);
server.registerTool(
  'create_chat_map_chat',
  {
    title: 'Create a chat in this section',
    description: 'Create an empty chat in a Codex section or project without starting a model turn.',
    inputSchema: {
      sectionKey: z.string(),
      title: z.string().max(120),
      requestId: z.string().uuid(),
      cwd: z.string().optional(),
      language: languageArg,
    },
    annotations: localWrite,
    _meta: appOnly,
  },
  async (args) => {
    const d = await data(true, args.language);
    const chat = await createNativeChat({ ...args, catalog: d, store });
    catalogs.clear();
    return result({ chat });
  },
);
server.registerTool(
  'open_chat_map_artifact',
  {
    title: 'Open a result',
    description: 'Open a recorded preview or reveal the file in its folder.',
    inputSchema: { chatId: z.string(), target: z.string(), language: languageArg },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: appOnly,
  },
  async ({ chatId, target, language }) =>
    result(await openArtifactFile(store.read().layout, chatId, target, language)),
);
await server.connect(new StdioServerTransport());
