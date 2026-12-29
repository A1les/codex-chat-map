import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { matchesSummary } from '../src/summary-models.mjs';
import { validateChatPlan } from '../src/chat-plan.mjs';
import { validateRounds } from '../src/section-design.mjs';

test('summaries from before the language option are recognized as Chinese', () => {
  const original = { model: 'first', fingerprint: 'v' };
  assert.equal(matchesSummary(original, 'v', 'first', 'zh'), true);
  assert.equal(matchesSummary(original, 'v', 'first', 'en'), false);
  assert.equal(matchesSummary({ ...original, language: 'en' }, 'v', 'first', 'en'), true);
  assert.equal(matchesSummary({ ...original, language: 'en' }, 'v', 'second', 'en'), false);
});

test('English titles and outputs fit whole words and unanswered rounds stay unconfirmed', () => {
  const title = 'Organize reading lists by publication year';
  const output = 'Sorted all the titles and identified two missing publication dates.';
  const story = {
    headline: title,
    throughline: output,
    stages: [{ chatIds: ['c'], label: title, summary: output }],
  };
  const plan = validateChatPlan({ story, chats: [{ id: 'c', title, output }] }, [{ id: 'c' }], {}, 'en');
  assert.equal(plan.chats[0].title, title);
  assert.equal(plan.chats[0].output, output);
  assert.equal(plan.story.stages[0].label, title);
  const round = validateRounds(
    { rounds: [{ id: 't', status: 'completed', output: 'Done' }] },
    [{ id: 't', reply: '' }],
    [],
    { language: 'en' },
  ).t;
  assert.equal(round.status, 'planned');
  assert.match(round.output, /No final reply/);
});

test('the launch tool exposes no history and all model stages honor the chosen language and model', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'chat-map-language-'));
  const client = new Client({ name: 'fixture', version: '1' });
  t.after(async () => {
    await client.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  });
  copyFileSync(new URL('./fixtures/app-server.cjs', import.meta.url), join(root, 'app-server'));
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/server.mjs', import.meta.url))],
      cwd: root,
      env: { CHAT_MAP_CODEX_BIN: process.execPath, CHAT_MAP_CODEX_HOME: root, CODEX_HOME: root },
    }),
  );
  const call = async (name, args = {}) => {
    const reply = await client.callTool({ name, arguments: args });
    if (reply.isError) throw Error(reply.content[0].text);
    return reply.structuredContent;
  };
  const run = async (language, model, kind = 'section') => {
    const tool = kind === 'summary' ? 'summarize_chat_map' : 'organize_chat_map';
    const { job } = await call(tool, {
      ids: ['chat'],
      language,
      model,
      ...(kind !== 'summary' ? { kind } : {}),
    });
    for (let i = 0; i < 300; i++) {
      const state = await call('chat_map_summary_status', { jobId: job.id });
      if (state.job.status !== 'running') return state;
      await delay(50);
    }
    throw Error('The offline job timed out.');
  };
  const { tools } = await client.listTools();
  const visible = tools.filter((tool) => tool._meta?.ui?.visibility?.includes('model'));
  assert.deepEqual(
    visible.map((tool) => tool.name),
    ['open_chat_map'],
  );
  assert.deepEqual(await call('open_chat_map'), { openCanvas: true });
  const data = await call('load_chat_map', { language: 'en' });
  assert.equal(data.chats[0].title, 'Reading list');
  assert.equal(data.summaryModel, null);
  await assert.rejects(call('set_chat_map_model', { model: 'missing', language: 'en' }), /unavailable/);
  await call('set_chat_map_model', { model: 'first', language: 'en' });
  await assert.rejects(
    call('organize_chat_map', { ids: ['chat'], kind: 'rounds', language: 'unsupported' }),
  );
  for (const language of ['en', 'en', 'zh']) {
    const { layout, job } = await run(language);
    assert.equal(job.status, 'completed', JSON.stringify(job));
    assert.equal(job.language, language);
    assert.match(job.message, language === 'en' ? /complete/ : /完成/);
    for (const part of [
      layout.annotations.chat.analysis,
      layout.turnSummaries.round,
      layout.boards['section:books'].chatGraph,
    ]) {
      assert.equal(part.language, language);
      assert.equal(part.model, 'first');
    }
    assert.equal(
      layout.annotations.chat.analysis.title,
      language === 'en' ? 'Sort the reading list' : '整理书单',
    );
  }
  assert.equal((await run('zh', 'second', 'rounds')).job.status, 'completed');
  assert.equal((await run('zh', 'second', 'summary')).job.status, 'completed');
  const failed = await run('en', 'retired', 'summary');
  assert.equal(failed.job.status, 'partial');
  assert.match(failed.job.errors[0].message, /stopped/);
  assert.equal(failed.layout.annotations.chat.analysis.model, 'second');
  assert.deepEqual(readFileSync(join(root, 'calls.log'), 'utf8').trim().split('\n'), [
    'en/first/rounds',
    'en/first/summary',
    'en/first/section',
    'en/first/section',
    'zh/first/rounds',
    'zh/first/summary',
    'zh/first/section',
    'zh/second/rounds',
    'zh/second/summary',
  ]);
  assert.deepEqual(await call('open_chat_map'), { openCanvas: true });
});
