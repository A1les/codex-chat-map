# 聊天地图 · Chat Map for Codex

[English](README.md) · **简体中文**　|　[功能演示](#功能演示) · [下载插件](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) · [体验离线演示](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) · [版本发布](https://github.com/A1les/codex-chat-map/releases) · [AI 修复指南](#codex-更新后插件失效怎么办)

**把同一个 Codex 分区里的聊天列表展开成一棵树。** 一眼看清哪些工作前后相接，哪些同时进行，哪些是独立探索。

![机械臂小车分区的 11 条聊天从单列列表展开成树。「机械臂抓取调试 (2)」沿蓝色 Fork 连线落到「试抓红块」之后，卡片显示「调试积木叠放」。](docs/chat-map-zh.gif)

列表里的 **「机械臂抓取调试 (2)」** 到底做了什么？跟着动图里的蓝框看，这次聊天从「试抓红块」 Fork 出来，专门调试积木叠放。后续聊天又用叠放回放整理了演示步骤。

分区名是树根，每个聊天只出现一次。卡片上写明做了什么、留下了什么，点开可以查看逐轮对话和文件。Codex 里的原标题和聊天内容保持不变。

**开源与贡献**　[A1les](https://github.com/A1les) 发起项目、设计交互并维护版本。**OpenAI Codex** 作为 AI 编程助手承担主要开发工作，包括插件实现、自动化测试、双语文档和演示制作。[贡献说明](AUTHORS.md) · [MIT 许可](LICENSE) · [源码](src/) · [下载源码 ZIP](https://github.com/A1les/codex-chat-map/archive/refs/heads/main.zip)

## 功能演示

点开下方任一项，直接在本页观看操作。也可以[下载离线演示](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html)，在浏览器中跟着操作。

<details>
<summary><strong>01 · 选择模型，整理整个分区</strong></summary>

在 **模型** 中选好总结模型，点 **整理**，再打开 **概览**。先读分区主线，再沿目录点进「识别红蓝积木」，查看具体对话。切换模型只保存偏好，演示使用预设摘要。

![选择演示模型，点整理，从分区概览进入一条聊天](docs/guides/model-zh.gif)

</details>

<details>
<summary><strong>02 · 展开分支，区分 Fork 和跨分支引用</strong></summary>

点 **只看主干**，依次展开「试抓红块」和「调试积木叠放」。切到 **关系图**，点击叠放卡片的 **关系**。这里能看到聊天从哪里分叉，也能找到提供蓝块中心位置的另一个聊天。

![折叠分区再展开抓取分支，查看 Fork 来源和蓝块位置的来源](docs/guides/branches-zh.gif)

</details>

<details>
<summary><strong>03 · 查看逐轮摘要、截图和最终回放</strong></summary>

点「调试积木叠放」，拖动分隔线加宽右栏。**逐轮摘要** 记录每次尝试，**文件与结果** 里可以对照 `first-try.webp` 和 `replay.html`。第一次落点偏左，调整后红块落在蓝块上。

![加宽详情栏，打开第一次放置的截图和 LanderPi 仿真回放](docs/guides/results-zh.gif)

</details>

<details>
<summary><strong>04 · 只记得结果，如何找回原文和 CSV</strong></summary>

搜 `红块 耗时`，点高亮卡片。原名「再试一次」的第 2 轮记录了 **1.24 秒**。打开 `grip-times.csv` 核对起止时刻，再点 **查看本轮原文**。这里用的是另一次虚构试抓的计时数据。

![从红块耗时定位到试抓的第 2 轮原文及 CSV](docs/guides/search-zh.gif)

</details>

<details>
<summary><strong>05 · 把一条长聊天展开成逐轮流程</strong></summary>

右键「调试积木叠放」，点 **展开逐轮流程到画布**。关系图中能看到这条聊天新增的两轮。切回树状图，它仍是一张卡片。

![在关系图中展开两轮对话，再回到单张聊天卡片](docs/guides/turns-zh.gif)

</details>

<details>
<summary><strong>06 · 调整上级聊天，再撤销</strong></summary>

右键「整理演示步骤」，选择 **调整上级聊天…**，将它放到「试抓红块」下面。按 `Ctrl+Z` 撤销。也可以选择「自动判断」恢复自动布局中的上级。

![调整演示步骤的上级聊天并撤销](docs/guides/parent-zh.gif)

</details>

<details>
<summary><strong>07 · 在卡片上备注关键条件，用备注找回聊天</strong></summary>

右键「测量抓取耗时」，选 **编辑备注**，写下计时的起止条件。保存后直接在卡片上显示，分区搜索也能匹配这条备注。

![输入计时条件并搜索卡片备注](docs/guides/notes-zh.gif)

</details>

<details>
<summary><strong>08 · 放大、平移、拖动卡片和回到全图</strong></summary>

滚轮以指针为中心缩放，拖动空白处平移。点右下角的适应画布或按 `F` 回到全图。拖动卡片时，连线会随着卡片移动。

![放大查看结果，平移画布，恢复全图后移动卡片](docs/guides/canvas-zh.gif)

</details>

<details>
<summary><strong>09 · 从现有卡片新建关联聊天</strong></summary>

右键「试抓红块」，点 **新建关联聊天**，输入「测试夹爪力度」。新聊天使用独立上下文，树上保留关联。演示草稿只存在于当前页面，安装版会在 Codex 中打开新草稿。

![新建夹爪力度测试，查看它与已有 Fork 的区别](docs/guides/linked-zh.gif)

</details>

演示使用虚构聊天和预设摘要，部分原始标题在开场动画中做了改写。录制不读取个人记录，也不调用模型。[仿真素材说明](examples/media/NOTICE.md) · [动图录制源码与复现步骤](docs/guides/README.md)

## 树中的连线从哪里来

打开自己的分区后，地图会先显示已有聊天和分区内的原生 Fork。点击 **整理**，模型会为聊天提炼短标题和结果，并根据对话中的证据建议哪些工作直接延续了前一项、哪些使用了已有成果。

- **树状图** 给每个聊天保留一个上级。自动选择时优先采用原生 Fork。只有主题相似、时间相邻或互相引用的聊天，仍可各自直接连接分区。
- **关系图** 显示更多连线，例如另一条分支提供的输入、参考资料和对照结果。
- **手动调整** 时，右键卡片，选择 **调整上级聊天…**，指定另一个聊天、直接连到分区，或恢复自动判断。此操作保留 Codex 原生 Fork 记录。

### 搜索范围

搜索按关键词匹配标题、卡片、备注、逐轮摘要、已有对话节选和文件路径。点击 **查本分区原文** 可在本机逐批搜索用户请求和最终回复，无需先调用模型。每个聊天最多返回 20 条匹配轮次，检索范围不含文件正文和工具日志。

## 安装插件

需要 Node.js 24 或更高版本，以及支持 MCP Apps、本地插件市场的 Codex 桌面端和配套的 Codex CLI。已在 Windows 验证插件注册与加载。macOS 和 Linux 的桌面端交互尚未验证。

1. 下载 [chat-map-plugin.zip](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) 并解压。在包含 `scripts` 的目录打开终端。
2. 运行安装脚本。压缩包中已包含构建好的插件，无需另装 npm 依赖。

   ```sh
   node scripts/install.mjs
   ```

3. 在 Codex 中打开 **Chat Map · 聊天地图**，也可以启用插件后输入「打开聊天地图」。选择要查看的分区或项目。英文界面可通过 **⋯ → 简体中文** 切换语言。

安装脚本会通过本机的 Codex CLI 注册 `chat-map@chat-map-community`，并在 `$CODEX_HOME/chat-map/marketplace` 下生成本机专用的启动配置。默认路径为 `~/.codex/chat-map/marketplace`。安装成功后可以移动或删除解压目录。升级时从新版压缩包重新运行安装脚本即可。

## 画布操作

| 想做什么 | 怎么操作 |
| --- | --- |
| 找到交付文件 | 点击卡片，查看右侧的 **逐轮摘要** 和 **文件与结果**。拖动分隔线可以调整侧栏宽度。 |
| 移动和缩放 | 拖动画布空白处平移，滚轮以光标为中心缩放。按 **F** 查看全图，按 **0** 恢复 100%。 |
| 补充信息 | 右键卡片可以编辑备注或新建关联聊天。在 **关系图** 中右键空白处可以添加步骤、判断、文本和框。 |
| 理解连线 | 在 **树状图** 中沿分支查看上下游。在 **关系图** 中打开 **⋯**，可以分别显示或隐藏 Fork 来源和成果连线。 |
| 继续工作 | **原聊天** 可回到 Codex。**新聊天** 会在所选分区或项目中创建草稿。发送首条消息后，草稿才可能出现在原生聊天列表中。 |

## 「模型」和「整理」如何工作

顶部的 **模型** 按钮列出当前 Codex 可用的模型。选择会在聊天地图的各分区间共用，日常聊天的模型设置保持不变。单独更换模型或界面语言不会启动总结。

- 想先试一个聊天，可以打开卡片，选择 **总结此聊天**。只关心每一轮的产出，可以在 **逐轮摘要** 中选择 **用模型总结**。
- 点击 **整理**，插件会处理当前分区或项目中的聊天，每次最多 100 个。先按每批最多 12 轮整理请求与结果，再提炼每个聊天的标题和结论，最后根据交付物的使用情况连接各聊天。**⋯** 中也可以单独更新聊天总览、整理逐轮产出或停止任务。
- 插件会核对引用的对话轮次和文件编号。模型仍可能误判关系，长文本可能被截短，聊天中提到的文件也可能已经移动。遇到关键结论，请回到原聊天核对。
- 未变化的摘要可以复用。指定其他模型或切换语言后，下次整理可能重新生成与选择不匹配的摘要。手写备注和原聊天会保留原文。

### 数据与模型用量

画布通过本机 Codex 读取聊天索引。布局、备注、对话节选、文件路径、摘要和设置可能保存在 `$CODEX_HOME/chat-map/layout.sqlite`，请妥善保管。模型可见的打开工具只返回启动信号，聊天索引由画布另行读取。

总结任务会通过当前 Codex 配置的模型服务处理选定材料，可能消耗额度。输入可能包括标题、分区说明、用户请求、最终回复、继承的历史、文件路径和已有摘要。插件会排除原始工具日志，并尝试遮盖常见凭据，但敏感信息仍可能残留。整理前请先确认范围。

**进入分区时自动总结** 默认关闭。启用后可能立即触发总结，后续进入分区也可能触发。已有逐轮摘要时，**展开逐轮流程到画布** 只在本地展开。仅预览来源可信的文件。

## Codex 更新后插件失效怎么办

Codex 桌面端、CLI 或插件接口更新后，可能出现地图打不开、分区列表为空或总结失败。先查看[最新发布版](https://github.com/A1les/codex-chat-map/releases/latest)，更新插件并重新打开地图。如果问题仍在，可以[下载源码](https://github.com/A1les/codex-chat-map/archive/refs/heads/main.zip)，解压后用 Codex 或其他 AI 编程助手打开仓库，尝试修复自己的版本。

<details>
<summary><strong>复制给 AI 的兼容性排查提示词</strong></summary>

```text
请在当前 Chat Map 源码仓库排查兼容问题。
系统及版本 [填写]，Codex 桌面端版本 [填写]，codex --version [填写]，插件版本 [填写]。
操作步骤 [填写]。预期结果 [填写]。实际现象和脱敏报错 [填写]。

请在新分支保留现有修改，用虚构聊天和独立的临时 CODEX_HOME 复现。
先定位哪一步失败，再按实际接口做最小修改，增加回归测试。
不要读取真实聊天、凭据或个人布局，不要修改现有插件配置或覆盖已安装版本。
运行 npm ci --ignore-scripts 和 npm run check。
如涉及安装，请在临时 CODEX_HOME 中验证 node scripts/install.mjs。
说明修改的文件、已验证的结果、仍需在桌面端测试的操作，以及安装和回退步骤。
```

</details>

自动检查包含构建、单元测试和隔离的 MCP 启动测试。模型测试使用模拟服务。先在隔离环境中安装测试版，用受影响的桌面版本和测试分区重复原操作。确认修复后再在日常环境中用 `npm run plugin:install` 安装。保留上一版安装包以便回退。提交问题时请勿附上聊天记录、令牌或个人数据库。

## 常见问题

- **插件没出现或仍是旧界面**　重新打开地图，必要时在 Codex 插件设置中关闭后重新启用。确认终端与桌面端使用同一份 `CODEX_HOME`。
- **找不到 CLI**　将环境变量 `CHAT_MAP_CODEX_BIN` 设为 Codex 可执行文件的绝对路径，再运行安装脚本。如果手动指定的路径变动，需要重新安装。
- **只能看到已保存的地图**　当前聊天索引暂时不可用，已保存的内容可能不完整。检查 CLI 和用户配置后选择 **⋯ → 刷新**。
- **缺少聊天**　选择器只列出 Codex 原生项目和分区。将未分组的聊天归入其中，再刷新地图。
- **卸载**　依次运行 `codex plugin remove chat-map@chat-map-community` 和 `codex plugin marketplace remove chat-map-community`。日后想继续使用原地图，可保留本地数据库。

## 从源码运行

[插件实现](src/) · [构建与安装脚本](scripts/) · [测试](tests/) · [示例项目](examples/) · [录制步骤](docs/guides/README.md)

```sh
git clone https://github.com/A1les/codex-chat-map.git
cd codex-chat-map
npm ci --ignore-scripts
npm run check
npm run demo
```

启动后打开[中文示例](http://127.0.0.1:43127/?lang=zh&theme=light)。运行 `npm run demo:offline` 可生成单文件演示，运行 `npm run plugin:install` 可从源码构建并安装。检查包括单元测试和隔离环境中的 MCP 启动测试。模型接口测试使用模拟服务。

## 作者与许可

**[A1les](https://github.com/A1les) 与 OpenAI Codex** · [贡献说明](AUTHORS.md) · [MIT 许可证](LICENSE)

聊天地图是独立的社区插件。安装包中的第三方依赖许可见 `THIRD_PARTY_NOTICES.txt`。
