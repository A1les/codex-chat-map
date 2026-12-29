// A local JSON-RPC fixture. The test runs "node app-server --stdio" in a
// temporary directory, so no installed Codex binary or credentials are used.
const { createInterface } = require('node:readline');
const { appendFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const respond = (message) => process.stdout.write(JSON.stringify(message) + '\n');
const chat = {
  id: 'chat',
  name: 'Reading list',
  createdAt: 1,
  updatedAt: 1,
  section: { id: 'books', name: 'Library' },
};
const turn = {
  id: 'round',
  status: 'completed',
  items: [
    { type: 'userMessage', content: [{ type: 'text', text: 'Sort the reading list.' }] },
    { type: 'agentMessage', phase: 'final_answer', text: 'The titles are sorted.' },
  ],
};
let model, language;

function summarize(params) {
  assert.equal(params.model, model);
  const fields = params.outputSchema.properties;
  const phase = fields.rounds ? 'rounds' : fields.story ? 'section' : 'summary';
  appendFileSync('calls.log', [language, model, phase].join('/') + '\n');
  const title = language === 'en' ? 'Sort the reading list' : '整理书单';
  const outcome = language === 'en' ? 'Titles are sorted.' : '已按书名排序。';
  const item = { title, status: 'completed' };
  if (phase === 'rounds') {
    return {
      rounds: [
        {
          ...item,
          id: turn.id,
          intent: title,
          action: title,
          output: outcome,
          methods: [],
          artifactIds: [],
        },
      ],
    };
  }
  if (phase === 'section') {
    return {
      story: {
        headline: title,
        throughline: outcome,
        stages: [{ label: title, summary: outcome, chatIds: [chat.id] }],
      },
      chats: [{ ...item, id: chat.id, output: outcome, topics: [] }],
      relationships: [],
    };
  }
  return { ...item, outcome, scopeNote: '', keyResults: [], flow: [], iterations: [], limitations: [] };
}

createInterface({ input: process.stdin }).on('line', (line) => {
  const { method, id, params } = JSON.parse(line);
  if (id == null) return;
  let result = {};
  switch (method) {
    case 'initialize':
      break;
    case 'thread/list':
      result = { data: [chat] };
      break;
    case 'thread/read':
      result = { thread: { ...chat, turns: [turn] } };
      break;
    case 'project/list':
      result = { data: [] };
      break;
    case 'threadSection/list':
      result = { data: [chat.section] };
      break;
    case 'config/read':
      result = { config: { mcp_servers: { extra: { command: 'unused' } } } };
      break;
    case 'model/list':
      result = { data: [{ model: 'first' }, { model: 'second' }, { model: 'retired' }] };
      break;
    case 'thread/start': {
      assert.equal(params.ephemeral, true);
      assert.equal(params.sandbox, 'read-only');
      assert.equal(params.config['mcp_servers.extra.enabled'], false);
      assert.equal(params.config.web_search, 'disabled');
      assert.equal(params.config['features.shell_tool'], false);
      language = params.developerInstructions.includes('English') ? 'en' : 'zh';
      assert.match(params.baseInstructions, language === 'en' ? /English/ : /中文/);
      model = params.model;
      result = { thread: { id: 'temporary' }, model: model === 'retired' ? 'first' : model };
      break;
    }
    case 'turn/start': {
      const text = JSON.stringify(summarize(params));
      result = { turn: { id: 'summary' } };
      setImmediate(() =>
        respond({
          method: 'turn/completed',
          params: {
            threadId: 'temporary',
            turn: { status: 'completed', items: [{ type: 'agentMessage', text }] },
          },
        }),
      );
      break;
    }
    default:
      throw Error('Unexpected request ' + method);
  }
  respond({ id, result });
});
