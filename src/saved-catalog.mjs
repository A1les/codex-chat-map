import { t } from './i18n.mjs';

// Use only chats that already have a card. Other annotations can belong
// to archived chats or a different section.
export function savedCatalog(layout, language) {
  const chats = [],
    projects = [],
    sections = [];
  for (const [sectionKey, board] of Object.entries(layout.boards || {})) {
    const project = sectionKey.startsWith('native-project:');
    if (!project && !sectionKey.startsWith('section:')) continue;
    const id = sectionKey.slice(sectionKey.indexOf(':') + 1);
    const name =
      board.nodes['section:start']?.title ||
      board.nodes[board.framework?.rootId]?.title ||
      t('已保存的分区', 'Saved section', language);
    (project ? projects : sections).push({ id, name });
    const seen = new Set();
    for (const node of Object.values(board.nodes)) {
      const chatId = node.chatId;
      if (node.type !== 'chat' || !chatId || seen.has(chatId)) continue;
      seen.add(chatId);
      const annotation = layout.annotations?.[chatId];
      chats.push({
        id: chatId,
        sectionKey,
        sectionName: name,
        title:
          node.title ||
          node.autoTitle ||
          annotation?.analysis?.title ||
          t('已保存的聊天', 'Saved chat', language),
        forkedFromId: node.forkedFromId || annotation?.forkedFromId || null,
        url: 'codex://threads/' + encodeURIComponent(chatId),
      });
    }
  }
  return { chats, projects, sections, savedOnly: true };
}
