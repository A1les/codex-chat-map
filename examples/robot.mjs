// A fictional project, generated entirely in memory. No profile, database or model.
import { toChatGraph } from '../src/chat-graph.mjs';
import { arrangeSection, setCardNote } from '../src/section-flow.mjs';

export function robotProject(language = 'en') {
  const t = (en, zh) => (language === 'zh' ? zh : en);
  const section = { id: 'robot', name: t('Mobile robot arm', '机械臂小车') };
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
    headline: t('Stack red on blue', '把红块放到蓝块上'),
    throughline: t(
      'The camera identifies the blue target. A separate chat tests the gripper. A fork combines both results and compares two placements. The replay shows why the second one works.',
      '先用相机标出蓝块中心，另一组聊天单独调试夹爪。沿试抓聊天分出一个新聊天，结合视觉定位对比两次落点。打开回放可以看到红块是怎样叠上去的。',
    ),
    stages: [
      {
        label: t('Vision', '视觉定位'),
        chatIds: ['vision', 'colors', 'target'],
        summary: t(
          'Find both blocks and mark the center of the blue one.',
          '区分红蓝积木，标出蓝块中心。',
        ),
      },
      {
        label: t('Arm', '机械臂'),
        chatIds: ['grip', 'stack', 'guide'],
        summary: t(
          'Check the grasp, compare placements and save the replay.',
          '试抓红块，对比落点，保留回放和演示步骤。',
        ),
      },
    ],
  };
  layout.sectionNotes[sectionKey] = t(
    'Illustrated example. The robot stays still while its arm moves the red block.',
    '示意案例。小车保持静止，机械臂将红块移到蓝块上。',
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

  chat(
    'vision',
    t('Find both blocks', '识别红蓝积木'),
    t('Pick red, place on blue', '抓红块，放到蓝块上'),
    [
      [
        t('Camera view', '相机俯视图'),
        t('Which block should the arm pick up?', '机械臂要抓哪一块？'),
        t('Marked the blocks in the sample frame.', '在示例画面中区分两块积木。'),
        t(
          'Pick up the red block on the left. Keep the blue block on the right in place.',
          '左边红块是抓取对象，右边蓝块保持原位。',
        ),
        'camera.svg',
        'demo',
      ],
    ],
  );
  chat(
    'colors',
    t('Check color labels', '检查颜色标签'),
    t('Two blocks, two labels', '两块积木均已标注'),
    [
      [
        t('Color labels', '颜色标注表'),
        t('Which labels came from the camera view?', '相机俯视图中的颜色分别代表什么？'),
        t('Matched each color to its role.', '把标注颜色与动作配对。'),
        t('Red is the part to move. Blue marks the support.', '红色表示待移动的积木，蓝色表示底座。'),
        'labels.csv',
        'data',
      ],
    ],
  );
  chat('target', t('Mark the blue center', '标出蓝块中心'), t('Target overlay', '生成落点标记图'), [
    [
      t('Target overlay', '落点标记图'),
      t('Where should the gripper release the block?', '从俯视图看，夹爪应该在哪里松开？'),
      t('Marked the center of the blue block in the camera view.', '在相机俯视图中画出蓝块的中心线。'),
      t(
        'The crosshair marks the center of the blue block. Align the red block with it before release.',
        '十字标记指向蓝块中心。松爪前，先将红块移到标记正上方。',
      ),
      'target.svg',
      'demo',
    ],
  ]);
  chat('grip', t('Test the gripper', '试抓红块'), t('Red block lifted', '夹爪已提起红块'), [
    [
      t('Grip check', '试抓示意图'),
      t('Can the gripper lift the red block on its own?', '先单独试试夹爪能否提起红块。'),
      t('Closed the two fingers around the block and lifted vertically.', '从红块两侧夹紧，竖直提起。'),
      t(
        'The gripper holds the red block above the work surface. Placement is still untested.',
        '夹爪已把红块提离台面，接下来再试放置。',
      ),
      'grip.webp',
      'demo',
    ],
  ]);
  chat(
    'stack',
    t('Stack the blocks', '调试积木叠放'),
    t('Red placed on blue', '红块已叠到蓝块上'),
    [
      [
        t('First attempt', '第一次放置'),
        t('Try moving the red block onto the blue one.', '把刚才夹起来的红块移到蓝块上。'),
        t(
          'Compared the first placement with the target overlay.',
          '把第一次松爪的位置与蓝块中心标记对比。',
        ),
        t(
          'The arm stopped short. The red block landed beside the blue one.',
          '机械臂提前停下，红块落在蓝块左侧。',
        ),
        'first-try.webp',
        'demo',
      ],
      [
        t('Stacking replay', '叠放回放'),
        t(
          'Use the center mark and show the corrected motion.',
          '改用蓝块中心作为落点，给我看看调整后的动作。',
        ),
        t(
          'Moved over the center mark, lowered the block, then opened the gripper.',
          '移到标记正上方，降低夹爪，等红块接触蓝块再松开。',
        ),
        t(
          'The two centers line up. The gripper releases the red block on top of the blue one.',
          '对准蓝块中心，缓慢下放再松爪。红块留在蓝块上。',
        ),
        'replay.html',
        'demo',
      ],
    ],
    'grip',
  );
  chat(
    'guide',
    t('Prepare the walkthrough', '整理演示步骤'),
    t('Four motion stages', '提起、移动、放下、松爪'),
    [
      [
        t('Demo notes', '演示讲解稿'),
        t(
          'Can you turn the grip check and replay into a short walkthrough?',
          '把试抓过程和回放整理成一份简短的演示说明。',
        ),
        t('Matched the motion stages to the two saved examples.', '按试抓示意图和最终回放归纳动作。'),
        t(
          'Lift the red block, move over the blue one, lower it into contact, then release.',
          '提起红块，移到蓝块正上方，缓慢下放，接触后松爪。',
        ),
        'walkthrough.md',
        'report',
      ],
    ],
  );

  function link(fromChatId, toChatId, type, label, explanation, turn = 1) {
    relationships.push({
      fromChatId,
      toChatId,
      type,
      label,
      explanation,
      sourceChatId: toChatId,
      turnIds: [toChatId + '-' + turn],
    });
  }
  link(
    'vision',
    'colors',
    'reference',
    t('Colors', '颜色'),
    t('The labels refer to the two blocks in the camera view.', '标注表对应相机画面中的两块积木。'),
  );
  link(
    'vision',
    'target',
    'flow',
    t('Blue block', '蓝块'),
    t('The target overlay uses the blue block in the same frame.', '从同一帧画面中提取蓝块中心。'),
  );
  link(
    'grip',
    'guide',
    'flow',
    t('Grasp', '抓取动作'),
    t('The first step comes from the grip check.', '演示第一步取自试抓过程。'),
  );
  link(
    'target',
    'stack',
    'depends',
    t('Center', '落点'),
    t(
      'The second attempt uses the center of the blue block as the release point.',
      '调整后的放置动作采用蓝块中心作为落点。',
    ),
    2,
  );
  link(
    'stack',
    'guide',
    'reference',
    t('Replay', '回放'),
    t('The walkthrough follows the corrected replay.', '讲解稿参考了调整后的叠放回放。'),
  );
  const plan = { story, chats: cards, relationships, model, language, generatedAt };
  const board = toChatGraph(null, chats, layout, plan);
  setCardNote(board.nodes['chat:stack'], t('Compare both attempts', '对比两次放置'));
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
