import { tr } from './ui-labels.mjs';

// The list is fetched on demand so the canvas can open even when the
// Codex model service is slow or temporarily unavailable.
export async function fillModelMenu(
  box,
  anchor,
  { el, button, icon, closeMenu, chooseModel, current, load, retry },
) {
  box.setAttribute('role', 'menu');
  box.setAttribute('aria-label', tr('总结模型'));
  anchor.setAttribute('aria-expanded', 'true');
  const loading = el('p', 'model-hint', tr('正在读取 Codex 模型…'));
  loading.setAttribute('role', 'status');
  box.append(el('div', 'model-heading', tr('总结模型')), loading);
  anchor.after(box);
  const rect = anchor.getBoundingClientRect();
  box.style.left = Math.max(8, Math.min(rect.left, innerWidth - box.offsetWidth - 8)) + 'px';
  box.style.top = rect.bottom + 5 + 'px';
  box.style.maxHeight = Math.max(120, innerHeight - rect.bottom - 14) + 'px';
  function option(id, label, detail) {
    const b = button('', () => chooseModel(id), 'menu-item model-item');
    b.setAttribute('role', 'menuitemradio');
    b.setAttribute('aria-checked', String(id === current));
    b.dataset.model = id;
    const name = el('span', '', label);
    if (detail) name.append(el('small', '', detail));
    b.append(name, icon('check'));
    b.title = id || label;
    box.append(b);
  }
  box.onkeydown = (e) => {
    e.stopPropagation();
    const choices = [...box.querySelectorAll('button:enabled')];
    const i = choices.indexOf(document.activeElement);
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      closeMenu();
      anchor.focus();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key) || !choices.length) return;
    e.preventDefault();
    const next = (i + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
    choices[e.key === 'Home' ? 0 : e.key === 'End' ? choices.length - 1 : next].focus();
  };
  if (!load) {
    loading.textContent = tr('请在 Codex 插件设置中关闭并重新启用聊天地图，再打开此画布。');
    return;
  }
  try {
    const { models, defaultModel } = await load();
    if (!box.isConnected) return;
    loading.remove();
    option(
      '',
      tr('跟随 Codex 默认'),
      models.find((m) => m.model === defaultModel)?.displayName || defaultModel,
    );
    box.append(el('hr'));
    if (current && !models.some((m) => m.model === current))
      box.append(el('p', 'model-hint', tr('当前模型已不可用，请重新选择。')));
    for (const item of models) option(item.model, item.displayName);
    box.append(
      el(
        'p',
        'model-hint',
        models.length
          ? tr('仅用于聊天地图。手动换模型后，整理时会重算其他模型的摘要。')
          : tr('当前没有可选模型。'),
      ),
    );
  } catch {
    if (!box.isConnected) return;
    loading.textContent = tr('暂时无法读取模型列表。');
    option('', tr('跟随 Codex 默认'));
    box.append(button(tr('重试'), retry, 'menu-item'));
  }
  (box.querySelector('[aria-checked="true"]') || box.querySelector('button'))?.focus();
}
