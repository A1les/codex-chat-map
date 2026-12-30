# Chat Map for Codex

**English** · [简体中文](README.zh-CN.md)　|　[Walkthroughs](#feature-walkthroughs) · [Download the plugin](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-plugin.zip) · [Try the offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) · [Releases](https://github.com/A1les/codex-chat-map/releases) · [AI repair guide](#if-a-codex-update-breaks-the-plugin)

**Turn the chat list in a Codex section into a tree.** See which chats continued earlier work, which ran in parallel and which stood alone.

![Eleven chats in a single sidebar list move into a tree rooted at Mobile robot arm. Gripper setup (2) becomes Stack the blocks on the fork between the gripper test and the walkthrough.](docs/chat-map-en.gif)

Watch the blue outline around **Gripper setup (2)**. The card reveals what that chat accomplished. It branched from the gripper test to stack two blocks. The next chat used the replay to write a walkthrough.

The section is the root. Each chat appears once, with a short title and its outcome. Open a card to see the turns and files. Your original Codex titles and conversations stay intact.

**Open source and credits**　[A1les](https://github.com/A1les) created the project, designed the workflow and maintains the releases. **OpenAI Codex** was the primary AI coding contributor, implementing the plugin and preparing tests, bilingual documentation and demos. [Contributions](AUTHORS.md) · [MIT license](LICENSE) · [Source](src/) · [Source ZIP](https://github.com/A1les/codex-chat-map/archive/refs/heads/main.zip)

## Feature walkthroughs

Expand a topic to watch it here, or [download the offline demo](https://github.com/A1les/codex-chat-map/releases/latest/download/chat-map-demo.html) and follow along in your browser.

<details>
<summary><strong>01 · Choose a model and review the section</strong></summary>

Choose **Model**, select a summary model, then click **Organize**. Open **Overview**, read the project summary and select **Find both blocks** in the outline. Picking a model only saves your preference. This example uses prepared summaries.

![Select a demo model, organize the section and open a chat from the outline](docs/guides/model-en.gif)

</details>

<details>
<summary><strong>02 · Follow a fork and trace an input from another branch</strong></summary>

Choose **Top level**, then expand **Test the gripper** and **Stack the blocks**. Switch to **Graph**, select the stacking card and open **Links**. The gripper test is the fork parent. A different chat supplied the blue block’s position.

![Expand the gripper branch and compare the fork parent with the chat that located the blue block](docs/guides/branches-en.gif)

</details>

<details>
<summary><strong>03 · Compare turns, screenshots and the final replay</strong></summary>

Open **Stack the blocks** and drag the divider to widen the panel. **Turns** shows the attempts. In **Files & results**, compare `first-try.webp` with `replay.html`. The first placement missed to the left. The corrected replay shows the two blocks stacked.

![Widen the inspector and compare the first placement with the LanderPi simulation](docs/guides/results-en.gif)

</details>

<details>
<summary><strong>04 · Find the original answer and the CSV from a few words</strong></summary>

Search for `red block time` and open the highlighted card. Turn 2 of **Try again** records **1.24 seconds**. Check the timestamps in `grip-times.csv`, then select **View original turn**. The timing data comes from a separate fictional trial.

![Search for the red block, check the CSV and return to turn 2](docs/guides/search-en.gif)

</details>

<details>
<summary><strong>05 · Expand one chat into a sequence of turns</strong></summary>

Right-click **Stack the blocks** and choose **Expand turns on canvas**. The graph shows the two turns added after the fork. Switch back to **Tree** to see the whole conversation as one card.

![Show two new turns on the graph, then return to a single chat card](docs/guides/turns-en.gif)

</details>

<details>
<summary><strong>06 · Change a parent and undo the move</strong></summary>

Right-click **Prepare the walkthrough**, choose **Change parent…** and place it under **Test the gripper**. Use `Ctrl+Z` to undo. Choose **Automatic** to let the tree pick a parent again.

![Move the walkthrough under a different chat and undo the change](docs/guides/parent-en.gif)

</details>

<details>
<summary><strong>07 · Annotate a card and find it by the note</strong></summary>

Right-click **Time the grasp** and choose **Edit note**. Save the start and stop conditions. The note appears on the card and becomes searchable in the section.

![Save a timing rule on a card and find it with section search](docs/guides/notes-en.gif)

</details>

<details>
<summary><strong>08 · Zoom, pan, move a card and fit the tree</strong></summary>

Zoom at the pointer and drag blank space to pan. Click the fit control at the bottom right or press `F` to see the whole tree. Drag a card to move it with its connections.

![Zoom in on a result, pan, fit the tree and move a card](docs/guides/canvas-en.gif)

</details>

<details>
<summary><strong>09 · Start a new chat from an existing card</strong></summary>

Right-click **Test the gripper** and choose **New linked chat**. Name the follow-up **Test grip force**. It gets a link and its own context. The demo keeps the draft in this tab. The installed plugin opens a Codex draft.

![Create a linked grip force test next to the existing fork](docs/guides/linked-en.gif)

</details>

The demos use fictional chats and prepared summaries. The introduction adapts some titles to show repeated names. Recording uses no personal history or model calls. [Simulation credits](examples/media/NOTICE.md) · [Recording code and instructions](docs/guides/README.md)

## How the tree takes shape

Open your own section to see its chats and native forks. Choose **Organize** to generate short titles and outcomes. The selected model looks for evidence that one conversation continued another or used its results.

- **Tree** shows one parent per chat. Automatic placement gives native forks priority. Similar topics, nearby timestamps and citations alone leave chats free to stand on their own.
- **Graph** shows additional links, including inputs, references and comparisons across branches.
- **Change parent…** in a card’s right-click menu lets you pick a parent, attach the chat directly to the section or restore automatic placement. Codex keeps the original fork record.

### Search scope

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

## If a Codex update breaks the plugin

A desktop, CLI or plugin interface change can affect startup, section loading or summaries. Try the [latest release](https://github.com/A1les/codex-chat-map/releases/latest) and reopen the map. If the problem persists, [download the source](https://github.com/A1les/codex-chat-map/archive/refs/heads/main.zip), extract it and open the repository in Codex or another AI coding assistant. You can adapt your own copy.

<details>
<summary><strong>Copy a compatibility prompt for your coding assistant</strong></summary>

```text
Investigate a compatibility issue in this Chat Map checkout.
OS and version [fill in], Codex desktop [version], codex --version [output], plugin [version].
Steps [fill in]. Expected [result]. Actual [symptoms and redacted error].

Preserve existing changes. Reproduce on a new branch with fictional chats
and a temporary, isolated CODEX_HOME. Identify the failing step, check the
interface in use, make a minimal fix and add a regression test.
Avoid personal chats, credentials and layouts. Leave my installed plugin
and its settings intact.
Run npm ci --ignore-scripts and npm run check.
For installer changes, test node scripts/install.mjs in the temporary CODEX_HOME.
Report the files changed, what passed, what still needs desktop testing,
and how to install or roll back the fix.
```

</details>

The checks build the project and run unit tests and an isolated MCP startup test. Model tests use a simulated service. Install the test build in an isolated profile and repeat the failing action in a test section on the affected desktop version. Once verified, use `npm run plugin:install` to install your build. Keep the previous installer for rollback. Leave private chats, tokens and local databases out of issue reports.

## Troubleshooting

- **Missing plugin or stale view** — Reopen the map. If needed, turn the plugin off and on in Codex settings. Check that the terminal and desktop use the same `CODEX_HOME`.
- **CLI unavailable** — Set `CHAT_MAP_CODEX_BIN` to the absolute path of your Codex executable, then rerun the installer. Rerun it if that executable moves.
- **Saved map only** — The live index could not be loaded. Check the CLI and profile, then choose **⋯ → Refresh**. A saved view can be incomplete.
- **Missing chats** — The picker shows native Codex projects and sections. Assign ungrouped chats to one of them, then refresh.
- **Remove** — Run `codex plugin remove chat-map@chat-map-community`, then `codex plugin marketplace remove chat-map-community`. Keep the local database if you want to reuse your map.

## Build from source

[Plugin source](src/) · [Build and installation scripts](scripts/) · [Tests](tests/) · [Example](examples/) · [Recording instructions](docs/guides/README.md)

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
