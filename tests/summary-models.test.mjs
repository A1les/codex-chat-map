import test from 'node:test';
import assert from 'node:assert/strict';
import { readSummaryModels, resolveSummaryModel, matchesSummary } from '../src/summary-models.mjs';
import { createStore } from '../src/store.mjs';
import { createSummaryJobs } from '../src/model-summary.mjs';

test('model picker reads all visible pages, keeps API names and honors the configured default', async () => {
  const list = await readSummaryModels(async (method, params) => {
    if (method === 'config/read') return { config: { model: 'second', unrelated: 'private' } };
    assert.equal(method, 'model/list');
    assert.equal(params.includeHidden, false);
    if (!params.cursor)
      return {
        data: [
          { id: 'first', isDefault: true },
          { model: 'hidden', hidden: true },
        ],
        nextCursor: 'more',
      };
    assert.equal(params.cursor, 'more');
    return {
      data: [
        { model: 'first' },
        {
          id: 'menu-id',
          model: 'second',
          displayName: 'Second',
          supportedReasoningEfforts: [{ reasoningEffort: 'medium' }],
          defaultReasoningEffort: 'medium',
        },
      ],
    };
  });
  assert.deepEqual(list, {
    defaultModel: 'second',
    models: [
      { model: 'first', displayName: 'first', effort: 'low' },
      { model: 'second', displayName: 'Second', effort: 'medium' },
    ],
  });
  assert.equal((await resolveSummaryModel('second', async () => list)).effort, 'medium');
  await assert.rejects(
    resolveSummaryModel('hidden', async () => list),
    /不可用/,
  );
  assert.deepEqual(
    await resolveSummaryModel('', () => assert.fail('Default does not need a lookup')),
    {},
  );
});

test('an explicit selection keeps only matching model and content, default preserves previous incremental behavior', () => {
  const cached = { fingerprint: 'x', model: 'a' };
  assert.equal(matchesSummary(cached, 'x', 'a'), true);
  assert.equal(matchesSummary(cached, 'x', 'b'), false);
  assert.equal(matchesSummary(cached, 'y', 'a'), false);
  assert.equal(matchesSummary({ ...cached, model: undefined }, 'x', 'a'), false);
  assert.equal(matchesSummary(cached, 'x', undefined), true);
  assert.equal(matchesSummary(undefined, 'x', 'a'), false);
});

test('a job retains its requested model across processes and concurrent selections do not attach to another model', async (t) => {
  const store = createStore(':memory:');
  t.after(() => store.close());
  let release, received;
  const detailedWorker = (args) => {
    received = args;
    return new Promise((resolve) => {
      release = resolve;
    });
  };
  const jobs = createSummaryJobs(store, { detailedWorker }),
    other = createSummaryJobs(store, { detailedWorker });
  const chats = [{ id: 'c' }],
    selection = { model: 'm', effort: 'medium' };
  const job = jobs.start(chats, false, 'section', selection);
  try {
    selection.model = 'different';
    assert.equal(received.model, 'm');
    assert.equal(received.effort, 'medium');
    assert.equal(other.get(job.id).model, 'm');
    for (const manager of [jobs, other])
      assert.throws(() => manager.start(chats, false, 'section', selection), /其他模型/);
  } finally {
    release();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(jobs.get(job.id).status, 'completed');
});
