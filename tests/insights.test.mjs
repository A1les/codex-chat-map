import test from 'node:test';
import assert from 'node:assert/strict';
import { markdownLinks, extractInsight } from '../src/insights.mjs';
import { buildTree, mergeInsight } from '../src/organization.mjs';
import { emptyLayout, validateLayout } from '../src/store.mjs';

test('artifact links stop before adjacent Chinese prose, bold markup and further links', () => {
  const links = markdownLinks(
    '[记录](C:/Example/a.json:2)和[任务](C:/Example/b.json:43)；**[查看器](<C:/Example/带 空格/view.html>)** · [视频](C:/Example/result(2).mp4)',
  );
  assert.deepEqual(
    links.map((x) => x.target),
    [
      'C:/Example/a.json:2',
      'C:/Example/b.json:43',
      'C:/Example/带 空格/view.html',
      'C:/Example/result(2).mp4',
    ],
  );
});
test('extract finals only, deduplicate files across source line numbers, and preserve source turn', () => {
  const a = extractInsight(
    { updatedAt: 20 },
    {
      turns: [
        {
          id: 't1',
          messages: [{ phase: 'final_answer', text: '已完成[报告](C:/Example/report.md:2)。' }],
        },
        {
          id: 't2',
          messages: [
            { phase: 'commentary', text: '[草稿](C:/Example/draft.txt)' },
            {
              phase: 'final_answer',
              text: '已完成[报告](C:/Example/report.md:4)。\n密码：private-value',
            },
          ],
        },
      ],
    },
  );
  assert.equal(a.artifacts.length, 1);
  assert.equal(a.artifacts[0].target, 'C:/Example/report.md:4');
  assert.equal(a.artifacts[0].turnId, 't2');
  assert.equal(a.sourceTurnId, 't2');
  assert.ok(!JSON.stringify(a).includes('private-value'));
  assert.ok(!JSON.stringify(a).includes('draft.txt'));
});
test('auto refresh retains manual summaries while updating files and preserving a failed read', () => {
  const old = { summary: '用户确认的结论', manual: true, artifacts: [{ target: 'old' }] };
  const next = mergeInsight(old, {
    summary: '新的摘录',
    sourceUpdatedAt: 2,
    artifacts: [{ target: 'new' }],
  });
  assert.equal(next.summary, old.summary);
  assert.equal(next.manual, true);
  assert.equal(next.artifacts[0].target, 'new');
  assert.deepEqual(mergeInsight(next, { error: '暂时不可读' }), { ...next, error: '暂时不可读' });
});
test('tree uses verified forks ahead of title guesses and preserves manual roots', () => {
  const chats = [
    { id: 'a', title: '几何', createdAt: 1 },
    { id: 'b', title: '几何 (2)', createdAt: 2 },
    { id: 'c', title: '几何 (3)', createdAt: 3 },
  ];
  const tree = buildTree(chats, { c: { forkedFromId: 'a' } });
  assert.equal(tree.b.source, 'suggested');
  assert.equal(tree.c.parent, 'a');
  assert.equal(tree.c.source, 'fork');
  const manual = buildTree(
    chats,
    {},
    { b: { parent: null, source: 'manual' }, outside: { parent: 'x', source: 'manual' } },
  );
  assert.equal(manual.b.parent, null);
  assert.equal(manual.outside.parent, 'x');
});
test('automatic branches cannot cycle through a manually moved ancestor', () => {
  const chats = [
    { id: 'a', title: 'A', createdAt: 1 },
    { id: 'b', title: 'B', createdAt: 2 },
  ];
  const parents = buildTree(
    chats,
    { b: { forkedFromId: 'a' } },
    { a: { parent: 'b', source: 'manual' } },
  );
  assert.equal(parents.a.parent, 'b');
  assert.equal(parents.b, undefined);
  assert.doesNotThrow(() => validateLayout({ ...emptyLayout(), parents }));
  assert.throws(
    () => validateLayout({ ...emptyLayout(), parents: { a: { parent: 'b' }, b: { parent: 'a' } } }),
    /循环/,
  );
});
