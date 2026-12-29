# Chat Map for Codex

**English** · [简体中文](README.zh-CN.md)　|　[Download the plugin](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) · [Try the offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) · [Releases](https://github.com/A1les/codex-chat-map/releases)

**Which chat saved the replay of the robot arm stacking the red block on the blue one?**

Chat Map turns a Codex section or project into a canvas. Each card represents one conversation. Follow a link to find the chat, then open its card to see each turn and the file it produced.

![Follow the gripper test to the stacking chat, inspect the missed placement and open a replay of the corrected motion.](docs/chat-map-en.gif)

## Find a file in the demo

The GIF loops automatically. To try it yourself, download the [offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) and open the saved HTML file in a browser. The demo follows your browser language. Switch languages in the top right corner.

1. **Find the chat.** On the **Mobile robot arm** canvas, follow the **Fork** line from **Test the gripper** to **Stack the blocks**. The fork shows where the conversation started. The **Center** link from **Mark the blue center** shows which result informed the fix.
2. **Compare attempts.** Open **Stack the blocks**. The **Turns** panel shows the newest turn first. Scroll to **First attempt** and open `first-try.webp`. The red block landed to the left of the blue one.
3. **Open the final result.** Close the image and click **Stacking replay** in the turn above it. In `replay.html`, the gripper lifts the red block, lines it up with the blue one, lowers it and lets go. Pause, scrub or replay the motion.

All six chats and their files are fictional. The 3D replay uses [Hiwonder’s LanderPi model](examples/media/NOTICE.md) with Mecanum wheels and an illustrative motion sequence. It contains no real robot footage. The demo runs offline, uses prepared summaries and has no access to your Codex profile. Reload to reset edits.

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
| Add context | Right-click a card to edit a note or link a new chat. Right-click the background to add a step, decision, text or frame. |
| Read the connections | The section groups its chats. **Fork** records parentage in Codex. Result links describe how one chat used another's output. Toggle each layer under **⋯**. |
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
