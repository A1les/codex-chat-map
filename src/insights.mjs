import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
export { family, suggestTree, mergeInsight } from './organization.mjs';

// Read balanced inline Markdown destinations. A link need not be followed by
// whitespace (Chinese prose and bold wrappers commonly follow it directly).
export function markdownLinks(text) {
  const result = [];
  for (const start of text.matchAll(/\[([^\]\n]{1,180})\]\(/g)) {
    const begin = start.index + start[0].length;
    let end = begin,
      target;
    if (text[begin] === '<') {
      end = text.indexOf('>', begin + 1);
      if (end < 0 || text[end + 1] !== ')') continue;
      target = text.slice(begin + 1, end);
      end++;
    } else {
      let depth = 1;
      for (; end < text.length && text[end] !== '\n'; end++) {
        if (text[end] === '\\' && /[()\\]/.test(text[end + 1] || '')) {
          end++;
          continue;
        }
        if (text[end] === '(') depth++;
        if (text[end] === ')' && --depth === 0) break;
      }
      if (depth !== 0) continue;
      target = text.slice(begin, end).replace(/\\([()])/g, '$1');
    }
    result.push({ label: start[1], target: target.trim(), index: start.index, end: end + 1 });
  }
  return result;
}

export const plain = (text) =>
  String(text || '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*#`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
export function safeText(text) {
  return String(text || '')
    .replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, '[凭据已移除]')
    .replace(
      /(密码|password|api[_ -]?key|access[_ -]?token|authorization)\s*[`*]*\s*[:：=][^\n]*(?:\n\s*```[^\n]*\n[\s\S]*?```)?/gi,
      '[凭据已移除]',
    )
    .replace(
      /\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|Bearer\s+[A-Za-z0-9._-]+)/gi,
      '[redacted]',
    )
    .replace(/(https?:\/\/)[^/\s@]+:[^/\s@]+@/gi, '$1[redacted]@')
    .replace(/([?&](?:token|secret|signature|sig|key|x-amz-signature)=)[^&\s)]+/gi, '$1[redacted]');
}
export function extractInsight(chat, transcript, language) {
  if (transcript.error) return { error: transcript.error, sourceUpdatedAt: chat.updatedAt };
  const finals = transcript.turns.flatMap((t) =>
    t.messages
      .filter((m) => m.phase === 'final_answer')
      .map((m) => ({ text: safeText(m.text), turnId: t.id })),
  );
  const latest = finals.at(-1);
  const artifacts = new Map();
  for (const message of [...finals].reverse()) {
    const codePaths = [
      ...message.text.matchAll(/`((?:[A-Za-z]:[\\/]|\/(?:public|home|mnt|tmp|data)[^\s`]*\/)[^`\n]+)`/g),
    ].map((m) => ({
      label: m[1].split(/[\\/]/).at(-1),
      target: m[1],
      index: m.index,
      end: m.index + m[0].length,
    }));
    for (const match of [...markdownLinks(message.text), ...codePaths]) {
      const { label } = match;
      const target = match.target.replace(/^\/([A-Za-z]:[\\/])/, '$1');
      if (!/^(?:[A-Za-z]:[\\/]|\/[^/]|https?:\/\/)/i.test(target)) continue;
      const local = !/^https?:/i.test(target);
      if (
        !local &&
        !/交付|下载|结果|报告|查看器|预览|演示|产物|模型|可视化|\b(?:deliverables?|download|results?|report|viewer|preview|demo|artifact|model|visuali[zs]ation|notebook|dataset|source code)\b/i.test(
          label,
        )
      )
        continue;
      const context = message.text.slice(Math.max(0, match.index - 100), match.end + 80);
      const planned =
        /计划|将会|待生成|尚未生成|拟交付|\b(?:plan(?:ned)?|will generate|not yet (?:generated|built)|proposed)\b/i.test(
          context,
        ) && !/已生成|已完成|已交付|\b(?:already generated|delivered|finished)\b/i.test(context);
      const clean = target.replace(/:\d+(?::\d+)?$/, '');
      const key = clean.toLowerCase().replaceAll('\\', '/');
      if (!artifacts.has(key))
        artifacts.set(key, {
          label,
          target,
          kind: local ? 'file' : 'link',
          exists: local && isAbsolute(clean) && !/^[\\/]{2}/.test(clean) ? existsSync(clean) : null,
          status: planned ? 'planned' : 'mentioned',
          turnId: message.turnId,
          evidence: plain(context).slice(0, 400),
        });
    }
  }
  const text = plain(
    latest?.text || (language === 'en' ? 'No final reply yet.' : '尚无完整回复可供摘要。'),
  );
  return {
    summary: text.slice(0, 600),
    source: 'extractive',
    sourceUpdatedAt: chat.updatedAt,
    generatedAt: Date.now(),
    turnCount: transcript.turns.length,
    finalCount: finals.length,
    sourceTurnId: latest?.turnId || null,
    evidence: latest?.text.slice(0, 6000) || '',
    artifacts: [...artifacts.values()].slice(0, 160),
    forkedFromId: transcript.forkedFromId || chat.forkedFromId || null,
  };
}
