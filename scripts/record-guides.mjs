// Record the walkthroughs against the offline demo. No Codex profile or model is used.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)(process.env.CHAT_MAP_PLAYWRIGHT || 'playwright');
const demo = resolve('output/chat-map-demo.html');
const out = resolve('docs/guides');
const scratch = resolve('output/playwright');
mkdirSync(out, { recursive: true });
mkdirSync(scratch, { recursive: true });
const W = 1200,
  H = 790,
  bar = 40;

function encode(dir, dest, fps = 14) {
  const run = (args) => {
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
    if (r.error) throw r.error;
    assert.equal(r.status, 0, 'FFmpeg failed');
  };
  const frames = ['-framerate', String(fps), '-i', join(dir, '%04d.png')],
    palette = join(dir, 'palette.png');
  run([...frames, '-vf', 'palettegen=stats_mode=full', '-frames:v', '1', palette]);
  run([
    ...frames,
    '-i',
    palette,
    '-lavfi',
    'paletteuse=dither=none:diff_mode=rectangle',
    '-loop',
    '0',
    dest,
  ]);
  assert.equal(readFileSync(dest).subarray(0, 6).toString(), 'GIF89a');
}

async function record(browser, lang, topic, scenario) {
  const dir = mkdtempSync(join(scratch, topic + '-' + lang + '-'));
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1.25,
    reducedMotion: 'reduce',
    offline: true,
  });
  try {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('Unexpected network request');
    });
    page.setDefaultTimeout(6000);
    const t = (en, zh) => (lang === 'zh' ? zh : en);
    const url = pathToFileURL(demo);
    url.searchParams.set('lang', lang);
    url.searchParams.set('theme', 'dark');
    await page.goto(url.href);
    const f = page.frameLocator('iframe');
    const q = (s) => f.locator(s);
    const card = (id) => q('[data-chat-id="' + id + '"]');
    const title = (id) => card(id).locator('.work-title');
    const pane = (i) => q('.panel-tabs button').nth(i);
    const tab = (v) => q('[data-view="' + v + '"]');
    const menu = (en, zh) => q('.context-menu button').filter({ hasText: t(en, zh) });
    const close = q('.inspector-header button').last();
    const edge = (a, b) => q('path.section-edge[data-from="chat:' + a + '"][data-to="chat:' + b + '"]');
    await title('stack').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await q('.flow-card').count(), 11);
    let caption = '',
      idx = 0;
    let mouse = { x: 350, y: 392 },
      view = { x: W / 2, y: (H + bar) / 2, k: 1 };
    const say = (en, zh) => {
      caption = t(en, zh);
    };
    // Draw just the bilingual captions and pointer on top of the browser frames.
    async function shot(count = 1, ripple = -1, show = true, still = null) {
      const png = still || (await page.screenshot({ animations: 'disabled' }));
      const frame = await page.evaluate(
        async ({ base64, caption, mouse, view, show, ripple, label, W, H, bar }) => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + base64;
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = 1104;
          canvas.height = 740;
          const c = canvas.getContext('2d', { alpha: false });
          const z = 1104 / W,
            top = 50,
            sw = W / view.k,
            sh = (H - bar) / view.k;
          const sx = Math.max(0, Math.min(W - sw, view.x - sw / 2)),
            sy = Math.max(bar, Math.min(H - sh, view.y - sh / 2));
          const scale = img.width / W;
          c.imageSmoothingQuality = 'high';
          c.fillStyle = '#1c1c1d';
          c.fillRect(0, 0, canvas.width, canvas.height);
          c.drawImage(
            img,
            sx * scale,
            sy * scale,
            sw * scale,
            sh * scale,
            0,
            top,
            canvas.width,
            canvas.height - top,
          );
          c.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
          c.fillStyle = '#a8b5c6';
          c.textBaseline = 'middle';
          c.fillText(label, 21, 25);
          const x = 39 + c.measureText(label).width;
          c.fillStyle = '#47474a';
          c.fillRect(x, 14, 1, 22);
          c.fillRect(0, 49, canvas.width, 1);
          c.font = '500 19px "Segoe UI", "Microsoft YaHei", sans-serif';
          c.fillStyle = '#f4f4f4';
          if (c.measureText(caption).width > canvas.width - x - 38)
            throw Error('Long caption ' + caption);
          c.fillText(caption, x + 18, 25);
          if (show) {
            c.translate((mouse.x - sx) * z * view.k, top + (mouse.y - sy) * z * view.k);
            if (ripple >= 0) {
              c.globalAlpha = 1 - ripple;
              c.beginPath();
              c.arc(0, 0, 6 + ripple * 27, 0, 2 * Math.PI);
              c.fillStyle = '#56afff48';
              c.fill();
              c.strokeStyle = '#83c9ff';
              c.lineWidth = 2;
              c.stroke();
              c.globalAlpha = 1;
            }
            c.fillStyle = '#fff';
            c.strokeStyle = '#142436';
            c.lineWidth = 1.65;
            c.lineJoin = 'round';
            const arrow = new Path2D('M0 0L1 21L7 15L12 24L16 22L12 13L21 13Z');
            c.fill(arrow);
            c.stroke(arrow);
          }
          return canvas.toDataURL().split(',')[1];
        },
        {
          base64: png.toString('base64'),
          caption,
          mouse,
          view,
          ripple,
          show,
          label: t('Chat Map · Demo', '聊天地图 · 演示'),
          W,
          H,
          bar,
        },
      );
      const data = Buffer.from(frame, 'base64');
      for (let j = 0; j < count; j++)
        writeFileSync(join(dir, String(idx++).padStart(4, '0') + '.png'), data);
    }
    const ease = (u) => u * u * (3 - 2 * u);
    async function hold(frames = 24) {
      await page.waitForTimeout(120);
      await shot(frames, -1, false);
    }
    async function zoom(x = W / 2, y = (H + bar) / 2, k = 1) {
      const from = view,
        still = await page.screenshot({ animations: 'disabled' });
      for (let i = 1; i <= 8; i++) {
        const v = ease(i / 8);
        view = {
          x: from.x + (x - from.x) * v,
          y: from.y + (y - from.y) * v,
          k: from.k + (k - from.k) * v,
        };
        await shot(1, -1, false, still);
      }
    }
    async function moveTo(x, y, n = 9, drag = false) {
      const start = mouse;
      for (let i = 1; i <= n; i++) {
        const u = i / n,
          v = ease(u);
        mouse = {
          x: start.x + (x - start.x) * v,
          y: start.y + (y - start.y) * v - (drag ? 0 : Math.sin(Math.PI * u) * 14),
        };
        await page.mouse.move(mouse.x, mouse.y);
        await shot();
      }
    }
    async function move(l, n = 9, fx = 0.5, fy = 0.5) {
      await l.waitFor({ state: 'visible' });
      const r = await l.boundingBox();
      const x = r.x + r.width * fx,
        y = r.y + r.height * fy;
      assert.ok(x > 0 && x < W && y >= bar && y < H, 'Off-screen ' + l + ' ' + x + ' ' + y);
      await moveTo(x, y, n);
    }
    async function click(l, button = 'left') {
      await move(l);
      await shot(1, 0);
      await page.mouse.click(mouse.x, mouse.y, { button });
      await page.waitForTimeout(240);
      for (const r of [0.2, 0.45, 0.68, 0.92]) await shot(1, r);
    }
    async function type(l, parts) {
      for (const value of parts) {
        await l.fill(value);
        await page.waitForTimeout(150);
        await shot(5, -1, false);
      }
    }
    async function drag(l, dx, dy) {
      await move(l);
      await page.mouse.down();
      await moveTo(mouse.x + dx, mouse.y + dy, 12, true);
      await page.mouse.up();
      await page.waitForTimeout(220);
    }
    await scenario({
      say,
      click,
      hold,
      zoom,
      move,
      moveTo,
      shot,
      drag,
      close,
      q,
      card,
      title,
      tab,
      pane,
      menu,
      edge,
      t,
      type,
      page,
    });
    assert.deepEqual(errors, []);
    const dest = join(out, topic + '-' + lang + '.gif');
    encode(dir, dest);
    console.log(topic, lang, idx, 'frames', statSync(dest).size, 'bytes', dir);
  } finally {
    await page.close();
  }
}
const guides = {
  async branches({ say, click, hold, zoom, q, card, title, tab, pane, edge }) {
    const fold = q('.tree-fold-all');
    say(
      'Start with the top level to see where each line of work began.',
      '点「只看主干」，先看分区里有哪些起点。',
    );
    await hold(15);
    await click(fold);
    assert.equal(await q('.flow-card').count(), 5);
    await hold(21);
    say(
      'Expand the gripper test, then follow the blue Fork to the stacking chat.',
      '展开「试抓红块」，沿蓝色 Fork 找到「调试积木叠放」，再展开一层。',
    );
    await click(card('grip').locator('.fold-chat'));
    await hold(14);
    await click(card('stack').locator('.fold-chat'));
    await title('guide').waitFor();
    assert.equal(await edge('grip', 'stack').getAttribute('data-fork'), 'true');
    await hold(23);
    say(
      'Switch to Graph to see inputs from other branches.',
      '切换到「关系图」，查看其他分支提供了哪些输入。',
    );
    await click(tab('graph'));
    await edge('target', 'stack').waitFor();
    await hold(22);
    await click(title('stack'));
    await click(pane(2));
    await q('.fork-parent').waitFor();
    say(
      'The fork came from the gripper test. The blue block position came from a different chat.',
      'Fork 来自试抓，蓝块中心的位置来自另一个聊天。',
    );
    await zoom(898, 284, 1.52);
    await hold(38);
  },
  async search({ say, click, hold, zoom, q, title, type, page, t }) {
    const search = q('input[type=search]');
    say(
      'How long did the red block take to lift? Search the section using two clues.',
      '抓起红块用了多久？在分区里搜「红块 耗时」。',
    );
    await hold(16);
    await click(search);
    await type(search, t(['red', 'red block', 'red block time'], ['红块', '红块 耗时']));
    assert.equal(await q('.search-hit').count(), 1);
    await hold(18);
    await click(title('timing'));
    assert.match(await q('.turn-match').innerText(), /1\.24/);
    say(
      'The second turn of “Try again” has the measurement and the CSV.',
      '在原名「再试一次」的第 2 轮里找到了耗时和计时表。',
    );
    await zoom(914, 266, 1.62);
    await hold(28);
    await zoom();
    await click(q('.match-file'));
    const preview = page.locator('#sample pre');
    assert.match(await preview.innerText(), /2\.40,3\.64,1\.24/);
    say(
      'The sample log records 1.24 seconds from gripper closure to lift-off.',
      '打开示例 CSV，夹爪开始闭合到红块离开台面用了 1.24 秒。',
    );
    await hold(29);
    await click(page.locator('#close-preview'));
    say(
      'Open the original turn to verify the timing rule and the answer.',
      '点「查看本轮原文」，核对当时的问题和计时范围。',
    );
    await click(q('.view-match'));
    await q('.matched-source').waitFor();
    assert.equal(await q('.matched-source').getAttribute('id'), 'source-round:timing-2');
    await hold(34);
  },
  async results({ say, click, hold, zoom, q, title, pane, drag, page, shot }) {
    say(
      'Open the stacking chat to inspect its three turns.',
      '点开「调试积木叠放」，右侧按轮次列出过程和交付物。',
    );
    await hold(17);
    await click(title('stack'));
    assert.equal(await q('.round-step').count(), 3);
    await drag(q('#inspector-splitter'), -120, 0);
    await hold(20);
    say(
      'Files & results keeps both attempts. Open the first image.',
      '切换到「文件与结果」，先看第一次放置的截图。',
    );
    await click(pane(1));
    await zoom(902, 372, 1.34);
    await hold(25);
    await zoom();
    await click(q('.result-card [title="demo/first-try.webp"]'));
    await page.locator('#sample img').waitFor();
    await page.locator('#sample img').evaluate((i) => i.decode());
    say(
      'The first attempt missed to the left. Compare it with the final replay.',
      '第一次红块落在蓝块左侧。关掉截图，打开最后的叠放回放。',
    );
    await hold(23);
    await click(page.locator('#close-preview'));
    await click(q('.result-card [title="demo/replay.html"]'));
    const video = page.locator('#sample video');
    await video.waitFor();
    await page.waitForFunction(() => document.querySelector('#sample video')?.readyState >= 2);
    say(
      'The replay shows the corrected placement. LanderPi simulation.',
      '最后的回放中，红块对准蓝块中心后放下。画面为 LanderPi 仿真。',
    );
    for (let i = 0; i <= 40; i++) {
      await video.evaluate(
        async (v, t) => {
          v.pause();
          if (Math.abs(v.currentTime - t) < 0.001) return;
          const done = new Promise((resolve) => v.addEventListener('seeked', resolve, { once: true }));
          v.currentTime = t;
          await done;
        },
        (i * 5.58) / 40,
      );
      await shot(1, -1, false);
    }
    await hold(24);
  },
  async model({ say, click, hold, zoom, q, t }) {
    say(
      'Choose the model used for summaries. The demo uses sample model names.',
      '打开「模型」，选择用于总结的模型。这里展示的是演示选项。',
    );
    await hold(17);
    await click(q('.model-button'));
    await zoom(895, 259, 1.65);
    await hold(20);
    const choice = q('.model-item[title="demo-detailed"]');
    await click(choice);
    await hold(15);
    assert.match(await q('.model-button').getAttribute('title'), /demo-detailed/);
    say(
      'Changing the model saves a preference. Choose Organize to start a job.',
      '切换模型只保存偏好。点「整理」才会启动本次分区总结。',
    );
    await zoom();
    await click(q('.organize-button'));
    await hold(23);
    say(
      'Open Overview to read the section summary and navigate the tree.',
      '点「概览」，查看分区主线，沿目录进入具体聊天。',
    );
    await click(q('.toolbar button').filter({ hasText: t('Overview', '概览') }));
    await q('.tree-outline .stage-chat').first().waitFor();
    await zoom(905, 292, 1.46);
    await hold(33);
    say(
      'The offline example uses prepared text and makes no model request.',
      '离线示例使用预设摘要，没有调用模型。',
    );
    await click(q('.stage-chat').filter({ hasText: t('Find both blocks', '识别红蓝积木') }));
    await q('.round-step').first().waitFor();
    await hold(24);
  },
  async parent({ say, hold, click, zoom, title, menu, q, close, edge, page }) {
    say(
      'Right-click the walkthrough card to change where it appears in the tree.',
      '右键「整理演示步骤」，调整它在树中的上级聊天。',
    );
    await hold(21);
    await click(title('guide'), 'right');
    await hold(18);
    await click(menu('Change parent', '调整上级'));
    const choose = q('.tree-editor select');
    await choose.waitFor();
    say(
      'Move the walkthrough under the gripper test. The original links stay intact.',
      '把演示步骤移到「试抓红块」下面。原聊天和原始连线都会保留。',
    );
    await zoom(595, 397, 1.52);
    await hold(15);
    await choose.selectOption('chat:grip');
    await hold(21);
    await click(q('.tree-editor .solid'));
    await zoom();
    await click(close);
    await edge('grip', 'guide').waitFor();
    await hold(21);
    say(
      'Undo the change to put the walkthrough back under the stacking chat.',
      '撤销这次调整，演示步骤回到「调试积木叠放」之后。',
    );
    await page.keyboard.press('Control+z');
    await edge('stack', 'guide').waitFor({ state: 'attached' });
    assert.equal(await edge('grip', 'guide').count(), 0);
    await hold(30);
  },
  async notes({ say, hold, click, zoom, title, card, menu, close, q, type, t }) {
    say(
      'Right-click the timing chat to leave yourself a reminder.',
      '右键「测量抓取耗时」，给这张卡片留个备注。',
    );
    await hold(20);
    await click(title('timing'), 'right');
    await hold(18);
    await click(menu('Edit note', '编辑备注'));
    const box = q('.note-editor textarea');
    await box.waitFor();
    const rect = await box.boundingBox();
    await zoom(rect.x + rect.width / 2, rect.y + rect.height / 2, 1.55);
    say(
      'Record the timing rule so it is visible the next time you open the tree.',
      '把计时口径直接写到卡片上，下次打开树就能看到。',
    );
    await type(
      box,
      t(['From closure', 'From closure to lift-off'], ['从夹爪闭合', '从夹爪闭合到离开台面']),
    );
    await hold(14);
    await click(q('.note-editor .solid'));
    await zoom();
    await click(close);
    const note = card('timing').locator('.card-note');
    await note.waitFor();
    const loc = await note.boundingBox();
    await zoom(loc.x, loc.y, 1.75);
    await hold(28);
    say(
      'Search for a word from the note to get back to this branch.',
      '搜索备注里的关键词，找到这条分支。',
    );
    await zoom();
    const search = q('input[type=search]');
    await click(search);
    await search.fill(t('From closure', '从夹爪闭合'));
    await card('timing').waitFor();
    assert.ok(await card('timing').evaluate((e) => e.classList.contains('search-hit')));
    await hold(29);
  },
  async canvas({ say, hold, click, move, moveTo, shot, title, card, q, page }) {
    const view = q('.canvas-viewport');
    const scale = async () => Number(await view.getAttribute('data-zoom'));
    const start = await scale();
    say(
      'Zoom at the pointer to read an outcome more closely.',
      '把指针放在「调试积木叠放」上，滚轮放大查看结果。',
    );
    await hold(16);
    await move(title('stack'));
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, -44);
      await page.waitForTimeout(68);
      await shot();
    }
    assert.ok((await scale()) > start);
    await hold(17);
    say('Drag empty space to pan across the branch.', '拖动空白处，向右查看这条分支的后续工作。');
    const before = Number(await view.getAttribute('data-pan-x'));
    const blank = await view.evaluate((v) => {
      const r = v.getBoundingClientRect();
      for (let y = r.y + 170; y < r.bottom - 145; y += 24) {
        for (let x = r.right - 200; x > r.right - 500; x -= 28) {
          const el = document.elementFromPoint(x, y);
          if (el && v.contains(el) && !el.closest('[data-node-id],.canvas-controls,button,.edge-hit'))
            return { x, y };
        }
      }
    });
    assert.ok(blank);
    await moveTo(blank.x, blank.y + bar);
    await page.mouse.down();
    await moveTo(blank.x - 340, blank.y + bar + 10, 14, true);
    await page.mouse.up();
    assert.ok(Number(await view.getAttribute('data-pan-x')) < before - 310);
    await hold(16);
    say(
      'Fit the whole section back into the window. The keyboard shortcut is F.',
      '点右下角的适应画布，或按 F，回到完整的分区树。',
    );
    await click(q('.bottom-right button').last());
    assert.ok(Math.abs((await scale()) - start) < 0.02);
    await hold(17);
    say(
      'Drag one card. The line follows it and the other chats stay in place.',
      '单独拖动一张卡片，连线跟着移动，其他聊天保持原位。',
    );
    const r = await card('guide').boundingBox();
    await move(title('guide'));
    await page.mouse.down();
    await moveTo(r.x + r.width / 2, r.y - 110, 14, true);
    await page.mouse.up();
    assert.ok((await card('guide').boundingBox()).y < r.y - 70);
    await hold(26);
  },
  async linked({ say, hold, click, zoom, q, title, menu, t, type, page }) {
    say(
      'Start a follow-up from the gripper test with New linked chat.',
      '从「试抓红块」继续，右键选择「新建关联聊天」。',
    );
    await hold(16);
    await click(title('grip'), 'right');
    await hold(20);
    await click(menu('New linked chat', '新建关联聊天'));
    const dialog = q('dialog.editor[open]');
    await dialog.waitFor();
    say(
      'Name a new test. It links to the earlier chat and starts with its own context.',
      '给新测试起名。它会连到上一个聊天，使用独立的上下文。',
    );
    await zoom(600, 406, 1.35);
    const name = t('Test grip force', '测试夹爪力度');
    await type(dialog.locator('input').first(), [t('Test', '测试'), name]);
    await hold(19);
    await click(dialog.locator('.solid'));
    await zoom();
    await page.locator('dialog[open]').waitFor();
    assert.equal(await page.locator('#subject').innerText(), name);
    say(
      'This is a local demo draft. The installed plugin opens a draft in Codex.',
      '这里是离线示例草稿。安装插件后，会打开 Codex 的新聊天输入框。',
    );
    await hold(25);
    await click(page.locator('#close-preview'));
    await click(q('.inspector-header button').last());
    await click(q('.bottom-right button').last());
    const newCard = q('.flow-card').filter({ hasText: name });
    await newCard.waitFor();
    const id = await newCard.getAttribute('data-chat-id');
    assert.equal(await q('path[data-from="chat:grip"][data-to="chat:' + id + '"]').count(), 1);
    say(
      'The new test sits next to the fork. Linking a chat and forking it are different actions.',
      '新测试与叠放分支并列。蓝色虚线标注的是原生 Fork。',
    );
    await zoom(635, 440, 1.48);
    await hold(30);
  },
  async turns({ say, hold, click, zoom, q, title, menu, tab, card }) {
    say(
      'Open a chat as a sequence of turns on the graph canvas.',
      '右键「调试积木叠放」，把逐轮流程展开到画布。',
    );
    await hold(17);
    await click(title('stack'), 'right');
    await hold(21);
    await click(menu('Expand turns on canvas', '展开逐轮流程到画布'));
    await q('[data-node-id="rounds:chat:stack"]').waitFor();
    assert.equal(await q('[data-node-id^="turn:chat:stack:"]').count(), 2);
    say(
      'Two new turns show the first attempt and the corrected replay.',
      '这次聊天新增了两轮，分别记录第一次尝试和修正后的回放。继承的对话保留在原处。',
    );
    await hold(35);
    say(
      'Return to Tree. The full chat still occupies just one card.',
      '切回树状图，整个聊天仍然只占一张卡片。',
    );
    await click(tab('canvas'));
    assert.equal(await card('stack').count(), 1);
    await hold(30);
  },
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-lcd-text', '--font-render-hinting=none'],
});
try {
  const topics = process.argv.slice(2);
  let failures = 0;
  for (const topic of topics.length ? topics : Object.keys(guides)) {
    if (topic === 'intro') {
      const { recordIntro } = await import('./record-intro.mjs');
      for (const lang of ['en', 'zh']) {
        const dir = mkdtempSync(join(scratch, 'intro-' + lang + '-'));
        await recordIntro(browser, lang, dir);
        encode(dir, resolve('docs', 'chat-map-' + lang + '.gif'), 20);
      }
      continue;
    }
    assert.ok(Object.hasOwn(guides, topic), 'Unknown guide ' + topic);
    const jobs = await Promise.allSettled(
      ['zh', 'en'].map((lang) => record(browser, lang, topic, guides[topic])),
    );
    for (const job of jobs)
      if (job.status === 'rejected') {
        console.error(topic, job.reason);
        failures++;
      }
  }
  if (failures) process.exitCode = 1;
} finally {
  await browser.close();
}
