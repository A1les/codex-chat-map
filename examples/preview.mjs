// All examples, including the table and map, use the same fictional observations.
const groups = [
  {
    name: ['North Kite', '北鸢座'],
    label: [98, 35],
    points: [
      [109, 62],
      [164, 104],
      [126, 149],
      [63, 125],
      [110, 188],
      [132, 224],
      [109, 264],
    ],
    lines: [
      [0, 1, 2, 3, 0],
      [2, 4, 5, 6],
    ],
  },
  {
    name: ['River Swan', '银天鹅座'],
    label: [283, 228],
    points: [
      [199, 127],
      [248, 137],
      [281, 184],
      [342, 168],
      [390, 120],
      [294, 103],
      [337, 68],
    ],
    lines: [
      [0, 1, 2, 3, 4],
      [2, 5, 6],
    ],
  },
  {
    name: ['Amber Lantern', '琥珀灯座'],
    label: [485, 65],
    points: [
      [506, 93],
      [461, 129],
      [456, 195],
      [490, 224],
      [546, 191],
      [551, 136],
      [479, 273],
    ],
    lines: [
      [0, 1, 2, 3, 4, 5, 0],
      [3, 6],
    ],
  },
];

// Fixed geometry for the bright stars. Keep the dim stars scattered,
// clear of the labels, and far enough apart to select individually.
function catalog() {
  const points = groups.flatMap((g) => g.points);
  let seed = 37;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (points.length < 84) {
    const x = Math.round(16 + 578 * random()),
      y = Math.round(15 + 300 * random());
    if (groups.some(({ label: [cx, cy] }) => Math.abs(cx - x) < 60 && Math.abs(cy - y) < 18)) continue;
    if (points.every(([cx, cy]) => Math.hypot(cx - x, cy - y) > 24)) points.push([x, y]);
  }
  return points.map(([x, y], i) => ({
    id: 'NS-' + String(i + 1).padStart(2, '0'),
    x,
    y,
    magnitude: (i < 21 ? 0.5 + random() * 1.9 : 2.5 + random() * 3.9).toFixed(1),
  }));
}
const stars = catalog();
const nights = [
  stars.slice(0, 28),
  [...stars.slice(0, 6), ...stars.slice(28, 58)],
  [...stars.slice(28, 34), ...stars.slice(58)],
];
const bright = (s) => Number(s.magnitude) < 2.5;
const dialog = document.querySelector('dialog');
const panel = document.querySelector('#sample');
function start(title) {
  document.querySelector('#subject').textContent = title;
  panel.replaceChildren();
  dialog.showModal();
}
function add(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  panel.append(node);
  return node;
}
function svg(tag, attrs, parent, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}
function sky(t, interactive) {
  const scene = svg(
    'svg',
    { viewBox: '0 0 610 330', 'aria-label': t('Fictional star map', '虚构星图') },
    panel,
  );
  const defs = svg('defs', {}, scene);
  function glow(id, color, strength) {
    const gradient = svg('radialGradient', { id }, defs);
    for (const [offset, opacity] of [
      [0, strength],
      [0.4, strength * 0.35],
      [1, 0],
    ])
      svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, gradient);
  }
  glow('nebula', '#355884', 0.65);
  glow('dust', '#615388', 0.4);
  glow('light', '#ffd998', 0.46);
  svg('rect', { width: 610, height: 330, fill: '#091324' }, scene);
  svg(
    'ellipse',
    { cx: 287, cy: 147, rx: 450, ry: 123, transform: 'rotate(-26 287 147)', fill: 'url(#nebula)' },
    scene,
  );
  svg('ellipse', { cx: 451, cy: 71, rx: 263, ry: 145, fill: 'url(#dust)' }, scene);
  for (const r of [332, 411, 490, 569]) {
    svg(
      'circle',
      { cx: 93, cy: -271, r, fill: 'none', stroke: '#adcfed', 'stroke-width': 0.7, opacity: 0.11 },
      scene,
    );
  }
  for (const group of groups) {
    for (const line of group.lines) {
      svg(
        'polyline',
        {
          points: line.map((i) => group.points[i].join(',')).join(' '),
          fill: 'none',
          stroke: '#abc9e2',
          'stroke-width': 1.1,
          opacity: 0.7,
        },
        scene,
      );
    }
    const [x, y] = group.label;
    svg(
      'text',
      { x, y, 'text-anchor': 'middle', 'font-size': 13, 'letter-spacing': 0.8, fill: '#dae5f2' },
      scene,
      t(...group.name),
    );
  }
  const dots = svg('g', {}, scene);
  const controls = add('div');
  controls.className = 'row controls';
  const info = document.createElement('span');
  info.setAttribute('aria-live', 'polite');
  controls.append(info);
  const filter = document.createElement('button');
  filter.id = 'bright-stars';
  if (interactive) controls.append(filter);
  let onlyBright = false;
  function draw() {
    dots.replaceChildren();
    const selected = onlyBright ? stars.filter(bright) : stars;
    filter.textContent = onlyBright
      ? t('Show all stars', '显示全部星体')
      : t('Bright stars only', '只看亮星');
    filter.setAttribute('aria-pressed', String(onlyBright));
    info.textContent =
      selected.length +
      t(' stars', ' 颗星') +
      (interactive ? t(' · Select a star for details', ' · 点选星体查看详情') : '');
    let last;
    for (const s of selected) {
      const pos = { cx: s.x, cy: s.y };
      if (bright(s)) {
        const radius = 4.4 - 0.94 * s.magnitude;
        svg('circle', { ...pos, r: radius * 4.5, fill: 'url(#light)' }, dots);
        svg('circle', { ...pos, r: radius, fill: '#ffe0a6' }, dots);
        svg('circle', { ...pos, r: radius * 0.5, fill: '#fff9e4' }, dots);
      } else {
        svg(
          'circle',
          { ...pos, r: 2.15 - s.magnitude * 0.2, fill: '#ccdeff', opacity: 1.22 - s.magnitude * 0.13 },
          dots,
        );
      }
      if (!interactive) continue;
      const hit = svg(
        'circle',
        { ...pos, r: 11, fill: 'transparent', role: 'button', tabindex: 0, 'aria-label': s.id },
        dots,
      );
      hit.onclick = () => {
        last?.removeAttribute('stroke');
        last = hit;
        hit.setAttribute('stroke', '#71d5ff');
        info.textContent = s.id + t(' · Magnitude ', ' · 星等 ') + s.magnitude;
      };
      hit.onkeydown = (e) => {
        if (['Enter', ' '].includes(e.key)) {
          e.preventDefault();
          hit.onclick();
        }
      };
    }
  }
  filter.onclick = () => {
    onlyBright = !onlyBright;
    draw();
  };
  draw();
}
function chart(t) {
  const scene = svg(
    'svg',
    { viewBox: '0 0 610 290', 'aria-label': t('Sightings by night', '各晚观测次数') },
    panel,
  );
  for (const [i, night] of nights.entries()) {
    const x = 66 + i * 180,
      h = night.length * 5;
    svg(
      'rect',
      { x, y: 240 - h, width: 118, height: h, rx: 7, fill: i === 1 ? '#fed794' : '#8cb7e8' },
      scene,
    );
    svg(
      'text',
      { x: x + 59, y: 230 - h, 'text-anchor': 'middle', fill: 'currentColor' },
      scene,
      String(night.length),
    );
    svg(
      'text',
      { x: x + 59, y: 270, 'text-anchor': 'middle', fill: 'currentColor' },
      scene,
      t('Night ' + (i + 1), '第 ' + (i + 1) + ' 晚'),
    );
  }
}
export function showFile(file, t) {
  start(file.label + ' · ' + file.target.split('/').pop());
  switch (file.target) {
    case 'demo/atlas.html':
      sky(t, true);
      break;
    case 'demo/sky.svg':
      sky(t, false);
      break;
    case 'demo/nights.svg':
      chart(t);
      break;
    case 'demo/guide.html':
      sky(t, false);
      add(
        'p',
        t(
          'Start with the 21 golden dots. They mark the brightest objects in the atlas. Bigger dots indicate brighter stars.',
          '先找到 21 颗金色亮星。圆点越大，星体越亮。',
        ),
      );
      add(
        'p',
        t(
          'Use a dark background. Select one star at a time to reveal its label.',
          '使用暗色背景，每次只查看一颗星的标签。',
        ),
      );
      break;
    case 'demo/notes.md':
      add('p', file.evidence);
      break;
    case 'demo/stars.csv':
      add(
        'pre',
        ['id,x,y,magnitude', ...stars.map((s) => [s.id, s.x, s.y, s.magnitude].join(','))].join('\n'),
      );
      break;
    case 'demo/sightings.csv':
      add(
        'pre',
        [
          'night,id,x,y,magnitude',
          ...nights.flatMap((night, i) =>
            night.map((s) => [i + 1, s.id, s.x, s.y, s.magnitude].join(',')),
          ),
        ].join('\n'),
      );
      break;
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
