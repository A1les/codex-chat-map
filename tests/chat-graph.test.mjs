import test from 'node:test';
import assert from 'node:assert/strict';
import { toChatGraph, layoutChatGraph, roundArtifacts } from '../src/chat-graph.mjs';
import { validateChatPlan } from '../src/chat-plan.mjs';
import {
  initialBoard,
  applySemanticMap,
  validateBoard,
  addNewChats,
  expandRounds,
} from '../src/board.mjs';
import { buildFramework } from '../src/framework.mjs';
import {
  SECTION_START,
  sectionFlow,
  narrowSectionView,
  commitNarrowEdit,
  setCardNote,
} from '../src/section-flow.mjs';
const chats = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  title: 'Chat ' + i,
  createdAt: i,
}));
function oldBoard() {
  const groups = ['Catalog', 'Chart'].map((label) => ({
    label,
    description: 'method',
    entries: chats.map((c) => ({
      chatId: c.id,
      title: label + ' result',
      outcome: 'result',
      resultIndexes: [0],
    })),
  }));
  const board = applySemanticMap(initialBoard(chats), groups, chats);
  buildFramework(board, {
    directions: [{ title: 'Work', methods: ['Catalog', 'Chart'] }],
    relations: [
      { from: 'ref:Catalog:0', to: 'ref:Chart:1', type: 'flow', label: 'reuse', turnIds: ['t'] },
    ],
  });
  return board;
}
test('migration consolidates method references into one stable card per actual chat', () => {
  const previous = oldBoard(),
    board = toChatGraph(previous, chats);
  validateBoard(board);
  assert.equal(Object.values(board.nodes).filter((n) => n.type === 'chat').length, 10);
  assert.equal(Object.keys(board.nodes).length, 11);
  assert.ok(board.nodes[SECTION_START]);
  assert.ok(!board.framework);
  assert.ok(chats.every((c) => board.nodes['chat:' + c.id]));
  assert.equal(Object.values(previous.nodes).filter((n) => n.type === 'chat').length, 20);
  assert.deepEqual(board.nodes['chat:0'].topics, ['Catalog', 'Chart']);
  assert.ok(!('resultIndexes' in board.nodes['chat:0']));
  assert.equal(Object.values(board.edges)[0].from, 'chat:0');
  assert.equal(Object.values(board.edges)[0].to, 'chat:1');
});
test('migration preserves handwritten notes and remaps expanded-round ownership', () => {
  const old = oldBoard();
  old.nodes.note = {
    id: 'note',
    type: 'note',
    title: 'note',
    text: 'keep',
    x: 2400,
    y: 40,
    w: 300,
    h: 150,
    origin: 'manual',
  };
  old.nodes['ref:Chart:0'].manual = true;
  old.nodes['ref:Chart:0'].text = 'user note';
  expandRounds(old, 'ref:Catalog:0', [{ id: 'turn' }], { turn: { title: 'round', output: 'output' } });
  const next = toChatGraph(old, chats);
  validateBoard(next);
  assert.equal(next.nodes.note.text, 'keep');
  assert.equal(next.nodes['chat:0'].retainedNotes[0].text, 'user note');
  assert.equal(Object.values(next.nodes).find((n) => n.type === 'turn').ownerNodeId, 'chat:0');
});
test('relation layout has no overlaps, keeps related levels and tolerates cyclic references', () => {
  const b = toChatGraph(initialBoard(chats), chats);
  for (const [i, [from, to]] of [
    ['0', '1'],
    ['0', '2'],
    ['0', '3'],
    ['3', '4'],
    ['4', '0'],
  ].entries())
    b.edges[String(i)] = {
      id: String(i),
      from: 'chat:' + from,
      to: 'chat:' + to,
      type: 'flow',
      origin: 'chat-model',
    };
  layoutChatGraph(b);
  const nodes = Object.values(b.nodes);
  for (const a of nodes)
    for (const c of nodes)
      if (a !== c)
        assert.ok(a.x + a.w <= c.x || c.x + c.w <= a.x || a.y + a.h <= c.y || c.y + c.h <= a.y);
  assert.ok(b.nodes['chat:1'].x > b.nodes['chat:0'].x && b.nodes['chat:4'].x > b.nodes['chat:3'].x);
});
test('refresh and repeated native new-chat additions retain one card and manual position', () => {
  let b = toChatGraph(initialBoard(chats), chats);
  b.nodes['chat:0'].x = 3000;
  b.nodes['chat:0'].positionManual = true;
  b.nodes['chat:0'].title = 'manual';
  const plan = {
    chats: chats.map((c) => ({ ...c, title: 'model', summary: 'result', topics: [] })),
    relationships: [],
  };
  b = toChatGraph(b, chats, {}, plan);
  layoutChatGraph(b, { preserveManual: true });
  assert.equal(b.nodes['chat:0'].x, 3000);
  assert.equal(b.nodes['chat:0'].title, 'manual');
  addNewChats(b, [{ id: 'new' }]);
  addNewChats(b, [{ id: 'new' }]);
  assert.equal(Object.values(b.nodes).filter((n) => n.chatId === 'new').length, 1);
  validateBoard(b);
  b.nodes.duplicate = { ...b.nodes['chat:0'], id: 'duplicate' };
  assert.throws(() => validateBoard(b), /一张卡片/);
});
test('chat plan requires complete unique chats and actual round evidence', () => {
  const cs = [{ id: 'a' }, { id: 'b' }],
    layout = {
      annotations: {
        b: { rounds: [{ sourceTurnIds: ['real'] }, { sourceTurnIds: ['inherited'], inherited: true }] },
      },
    },
    raw = {
      story: {
        headline: 'Goal',
        throughline: 'Shared outcome',
        stages: [{ label: 'Work', summary: 'Delivered', chatIds: ['a', 'b'] }],
      },
      chats: cs.map((c) => ({ ...c, title: 'title', output: 'done', status: 'completed', topics: [] })),
      relationships: [
        {
          fromChatId: 'a',
          toChatId: 'b',
          sourceChatId: 'b',
          type: 'flow',
          turnIds: ['fake', 'inherited', 'real'],
        },
      ],
    };
  assert.deepEqual(validateChatPlan(raw, cs, layout).relationships[0].turnIds, ['real']);
  assert.throws(() => validateChatPlan({ ...raw, chats: [raw.chats[0]] }, cs, layout), /遗漏/);
  assert.throws(
    () => validateChatPlan({ ...raw, chats: [raw.chats[0], raw.chats[0]] }, cs, layout),
    /重复/,
  );
  assert.throws(
    () => validateChatPlan({ ...raw, story: { ...raw.story, stages: [] } }, cs, layout),
    /主线/,
  );
  assert.throws(
    () =>
      validateChatPlan(
        { ...raw, story: { ...raw.story, stages: [raw.story.stages[0], raw.story.stages[0]] } },
        cs,
        layout,
      ),
    /重复/,
  );
});
test('rooted section preserves native forks, evidence, parallel investigations and a written note across refresh', () => {
  const cs = [
    { id: 'a', sectionName: 'Geometry' },
    { id: 'b', forkedFromId: 'a' },
    { id: 'c', forkedFromId: 'external' },
    { id: 'd' },
  ];
  const notes = { annotations: { d: { forkedFromId: 'b' } } };
  let b = toChatGraph(initialBoard(cs), cs, notes);
  b.edges.reuse = {
    id: 'reuse',
    from: 'chat:a',
    to: 'chat:b',
    type: 'flow',
    label: 'point cloud',
    origin: 'chat-model',
  };
  b.nodes['chat:b'].note = 'keep this note';
  b.nodes['chat:b'].positionManual = true;
  b.nodes['chat:b'].x = 975;
  b = toChatGraph(b, cs, notes, {
    chats: [],
    relationships: [{ fromChatId: 'a', toChatId: 'b', type: 'depends', label: 'point cloud' }],
  });
  assert.equal(b.nodes[SECTION_START].title, 'Geometry');
  assert.equal(b.nodes['chat:b'].x, 975);
  assert.equal(b.nodes['chat:b'].note, 'keep this note');
  let flow = sectionFlow(b);
  const combined = flow.edges.filter((e) => e.from === 'chat:a' && e.to === 'chat:b');
  assert.equal(combined.length, 1);
  assert.equal(combined[0].fork, true);
  assert.equal(combined[0].type, 'depends');
  assert.equal(flow.parents.get('chat:c'), SECTION_START);
  assert.equal(flow.parents.get('chat:d'), 'chat:b');
  assert.ok(!b.nodes['chat:external']);
  b.showForks = false;
  b.chatGraph.showDependencies = false;
  flow = sectionFlow(b);
  assert.equal(flow.edges.length, 4);
  assert.ok(flow.edges.every((e) => e.membership));
  validateBoard(b);
});
test('round files merge actual result evidence without borrowing another rounds files or plans', () => {
  const round = { id: 't', sourceTurnIds: ['t', 'continued'] },
    summary = {
      artifacts: [
        { target: 'first.py', turnId: 't' },
        { target: 'wrong.py', turnId: 'other' },
      ],
    },
    annotation = {
      analysis: {
        keyResults: [
          {
            artifacts: [
              { target: 'first.py', turnId: 't' },
              { target: 'final.html', turnId: 'continued' },
              { target: 'future.py', turnId: 't', status: 'planned' },
            ],
          },
        ],
      },
    };
  assert.deepEqual(
    roundArtifacts(round, annotation, summary).map((a) => a.target),
    ['first.py', 'final.html'],
  );
});
test('portrait projection reads from the section top and saves card moves without shifting the wide tree', () => {
  const cs = [{ id: 'a' }, { id: 'b', forkedFromId: 'a' }, { id: 'c' }],
    wide = toChatGraph(initialBoard(cs), cs);
  const original = structuredClone(wide.nodes),
    view = narrowSectionView(wide, 359),
    before = structuredClone(view);
  assert.equal(view.nodes[SECTION_START].y, 16);
  assert.ok(view.nodes['chat:b'].x > view.nodes['chat:a'].x);
  assert.ok(view.nodes['chat:b'].y > view.nodes['chat:a'].y + view.nodes['chat:a'].h);
  assert.ok(Object.values(view.nodes).every((n) => n.x + n.w <= 359));
  view.nodes['chat:b'].x += 12;
  commitNarrowEdit(wide, before, view);
  assert.deepEqual(wide.nodes, original);
  setCardNote(wide.nodes['chat:b'], 'keep this note');
  const again = narrowSectionView(wide, 359);
  assert.equal(again.nodes['chat:b'].x, view.nodes['chat:b'].x);
  assert.ok(again.nodes['chat:b'].h > before.nodes['chat:b'].h);
  setCardNote(wide.nodes['chat:b'], '');
  assert.deepEqual(wide.nodes, original);
});
