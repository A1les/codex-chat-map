# Chat Map for Codex

**English** · [简体中文](README.zh-CN.md)　|　[Download the plugin](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) · [Try the offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) · [Releases](https://github.com/A1les/codex-chat-map/releases)

**Remember the result, but not which chat it came from?**

A few rounds into a project, your sidebar fills up with “Keep going”, “Try again” and “Something looks off”. A week later you need a benchmark, a script or the reason you dropped an approach. Which chat do you open?

Chat Map turns the chats in one Codex project or section into a map. **Each card is one chat**, with a short title and its outcome. Follow a branch or search for the few words you remember. Click a card to see the turn that produced the result. Your original chats and titles stay intact.

![Nine vague chat titles become a map with three branches. Searching for red block time finds the second turn in a chat called Try again.](docs/chat-map-en.gif)

## Try finding a result without knowing the title

Download the [offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) and open it in your browser. Imagine you timed a robot picking up a red block last week. You remember the test, but neither the number nor the chat.

1. **See where the chats fit.** Click **See these chats on a map**. The same nine chats now branch into vision, arm control and test records. If you remember the test plan, follow that branch to **Time the grasp**.
2. **Search by clue.** Type `red block time` in the section search box. The map keeps the matching chat and the path leading to it. Click the highlighted card. Its original title was **Try again**. The number was in turn 2, one turn before the end.
3. **Check the source.** Click **View original turn** to read the exchange or open `grip-times.csv`. The timer started when the gripper began closing and stopped when the block left the table. The elapsed time was **1.24 seconds** (3.64 − 2.40). In your own project, use **Open chat** to resume work in Codex.

The chats, files and measurements are fictional. The demo uses prepared summaries and makes no model calls. It runs offline without reading your Codex data. Switch languages or return to the original list at the top right. A separate chat includes a [simulated robot replay](examples/media/NOTICE.md).

## Find things in your own project

| What you remember | Where to start |
| --- | --- |
| A task or a branch | Choose a section and click **Organize** to generate map titles, turn summaries and links. Browse forks and the results shared between chats. |
| A phrase, number or file name | Search the section. Matches include original titles, cards, notes, turn summaries, available excerpts and file paths. Press Enter to select the first match or click a card. |
| A detail missing from the summary | Enter keywords and click **Search original turns**. This reads requests and final replies locally in batches, even for chats you have never summarized. No model call is required. |
| Something worth keeping handy | Edit a display title, add a note or group related chats in a frame. |

Search matches keywords. It does not infer an answer or search file contents or tool logs. Try shorter words from the original exchange if needed. Verify important numbers in the original turn. The local transcript search returns up to 20 matching turns per chat, so use more specific terms to narrow a long list.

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
