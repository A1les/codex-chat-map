// The opening GIF is an illustration based on the same graph as the interactive example.
import { robotProject } from '../examples/robot.mjs';
import { treeProjection, SECTION_START, cardCopy } from '../src/section-flow.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const W = 1136,
  H = 672;
export async function recordIntro(browser, lang, out) {
  const zh = lang === 'zh';
  const demo = robotProject(lang);
  const { view, graph } = treeProjection(demo.layout.boards[demo.chats[0].sectionKey]);
  const section = view.nodes[SECTION_START];
  // Fictional sidebar captions in the film. The branch IDs, structure, titles, results and fork come from the offline demo.
  const old = zh
    ? [
        '小车风扇异响',
        '相机识别红蓝积木',
        '相机识别红蓝积木 (2)',
        '相机识别红蓝积木 (3)',
        '机械臂抓取调试',
        '机械臂抓取调试 (2)',
        '整理一下演示',
        '机械臂测试方案',
        '再试一次',
        '机械臂测试方案 (2)',
        '小车手柄选型',
      ]
    : [
        'Fan noise',
        'Detect colored blocks',
        'Detect colored blocks (2)',
        'Detect colored blocks (3)',
        'Gripper setup',
        'Gripper setup (2)',
        'Recap the demo',
        'Robot test plan',
        'Try again',
        'Robot test plan (2)',
        'Gamepad options',
      ];
  const rows = demo.chats.map((c, i) => {
    const node = view.nodes['chat:' + c.id],
      e = graph.edges.find((e) => e.to === node.id);
    let depth = 1;
    for (let id = e.from; id !== SECTION_START; id = graph.parents.get(id)) depth++;
    const copy = cardCopy(node, demo.layout.annotations[c.id], c);
    return {
      id: c.id,
      name: copy.title,
      result: copy.output,
      old: old[i],
      note: node.note,
      count: graph.children.get(node.id).length,
      depth,
      cy: node.y + node.h / 2,
      parent: e.from === SECTION_START ? 'root' : e.from.slice(5),
      kind: e.type,
      label: e.label,
      fork: e.fork,
    };
  });
  assert.equal(rows.length, 11);
  assert.equal(new Set(rows.map((n) => n.id)).size, 11);
  assert.equal(rows.filter((n) => n.fork).length, 1);
  assert.equal(rows.filter((n) => n.depth === 1).length, 5);
  const data = { zh, section: section.title, caption: section.text, rows, W, H };
  fs.mkdirSync(out, { recursive: true });
  const p = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    offline: true,
  });
  try {
    await p.setContent('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    await p.addStyleTag({
      content: `
 *{box-sizing:border-box}html,body{width:100%;height:100%;padding:0;margin:0;overflow:hidden}
 body{background:#19191a;font-family:"Segoe UI","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased;color:#f5f5f5;font-variant-numeric:tabular-nums}
 #sidebar{position:absolute;inset:0 auto 0 0;width:408px;background:#202021;border-right:1px solid #353536}
 #question{position:absolute;left:484px;top:237px}
 #question small{font-size:19px;line-height:28px;color:#adadaf;display:block}
 #question h1{font-weight:600;font-size:35px;line-height:1.25;letter-spacing:-.7px;margin:13px 0 32px}
 #go{height:50px;display:flex;width:max-content;align-items:center;gap:16px;font:600 18px/1.2 "Segoe UI","Microsoft YaHei",sans-serif;border:0;border-radius:12px;padding:0 21px;background:#ededee;color:#151516}
 svg{position:absolute;inset:0;overflow:visible}#go svg,.chevron{position:static}
 .node{position:absolute;white-space:nowrap;border-radius:12px}
 .face{position:absolute;inset:0;border-radius:inherit;border:1.4px solid #464649;background:#242426}
 .node.root .face{border-color:#99999d;background:#28282a}
 .title,.old,.detail,.count,.note{position:absolute;white-space:nowrap;line-height:1.22}
 .title,.old,.detail,.note{left:15px}
 .old{color:#d7d7da;font-weight:400;display:flex;align-items:center;gap:10px}
 .title{font-weight:600;font-size:17px;top:11px;color:#f6f6f7}
 .detail{font-size:15px;top:39px;color:#c0c0c5}
 .hook{margin-right:7px;color:#9c9ca3}
 .count{right:12px;top:10px;display:flex;align-items:center;gap:4px;font-size:14px;color:#bebec3;border-radius:6px;background:#323234;padding:3px 7px}
 .note{font-size:14px;color:#b6b6ba;top:63px;border-top:1px solid #3e3e40;padding-top:5px;right:15px}
 .root .title{font-size:20px;top:16px}
 .root .old{color:#a2a2a7;font-weight:600}
 .root .detail{top:47px}
 .root .note{top:71px;border:0;padding:0;color:#b5b5ba;font-size:15px}
 .lineLabel{position:absolute;color:#bcbcc1;white-space:nowrap;font-size:14px;line-height:18px}
 #pointer{position:absolute;width:25px;height:30px;filter:drop-shadow(0 1px 2px #0009)}
 #circle{position:absolute;transform:translate(-50%,-50%);border:2px solid #a9caff;border-radius:50%;background:#a9caff30}
 `,
    });
    await p.evaluate(({ zh, section, caption, rows, W, H }) => {
      const el = (tag, cls, text, parent = document.body) => {
        const e = document.createElement(tag);
        e.className = cls || '';
        if (text) e.textContent = text;
        parent.append(e);
        return e;
      };
      const svg = (name, attrs, par) => {
        const e = document.createElementNS('http://www.w3.org/2000/svg', name);
        Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
        par.append(e);
        return e;
      };
      const chevron = (el, size = 13) => {
        const q = svg('svg', { class: 'chevron', viewBox: '0 0 16 16', width: size, height: size }, el);
        svg(
          'path',
          {
            d: 'M3 6l5 5 5-5',
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': '1.6',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          },
          q,
        );
      };
      const aside = el('div');
      aside.id = 'sidebar';
      const question = el('div');
      question.id = 'question';
      el('small', '', zh ? '聊天地图   ·   11 个聊天' : 'Chat Map   ·   11 chats', question);
      el('h1', '', zh ? '这些聊天之间有什么联系？' : 'Which chats build on each other?', question);
      const go = el('button', '', zh ? '查看分区结构' : 'View the project tree', question);
      go.id = 'go';
      const arrow = svg('svg', { width: 21, height: 21, viewBox: '0 0 24 24' }, go);
      svg(
        'path',
        {
          d: 'M3 12H21M14 5l7 7-7 7',
          stroke: 'currentColor',
          'stroke-width': 1.75,
          fill: 'none',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        arrow,
      );
      const plane = svg('svg', { width: W, height: H }, document.body);
      const max = Math.max(...rows.map((n) => n.cy)),
        min = Math.min(...rows.map((n) => n.cy));
      const root = {
        id: 'root',
        name: section,
        old: section,
        result: caption,
        count: 0,
        depth: 0,
        cy: (max + min) / 2,
        note: zh ? '11 个聊天' : '11 chats',
      };
      const list = [root, ...rows],
        dict = new Map();
      for (const [i, n] of list.entries()) {
        n.x = [21, 275, 577, 879][n.depth];
        n.y = 62 + ((H - 124) * (n.cy - min)) / (max - min);
        n.w = n.depth ? 236 : 181;
        n.h = !n.depth ? 106 : n.note ? 94 : 70;
        n.sy = 57 + 50 * i;
        dict.set(n.id, n);
        const card = el('div', 'node ' + (n.depth ? '' : 'root'));
        card.dataset.chat = n.id;
        const face = el('div', 'face', '', card);
        const old = el('div', 'old', n.old, card);
        if (!n.depth) chevron(old, 19);
        const title = el('div', 'title', n.name, card);
        const detail = el('div', 'detail', n.result, card);
        if (n.depth) {
          const hook = el('span', 'hook', '↳', detail);
          detail.prepend(hook);
        }
        if (n.note) n.noteLabel = el('div', 'note', n.note, card);
        if (n.count) {
          const badge = el('div', 'count', '', card);
          chevron(badge, 12);
          badge.append(String(n.count));
          n.badge = badge;
        }
        Object.assign(n, { face, card, title, oldLabel: old, detail });
        const maxWidth = n.w - (n.count ? 74 : 28);
        for (let s = n.depth ? 17 : 20; title.offsetWidth > maxWidth && s > 13; ) {
          s -= 0.5;
          title.style.fontSize = s + 'px';
        }
        for (let s = 15; detail.offsetWidth > n.w - 27 && s > 12; ) {
          s -= 0.5;
          detail.style.fontSize = s + 'px';
        }
        if (title.offsetWidth > maxWidth || detail.offsetWidth > n.w - 26)
          throw Error(n.id + ' overflows');
      }
      for (const n of rows) {
        const parent = dict.get(n.parent);
        const x = parent.x + parent.w,
          y = parent.y,
          a = n.x - 3,
          b = n.y,
          d = (a - x) * 0.53;
        const line = svg(
          'path',
          {
            d:
              'M' + x + ' ' + y + ' C' + (x + d) + ' ' + y + ' ' + (a - d) + ' ' + b + ' ' + a + ' ' + b,
            fill: 'none',
            stroke: n.fork ? '#78b6ff' : '#96969d',
            'stroke-width': n.fork ? 2 : 1.5,
          },
          plane,
        );
        const len = line.getTotalLength();
        const head = svg(
          'path',
          {
            d: n.kind === 'depends' ? 'M-10 0 -5 -4 0 0 -5 4Z' : 'M-7 -4.5 0 0 -7 4.5',
            stroke: n.fork ? '#78b6ff' : '#aaaab0',
            'stroke-width': 1.5,
            'stroke-linejoin': 'round',
            'stroke-linecap': 'round',
            fill: n.kind === 'flow' ? '#aaaab0' : '#19191a',
            transform: 'translate(' + a + ' ' + b + ')',
          },
          plane,
        );
        if (n.depth > 1) {
          const label = el(
            'div',
            'lineLabel',
            n.fork ? '⑂ Fork' : !zh && n.id === 'target' ? 'Target' : n.label,
          );
          label.style.top = (b > y ? b + 4 : b - 26) + 'px';
          label.style.left = a - label.offsetWidth - 5 + 'px';
          if (n.fork) label.style.color = '#8cbdff';
          n.labelEl = label;
        }
        Object.assign(n, { line, head, len });
      }
      const pointer = el('div');
      pointer.id = 'pointer';
      pointer.innerHTML =
        '<svg width="25" height="30" viewBox="0 0 26 30"><path d="M3 2L4 23L10 17L15 27L20 25L15 16L24 16Z" fill="white" stroke="#171820" stroke-width="1.65" stroke-linejoin="round"/></svg>';
      const circle = el('div');
      circle.id = 'circle';
      const clamp = (v) => Math.max(0, Math.min(1, v)),
        s = (a, b, t) => {
          const v = clamp((t - a) / (b - a));
          return v * v * (3 - 2 * v);
        },
        mix = (a, b, u) => a + (b - a) * u;
      const btn = go.getBoundingClientRect();
      const x0 = btn.right - 28,
        y0 = btn.y + btn.height / 2;
      window.frame = (t) => {
        const move = s(1.14, 1.91, t);
        const x = mix(x0 + 174, x0, move),
          y = mix(y0 + 84, y0, move) - Math.sin(move * Math.PI) * 22;
        Object.assign(pointer.style, {
          left: x - 3 + 'px',
          top: y - 3 + 'px',
          opacity: s(1.05, 1.29, t) * (1 - s(2.14, 2.36, t)),
        });
        const r = s(2.03, 2.42, t);
        Object.assign(circle.style, {
          left: x0 + 'px',
          top: y0 + 'px',
          opacity: t < 2.03 ? 0 : 1 - r,
          width: 18 + 65 * r + 'px',
          height: 18 + 65 * r + 'px',
        });
        go.style.background = t >= 2.02 && t < 2.17 ? '#bbbbbe' : move > 0.87 ? 'white' : '#ededee';
        question.style.opacity = 1 - s(2.08, 2.36, t);
        aside.style.opacity = 1 - s(2.1, 2.54, t);
        for (const [i, n] of list.entries()) {
          const root = n.id === 'root';
          const delay = 0.04 * n.depth + 0.012 * i;
          const horizontal = s(2.22 + delay, 3.05 + delay, t);
          const vertical = root ? s(2.83, 3.5, t) : s(2.57 + delay, 3.52 + delay, t);
          const box = s(3.18 + delay, 3.69 + delay, t);
          const change = 4.35 + 0.115 * n.depth + 0.014 * i;
          const old = 1 - s(change, change + 0.19, t),
            now = s(change + 0.11, change + 0.38, t),
            result = s(change + 0.25, change + 0.54, t);
          const left = mix(21, n.x, horizontal),
            center = mix(n.sy, n.y, vertical);
          const height = mix(42, n.h, box);
          const track = n.id === 'stack' ? s(1.4, 1.85, t) * (1 - s(5.68, 6.14, t)) : 0;
          const highlight =
            s(6.3 + (n.depth - 1) * 0.42, 6.63 + (n.depth - 1) * 0.42, t) * (1 - s(8.7, 9.14, t));
          const focus = ['grip', 'stack', 'guide'].includes(n.id) ? highlight : 0;
          Object.assign(n.card.style, {
            left: left + 'px',
            top: center - height / 2 + 'px',
            width: n.w + 'px',
            height: height + 'px',
          });
          n.face.style.opacity = Math.max(box, track * 0.95);
          if (root) n.oldLabel.lastChild.style.opacity = 1 - horizontal;
          if (!root) {
            const h = Math.max(track, focus * 0.84);
            n.face.style.background =
              'rgb(' + [36, 36 + Math.round(12 * h), 38 + Math.round(25 * h)].join(',') + ')';
            n.face.style.borderColor =
              'rgb(' +
              [70 + Math.round(45 * h), 70 + Math.round(100 * h), 73 + Math.round(165 * h)].join(',') +
              ')';
          }
          const size = mix(21, root ? 20 : 17, horizontal);
          Object.assign(n.oldLabel.style, {
            opacity: old,
            fontSize: size + 'px',
            top: height / 2 - size * 0.61 - 5 * (1 - old) + 'px',
            color: track > 0.1 ? '#dceeff' : root ? '#a2a2a7' : '#d7d7da',
          });
          n.title.style.opacity = now;
          n.title.style.transform = 'translateY(' + 5 * (1 - now) + 'px)';
          n.detail.style.opacity = result;
          if (n.badge) n.badge.style.opacity = result;
          if (n.noteLabel) n.noteLabel.style.opacity = result;
          if (n.line) {
            const progress = s(3.43 + (n.depth - 1) * 0.19, 3.9 + (n.depth - 1) * 0.19, t);
            n.line.style.strokeDasharray =
              n.fork && progress === 1 ? '6 5' : n.len * progress + ' ' + (n.len + 2);
            n.line.style.opacity = progress > 0 ? 1 : 0;
            n.head.style.opacity = s(0.92, 1, progress);
            if (n.labelEl) n.labelEl.style.opacity = n.fork ? progress : result;
            if (n.id === 'guide') {
              n.line.style.stroke = focus > 0.1 ? '#8cbdff' : '#96969d';
              n.head.style.stroke = n.line.style.stroke;
            }
          }
        }
      };
      window.frame(0);
    }, data);
    await p.evaluate(() => document.fonts.ready);
    const rate = 20;
    const frames = Array.from({ length: 204 }, (_, i) => i);
    let pic;
    for (const i of frames) {
      const frozen =
        (i > 0 && i < 21) ||
        (i > 87 && i < 91) ||
        (i > 112 && i < 114) ||
        (i > 123 && i < 126) ||
        (i > 151 && i < 174) ||
        i > 184;
      if (!frozen) {
        await p.evaluate((t) => window.frame(t), i / rate);
        pic = await p.screenshot({ type: 'png', animations: 'disabled' });
      }
      fs.writeFileSync(path.join(out, String(i).padStart(4, '0') + '.png'), pic);
    }
    console.log(
      lang,
      frames.length,
      'frames,',
      rows.length,
      'chats,',
      rows.filter((r) => r.fork).length,
      'fork',
    );
  } finally {
    await p.close();
  }
}
