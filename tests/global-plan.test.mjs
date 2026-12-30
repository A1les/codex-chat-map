import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionMaterial, chatPlanSchema, validateChatPlan } from '../src/chat-plan.mjs';

function section(size) {
  const chats = Array.from({ length: size }, (_, i) => ({
    id: 'original-' + i,
    title: 'Try again',
    sectionName: 'Lab',
    sectionKey: 'section:lab',
  }));
  const layout = { annotations: {}, turnSummaries: {} };
  for (const c of chats) {
    layout.annotations[c.id] = {
      displayTitle: 'Find calibration drift',
      analysis: {
        title: 'Retry',
        outcome: 'Drift measured. '.repeat(400),
        keyResults: [
          { label: 'Test', turnIds: ['inherited', 'first'], artifacts: [{ label: 'report.csv' }] },
        ],
      },
      rounds: [
        { id: 'inherited', inherited: true, sourceTurnIds: ['inherited'] },
        { id: 'first', sourceTurnIds: ['first'] },
        ...Array.from({ length: 70 }, (_, i) => ({ id: 'round-' + i, sourceTurnIds: ['round-' + i] })),
      ],
    };
  }
  for (let i = 0; i < 70; i++)
    layout.turnSummaries['round-' + i] = {
      title: 'Take measurements',
      output: 'Long result. '.repeat(1000),
    };
  return { chats, layout };
}

test('the global pass limits each chat while retaining deliverable evidence and recent work', () => {
  const { chats, layout } = section(100);
  const data = sectionMaterial(chats, layout, { language: 'en' });
  assert.equal(data.chats.length, 100);
  assert.ok(JSON.stringify(data).length < 170000);
  const c = data.chats[0];
  assert.equal(c.ownRounds, 71);
  assert.equal(c.inheritedRounds, 1);
  assert.deepEqual(c.summary.keyResults[0].turnIds, ['first']);
  assert.deepEqual(c.rounds.at(-1).turnIds, ['round-69']);
});

test('a goal and throughline suffice for a chat tree including an isolated exploration', () => {
  const chats = ['base', 'changes', 'test', 'experiment'].map((id) => ({
    id,
    title: id,
    output: 'Done',
    status: 'completed',
    topics: [],
  }));
  const story = { headline: 'Measure latency', throughline: 'Test the revised pipeline.' };
  assert.deepEqual(chatPlanSchema.properties.story.required, ['headline', 'throughline']);
  const annotations = Object.fromEntries(
    chats.map(({ id }) => [id, { rounds: [{ id: id + '-1' }, { id: id + '-old', inherited: true }] }]),
  );
  const edge = (
    fromChatId,
    toChatId,
    type,
    sourceChatId = toChatId,
    turnIds = [sourceChatId + '-1'],
  ) => ({
    fromChatId,
    toChatId,
    type,
    sourceChatId,
    turnIds,
    label: 'Pipeline',
    explanation: 'The test consumed this output.',
  });
  const valid = [
    edge('base', 'changes', 'flow'),
    edge('changes', 'test', 'depends'),
    edge('base', 'test', 'reference'),
  ];
  const invalid = [
    edge('changes', 'base', 'depends', 'base', ['base-old']),
    edge('base', 'experiment', 'flow', 'experiment', ['test-1']),
    edge('base', 'experiment', 'flow', 'experiment', ['missing']),
    edge('changes', 'experiment', 'reference', 'test'),
    edge('experiment', 'experiment', 'flow'),
    edge('missing', 'experiment', 'flow'),
    edge('base', 'experiment', 'fork'),
    valid[2],
  ];
  const plan = validateChatPlan(
    { story, chats, relationships: [...valid, ...invalid] },
    chats,
    { annotations },
    'en',
  );
  assert.deepEqual(plan.story, story);
  assert.deepEqual(
    plan.chats.map((c) => c.id),
    chats.map((c) => c.id),
  );
  assert.deepEqual(plan.relationships, valid);
  assert.deepEqual(
    validateChatPlan({ story, chats, relationships: [] }, chats, { annotations }).relationships,
    [],
  );
});
