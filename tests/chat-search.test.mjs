import test from 'node:test';
import assert from 'node:assert/strict';
import { robotProject } from '../examples/robot.mjs';
import { findChat, keywords, searchOriginals, shortMatch } from '../src/chat-search.mjs';

function indexed({ chats, layout }, query) {
  const terms = keywords(query);
  return chats.flatMap((chat) => {
    const node = layout.boards[chat.sectionKey].nodes['chat:' + chat.id];
    const hits = findChat(terms, chat, layout.annotations[chat.id], layout.turnSummaries, node);
    return hits.map((hit) => ({ ...hit, chatId: chat.id }));
  });
}

for (const [language, queries] of [
  [
    'zh',
    [
      '抓取红块耗时',
      '机械臂抓取红色块所消耗的时间',
      '夹爪抓取红块用了多长时间',
      '抓取红块用了多少秒',
      '抓红块用了多久？',
    ],
  ],
  ['en', ['red block time', 'How long did it take to grasp the red block?']],
]) {
  const project = robotProject(language);
  const transcripts = new Map(Object.entries(project.transcripts));

  test(language + ' clues find the same answer in the index and the original turns', () => {
    for (const query of queries) {
      const hits = indexed(project, query);
      const { rows, failed } = searchOriginals(query, project.chats, transcripts);
      assert.equal(hits.length, 1, query);
      assert.equal(hits[0].chatId, 'timing', query);
      assert.equal(failed, 0, query);
      assert.deepEqual(
        rows.map((row) => row.chatId),
        ['timing'],
        query,
      );
      assert.equal(rows[0].hits.length, 1, query);
      for (const hit of [hits[0], rows[0].hits[0]]) {
        assert.equal(hit.id, 'timing-2', query);
        assert.equal(hit.index, 1, query);
        assert.match(hit.snippet, /1\.24/, query);
      }
    }
  });

  test(language + ' native titles identify chats and file or numeric clues identify turns', () => {
    const title = language === 'zh' ? '再试一次' : 'Try again';
    const titles = indexed(project, title);
    assert.deepEqual(
      titles.map((hit) => hit.chatId),
      ['timing'],
    );
    assert.equal(titles[0].id, undefined);
    for (const [query, id] of [
      ['GRIP-TIMES.CSV', 'timing-2'],
      ['1.24', 'timing-2'],
      ['replay.html', 'stack-2'],
    ]) {
      const hits = indexed(project, query);
      assert.deepEqual(
        hits.map((hit) => hit.id),
        [id],
        query,
      );
      assert.ok(hits[0].snippet.toLowerCase().includes(query.toLowerCase()), query);
    }
  });
}

test('a different project can locate key results and unpinned files from merged turns', () => {
  const chat = { id: 'proof', title: 'Check again', sectionName: 'Exhibition catalogue' };
  const annotation = {
    rounds: [{ id: 'review', sourceTurnIds: ['review', 'continuation'] }],
    analysis: {
      keyResults: [{ label: 'Proofs', description: 'Corrected 27 captions', turnIds: ['continuation'] }],
    },
    artifacts: [{ turnId: 'continuation', target: 'drafts/revisions.csv', label: 'Changes' }],
  };
  for (const query of ['catalogue 27 captions', 'revisions.csv']) {
    const hits = findChat(keywords(query), chat, annotation);
    assert.deepEqual(
      hits.map((hit) => hit.id),
      ['review'],
    );
  }
});

const chat = { id: 'garden', title: 'Keep going', sectionName: 'Garden notes' };
const rounds = [
  { id: 'a', request: 'Count the roses', reply: 'Four plants.' },
  { id: 'b', request: 'When did the tulips bloom?', reply: 'April 17.' },
  { id: 'c', request: 'What about the lilies?', reply: 'June 9.' },
];
const originals = new Map([[chat.id, { rounds }]]);

test('an unsummarized chat can match the request and answer of a middle turn', () => {
  const { rows, failed } = searchOriginals('tulips April', [chat], originals);
  assert.equal(failed, 0);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].chatId, chat.id);
  assert.deepEqual(
    rows[0].hits.map((hit) => hit.id),
    ['b'],
  );
  assert.equal(rows[0].hits[0].index, 1);
  assert.match(rows[0].hits[0].snippet, /April 17/);
});

test('separate turns cannot pool keywords for one result', () => {
  const annotation = { rounds: rounds.map(({ id }) => ({ id })) };
  const summaries = Object.fromEntries(
    rounds.map((r) => [r.id, { intent: r.request, output: r.reply }]),
  );
  for (const query of ['roses April', 'tulips June']) {
    assert.deepEqual(findChat(keywords(query), chat, annotation, summaries), []);
    assert.deepEqual(searchOriginals(query, [chat], originals), { rows: [], failed: 0 });
  }
});

test('inherited evidence remains marked and ranks below a direct match', () => {
  const inherited = { ...rounds[1], id: 'parent', inherited: true };
  const transcripts = new Map([[chat.id, { rounds: [inherited, ...rounds] }]]);
  const { rows } = searchOriginals('tulips April', [chat], transcripts);
  assert.deepEqual(
    rows[0].hits.map((hit) => [hit.id, hit.inherited]),
    [
      ['b', false],
      ['parent', true],
    ],
  );
});

test('blank and unmatched clues return no results without counting read failures', () => {
  for (const query of ['  ', 'daffodils']) {
    assert.deepEqual(findChat(keywords(query), chat, {}, {}, {}, rounds), []);
    assert.deepEqual(searchOriginals(query, [chat], originals), { rows: [], failed: 0 });
  }
});

test('missing or unreadable chats are counted without hiding results from readable ones', () => {
  const chats = [chat, { id: 'offline' }, { id: 'missing' }, { id: 'empty' }];
  const transcripts = new Map(originals);
  transcripts.set('offline', { error: 'Unavailable', rounds });
  transcripts.set('empty', { rounds: [] });
  const { rows, failed } = searchOriginals('tulips', chats, transcripts);
  assert.equal(failed, 2);
  assert.deepEqual(
    rows.map((r) => r.chatId),
    [chat.id],
  );
});

test('a target from the request is never promoted to a measured value on the card', () => {
  const question = {
    id: 'ask',
    request: 'Can the import finish in 85 ms?',
    reply: 'We have not measured latency.',
  };
  const [hit] = findChat(keywords('85'), chat, {}, {}, {}, [question]);
  assert.equal(shortMatch(hit), question.request);
  const answer = { ...question, reply: 'The import took 85 ms.' };
  const [measured] = findChat(keywords('85'), chat, {}, {}, {}, [answer]);
  assert.equal(shortMatch(measured), '85 ms');
  assert.equal(shortMatch({ snippet: 'The goal is 85 ms?', isOutput: true }), 'The goal is 85 ms?');
});
