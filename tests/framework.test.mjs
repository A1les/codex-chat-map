import test from 'node:test';
import assert from 'node:assert/strict';
import { initialBoard, applySemanticMap, validateBoard, removeNode } from '../src/board.mjs';
import {
  buildFramework,
  layoutFramework,
  frameworkVisible,
  frameworkDescendants,
  toggleFrameworkBranch,
  reparentFramework,
  validateFrameworkPlan,
} from '../src/framework.mjs';
const chats = [
  { id: 'a', createdAt: 1 },
  { id: 'b', createdAt: 2 },
  { id: 'c', createdAt: 3 },
];
function setup() {
  const groups = ['Catalog', 'Chart', 'Filter', 'Deployment'].map((label, i) => ({
    label,
    description: label,
    entries: [
      {
        chatId: chats[i % 3].id,
        title: 'Output ' + label,
        outcome: 'Concrete result',
        turnIds: ['t'],
        resultIndexes: [],
      },
    ],
  }));
  const b = applySemanticMap(initialBoard(chats), groups, chats, {});
  return buildFramework(
    b,
    {
      directions: [
        { title: 'Geometry', description: 'Methods', methods: ['Catalog', 'Filter'] },
        { title: 'Perception', description: 'Tasks', methods: ['Chart', 'Deployment'] },
      ],
      relations: [],
    },
    { sectionName: 'Research' },
  );
}
test('classification always forms a connected visible tree, even without dependencies', () => {
  const b = setup(),
    visible = frameworkVisible(b);
  assert.equal(visible.size, 7);
  const edges = Object.values(b.edges).filter((e) => visible.has(e.from) && visible.has(e.to));
  assert.equal(edges.length, visible.size - 1);
  assert.ok([...visible].every((id) => id === b.framework.rootId || b.framework.parents[id]));
  assert.equal(Object.values(b.nodes).filter((n) => n.type === 'chat').length, 4);
  assert.equal(
    new Set(
      Object.values(b.nodes)
        .filter((n) => n.type === 'chat')
        .map((n) => n.chatId),
    ).size,
    3,
  );
  validateBoard(b);
});
test('both mindmap sides are connected and visible nodes do not overlap', () => {
  const b = setup(),
    nodes = [...frameworkVisible(b)].map((id) => b.nodes[id]);
  assert.ok(nodes.some((n) => n.treeSide === -1));
  assert.ok(nodes.some((n) => n.treeSide === 1));
  for (let i = 0; i < nodes.length; i++)
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i],
        c = nodes[j];
      assert.ok(
        !(a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y),
        a.id + ' overlaps ' + c.id,
      );
    }
});
test('method expansion reveals result cards and collapse keeps their data', () => {
  const b = setup(),
    id = 'method:Catalog',
    ref = frameworkDescendants(b, id)[0],
    before = structuredClone(b.nodes[ref]);
  assert.ok(!frameworkVisible(b).has(ref));
  toggleFrameworkBranch(b, id);
  assert.ok(frameworkVisible(b).has(ref));
  assert.equal(b.nodes[ref].title, before.title);
  toggleFrameworkBranch(b, id);
  assert.ok(!frameworkVisible(b).has(ref));
  assert.equal(b.nodes[ref].title, before.title);
});
test('tree layout follows hierarchy and retains explicit manual positions', () => {
  const b = setup();
  b.framework.mode = 'tree';
  layoutFramework(b);
  for (const id of frameworkVisible(b)) {
    const p = b.framework.parents[id];
    if (p) assert.ok(b.nodes[id].x > b.nodes[p].x);
  }
  const n = b.nodes['method:Catalog'];
  n.x = 1900;
  n.positionManual = true;
  layoutFramework(b);
  assert.equal(n.x, 1900);
});
test('moving a branch changes structural edges, prevents cycles and survives rebuilding', () => {
  let b = setup();
  reparentFramework(b, 'method:Catalog', 'direction:Perception');
  assert.equal(b.edges['outline:method:Catalog'].from, 'direction:Perception');
  assert.throws(() => reparentFramework(b, 'direction:Perception', 'method:Catalog'), /下级/);
  b = buildFramework(
    b,
    { directions: b.framework.plan.directions, relations: [] },
    { sectionName: 'Research' },
  );
  assert.equal(b.framework.parents['method:Catalog'], 'direction:Perception');
  validateBoard(b);
});
test('removing a classification branch reparents its results without deleting chats', () => {
  const b = setup();
  removeNode(b, 'method:Catalog');
  assert.equal(b.nodes['ref:Catalog:a'].chatId, 'a');
  assert.equal(b.framework.parents['ref:Catalog:a'], 'direction:Geometry');
  validateBoard(b);
});
test('hidden result search reveals its visible method and all ancestors', () => {
  const b = setup(),
    ids = frameworkVisible(b, 'Output Catalog');
  assert.ok(ids.has('method:Catalog'));
  assert.ok(ids.has('direction:Geometry'));
  assert.ok(ids.has(b.framework.rootId));
  assert.ok(!ids.has('ref:Catalog:a'));
});
test('dependency edges require actual reference IDs and source turns', () => {
  const b = setup(),
    layout = { annotations: { a: { rounds: [{ sourceTurnIds: ['t'] }] } } };
  const plan = validateFrameworkPlan(
    {
      directions: [],
      relations: [
        {
          from: 'ref:Catalog:a',
          to: 'ref:Chart:b',
          type: 'depends',
          label: 'Uses result',
          sourceChatId: 'a',
          turnIds: ['t', 'fake'],
        },
        {
          from: 'ref:Catalog:a',
          to: 'ref:Chart:b',
          type: 'depends',
          sourceChatId: 'a',
          turnIds: ['fake'],
        },
      ],
    },
    b,
    layout,
  );
  assert.equal(plan.relations.length, 1);
  assert.deepEqual(plan.relations[0].turnIds, ['t']);
  assert.equal(plan.directions[0].methods.length, 4);
});
test('expanding a moved compact method places its hidden results beside the moved method', () => {
  const b = setup(),
    n = b.nodes['method:Catalog'];
  n.x = 1900;
  n.y = 100;
  n.positionManual = true;
  toggleFrameworkBranch(b, n.id, true);
  const ref = b.nodes['ref:Catalog:a'];
  assert.equal(n.x, 1900);
  assert.equal(ref.x, n.x + n.w + 64);
  assert.ok(Math.abs(ref.y + ref.h / 2 - n.y - n.h / 2) < 1);
});
test('manual method text and result geometry survive a refreshed framework', () => {
  let b = setup(),
    n = b.nodes['method:Catalog'];
  n.manual = true;
  n.text = 'My reviewed result';
  b = buildFramework(
    b,
    { directions: b.framework.plan.directions, relations: [] },
    { sectionName: 'Research' },
  );
  assert.equal(b.nodes[n.id].text, 'My reviewed result');
});
