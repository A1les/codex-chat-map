import { withAppServer } from './catalog.mjs';

// Use exactly the model IDs visible to the same Codex installation that
// runs the summarizer. Do not expose the rest of the user's configuration.
export async function readSummaryModels(rpc, language = 'zh') {
  const models = new Map(),
    cursors = new Set();
  let cursor, defaultModel;
  do {
    const page = await rpc('model/list', { limit: 100, includeHidden: false, cursor });
    for (const item of page.data || []) {
      const model = item.model || item.id;
      if (!model || item.hidden || models.has(model)) continue;
      const efforts = (item.supportedReasoningEfforts || []).map((e) => e.reasoningEffort);
      const effort =
        !efforts.length || efforts.includes('low')
          ? 'low'
          : efforts.includes(item.defaultReasoningEffort)
            ? item.defaultReasoningEffort
            : efforts[0];
      models.set(model, { model, displayName: item.displayName || model, effort });
      if (item.isDefault) defaultModel = model;
    }
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor))
      throw Error(
        language === 'en' ? 'Could not read the model list. Try again.' : '读取模型列表失败，请重试。',
      );
    cursors.add(cursor);
  } while (cursor);
  try {
    const settings = await rpc('config/read', { includeLayers: false });
    defaultModel = settings.config?.model || defaultModel;
  } catch {
    /* A list can still be used without a configured default. */
  }
  return { models: [...models.values()], defaultModel };
}

export const listSummaryModels = (language) =>
  withAppServer((rpc) => readSummaryModels(rpc, language), { modelOnly: true, language });

export async function resolveSummaryModel(model, list = listSummaryModels, language = 'zh') {
  if (!model) return {};
  const choice = (await list(language)).models.find((m) => m.model === model);
  if (!choice)
    throw Error(
      language === 'en'
        ? 'This summary model is unavailable. Choose another model.'
        : '所选总结模型已不可用，请点击「模型」重新选择。',
    );
  return choice;
}

export function matchesSummary(saved, fingerprint, model, language = 'zh') {
  // Following Codex preserves the original incremental behavior. An explicit
  // choice must never silently reuse a result from a different model.
  // Older releases produced only Chinese summaries.
  return (
    Boolean(saved) &&
    saved.fingerprint === fingerprint &&
    (saved.language ?? 'zh') === language &&
    (!model || saved.model === model)
  );
}
