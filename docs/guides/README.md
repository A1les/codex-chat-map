# Recording the demos · 重新录制演示

[English guide](../../README.md) · [中文说明](../../README.zh-CN.md)

The [intro animation](../../scripts/record-intro.mjs) illustrates the transition from a list to the tree using the example graph and fictional sidebar titles. The [nine feature recordings](../../scripts/record-guides.mjs) drive the offline HTML in Chrome with Playwright. The script adds captions and pointer highlights, then encodes looping GIFs with FFmpeg. The data and timing results are fictional. The stacking replay is a [LanderPi simulation](../../examples/media/NOTICE.md).

[开场动画](../../scripts/record-intro.mjs)用示例项目的树结构和虚构标题展示列表到树的过渡。[九项功能演示](../../scripts/record-guides.mjs)由 Playwright 操作 Chrome 中的离线版，叠加双语说明和鼠标提示，再用 FFmpeg 合成循环 GIF。聊天和计时数据均为虚构，叠放回放为 [LanderPi 仿真](../../examples/media/NOTICE.md)。

## Setup / 准备环境

Use Node.js 24+, Chrome, FFmpeg on your PATH and a font with Chinese glyphs. Install Playwright locally for recording only. Run these commands from the repository root. The recorder writes both languages. Use a separate checkout to keep your existing GIFs.

需要 Node.js 24 以上版本、Chrome、可从终端调用的 FFmpeg 和支持中文的字体。只在录制时需要额外安装 Playwright。在仓库根目录执行下列命令。录制会写入中英文两版，如需保留原图，请使用单独的工作副本。

```sh
npm ci --ignore-scripts
npm install --no-save --package-lock=false --ignore-scripts playwright
npm run demo:offline
node scripts/record-guides.mjs search
```

| Command after setup | Output | 生成内容 |
| --- | --- | --- |
| `node scripts/record-guides.mjs` | All nine feature pairs in `docs/guides/` | 全部九项功能的中英文演示 |
| `node scripts/record-guides.mjs intro` | Both `docs/chat-map-*.gif` files | 两版首页开场动画 |
| `node scripts/record-guides.mjs results branches` | Selected feature pairs | 只录制交付物与分支操作 |

Use any combination of `model`, `branches`, `results`, `search`, `turns`, `parent`, `notes`, `canvas`, `linked` and `intro`. The recorder checks the expected UI state before encoding. Intermediate PNGs stay in the ignored `output/playwright/` folder for review. The browser uses an offline context. No Codex login or model request is required.

可组合使用表中命令及上述功能名。脚本在编码前检查界面是否到达预期状态。中间帧保留在 Git 忽略的 `output/playwright/` 目录中，方便抽查。录制过程使用离线浏览器环境，无需登录 Codex 或调用模型。
