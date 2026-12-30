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
    headline: t('Grasp and stack blocks', '调试积木抓取与叠放'),
    throughline: t(
      'The arm uses a camera target to stack the blocks. A separate trial measures the lift and checks for slippage. Two independent chats explore fan noise and controller options.',
      '机械臂根据相机标记调整落点，完成积木叠放。另做一次试抓，记录提起耗时并检查夹持稳定性。风扇噪声和手柄选型各自单独讨论。',
    ),
    stages: [],
  };
  layout.sectionNotes[sectionKey] = t(
    'Fictional project. The robot stays still during the stacking replay.',
    '虚构项目。叠放回放中，小车保持静止。',
  );

  // The native titles give few clues. The map uses the prepared summaries below.
  const originalTitles = {
    fan: t('What is that sound?', '这个声音正常吗'),
    remote: t('Which one?', '选哪个好'),
    vision: t('Take a look', '帮我看看'),
    colors: t('Is this right?', '这样对吗'),
    target: t('Something looks off', '这里不太对'),
    grip: t('Keep going', '继续'),
    stack: t('Try once more', '再试试'),
    guide: t('Quick recap', '整理一下'),
    tests: t('Another look', '再看看'),
    timing: t('Try again', '再试一次'),
    checks: t('Check again', '再检查一次'),
  };

  function chat(id, title, output, turns, forkedFromId = null) {
    const createdAt = generatedAt / 1000 + chats.length * 1800;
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
      title: originalTitles[id],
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

  chat('fan', t('Trace fan noise', '排查风扇噪声'), t('Vibration at the cover', '外壳共振'), [
    [
      t('Noise check', '噪声排查记录'),
      t('Why does the robot buzz when it is idle?', '小车停着不动，为什么还有嗡嗡声？'),
      t(
        'Compared two sample recordings of the fan with different cover mountings.',
        '对比外壳固定前后的两段风扇录音。',
      ),
      t(
        'The buzz disappeared after the loose cover was secured. The fan speed stayed the same.',
        '固定松动的外壳后，风扇转速未变，嗡嗡声消失了。',
      ),
      'noise-check.md',
      'report',
    ],
  ]);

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

  chat('tests', t('Plan the tests', '制定测试计划'), t('Timing and stability', '计时与稳定性检查'), [
    [
      t('Test plan', '测试计划'),
      t('What should we record in a separate trial?', '单独做一次试抓，需要记录什么？'),
      t('Separated the lift from the hold that follows.', '把提起和悬停分开检查。'),
      t(
        'Time the lift from the start of jaw closure. Then check for slippage during a two-second hold.',
        '从夹爪开始闭合时计时，提起后再悬停两秒，检查积木是否滑动。',
      ),
      'test-plan.md',
      'report',
    ],
  ]);
  chat('timing', t('Time the grasp', '测量抓取耗时'), t('Timing log saved', '已保存计时表'), [
    [
      t('Start and stop events', '计时起止点'),
      t('When should the timer start and stop?', '从哪一刻计到哪一刻？'),
      t('Identified two events in the test plan.', '按测试计划选定两个时刻。'),
      t(
        'Start when the gripper begins to close. Stop when the block clears the table.',
        '夹爪开始闭合时启动计时，积木离开台面时停止。',
      ),
      'timer-events.md',
      'report',
    ],
    [
      t('Grasp timing log', '抓取计时表'),
      t('How much time did it take to grasp the red block?', '抓取红块耗时多久？'),
      t(
        'Subtracted the start time of 2.40 s from the lift-off time of 3.64 s.',
        '用红块离开台面的时刻 3.64 秒减去夹爪开始闭合的时刻 2.40 秒。',
      ),
      t(
        'The time from the start of gripper closure to red block lift-off was 1.24 seconds.',
        '从夹爪开始闭合到红块离开台面，耗时 1.24 秒。',
      ),
      'grip-times.csv',
      'data',
    ],
    [
      t('Timing notes', '计时说明'),
      t('Does that include the hold and the move?', '悬停和移动也算进去了吗？'),
      t('Checked which steps follow lift-off.', '核对离开台面后的动作。'),
      t(
        'The timer stops before the hold. It excludes transport and placement as well.',
        '悬停前计时已经结束，后续移动和放置也不计入。',
      ),
      'timing-notes.md',
      'report',
    ],
  ]);
  chat('checks', t('Check for slippage', '检查夹持稳定性'), t('No slip observed', '悬停时未见滑动'), [
    [
      t('Hold check', '悬停记录'),
      t('Did the block slip during the hold?', '悬停时积木有没有往下滑？'),
      t('Compared the block with the fingertip marks.', '对比悬停前后积木与指尖标记的相对位置。'),
      t(
        'The block stayed level with the fingertip marks throughout the two-second hold.',
        '悬停两秒期间，积木上沿始终与指尖标记齐平。',
      ),
      'hold-check.md',
      'report',
    ],
  ]);

  chat('remote', t('Compare gamepads', '比较遥控手柄'), t('USB or Bluetooth', '有线与蓝牙对比'), [
    [
      t('Controller options', '手柄选型记录'),
      t('Which controller should we use for a demo?', '演示时选哪种遥控手柄合适？'),
      t(
        'Compared the setup steps for wired and wireless controllers.',
        '对比有线和无线手柄的连接方式。',
      ),
      t(
        'USB avoids pairing during bench tests. Bluetooth lets the operator walk alongside the robot. Neither option has been tested yet.',
        '台架调试时，USB 手柄无需配对。跟车演示时，蓝牙手柄更方便。两种方案均待试用。',
      ),
      'gamepad-options.md',
      'report',
    ],
  ]);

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
    'depends',
    t('Colors', '颜色'),
    t(
      'The label check uses both blocks identified in the camera frame.',
      '用识别出的红蓝积木核对标注表。',
    ),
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
    'reference',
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
    'flow',
    t('Replay', '回放'),
    t('The walkthrough follows the corrected replay.', '讲解稿参考了调整后的叠放回放。'),
  );
  link(
    'tests',
    'timing',
    'flow',
    t('Timer', '计时'),
    t('The test plan defines when to start the timer.', '根据测试计划确定计时起点。'),
  );
  link(
    'tests',
    'checks',
    'flow',
    t('Hold', '悬停'),
    t('The test plan calls for a two-second hold.', '按测试计划悬停两秒并检查稳定性。'),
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
