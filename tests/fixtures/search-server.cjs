// Minimal local Codex app-server fixture for the packaged MCP check.
const { createInterface } = require('node:readline');
createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id == null) return;
  let result = {};
  if (method === 'thread/list') {
    result.data = ['alpha', 'beta'].map((name) => ({
      id: name,
      name: 'Keep going',
      section: { id: name, name },
    }));
  }
  if (method === 'thread/read') {
    result.thread = {
      turns: ['Started.', 'Import latency was 135 ms.', 'Wrote release notes.'].map((text, i) => ({
        id: params.threadId + '-' + i,
        items: [
          { type: 'userMessage', content: [{ type: 'text', text: 'Next step?' }] },
          { type: 'agentMessage', phase: 'final_answer', text },
        ],
      })),
    };
  }
  console.log(JSON.stringify({ id, result }));
});
