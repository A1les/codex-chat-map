import { withAppServer } from './catalog.mjs';
import { t } from './i18n.mjs';

export function sectionDestination(catalog, key, language) {
  if (key.startsWith('native-project:')) {
    const project = catalog.projects.find((p) => p.id === key.slice(15));
    if (!project)
      throw Error(
        t('当前项目已不存在，请刷新', 'This project is no longer available. Refresh the map.', language),
      );
    return { projectId: project.id, cwd: project.roots?.[0]?.path, sectionId: null, name: project.name };
  }
  if (key.startsWith('section:')) {
    const section = catalog.sections.find((s) => s.id === key.slice(8));
    if (!section)
      throw Error(
        t('当前分区已不存在，请刷新', 'This section is no longer available. Refresh the map.', language),
      );
    return {
      projectId: null,
      sectionId: section.id,
      cwd: catalog.chats.find((c) => c.sectionKey === key)?.cwd,
      name: section.name,
    };
  }
  throw Error(t('请选择 Codex 中的项目或分区', 'Choose a Codex project or section.', language));
}

export async function createNativeChat({ store, catalog, sectionKey, title, requestId, cwd, language }) {
  const key = `new-chat:${requestId}`,
    previous = store.operation(key);
  if (previous?.result) return previous.result;
  if (previous && !previous.threadId)
    throw Error(
      t('新聊天仍在确认中，请刷新聊天列表。', 'A new chat is pending. Refresh the chat list.', language),
    );
  const dest = sectionDestination(catalog, sectionKey, language);
  const directory = dest.cwd || cwd;
  if (!directory)
    throw Error(
      t(
        '此空分区还没有工作目录，请填写新聊天的工作目录',
        'Choose a working folder for the first chat in this section.',
        language,
      ),
    );
  if (!previous) store.operation(key, { status: 'creating', sectionKey, title, startedAt: Date.now() });
  return withAppServer(
    async (rpc) => {
      let id = previous?.threadId;
      if (!id) {
        const r = await rpc(
          'thread/start',
          { cwd: directory, projectId: dest.projectId, ephemeral: false },
          60000,
        );
        id = r.thread.id;
        store.operation(key, { status: 'created', threadId: id, sectionKey, title });
      }
      const name = title.trim() || t('新聊天', 'New chat', language);
      await rpc('thread/name/set', { threadId: id, name });
      if (dest.sectionId) await rpc('thread/section/move', { threadId: id, sectionId: dest.sectionId });
      const { thread } = await rpc('thread/read', { threadId: id, includeTurns: false });
      if (dest.projectId && thread.projectId !== dest.projectId)
        throw Error(
          t(
            '新聊天已建立，但项目归属尚未确认，请重新同步。',
            'Chat created. Refresh to check its project.',
            language,
          ),
        );
      if (dest.sectionId && thread.section?.id !== dest.sectionId)
        throw Error(
          t(
            '新聊天已建立，但分区归属尚未确认，请重新同步。',
            'Chat created. Refresh to check its section.',
            language,
          ),
        );
      const result = {
        id,
        url: `codex://threads/${id}`,
        title: thread.name || name,
        sectionKey,
        sectionName: dest.name,
        cwd: directory,
        draft: true,
        projectId: dest.projectId,
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
        forkedFromId: null,
      };
      store.operation(key, { status: 'completed', threadId: id, result });
      return result;
    },
    { language },
  );
}

// Native ordinary listings omit a chat until its first user message. Keep only
// our successfully created, still-existing native drafts visible on the canvas.
export async function nativeDrafts(store, catalog) {
  const missing = store.drafts().filter((d) => !catalog.chats.some((c) => c.id === d.id));
  if (!missing.length) return [];
  return withAppServer(async (rpc) => {
    const result = [];
    for (const d of missing) {
      try {
        const { thread: t } = await rpc('thread/read', { threadId: d.id, includeTurns: false });
        if (!t.path || /[\\/]archived_sessions[\\/]/.test(t.path)) continue;
        const project = catalog.projects.find((p) => p.id === t.projectId),
          section = t.section;
        const key = section ? `section:${section.id}` : project ? `native-project:${project.id}` : null;
        if (key)
          result.push({
            ...d,
            title: t.name || d.title,
            sectionKey: key,
            sectionName: section?.name || project.name,
            projectId: t.projectId,
            cwd: t.cwd,
            updatedAt: t.updatedAt,
          });
      } catch {
        /* Deleted native drafts must not reappear. */
      }
    }
    return result;
  });
}
