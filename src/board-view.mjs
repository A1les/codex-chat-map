import { createViewport, screenToWorld } from './viewport.mjs';
import { shortMatch } from './chat-search.mjs';
import { tr } from './ui-labels.mjs';
import { t } from './i18n.mjs';
import { descendants, addEdge, localizedBoardText } from './board.mjs';
import { frameworkChildren, frameworkVisible, visibleAncestor } from './framework.mjs';
import { SECTION_START, sectionFlow, cardCopy } from './section-flow.mjs';

export function renderBoard({
  content,
  board,
  chats,
  selected,
  query,
  helpers: h,
  initial,
  narrow = false,
  onView,
  onSelect,
  onOpen,
  onContext,
  onBlank,
  onEdge,
  onTrace,
  onNote,
  onCommit,
  onAdd,
  onResults,
  onStatus,
  onToggle,
  onLayout,
  onNewChat,
}) {
  const { el, button, icon, iconButton, titleFor, textFor, resultsFor, statusNames } = h;
  const viewport = el('div', 'canvas-viewport'),
    world = el('div', 'canvas-world');
  viewport.tabIndex = 0;
  viewport.setAttribute('aria-label', tr('分区画布'));
  viewport.dataset.orientation = narrow ? 'vertical' : 'horizontal';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('edges');
  world.append(svg);
  const nodes = new Map(),
    chatMap = new Map(chats.map((c) => [c.id, c]));
  let api,
    dragBefore = null,
    connecting = null;
  const flow = h.tree || (board.chatGraph?.version === 2 ? sectionFlow(board) : null);
  viewport.classList.toggle('chat-tree', Boolean(h.tree));
  const matches = board.framework
    ? frameworkVisible(board, query)
    : new Set(
        Object.values(board.nodes)
          .filter(
            (n) =>
              !query ||
              (n.type === 'chat'
                ? h.hitsByChat.has(n.chatId)
                : `${titleFor(n)} ${textFor(n)} ${n.note || ''} ${(n.topics || []).join(' ')}`
                    .toLocaleLowerCase()
                    .includes(query.toLocaleLowerCase())),
          )
          .map((n) => n.id),
      );
  if (flow && query) {
    for (const id of [...matches]) {
      let p = flow.parents.get(id);
      while (p) {
        matches.add(p);
        p = flow.parents.get(p);
      }
    }
  }
  if (!board.framework)
    for (const id of [...matches]) {
      const n = board.nodes[id];
      if (n.type === 'frame') descendants(board, id).forEach((id) => matches.add(id));
      let parent = n.groupId;
      while (parent) {
        matches.add(parent);
        parent = board.nodes[parent]?.groupId;
      }
    }
  const visible = (n) => matches.has(n.id);
  const sv = (tag, attrs = {}) => {
    const e = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const place = (node, card) => {
    card.style.left = `${node.x}px`;
    card.style.top = `${node.y}px`;
    card.style.width = `${node.w}px`;
    card.style.height = `${node.h}px`;
    card.dataset.x = node.x;
    card.dataset.y = node.y;
  };
  const point = (e) => {
    const r = viewport.getBoundingClientRect();
    return screenToWorld(api.camera, { x: e.clientX - r.left, y: e.clientY - r.top });
  };
  for (const n of Object.values(board.nodes).filter(visible)) {
    const card = el('article', `canvas-node board-${n.type}`);
    card.dataset.nodeId = n.id;
    card.dataset.nodeType = n.type;
    card.tabIndex = 0;
    card.setAttribute('aria-label', titleFor(n));
    place(n, card);
    card.classList.toggle('selected', n.id === selected);
    nodes.set(n.id, card);
    world.append(card);
    card.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onContext(n.id, e);
    };
    card.onkeydown = (e) => {
      if (e.target !== card) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        onSelect(n.id);
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        onContext(n.id, {
          clientX: card.getBoundingClientRect().left,
          clientY: card.getBoundingClientRect().top,
        });
      }
    };
    if (n.id === SECTION_START) {
      card.classList.add('section-start');
      card.append(el('h2', 'section-name', n.title), el('p', 'section-caption', n.text));
      if (h.tree)
        card.append(
          el(
            'span',
            'tree-total',
            t(chats.length + ' 个聊天', chats.length + (chats.length === 1 ? ' chat' : ' chats')),
          ),
        );
      card.title = n.text;
    } else if (n.type === 'branch') {
      card.classList.add(`branch-${n.branchRole || 'method'}`);
      card.dataset.side = String(n.treeSide || 1);
      card.append(el('h2', 'branch-title', titleFor(n)), el('p', 'branch-preview', textFor(n)));
      const count = frameworkChildren(board, n.id).length;
      if (count) {
        const collapsed = Boolean(board.framework.collapsed[n.id]),
          toggle = button('', () => onToggle(n.id), 'branch-toggle');
        toggle.setAttribute(
          'aria-label',
          t(
            `${collapsed ? '展开' : '收起'} ${titleFor(n)} 的 ${count} 项`,
            `${collapsed ? 'Expand' : 'Collapse'} ${titleFor(n)} (${count})`,
          ),
        );
        toggle.setAttribute('aria-expanded', String(!collapsed));
        toggle.append(el('span', '', collapsed ? String(count) : '−'));
        toggle.title = collapsed ? tr('展开下级结果') : tr('收起下级结果');
        card.append(toggle);
      }
    } else if (n.type === 'frame') {
      const head = el('div', 'frame-heading');
      head.append(el('h2', '', titleFor(n)), el('p', '', textFor(n)));
      card.append(head);
    } else if (flow && n.type === 'chat') {
      const c = chatMap.get(n.chatId),
        copy = cardCopy(n, h.annotation(n.chatId), c);
      card.classList.add('flow-card');
      card.dataset.chatId = n.chatId;
      const title = el('h2', 'work-title', copy.title);
      title.title = copy.title;
      const hit = query && h.hitsByChat.get(n.chatId)?.[0];
      if (hit) card.classList.add('search-hit');
      const result = button('', () => (hit ? onSelect(n.id) : onResults(n.id)), 'work-output');
      result.title = hit ? hit.snippet : copy.output + tr(' · 查看文件与结果');
      const label =
        hit?.index != null
          ? t('第 ' + (hit.index + 1) + ' 轮 · ', 'Turn ' + (hit.index + 1) + ' · ')
          : '';
      result.append(
        icon(hit ? 'search' : 'output'),
        el('span', '', hit ? label + shortMatch(hit) : copy.output),
      );
      card.append(title, result);
      const children = h.tree?.children.get(n.id);
      if (children?.length && !query) {
        const folded = Boolean(h.collapsed[n.id]);
        const toggle = button('', () => onToggle(n.id), 'fold-chat');
        toggle.setAttribute('aria-expanded', String(!folded));
        const label = t(
          (folded ? '展开' : '收起') + '「' + copy.title + '」的分支',
          (folded ? 'Expand ' : 'Collapse ') + copy.title,
        );
        toggle.setAttribute('aria-label', label);
        toggle.title = label;
        toggle.append(icon('down'), el('span', '', String(children.length)));
        title.classList.add('has-children');
        card.append(toggle);
      }
      const actions = el('div', 'card-actions');
      actions.append(
        iconButton('edit', tr('编辑备注'), () => onNote(n.id)),
        iconButton('plus', tr('新建关联聊天'), () => onNewChat(n.id)),
      );
      card.append(actions);
      if (n.note) {
        const note = button('', () => onNote(n.id), 'card-note');
        note.append(icon('edit'), el('span', '', n.note));
        note.title = n.note;
        card.append(note);
      }
      if (n.forkedFromId && !chatMap.has(n.forkedFromId)) {
        const source = button(tr('⑂ 分区外 Fork'), () => onTrace(n.id), 'outside-fork');
        source.title = tr('查看 Fork 来源');
        card.append(source);
      }
    } else {
      const badges = el('div', 'node-badges'),
        c = chatMap.get(n.chatId),
        fork = c?.forkedFromId || h.annotation(n.chatId)?.forkedFromId;
      badges.append(
        el(
          'span',
          '',
          n.type === 'turn'
            ? tr('对话轮次')
            : n.type === 'chat'
              ? statusNames[n.status || h.analysis(n.chatId)?.status] || tr('聊天')
              : { process: tr('步骤'), decision: tr('判断'), note: tr('文本') }[n.type],
        ),
      );
      if (n.type === 'chat') {
        const rounds = h.annotation(n.chatId)?.rounds || [],
          own = rounds.filter((r) => !r.inherited);
        const count = el(
          'span',
          'chat-round-count',
          rounds.length ? t(`${own.length} 轮新增`, `${own.length} new`) : tr('新聊天'),
        );
        count.title = t(
          `共 ${rounds.length} 轮，含 ${rounds.length - own.length} 轮继承历史`,
          `${rounds.length} turns, ${rounds.length - own.length} inherited`,
        );
        badges.append(count);
      }
      if (fork) {
        const b = el('span', 'fork-badge', '⑂ Fork');
        b.title = tr('继承自原聊天；仅表示来源，不代表方法依赖');
        badges.append(b);
      }
      if (n.type === 'chat' && onNewChat) {
        const create = iconButton('plus', tr('新建关联聊天'), () => onNewChat(n.id));
        create.classList.add('card-new-chat');
        badges.append(create);
      }
      card.append(badges, el('h2', 'node-title', titleFor(n)), el('p', 'node-summary', textFor(n)));
      if (n.type === 'chat' || n.type === 'turn') {
        const outputs = el('div', 'node-results');
        for (const r of resultsFor(n).slice(0, 2)) {
          const b = button('', () => onResults(n.id, r.label), 'node-result');
          b.append(icon(r.kind === 'code' ? 'copy' : 'external'), el('span', '', r.label));
          b.title = r.description || r.target;
          outputs.append(b);
        }
        if (!outputs.childNodes.length)
          outputs.append(
            button(
              n.type === 'turn' ? tr('查看本轮产出') : tr('查看逐轮流程'),
              () => onSelect(n.id),
              'node-result',
            ),
          );
        card.append(outputs);
      }
      if (n.type === 'chat' && c) {
        const original = el('div', 'node-original-title', c.title);
        original.title = t(`原聊天：${c.title}`, `Original chat · ${c.title}`);
        card.append(original);
        card.dataset.chatId = c.id;
      }
    }
    if (!['branch', 'frame'].includes(n.type)) {
      const port = button('', () => {}, 'connection-port');
      port.title = tr('拖到另一个节点以连接');
      port.setAttribute('aria-label', tr('连接节点'));
      port.append(el('span', '', '+'));
      card.append(port);
      port.onpointerdown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        connecting = { from: n.id, to: point(e) };
        port.setPointerCapture(e.pointerId);
        draw();
      };
      port.onpointermove = (e) => {
        if (connecting) {
          connecting.to = point(e);
          draw();
        }
      };
      port.onpointerup = (e) => {
        if (!connecting) return;
        const from = connecting.from;
        connecting = null;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-node-id]')
          ?.dataset.nodeId;
        const before = structuredClone(board);
        if (target && addEdge(board, from, target)) {
          draw();
          onCommit(before);
        } else draw();
      };
      port.onpointercancel = () => {
        connecting = null;
        draw();
      };
    }
    const resize = button('', () => {}, 'node-resize');
    resize.title = tr('调整大小');
    resize.setAttribute('aria-label', tr('调整节点大小'));
    card.append(resize);
    let sizeDrag;
    resize.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      sizeDrag = { x: e.clientX, y: e.clientY, w: n.w, h: n.h, before: structuredClone(board) };
      resize.setPointerCapture(e.pointerId);
    };
    resize.onpointermove = (e) => {
      if (!sizeDrag) return;
      n.w = Math.max(
        n.type === 'branch' ? 120 : n.type === 'frame' ? 200 : 180,
        sizeDrag.w + (e.clientX - sizeDrag.x) / api.camera.scale,
      );
      n.h = Math.max(
        n.type === 'branch'
          ? 60
          : n.type === 'frame'
            ? 100
            : flow && n.type === 'chat'
              ? n.note
                ? 96
                : 70
              : 120,
        sizeDrag.h + (e.clientY - sizeDrag.y) / api.camera.scale,
      );
      place(n, card);
      draw();
    };
    resize.onpointerup = () => {
      if (!sizeDrag) return;
      n.manual = true;
      n.positionManual = true;
      const before = sizeDrag.before;
      sizeDrag = null;
      onCommit(before);
    };
    resize.onpointercancel = () => {
      if (sizeDrag) {
        n.w = sizeDrag.w;
        n.h = sizeDrag.h;
        sizeDrag = null;
        place(n, card);
        draw();
      }
    };
  }
  function pathFor(a, b, route, hierarchy = false, result = false) {
    const dx = b.x + b.w / 2 - a.x - a.w / 2,
      dy = b.y + b.h / 2 - a.y - a.h / 2,
      vertical = !hierarchy && Math.abs(dy) > Math.abs(dx);
    // Evidence links between methods in one column run beside the cards instead
    // of passing behind intermediate methods and hiding their arrow or label.
    if (result && route === 'curve' && Math.abs(dx) < 80 && Math.abs(dy) > Math.max(a.h, b.h)) {
      const side = a.treeSide < 0 ? -1 : 1,
        x1 = a.x + (side > 0 ? a.w : 0),
        x2 = b.x + (side > 0 ? b.w : 0),
        y1 = a.y + a.h * 0.8,
        y2 = b.y + b.h * 0.8;
      const rail = side > 0 ? Math.max(x1, x2) + 40 : Math.min(x1, x2) - 40,
        turn = side * 18,
        down = Math.sign(dy) * 18;
      return {
        d: `M${x1} ${y1} H${rail - turn} Q${rail} ${y1} ${rail} ${y1 + down} V${y2 - down} Q${rail} ${y2} ${rail - turn} ${y2} H${x2}`,
        mx: rail,
        my: (y1 + y2) / 2,
      };
    }
    let x1, y1, x2, y2;
    if (vertical) {
      x1 = a.x + a.w / 2;
      y1 = a.y + (dy >= 0 ? a.h : 0);
      x2 = b.x + b.w / 2;
      y2 = b.y + (dy >= 0 ? 0 : b.h);
    } else {
      x1 = a.x + (dx >= 0 ? a.w : 0);
      y1 = a.y + a.h / 2;
      x2 = b.x + (dx >= 0 ? 0 : b.w);
      y2 = b.y + b.h / 2;
    }
    const mx = (x1 + x2) / 2,
      my = (y1 + y2) / 2;
    const d =
      route === 'straight'
        ? `M${x1} ${y1} L${x2} ${y2}`
        : route === 'curve'
          ? vertical
            ? `M${x1} ${y1} C${x1} ${my},${x2} ${my},${x2} ${y2}`
            : `M${x1} ${y1} C${mx} ${y1},${mx} ${y2},${x2} ${y2}`
          : vertical
            ? `M${x1} ${y1} V${my} H${x2} V${y2}`
            : `M${x1} ${y1} H${mx} V${y2} H${x2}`;
    return { d, mx, my };
  }
  function draw() {
    svg.replaceChildren();
    const defs = sv('defs');
    for (const type of ['solid', 'open', 'diamond']) {
      const marker = sv('marker', {
        id: `arrow-${type}`,
        viewBox: '0 0 12 12',
        refX: 11,
        refY: 6,
        markerWidth: 9,
        markerHeight: 9,
        orient: 'auto-start-reverse',
        markerUnits: 'userSpaceOnUse',
      });
      marker.append(
        sv('path', {
          d:
            type === 'diamond'
              ? 'M1 6 6 1 11 6 6 11Z'
              : type === 'open'
                ? 'M2 1 11 6 2 11'
                : 'M1 1 11 6 1 11Z',
          class: `arrow-shape ${type}`,
        }),
      );
      defs.append(marker);
    }
    svg.append(defs);
    const edges = h.tree
      ? []
      : Object.values(board.edges).filter(
          (e) => !flow || board.nodes[e.from]?.type !== 'chat' || board.nodes[e.to]?.type !== 'chat',
        );
    if (flow) edges.push(...flow.edges);
    else if (board.showForks) {
      for (const c of chats) {
        const fork = c.forkedFromId || h.annotation(c.id)?.forkedFromId,
          from = Object.values(board.nodes).find((n) => n.type === 'chat' && n.chatId === fork),
          to = Object.values(board.nodes).find((n) => n.type === 'chat' && n.chatId === c.id);
        if (from && to)
          edges.push({
            id: `native-fork:${c.id}`,
            from: from.id,
            to: to.id,
            type: 'fork',
            route: 'curve',
            label: tr('Fork · 继承来源'),
            native: true,
          });
      }
    }
    const drawn = new Set();
    for (const edge of edges) {
      const hierarchy = edge.origin === 'outline';
      if (
        board.framework &&
        !hierarchy &&
        !edge.manual &&
        ['framework-model', 'semantic'].includes(edge.origin) &&
        !board.framework.showDependencies
      )
        continue;
      if (board.chatGraph && edge.origin === 'chat-model' && !board.chatGraph.showDependencies) continue;
      const from = hierarchy ? edge.from : visibleAncestor(board, edge.from, matches),
        to = hierarchy ? edge.to : visibleAncestor(board, edge.to, matches),
        a = board.nodes[from],
        b = board.nodes[to];
      if (!a || !b || a.id === b.id || !nodes.has(a.id) || !nodes.has(b.id)) continue;
      const pair = `${from}|${to}|${edge.type}|${localizedBoardText(edge, 'label')}`;
      if (drawn.has(pair)) continue;
      drawn.add(pair);
      const trace = Boolean(edge.records),
        result = ['framework-model', 'chat-model'].includes(edge.origin);
      const rail = narrow && trace && edge.primary && b.y >= a.y + a.h && b.x > a.x;
      const { d, mx, my } = rail
        ? {
            d: `M${a.x + 4} ${a.y + a.h} V${b.y + b.h / 2 - 5} Q${a.x + 4} ${b.y + b.h / 2} ${a.x + 9} ${b.y + b.h / 2} H${b.x}`,
            mx: b.x + 1,
            my: b.y + 1,
          }
        : pathFor(
            a,
            b,
            edge.route,
            hierarchy || (trace && edge.primary),
            result || (trace && !edge.primary),
          );
      const path = sv('path', {
        d,
        class: `edge edge-${edge.type}${hierarchy ? ' edge-outline' : ''}${result ? ' edge-result' : ''}${trace ? ' section-edge' : ''}${edge.membership ? ' section-link' : ''}${edge.fork ? ' fork-source' : ''}`,
      });
      path.dataset.edgeId = edge.id;
      path.dataset.from = from;
      path.dataset.to = to;
      if (edge.fork) path.dataset.fork = 'true';
      const description = sv('title');
      description.textContent = hierarchy
        ? tr('主题归属')
        : edge.explanation || localizedBoardText(edge, 'label') || tr('流程关系');
      path.append(description);
      if (hierarchy) path.setAttribute('marker-end', 'url(#arrow-open)');
      if (edge.type !== 'contains')
        path.setAttribute(
          'marker-end',
          `url(#arrow-${edge.type === 'depends' ? 'diamond' : edge.type === 'reference' ? 'open' : 'solid'})`,
        );
      if (edge.type === 'related') path.setAttribute('marker-start', 'url(#arrow-solid)');
      svg.append(path);
      if (edge.membership || edge.type === 'fork') path.setAttribute('marker-end', 'url(#arrow-open)');
      const hit = sv('path', { d, class: 'edge-hit' });
      hit.dataset.edgeId = edge.id;
      const tooltip = sv('title');
      tooltip.textContent = hierarchy
        ? tr('主题归属')
        : localizedBoardText(edge, 'label') || edge.explanation || tr('流程关系');
      hit.append(tooltip);
      hit.onpointerdown = (e) => e.stopPropagation();
      hit.onclick = (e) => {
        e.stopPropagation();
        if (hierarchy) onSelect(to);
        else if (!edge.native) onEdge(edge.id, e);
      };
      hit.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (hierarchy) onContext(to, e);
        else if (!edge.native) onEdge(edge.id, e);
      };
      svg.append(hit);
      if (trace) {
        const open = () => {
          const manual = edge.records.find((e) => e.origin === 'manual');
          if (manual) onEdge(manual.id);
          else if (edge.membership) onSelect(SECTION_START);
          else onTrace(to);
        };
        hit.onclick = (e) => {
          e.stopPropagation();
          open();
        };
        hit.oncontextmenu = (e) => {
          e.preventDefault();
          e.stopPropagation();
          open();
        };
      }
      const label = edge.membership
        ? ''
        : localizedBoardText(edge, 'label') ||
          { depends: tr('依赖'), reference: tr('参考'), related: tr('关联') }[edge.type];
      if (label) {
        const across = trace && b.x >= a.x + a.w;
        const textNode = sv('text', {
          x: across ? b.x - 10 : mx,
          y: across ? b.y + b.h / 2 - 9 : my - 9,
          'text-anchor': rail ? 'start' : across ? 'end' : 'middle',
          class: `edge-label${result ? ' result-label' : ''}${trace ? ' flow-label' : ''}`,
        });
        textNode.textContent = h.tree && label.length > 11 ? label.slice(0, 10) + '…' : label;
        svg.append(textNode);
      }
    }
    if (connecting) {
      const a = board.nodes[connecting.from],
        p = connecting.to;
      svg.append(
        sv('path', { d: `M${a.x + a.w} ${a.y + a.h / 2} L${p.x} ${p.y}`, class: 'edge edge-reference' }),
      );
    }
  }
  draw();
  viewport.append(world);
  content.append(viewport);
  viewport.oncontextmenu = (e) => {
    if (e.target.closest('[data-node-id],.canvas-controls,.popover,.edge-hit')) return;
    e.preventDefault();
    onBlank(point(e), e);
  };
  viewport.addEventListener('dblclick', (e) => {
    if (!e.target.closest('[data-node-id],button,.popover,.edge-hit')) onAdd('process', point(e));
  });
  const controls = el('div', 'canvas-controls bottom-right'),
    zoomLabel = button('100%', () => api.zoom(1), 'zoom-label');
  zoomLabel.setAttribute('aria-label', tr('恢复 100% 缩放'));
  controls.append(
    iconButton('minus', tr('缩小'), () => api.zoom(api.camera.scale / 1.2)),
    zoomLabel,
    iconButton('plus', tr('放大'), () => api.zoom(api.camera.scale * 1.2)),
    iconButton('fit', tr('适应画布 (F)'), () => api.fit()),
  );
  const tools = el('div', 'canvas-controls bottom-left'),
    pointer = iconButton('pointer', tr('选择 / 移动节点'), () => {
      api.setHand(false);
      pointer.classList.add('active');
      hand.classList.remove('active');
    }),
    hand = iconButton('hand', tr('移动画布'), () => {
      api.setHand(true);
      hand.classList.add('active');
      pointer.classList.remove('active');
    });
  pointer.classList.add('active');
  tools.append(
    pointer,
    hand,
    iconButton('plus', tr('添加画布元素'), (e) =>
      onBlank(
        screenToWorld(api.camera, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 }),
        e,
      ),
    ),
  );
  if (board.framework || board.chatGraph)
    tools.append(iconButton('tree', board.chatGraph ? tr('聊天布局') : tr('结构图布局'), onLayout));
  tools.append(
    iconButton('info', tr('画布操作说明'), () =>
      onStatus(
        board.chatGraph
          ? tr('每卡对应一个聊天 · 点击查看逐轮摘要与文件 · 右键编辑 · 拖空白平移')
          : tr('主干表示主题归属 · 分支数字可展开结果 · 拖空白平移 · 滚轮缩放 · 右键编辑'),
      ),
    ),
  );
  if (
    h.tree &&
    !query &&
    [...h.tree.children].some(([id, items]) => id !== SECTION_START && items.length)
  ) {
    const folded = Object.keys(h.collapsed).some(
      (id) => h.tree.children.get(id)?.length && h.collapsed[id],
    );
    const buttonText = folded ? t('展开全部', 'Expand all') : t('只看主干', 'Top level');
    tools.append(button(buttonText, () => h.foldAll(!folded), 'tree-fold-all'));
  }
  const status = el('div', 'canvas-status');
  status.id = 'status';
  status.setAttribute('role', 'status');
  viewport.append(tools, controls, status);
  api = createViewport({
    element: viewport,
    world,
    initial,
    readVertically: narrow,
    fitInitially: Boolean(board.framework || board.chatGraph),
    treeRoot: h.tree && board.nodes[SECTION_START],
    bounds: () =>
      [...nodes.keys()].map((id) => {
        const n = board.nodes[id];
        return { x: n.x, y: n.y, width: n.w, height: n.h };
      }),
    onView: (c) => {
      zoomLabel.textContent = `${Math.round(c.scale * 100)}%`;
      onView(c);
    },
    onMove: (id, p) => {
      dragBefore ||= structuredClone(board);
      const n = board.nodes[id],
        old = dragBefore.nodes[id],
        dx = p.x - old.x,
        dy = p.y - old.y;
      n.x = p.x;
      n.y = p.y;
      place(n, nodes.get(id));
      for (const cid of descendants(board, id)) {
        const c = board.nodes[cid],
          start = dragBefore.nodes[cid];
        c.x = start.x + dx;
        c.y = start.y + dy;
        if (nodes.has(cid)) place(c, nodes.get(cid));
      }
      draw();
    },
    onCommit: (id, p, start) => {
      const before = dragBefore;
      dragBefore = null;
      if (!before || Math.hypot(p.x - start.x, p.y - start.y) < 0.01) return;
      const n = board.nodes[id];
      n.manual = true;
      n.positionManual = true;
      if (n.type === 'branch')
        for (const child of descendants(board, id))
          if (nodes.has(child)) board.nodes[child].positionManual = true;
      if (n.type !== 'frame' && n.type !== 'branch') {
        const group = Object.values(board.nodes)
          .filter(
            (g) =>
              g.type === 'frame' &&
              n.x + n.w / 2 > g.x &&
              n.x + n.w / 2 < g.x + g.w &&
              n.y + n.h / 2 > g.y + 50 &&
              n.y + n.h / 2 < g.y + g.h,
          )
          .sort((a, b) => a.w * a.h - b.w * b.h)[0];
        if (group) n.groupId = group.id;
        else delete n.groupId;
      }
      onCommit(before);
    },
    onSelect,
    onOpen,
  });
  return {
    ...api,
    get camera() {
      return api.camera;
    },
    rectFor(id) {
      const n = board.nodes[id];
      return n ? { x: n.x, y: n.y, width: n.w, height: n.h } : null;
    },
    center: () =>
      screenToWorld(api.camera, { x: viewport.clientWidth / 2, y: viewport.clientHeight / 2 }),
    select: (id) => {
      for (const [key, n] of nodes) n.classList.toggle('selected', key === id);
    },
  };
}
