import { existsSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute } from 'node:path';
import { spawn } from 'node:child_process';
import { t } from './i18n.mjs';

const previews = new Set([
  '.html',
  '.htm',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.mp4',
  '.webm',
  '.pdf',
]);

export function artifactAction(layout, chatId, target, language, platform = process.platform) {
  const a = layout.annotations[chatId];
  const known = [
    ...(a?.artifacts || []),
    ...(a?.analysis?.keyResults || []).flatMap((r) => r.artifacts || []),
  ];
  if (!known.some((f) => f.target === target && f.kind === 'file' && f.status !== 'planned'))
    throw Error(
      t('只能打开此聊天记录中的交付文件', 'Choose a file from this chat’s results.', language),
    );
  const file = target.replace(/:\d+(?::\d+)?$/, '');
  if (!isAbsolute(file) || /^[\\/]{2}/.test(file) || /[\r\n\0]/.test(file) || !existsSync(file))
    throw Error(
      t(
        '本机未找到该文件，可从原聊天查看远端路径',
        'File unavailable locally. Check the original chat for the path.',
        language,
      ),
    );

  const directory = statSync(file).isDirectory();
  const preview = !directory && previews.has(extname(file).toLowerCase());
  const action = preview ? 'preview' : 'reveal';
  if (platform === 'win32') {
    if (preview) return { bin: 'rundll32.exe', args: ['url.dll,FileProtocolHandler', file], action };
    return { bin: 'explorer.exe', args: ['/select,', file], action };
  }
  if (platform === 'darwin') return { bin: 'open', args: preview ? [file] : ['-R', file], action };
  if (platform === 'linux')
    return { bin: 'xdg-open', args: [preview || directory ? file : dirname(file)], action };
  throw Error(t('当前平台请通过路径打开文件', 'Use the file path on this platform.', language));
}

export async function openArtifactFile(layout, chatId, target, language) {
  const action = artifactAction(layout, chatId, target, language);
  await new Promise((resolve, reject) => {
    const child = spawn(action.bin, action.args, { windowsHide: true, detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
  return { action: action.action };
}
