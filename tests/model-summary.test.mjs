import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSummary, validateAnalysis } from '../src/model-summary.mjs';
import { safeText } from '../src/insights.mjs';
import { sectionDestination } from '../src/native-chat.mjs';
import { artifactAction } from '../src/artifacts.mjs';
import { canvasPositions } from '../src/organization.mjs';

test('summary material includes requests, inherited turns and final corrections while redacting credentials', () => {
  const p = prepareSummary(
    { title: '旧标题' },
    {
      forkedFromId: 'parent',
      turns: [
        {
          id: 't1',
          inherited: true,
          requests: ['密码：test-secret\n请复现模型'],
          messages: [{ phase: 'final_answer', text: '交付查看器' }],
        },
        {
          id: 't2',
          requests: ['实际上有问题'],
          messages: [
            { phase: 'commentary', text: '尚在调试' },
            { phase: 'final_answer', text: '更正：只生成了方案，还未实际运行' },
          ],
        },
      ],
    },
    { artifacts: [] },
  );
  assert.equal(p.coverage.inherited, 1);
  assert.ok(!JSON.stringify(p.material).includes('test-secret'));
  assert.ok(p.material.turns[1].response.includes('还未实际运行'));
  assert.ok(!p.material.turns[1].response.includes('尚在调试'));
  const sample = 'sk-' + 'a'.repeat(28);
  assert.ok(!safeText('api_key = ' + sample).includes(sample));
});
test('model results only resolve known artifact IDs, exclude planned files and require real turn evidence', () => {
  const prepared = {
    material: {
      turns: [{ id: 't1' }],
      artifacts: [
        { id: 'a1', target: 'result.html', status: 'mentioned' },
        { id: 'a2', target: 'planned.py', status: 'planned' },
      ],
    },
  };
  const a = validateAnalysis(
    {
      title: '生成了查看器',
      outcome: '可打开预览',
      status: 'completed',
      keyResults: [
        { label: '查看器', artifactIds: ['a1', 'a2', 'invented'], turnIds: ['t1', 'fake'] },
        { label: '无证据', artifactIds: [], turnIds: ['fake'] },
      ],
      flow: [{ title: '验证', detail: '检查', turnIds: ['fake'] }],
      iterations: [],
      limitations: [],
    },
    prepared,
  );
  assert.equal(a.keyResults.length, 1);
  assert.deepEqual(
    a.keyResults[0].artifacts.map((a) => a.target),
    ['result.html'],
  );
  assert.deepEqual(a.keyResults[0].turnIds, ['t1']);
  assert.equal(a.flow.length, 0);
});
test('native destinations are derived from actual section and project identity', () => {
  const catalog = {
    projects: [{ id: 'p', name: '项目', roots: [{ path: 'C:/Example/workspace' }] }],
    sections: [{ id: 's', name: '自定义' }],
    chats: [{ sectionKey: 'section:s', cwd: 'C:/Example/custom' }],
  };
  assert.equal(sectionDestination(catalog, 'native-project:p').cwd, 'C:/Example/workspace');
  assert.equal(sectionDestination(catalog, 'section:s').sectionId, 's');
  assert.throws(() => sectionDestination(catalog, 'project:unknown'));
});
test('artifact opener rejects paths not recorded as deliverables', () => {
  assert.throws(
    () => artifactAction({ annotations: {} }, 'chat', 'C:/Windows/System32/cmd.exe'),
    /交付文件/,
  );
});
test('expanded result cards avoid saved manual nodes and keep stable ordering across activity updates', () => {
  const chats = [
      { id: 'a', createdAt: 1 },
      { id: 'b', createdAt: 2 },
      { id: 'c', createdAt: 3 },
    ],
    stored = { 's|c': { x: 310, y: 30 } };
  const points = canvasPositions(chats, {}, stored, 's'),
    again = canvasPositions([...chats].reverse(), {}, stored, 's');
  assert.deepEqual([...points], [...again]);
  assert.deepEqual(points.get('c'), stored['s|c']);
  const all = [...points.values()];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) assert.ok(Math.abs(all[i].y - all[j].y) >= 248);
});
