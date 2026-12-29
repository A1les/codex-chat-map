import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nightSky } from '../examples/night-sky.mjs';
import { validateLayout } from '../src/store.mjs';
import { extractInsight, safeText } from '../src/insights.mjs';
import { artifactAction } from '../src/artifacts.mjs';
import { fileURLToPath } from 'node:url';

test('the demo is bilingual, self-contained, and keeps native forks apart from cited links', () => {
  for (const lang of ['en', 'zh']) {
    const fixture = nightSky(lang);
    validateLayout(fixture.layout);
    assert.equal(fixture.chats.length, 6);
    assert.equal(fixture.chats.find((t) => t.id === 'map').forkedFromId, 'review');
    assert.equal(fixture.layout.annotations.map.analysis.language, lang);
    const board = fixture.layout.boards['section:night-sky'];
    assert.ok(Object.values(board.edges).some((e) => e.from === 'chat:clean' && e.to === 'chat:map'));
    assert.ok(
      Object.values(fixture.layout.annotations)
        .flatMap((a) => a.artifacts)
        .every((f) => f.target.startsWith('demo/')),
    );
    assert.equal(Object.keys(fixture.layout.autoSummaries).length, 0);
  }
  assert.notEqual(nightSky('zh').chats[0].sectionName, nightSky('en').chats[0].sectionName);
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
