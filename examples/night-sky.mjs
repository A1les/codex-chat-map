// A fictional project, generated entirely in memory. No profile, database or model.
import { toChatGraph } from '../src/chat-graph.mjs';
import { arrangeSection, setCardNote } from '../src/section-flow.mjs';

export function nightSky(language = 'en') {
  const t = (en, zh) => (language === 'zh' ? zh : en);
  const section = { id: 'night-sky', name: t('Night Sky Atlas', '夜空图鉴') };
  const sectionKey = 'section:' + section.id;
  const chats = [],
    transcripts = {},
    cards = [],
    relationships = [];
  const model = t('Demo · Sample summaries', '演示 · 示例摘要');
  const generatedAt = Date.UTC(2025, 6, 15, 9);
  const layout = {
    canvasVersion: 4,
    folders: [],
    placements: {},
    links: [],
    positions: {},
    parents: {},
    annotations: {},
    autoSummaries: {},
    boards: {},
    turnSummaries: {},
    sectionNotes: {},
  };
  const story = {
    headline: t('Three nights, one atlas', '三晚观测，一本图鉴'),
    throughline: t(
      'Three nights yielded 96 sightings of 84 stars. Keep repeated sightings for the nightly chart, but plot each star only once on the atlas. A field guide pairs the map with notes for first-time observers.',
      '三晚共记录 96 次观测，涉及 84 颗星。统计各晚观测量时保留重复记录，绘制星图时每颗星只标一次。最后将星图与观测笔记合成新手指南。',
    ),
    stages: [
      {
        label: t('Catalog', '星表整理'),
        chatIds: ['import', 'chart', 'clean'],
        summary: t(
          'Count every sighting, then separate the stars seen more than once.',
          '统计每晚的全部观测记录，再识别重复观测的星。',
        ),
      },
      {
        label: t('Fieldwork', '观测实践'),
        chatIds: ['review', 'map', 'publish'],
        summary: t(
          'Use the field notes to design a night-friendly map and a printable guide.',
          '参照观测笔记设计适合夜间使用的星图和可打印的指南。',
        ),
      },
    ],
  };
  layout.sectionNotes[sectionKey] = t(
    'Build a pocket sky atlas for our astronomy club.',
    '为天文社制作一本便携的夜空图鉴。',
  );

  function chat(id, title, output, turns, forkedFromId = null) {
    const createdAt = generatedAt / 1000 + chats.length * 3600;
    const history = forkedFromId
      ? transcripts[forkedFromId].rounds.map((r) => ({ ...r, inherited: true }))
      : [];
    const artifacts = [],
      keyResults = [];
    const own = turns.map(([heading, request, action, reply, filename, kind], i) => {
      const turnId = id + '-' + (i + 1);
      const file = {
        kind: 'file',
        target: 'demo/' + filename,
        label: heading,
        turnId,
        exists: true,
        status: 'mentioned',
        evidence: reply,
      };
      artifacts.push(file);
      keyResults.unshift({
        kind,
        label: heading,
        description: reply,
        artifacts: [file],
        turnIds: [turnId],
      });
      layout.turnSummaries[turnId] = {
        id: turnId,
        title: heading,
        intent: request,
        action,
        output: reply,
        status: 'completed',
        artifacts: [file],
        sourceTurnIds: [turnId],
        source: 'demo',
        language,
        model,
        generatedAt,
      };
      return {
        id: turnId,
        request,
        reply,
        sourceTurnIds: [turnId],
        inherited: false,
        status: 'completed',
      };
    });
    const rounds = [...history, ...own];
    transcripts[id] = { id, rounds };
    const outcome = own.at(-1).reply;
    const sources = Object.fromEntries(rounds.map((r) => [r.id, r]));
    const updatedAt = createdAt + 120;
    chats.push({
      id,
      title: own[0].request,
      sectionKey,
      sectionName: section.name,
      section,
      createdAt,
      updatedAt,
      forkedFromId,
      url: 'codex://threads/' + id,
    });
    cards.push({ id, title, output, status: 'completed' });
    layout.annotations[id] = {
      summary: outcome,
      artifacts,
      forkedFromId,
      roundsUpdatedAt: updatedAt,
      rounds: rounds.map(({ id, inherited, sourceTurnIds }) => ({ id, inherited, sourceTurnIds })),
      analysis: {
        title,
        outcome,
        keyResults,
        status: 'completed',
        sources,
        source: 'demo',
        model,
        language,
        generatedAt,
        sourceUpdatedAt: updatedAt,
        coverage: { turns: rounds.length, inherited: history.length, shortened: 0 },
      },
    };
  }

  chat('import', t('Import sightings', '导入观测日志'), t('96 entries · 3 nights', '3 晚共 96 条记录'), [
    [
      t('Combined log', '合并日志'),
      t('Can you combine our three observing logs?', '能把三晚的观测日志合在一起吗？'),
      t(
        'Aligned the columns and recorded the night for each sighting.',
        '统一表头，保留每条记录对应的观测夜。',
      ),
      t(
        'The combined log has 96 entries. It preserves repeat sightings for the nightly chart.',
        '合并后共 96 条，保留重复观测以便按夜统计。',
      ),
      'sightings.csv',
      'data',
    ],
  ]);
  chat(
    'chart',
    t('Compare nights', '对比每晚观测量'),
    t('28 → 36 → 32 sightings', '28 → 36 → 32 次观测'),
    [
      [
        t('Nightly totals', '逐夜统计图'),
        t('Which night had the most sightings?', '哪晚记录的观测次数最多？'),
        t('Counted all rows in sightings.csv by night.', '按夜汇总 sightings.csv 中的所有记录。'),
        t(
          'Night two leads with 36 sightings, eight more than night one.',
          '第二晚观测最多，共 36 次，比第一晚多 8 次。',
        ),
        'nights.svg',
        'report',
      ],
    ],
  );
  chat('clean', t('Match repeated stars', '合并重复星体'), t('84 unique stars', '84 颗独立星体'), [
    [
      t('Star catalog', '去重星表'),
      t('Make a list with one row per star.', '请整理成每颗星只占一行的星表。'),
      t(
        'Grouped the combined log by star ID and kept a count of repeat visits.',
        '按星体编号归并日志，同时统计重复观测的次数。',
      ),
      t(
        'The catalog contains 84 distinct stars. Twelve were spotted twice.',
        '星表共 84 颗星，其中 12 颗被观测到两次。',
      ),
      'stars.csv',
      'data',
    ],
  ]);
  chat('review', t('Review field notes', '整理现场笔记'), t('2 viewing rules', '2 条夜间阅读建议'), [
    [
      t('Night reading notes', '夜间阅读笔记'),
      t('What made the paper chart hard to use at night?', '夜间看纸质星图时有哪些困难？'),
      t('Compared the notes from the three outings.', '对比三次活动的现场反馈。'),
      t(
        'Observers wanted a dark background and labels only on request.',
        '观测者希望使用暗色背景，并且只在需要时显示星名。',
      ),
      'notes.md',
      'report',
    ],
  ]);
  chat(
    'map',
    t('Build the sky map', '制作交互星图'),
    t('Interactive atlas', '可交互的夜空图鉴'),
    [
      [
        t('Plot the catalog', '绘制星体分布'),
        t(
          'Use stars.csv to draw a dark map with a dot for each star.',
          '请根据 stars.csv 绘制暗色星图，每颗星用一个点表示。',
        ),
        t(
          'Projected the catalog onto a grid. Brighter stars get larger dots.',
          '将星表投影到网格上，亮星采用较大圆点。',
        ),
        t(
          'All 84 stars appear once on the grid. Dot size encodes brightness.',
          '84 颗星已逐一标注，点的大小代表亮度。',
        ),
        'sky.svg',
        'demo',
      ],
      [
        t('Explore the atlas', '浏览交互星图'),
        t('Can we reveal labels without cluttering the map?', '能否按需显示星名，避免遮挡星图？'),
        t('Added a star picker and a filter for bright stars.', '加入星体点选和亮星筛选。'),
        t(
          'Select a star to see its ID and brightness. The bright-star filter isolates 21 targets.',
          '点击星体可查看编号和亮度，开启亮星筛选后可单独查看 21 颗亮星。',
        ),
        'atlas.html',
        'demo',
      ],
    ],
    'review',
  );
  chat('publish', t('Write a field guide', '编写观测指南'), t('One-page guide', '单页观测手册'), [
    [
      t('Pocket field guide', '便携观测指南'),
      t('Can you turn the field notes into a one-page guide?', '请将现场笔记整理为一页新手指南。'),
      t(
        'Combined the night reading tips with a small map and instructions for locating bright stars.',
        '将夜间阅读建议、星图和亮星定位步骤排到一页内。',
      ),
      t(
        'The guide explains how to read the map and find a first set of bright stars.',
        '指南说明了如何阅读星图、寻找第一组亮星。',
      ),
      'guide.html',
      'report',
    ],
  ]);

  function link(fromChatId, toChatId, type, label, explanation) {
    relationships.push({
      fromChatId,
      toChatId,
      type,
      label,
      explanation,
      sourceChatId: toChatId,
      turnIds: [toChatId + '-1'],
    });
  }
  link(
    'import',
    'chart',
    'depends',
    t('All rows', '全部记录'),
    t('The comparison counts every row of the combined log.', '对比图按合并日志中的全部记录统计。'),
  );
  link(
    'import',
    'clean',
    'flow',
    t('Match IDs', '编号匹配'),
    t('The catalog groups observations of the same star.', '根据日志中的星体编号合并重复观测。'),
  );
  link(
    'review',
    'publish',
    'flow',
    t('Field tips', '观测建议'),
    t('The guide incorporates both reading tips.', '手册收录了两条夜间阅读建议。'),
  );
  link(
    'clean',
    'map',
    'depends',
    t('Stars', '星表'),
    t('The map uses one point per entry in stars.csv.', '每个点对应 stars.csv 中的一颗星。'),
  );
  link(
    'map',
    'publish',
    'reference',
    t('Map', '星图'),
    t(
      'The field guide uses the map to explain how to find bright stars.',
      '指南使用星图讲解如何寻找亮星。',
    ),
  );
  const plan = { story, chats: cards, relationships, model, language, generatedAt };
  const board = toChatGraph(null, chats, layout, plan);
  setCardNote(board.nodes['chat:clean'], t('Keep the original IDs', '保留原始编号'));
  setCardNote(board.nodes['chat:map'], t('Try the bright-star filter', '试试亮星筛选'));
  layout.boards[sectionKey] = arrangeSection(board);
  return {
    chats,
    transcripts,
    layout,
    sections: [section],
    projects: [],
    summaryModel: null,
    revision: 1,
    sectionFlowVersion: 2,
  };
}
