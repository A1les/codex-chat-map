import { test } from 'node:test';
import assert from 'node:assert/strict';
import { robotProject } from '../examples/robot.mjs';
import { sectionFlow, SECTION_START } from '../src/section-flow.mjs';
import { readFileSync } from 'node:fs';
import { validateLayout } from '../src/store.mjs';
import { extractInsight, safeText } from '../src/insights.mjs';
import { artifactAction } from '../src/artifacts.mjs';
import { fileURLToPath } from 'node:url';

test('the demo is bilingual, self-contained, and keeps native forks apart from cited links', () => {
  for (const lang of ['en', 'zh']) {
    const fixture = robotProject(lang);
    validateLayout(fixture.layout);
    assert.equal(fixture.chats.length, 11);
    assert.equal(fixture.chats.find((t) => t.id === 'stack').forkedFromId, 'grip');
    assert.equal(fixture.layout.annotations.stack.analysis.language, lang);
    const board = fixture.layout.boards['section:robot'];
    const { children, edges, parents } = sectionFlow(board);
    assert.deepEqual(children.get(SECTION_START), [
      'chat:fan',
      'chat:vision',
      'chat:grip',
      'chat:tests',
      'chat:remote',
    ]);
    assert.deepEqual(children.get('chat:vision'), ['chat:colors', 'chat:target']);
    assert.deepEqual(children.get('chat:grip'), ['chat:stack']);
    assert.deepEqual(children.get('chat:stack'), ['chat:guide']);
    assert.deepEqual(children.get('chat:tests'), ['chat:timing', 'chat:checks']);
    assert.equal(parents.size, fixture.chats.length);
    for (const id of ['chat:fan', 'chat:remote']) {
      assert.deepEqual(children.get(id), []);
      assert.ok(!Object.values(board.edges).some((e) => e.from === id || e.to === id));
    }
    assert.ok(edges.some((e) => e.from === 'chat:grip' && e.to === 'chat:stack' && e.fork && e.primary));
    assert.ok(edges.some((e) => e.from === 'chat:target' && e.to === 'chat:stack' && !e.primary));
    for (const { id, title } of fixture.chats) {
      assert.ok(title);
      assert.notEqual(title, fixture.layout.annotations[id].analysis.title);
    }
    const link = Object.values(board.edges).find(
      (e) => e.from === 'chat:target' && e.to === 'chat:stack',
    );
    assert.deepEqual(link.turnIds, ['stack-2']);
    const rounds = fixture.transcripts.stack.rounds;
    assert.deepEqual(
      rounds.map((r) => r.inherited),
      [true, false, false],
    );
    assert.deepEqual(
      rounds.map((r) => fixture.layout.turnSummaries[r.id].artifacts[0].target),
      ['demo/grip.webp', 'demo/first-try.webp', 'demo/replay.html'],
    );
    assert.ok(
      Object.values(fixture.layout.annotations)
        .flatMap((a) => a.artifacts)
        .every((f) => f.target.startsWith('demo/')),
    );
    assert.equal(Object.keys(fixture.layout.autoSummaries).length, 0);
  }
  assert.notEqual(robotProject('zh').chats[0].sectionName, robotProject('en').chats[0].sectionName);
});

test('the timing result and CSV belong to the middle turn of a separate trial', () => {
  for (const lang of ['en', 'zh']) {
    const { chats, transcripts, layout } = robotProject(lang);
    const timing = chats.find((chat) => chat.id === 'timing');
    assert.equal(timing.title, lang === 'zh' ? '再试一次' : 'Try again');
    assert.equal(timing.forkedFromId, null);
    const { rounds } = transcripts.timing;
    assert.deepEqual(
      rounds.map((r) => r.inherited),
      [false, false, false],
    );
    const [first, result, last] = rounds;
    assert.doesNotMatch(JSON.stringify([first, last]), /1\.24/);
    assert.match(result.request, lang === 'zh' ? /抓取红块耗时/ : /time.*red block/);
    assert.match(result.reply, lang === 'zh' ? /耗时 1\.24 秒/ : /1\.24 seconds/);
    const file = layout.turnSummaries[result.id].artifacts[0];
    assert.equal(file.target, 'demo/grip-times.csv');
    assert.equal(file.turnId, result.id);
    assert.equal(file.evidence, result.reply);
  }
});

test('the LanderPi clip, renders and model credits ship with the example', () => {
  const credits = readFileSync(new URL('../examples/media/NOTICE.md', import.meta.url), 'utf8');
  assert.match(credits, /Copyright \(c\) 2026 Hiwonder/);
  for (const [file, mime] of [
    ['first-try.webp', 'image/webp'],
    ['grip.webp', 'image/webp'],
    ['stack.mp4', 'video/mp4'],
  ]) {
    const media = readFileSync(new URL('../examples/media/' + file, import.meta.url));
    if (mime === 'video/mp4') assert.equal(media.toString('ascii', 4, 8), 'ftyp');
    else assert.equal(media.toString('ascii', 8, 12), 'WEBP');
  }
});

test('English links, signed URL redaction and planned files', () => {
  const message = '[Download report](https://example.org/report.pdf?sig=sample-value)';
  const result = extractInsight(
    {},
    { turns: [{ id: 'demo', messages: [{ phase: 'final_answer', text: message }] }] },
    'en',
  );
  assert.equal(result.artifacts.length, 1);
  assert.ok(!JSON.stringify(result).includes('sample-value'));
  assert.doesNotMatch(safeText('https://reader:sample-value@example.org'), /sample-value/);
  const file = fileURLToPath(new URL('../package.json', import.meta.url));
  const layout = {
    annotations: { chat: { artifacts: [{ kind: 'file', target: file, status: 'planned' }] } },
  };
  assert.throws(() => artifactAction(layout, 'chat', file, 'en'), /Choose a file/);
  layout.annotations.chat.artifacts[0].status = 'mentioned';
  for (const platform of ['linux', 'win32', 'darwin']) {
    assert.equal(artifactAction(layout, 'chat', file, 'en', platform).action, 'reveal');
  }
});
