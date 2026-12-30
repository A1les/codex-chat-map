const dialog = document.querySelector('dialog'),
  panel = document.querySelector('#sample');
let stop = null;
function start(title) {
  stop?.();
  stop = null;
  document.querySelector('#subject').textContent = title;
  panel.replaceChildren();
  dialog.showModal();
}
dialog.addEventListener('close', () => {
  stop?.();
  stop = null;
});
function add(tag, text, parent = panel, cls = '') {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}

function overhead(t, mark) {
  const canvas = add('canvas');
  canvas.width = 1560;
  canvas.height = 600;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', t('Overhead view of two blocks', '两块积木的俯视图'));
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  c.fillStyle = '#eff4f9';
  c.fillRect(0, 0, 780, 300);
  c.fillStyle = '#dae4ed';
  for (let x = 0; x < 780; x += 32) c.fillRect(x, 0, 1, 300);
  for (let y = 0; y < 300; y += 32) c.fillRect(0, y, 780, 1);
  for (const [x, red] of [
    [245, true],
    [535, false],
  ]) {
    c.fillStyle = red ? '#e54b45' : '#317ce5';
    c.beginPath();
    c.roundRect(x - 54, 80, 108, 108, 7);
    c.fill();
    c.font = '600 19px system-ui,sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#30425a';
    c.fillText(red ? t('Pick up', '抓取红块') : t('Place here', '蓝块落点'), x, 242);
  }
  if (mark) {
    c.setLineDash([7, 6]);
    c.strokeStyle = '#15294c';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(435, 134);
    c.lineTo(635, 134);
    c.moveTo(535, 38);
    c.lineTo(535, 211);
    c.stroke();
    c.beginPath();
    c.arc(535, 134, 7, 0, 2 * Math.PI);
    c.fillStyle = '#fff';
    c.fill();
  }
}

const asset = (name) => globalThis.chatMapExample?.media?.[name] || '/media/' + name;

function replay(t) {
  const video = add('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute(
    'aria-label',
    t('LanderPi 3D simulation of a red block being stacked on blue', 'LanderPi 红块叠蓝块三维仿真'),
  );
  video.src = asset('stack.mp4');
  const durationMs = 5600;
  const footer = add('div', null, panel, 'controls');
  const play = add('button', '', footer);
  play.id = 'play-motion';
  const scrub = add('input', null, footer);
  scrub.type = 'range';
  scrub.min = 0;
  scrub.max = durationMs;
  scrub.step = 1;
  scrub.id = 'timeline';
  scrub.setAttribute('aria-label', t('Replay position', '回放进度'));
  const status = add('strong', '', footer);
  status.id = 'stage';
  status.setAttribute('aria-live', 'polite');
  const phases = [
    t('Grip red', '夹紧红块'),
    t('Lift', '竖直提起'),
    t('Align', '移动对齐'),
    t('Lower', '缓慢下放'),
    t('Release', '松开夹爪'),
    t('Red on blue', '红块已叠好'),
  ];

  let lastPhase = -1,
    raf = 0;
  function render() {
    const ms = video.ended ? durationMs : Math.round(video.currentTime * 1000);
    scrub.value = ms;
    const phase = [1232, 2324, 3612, 4424, 5544].filter((limit) => ms >= limit).length;
    if (phase !== lastPhase) {
      status.textContent = phases[phase];
      lastPhase = phase;
      scrub.setAttribute('aria-valuetext', phases[phase]);
    }
  }
  function pause() {
    video.pause();
    cancelAnimationFrame(raf);
    render();
    play.textContent =
      Number(scrub.value) === durationMs
        ? t('Replay', '重播')
        : Number(scrub.value) === 0
          ? t('Play', '播放')
          : t('Resume', '继续');
  }
  function tick() {
    render();
    if (!video.paused && dialog.open) raf = requestAnimationFrame(tick);
  }
  function startPlay() {
    if (Number(scrub.value) === durationMs) video.currentTime = 0;
    video
      .play()
      .then(() => {
        if (video.paused || !dialog.open) return;
        play.textContent = t('Pause', '暂停');
        tick();
      })
      .catch(pause);
  }
  video.onended = pause;
  video.ontimeupdate = render;
  video.onerror = () => {
    play.disabled = scrub.disabled = true;
    status.textContent = t('Cannot play this MP4', '无法播放此 MP4');
  };
  play.onclick = () => (video.paused ? startPlay() : pause());
  scrub.oninput = () => {
    video.currentTime = Number(scrub.value) / 1000;
    pause();
  };
  stop = pause;
  render();
  pause();
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) startPlay();
}

export function showFile(file, t) {
  start(file.label + ' · ' + file.target.split('/').pop());
  switch (file.target) {
    case 'demo/replay.html':
      replay(t);
      break;
    case 'demo/first-try.webp':
    case 'demo/grip.webp': {
      const pic = add('img');
      pic.alt = file.evidence;
      pic.src = asset(file.target.split('/').pop());
      add('p', file.evidence);
      break;
    }
    case 'demo/camera.svg':
    case 'demo/target.svg':
      overhead(t, file.target === 'demo/target.svg');
      add('p', file.evidence);
      break;
    case 'demo/grip-times.csv':
      add(
        'p',
        t(
          'Fictional timing data from a separate trial, independent of the stacking replay.',
          '这是一次独立试抓的虚构记录，计时与叠放回放无关。',
        ),
      );
      add(
        'pre',
        t(
          'block,close_start_s,lift_off_s,elapsed_s\nred,2.40,3.64,1.24',
          '积木,开始闭合(秒),离开台面(秒),耗时(秒)\n红块,2.40,3.64,1.24',
        ),
      );
      add('p', file.evidence);
      break;
    case 'demo/labels.csv':
      add(
        'pre',
        t(
          'color,position,role\nred,left,pick\nblue,right,support',
          '颜色,位置,用途\n红色,左侧,抓取\n蓝色,右侧,底座',
        ),
      );
      break;
    case 'demo/walkthrough.md':
      add('strong', t('From a test lift to a stack', '从试抓到叠放'));
      add(
        'p',
        t(
          '1. Grip the red block and lift it.\n2. Move over the center of the blue block.\n3. Lower the red block until the two faces touch.\n4. Open the gripper and retract.',
          '1. 夹紧红块，竖直提起。\n2. 移到蓝块中心正上方。\n3. 缓慢下放，让两块积木接触。\n4. 松开夹爪并抬起。',
        ),
      );
      break;
    default:
      add('p', file.evidence || file.label);
  }
}
export function showChat(chat, rounds, t) {
  start(chat.title);
  if (!rounds.length)
    add(
      'p',
      t('New demo chat. This card stays in this tab only.', '这是新的演示聊天，仅在当前页面保留。'),
    );
  for (const r of rounds) {
    add('strong', r.request);
    add('p', r.reply);
  }
}
