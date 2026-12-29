import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialBoard,
  applySemanticMap,
  removeNode,
  expandRounds,
  validateBoard,
} from '../src/board.mjs';
import { collectRounds, validateRounds, validateGroups } from '../src/section-design.mjs';
test('long timelines wrap into columns and remain valid when expanded again', () => {
  const board = {
    nodes: { a: { id: 'a', chatId: 'a', type: 'chat', x: 0, y: 0, w: 300, h: 220 } },
    edges: {},
  };
  const turns = Array.from({ length: 101 }, (_, i) => ({ id: String(i) }));
  const ids = expandRounds(board, 'a', turns.slice(0, 39), {});
  validateBoard(board);
  const start = structuredClone(board.nodes[ids[0]]);
  const all = expandRounds(board, 'a', turns, {});
  validateBoard(board);
  assert.equal(all.length, 101);
  assert.deepEqual(board.nodes[ids[0]], start);
  const frame = board.nodes['rounds:a'];
  assert.equal(new Set(all.map((id) => [board.nodes[id].x, board.nodes[id].y].join('/'))).size, 101);
  for (const id of all) {
    const n = board.nodes[id];
    assert.ok(n.x + n.w <= frame.x + frame.w && n.y + n.h <= frame.y + frame.h);
  }
});
test('continuations join their request without crossing inherited boundary', () => {
  const rounds = collectRounds({
    turns: [
      { id: 'a', inherited: true, requests: ['需求'], messages: [] },
      { id: 'b', inherited: true, requests: [], messages: [{ phase: 'final_answer', text: '交付' }] },
      { id: 'c', inherited: false, requests: [], messages: [{ phase: 'final_answer', text: '新增' }] },
    ],
  });
  assert.equal(rounds.length, 2);
  assert.deepEqual(rounds[0].sourceTurnIds, ['a', 'b']);
  assert.equal(rounds[0].reply, '交付');
  assert.equal(rounds[1].inherited, false);
});
test('round output cannot borrow files from another round or imply a reply exists', () => {
  const rounds = collectRounds({
    turns: [
      { id: 'a', requests: ['做一下'], messages: [] },
      { id: 'b', requests: ['另一个'], messages: [{ phase: 'final_answer', text: '已生成' }] },
    ],
  });
  const result = validateRounds(
    {
      rounds: rounds.map((r) => ({
        id: r.id,
        title: '工作',
        intent: '',
        action: '',
        output: '已完成',
        status: 'completed',
        artifactIds: ['other'],
        methods: [],
      })),
    },
    rounds,
    [{ id: 'other', turnId: 'b', status: 'mentioned', target: 'x' }],
    { model: 'test', generatedAt: 1 },
  );
  assert.equal(result.a.status, 'planned');
  assert.equal(result.a.artifacts.length, 0);
  assert.equal(result.b.artifacts.length, 1);
  assert.throws(() => validateRounds({ rounds: [] }, rounds, [], {}), /遗漏/);
});
test('parallel method projections retain manual edits and suppressions', () => {
  const chats = [
    { id: 'a', createdAt: 1 },
    { id: 'b', createdAt: 2, forkedFromId: 'a' },
  ];
  const groups = ['Catalog', 'Chart'].map((label) => ({
    label,
    description: '方法',
    entries: [{ chatId: 'a', title: label, outcome: '交付', turnIds: ['x'], resultIndexes: [] }],
  }));
  let board = initialBoard(chats);
  removeNode(board, 'chat:b');
  board.nodes.note = {
    id: 'note',
    type: 'note',
    title: '手动记录',
    x: 900,
    y: 900,
    w: 300,
    h: 160,
    origin: 'manual',
  };
  board = applySemanticMap(board, groups, chats, {});
  assert.equal(board.nodes.note.x, 900);
  assert.ok(board.suppressed.b);
  assert.ok(!Object.values(board.nodes).some((n) => n.chatId === 'b'));
  assert.equal(Object.values(board.nodes).filter((n) => n.type === 'frame').length, 2);
  assert.equal(Object.values(board.edges).length, 0);
  const ref = Object.values(board.nodes).find((n) => n.chatId === 'a');
  ref.manual = true;
  ref.title = '我的标题';
  const updated = applySemanticMap(board, groups, chats, {});
  assert.equal(updated.nodes[ref.id].title, '我的标题');
  const ids = expandRounds(updated, ref.id, [{ id: 'r' }], { r: { title: '本轮', output: '生成脚本' } });
  assert.equal(ids.length, 1);
  assert.equal(updated.nodes[ids[0]].text, '生成脚本');
  assert.equal(expandRounds(updated, ref.id, [{ id: 'r' }], {}).length, 1);
  validateBoard(updated);
});
test('semantic validation keeps all chats and only evidenced sources', () => {
  const groups = validateGroups(
    {
      groups: [
        {
          label: 'Catalog',
          entries: [
            {
              chatId: 'a',
              title: '结果',
              outcome: '',
              turnIds: ['real', 'fake'],
              resultIndexes: [0, 1],
            },
          ],
        },
      ],
    },
    [{ id: 'a' }, { id: 'b', title: '其他' }],
    { annotations: { a: { rounds: [{ sourceTurnIds: ['real'] }], analysis: { keyResults: [{}] } } } },
  );
  assert.deepEqual(groups[0].entries[0].turnIds, ['real']);
  assert.deepEqual(groups[0].entries[0].resultIndexes, [0]);
  assert.equal(groups[1].entries[0].chatId, 'b');
});
test('regenerating groups places new methods without overlaps and keeps a moved group', () => {
  const chats = [
      { id: 'a', createdAt: 1 },
      { id: 'b', createdAt: 2 },
    ],
    group = (label, id) => ({
      label,
      description: '方法',
      entries: [{ chatId: id, title: label, outcome: '产出', turnIds: ['t'], resultIndexes: [] }],
    });
  let board = applySemanticMap(initialBoard(chats), [group('Catalog', 'a')], chats, {});
  const fixed = board.nodes['method:Catalog'];
  fixed.manual = true;
  fixed.x = 1200;
  fixed.y = 50;
  const child = Object.values(board.nodes).find((n) => n.groupId === fixed.id);
  child.x = 1236;
  child.y = 128;
  board = applySemanticMap(board, [group('Catalog', 'a'), group('Chart', 'b')], chats, {});
  assert.equal(board.nodes['method:Catalog'].x, 1200);
  assert.equal(board.nodes[child.id].x, 1236);
  const other = board.nodes['method:Chart'];
  assert.ok(other.x + other.w <= fixed.x || other.y >= fixed.y + fixed.h);
  const ref = Object.values(board.nodes).find((n) => n.groupId === other.id);
  assert.equal(ref.x, other.x + 36);
  assert.ok(ref.y > other.y);
});
test('only evidenced same-method links are kept independently of forks', () => {
  const chats = [
      { id: 'a', createdAt: 1 },
      { id: 'b', createdAt: 2, forkedFromId: 'a' },
    ],
    g = {
      label: 'Catalog',
      entries: chats.map((c) => ({ chatId: c.id, title: c.id, outcome: '结果' })),
      relationships: [
        { fromChatId: 'a', toChatId: 'b', type: 'depends', label: '使用点云', turnIds: ['t'] },
      ],
    };
  const board = applySemanticMap(initialBoard(chats), [g], chats, {}),
    edge = Object.values(board.edges)[0];
  assert.equal(edge.type, 'depends');
  assert.deepEqual(edge.turnIds, ['t']);
  assert.equal(board.showForks, false);
  edge.manual = true;
  edge.label = '手动关系';
  const next = applySemanticMap(board, [{ ...g, relationships: [] }], chats, {});
  assert.equal(next.edges[edge.id].label, '手动关系');
});
