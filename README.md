# Chat Map for Codex

**English** · [简体中文](README.zh-CN.md)　|　[Download the plugin](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) · [Try the offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) · [Releases](https://github.com/A1les/codex-chat-map/releases)

**Turn the chat list in a Codex section into a tree.** See which chats continued earlier work, which ran in parallel and which stood alone.

![Eleven chats in a single sidebar list move into a tree rooted at Mobile robot arm. Gripper setup (2) becomes Stack the blocks on the fork between the gripper test and the walkthrough.](docs/chat-map-en.gif)

Watch the blue outline around **Gripper setup (2)**. The card reveals what that chat accomplished. It branched from the gripper test to stack two blocks. The next chat used the replay to write a walkthrough.

The section is the root. Each chat appears once, with a short title and its outcome. Open a card to see the turns and files. Your original Codex titles and conversations stay intact.

## Explore a section

Download the [offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) and open it in your browser. Select **Original list** at the top right, then **View the project tree**. The animation uses a few different example titles to illustrate how similar names can hide different tasks.

1. **Survey the project.** Click **Top level** at the bottom left. Five chats sit directly under the root. Two of them, **Trace fan noise** and **Compare gamepads**, were self-contained questions.
2. **Follow a branch.** Click the arrow on **Test the gripper**. A blue dashed **Fork** leads to **Stack the blocks**. Expand it to see how the replay became a walkthrough. Open the stacking card to compare a screenshot of the first attempt with the successful replay.
3. **See parallel work.** Click **Expand all**. Two chats followed **Plan the tests**. One measured grasp time and the other checked for slippage. Switch to **Graph** to see how the stacking task also used the blue block’s position from another branch.

The chats, files and measurements are fictional. The demo includes prepared summaries and a [simulated robot replay](examples/media/NOTICE.md). It runs offline without reading your Codex data or calling a model.

## How the tree takes shape

Open your own section to see its chats and native forks. Choose **Organize** to generate short titles and outcomes. The selected model looks for evidence that one conversation continued another or used its results.

- **Tree** shows one parent per chat. Automatic placement gives native forks priority. Similar topics, nearby timestamps and citations alone leave chats free to stand on their own.
- **Graph** shows additional links, including inputs, references and comparisons across branches.
- **Change parent…** in a card’s right-click menu lets you pick a parent, attach the chat directly to the section or restore automatic placement. Codex keeps the original fork record.

## When you remember a result

How long did it take to lift the red block? Search the demo for `red block time`. The tree keeps the path to **Time the grasp**. Open the card and click **View original turn**. Turn 2 of a chat originally called “Try again” reports **1.24 seconds**. Open `grip-times.csv` to check the timestamps.

Keyword search covers titles, cards, notes, turn summaries, available excerpts and file paths. **Search original turns** scans requests and final replies locally in batches, even without summaries. It returns up to 20 matching turns per chat and excludes file contents and tool logs.

## Install the plugin

Use Node.js 24 or newer and a Codex desktop installation with MCP Apps, local plugin marketplaces and a compatible Codex CLI. The desktop integration has been tested on Windows. Desktop behavior on macOS and Linux is unverified.

1. Download [chat-map-plugin.zip](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip), extract it and open a terminal in the folder containing `scripts`.
2. Run the installer. The ZIP contains the built plugin and needs no npm install.

   ```sh
   node scripts/install.mjs
   ```

3. Open **Chat Map · 聊天地图** in Codex, or ask Codex to “Open Chat Map” with the plugin enabled. Select a section or project. Use **⋯ → 简体中文** to switch the interface to Chinese.

The installer registers `chat-map@chat-map-community` with the local CLI. It generates the local launch paths under `$CODEX_HOME/chat-map/marketplace` (default `~/.codex/chat-map/marketplace`). You can then move or delete the extracted download. Run the installer again from a newer release to update.

## Work on the canvas

| Goal | Action |
| --- | --- |
| Find a result | Click a card. Check **Turns** and **Files & results**. Drag the divider to resize the panel. |
| Navigate | Drag blank space to pan, scroll to zoom at the pointer, press **F** to fit or **0** for 100%. |
| Add context | Right-click a card to edit a note or link a new chat. In **Graph**, right-click the background to add a step, decision, text or frame. |
| Read the connections | Use **Tree** to follow a branch. In **Graph**, use **⋯** to show or hide fork and result links. |
| Continue working | **Open chat** returns to Codex. **New chat** creates a native draft in the selected section or project. It may appear in the native list after the first message. |

## How summaries work

**Model** lists the models available through your Codex installation. The choice applies across Chat Map sections and leaves the model in your regular chats unchanged. Picking a model or switching the interface language starts no summary job.

- To try one conversation first, open its card and choose **Summarize this chat**. Use **Summarize with model** in **Turns** for individual turn summaries.
- **Organize** processes up to 100 chats in the selected section or project. It summarizes turns in batches of up to 12, builds a title and outcome for each chat, then looks for links across chats. Use **⋯** for a summaries-only run, turn details or cancellation.
- Chat Map checks that cited turn and artifact IDs exist. Proposed links can still be wrong. Check the original chat before relying on a conclusion. Long passages can be shortened, and a mentioned file may have moved.
- Unchanged summaries can be reused. After selecting a specific model or changing languages, the next run can regenerate mismatched summaries. Existing notes and original chats keep their text.

### Data and usage

The embedded app reads the local Codex index. Layouts, notes, excerpts, file references, summaries and preferences can remain in `$CODEX_HOME/chat-map/layout.sqlite`. Treat it as private. The model-visible launch tool returns an open signal. The canvas loads the index separately.

Summary jobs send selected material through your configured Codex model provider and may consume quota. Inputs can include titles, section notes, user requests, final replies, inherited turns, file paths and prior summaries. Raw tool logs are excluded. Common secret patterns are masked, but sensitive details can remain. Review the scope before running a job.

**Auto-summarize on open** is off by default. Enabling it can start a job immediately and on later visits. Once turn summaries exist, use **Expand turns on canvas** to show them locally. Only open previews from files you trust.

## Troubleshooting

- **Missing plugin or stale view** — Reopen the map. If needed, turn the plugin off and on in Codex settings. Check that the terminal and desktop use the same `CODEX_HOME`.
- **CLI unavailable** — Set `CHAT_MAP_CODEX_BIN` to the absolute path of your Codex executable, then rerun the installer. Rerun it if that executable moves.
- **Saved map only** — The live index could not be loaded. Check the CLI and profile, then choose **⋯ → Refresh**. A saved view can be incomplete.
- **Missing chats** — The picker shows native Codex projects and sections. Assign ungrouped chats to one of them, then refresh.
- **Remove** — Run `codex plugin remove chat-map@chat-map-community`, then `codex plugin marketplace remove chat-map-community`. Keep the local database if you want to reuse your map.

## Build from source

```sh
git clone https://github.com/A1les/codex-chat-map.git
cd codex-chat-map
npm ci --ignore-scripts
npm run check
npm run demo
```

Open [the local example](http://127.0.0.1:43127/?lang=en) after the server starts. Use `npm run demo:offline` to regenerate the HTML demo or `npm run plugin:install` to build and install from source. Checks run unit tests and an isolated MCP smoke test. Model tests use a simulated Codex service.

## Authors and license

**[A1les](https://github.com/A1les) & OpenAI Codex** · [Contributions](AUTHORS.md) · [MIT License](LICENSE)

An independent community plugin. Built dependencies include their own notices in `THIRD_PARTY_NOTICES.txt`.
