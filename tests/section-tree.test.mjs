import test from 'node:test';
import { treeCamera, fitCamera } from '../src/viewport.mjs';
import assert from 'node:assert/strict';
import { robotProject } from '../examples/robot.mjs';
import {
  SECTION_START,
  sectionFlow,
  treeProjection,
  commitTreeEdit,
  setTreeParent,
} from '../src/section-flow.mjs';
import { toChatGraph } from '../src/chat-graph.mjs';

function sample() {
  const { layout, chats } = robotProject('en');
  const b = layout.boards[chats[0].sectionKey];
  return { layout, chats, b };
}
test('the section tree retains forks and standalone chats but not secondary references', () => {
  const { b, chats } = sample();
  const before = structuredClone(b);
  const { view, graph, visible } = treeProjection(b);
  assert.equal(visible.size, chats.length + 1);
  assert.equal(graph.edges.length, chats.length);
  for (const id of ['chat:fan', 'chat:remote']) assert.equal(graph.parents.get(id), SECTION_START);
  assert.equal(graph.parents.get('chat:stack'), 'chat:grip');
  assert.equal(graph.parents.get('chat:guide'), 'chat:stack');
  assert.ok(graph.edges.some((e) => e.to === 'chat:stack' && e.fork));
  assert.ok(!graph.edges.some((e) => e.from === 'chat:target' && e.to === 'chat:stack'));
  assert.ok(sectionFlow(b).edges.some((e) => e.from === 'chat:target' && e.to === 'chat:stack'));
  assert.ok(view.nodes['chat:guide'].x > view.nodes['chat:stack'].x);
  assert.deepEqual(b, before);
});
test('a reference never turns a one-off exploration into a dependency', () => {
  const { b } = sample();
  b.edges.refer = {
    id: 'refer',
    type: 'reference',
    origin: 'manual',
    from: 'chat:grip',
    to: 'chat:fan',
  };
  assert.equal(sectionFlow(b).parents.get('chat:fan'), SECTION_START);
  assert.ok(sectionFlow(b).edges.some((e) => e.to === 'chat:fan' && !e.primary));
});
test('folds are lossless and a search reveals only the matching path', () => {
  const { b } = sample();
  const collapsed = { 'chat:grip': true };
  const folded = treeProjection(b, { collapsed });
  assert.ok(!folded.view.nodes['chat:stack'] && !folded.view.nodes['chat:guide']);
  assert.ok(folded.view.nodes['chat:fan']);
  assert.ok(!folded.graph.edges.some((e) => e.to === 'chat:stack'));
  const search = treeProjection(b, { collapsed, matches: ['chat:guide'] });
  assert.deepEqual(
    [...search.visible].sort(),
    [SECTION_START, 'chat:guide', 'chat:grip', 'chat:stack'].sort(),
  );
  assert.equal(treeProjection(b, { matches: [] }).visible.size, 1);
  assert.deepEqual(collapsed, { 'chat:grip': true });
  assert.ok(treeProjection(b).view.nodes['chat:stack']);
});
test('manual parents persist across regeneration without creating loops or changing native forks', () => {
  const { b, chats, layout } = sample();
  assert.equal(setTreeParent(b, 'chat:grip', 'chat:guide'), false);
  assert.equal(setTreeParent(b, 'chat:fan', 'chat:unknown'), false);
  assert.equal(setTreeParent(b, 'chat:fan', 'chat:vision'), true);
  assert.equal(setTreeParent(b, 'chat:stack', SECTION_START), true);
  const fresh = toChatGraph(b, chats, layout);
  assert.equal(sectionFlow(fresh).parents.get('chat:fan'), 'chat:vision');
  assert.equal(sectionFlow(fresh).parents.get('chat:stack'), SECTION_START);
  assert.equal(fresh.nodes['chat:stack'].forkedFromId, 'grip');
  assert.ok(sectionFlow(fresh).edges.some((e) => e.to === 'chat:stack' && e.fork));
  setTreeParent(fresh, 'chat:stack', null);
  assert.equal(sectionFlow(fresh).parents.get('chat:stack'), 'chat:grip');
});
test('tree movement leaves graph and portrait positions intact', () => {
  const { b } = sample();
  const { view } = treeProjection(b),
    before = structuredClone(view);
  const old = b.nodes['chat:fan'].x;
  view.nodes['chat:fan'].x = 1790;
  commitTreeEdit(b, before, view);
  assert.equal(b.nodes['chat:fan'].x, old);
  assert.equal(treeProjection(b).view.nodes['chat:fan'].x, 1790);
  assert.ok(treeProjection(b, { width: 390 }).view.nodes['chat:fan'].x < 390);
});

test('graph layer settings cannot detach branches or weaken cycle checks in the tree', () => {
  const { b } = sample();
  b.showForks = false;
  b.chatGraph.showDependencies = false;
  const { graph } = treeProjection(b);
  assert.equal(graph.parents.get('chat:stack'), 'chat:grip');
  assert.equal(graph.parents.get('chat:guide'), 'chat:stack');
  assert.ok(graph.edges.some((e) => e.fork && e.to === 'chat:stack'));
  assert.equal(setTreeParent(b, 'chat:grip', 'chat:guide'), false);
  assert.equal(b.showForks, false);
  assert.equal(b.chatGraph.showDependencies, false);
});
test('a large section opens at a readable scale near its root, while Fit can still zoom out', () => {
  const { b } = sample();
  for (let i = 0; i < 100; i++) {
    const id = 'chat:solo-' + i;
    b.nodes[id] = { ...b.nodes['chat:fan'], id, chatId: 'solo-' + i, order: 100 + i };
  }
  const { view, graph } = treeProjection(b);
  const root = view.nodes[SECTION_START];
  assert.equal(graph.edges.length, 111);
  const rects = Object.values(view.nodes).map((n) => ({ x: n.x, y: n.y, width: n.w, height: n.h }));
  const fitted = fitCamera(rects, 1280, 720);
  const shown = treeCamera(fitted, root, 1280, 720);
  assert.ok(fitted.scale < 0.4 && shown.scale >= 0.8);
  assert.ok(shown.x + root.x * shown.scale >= 30);
  assert.equal(shown.y + (root.y + root.h / 2) * shown.scale, 360);
  assert.deepEqual(treeCamera(fitted, null, 1280, 720), fitted);
});
