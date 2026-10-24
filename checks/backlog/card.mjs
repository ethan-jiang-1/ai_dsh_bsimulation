import fs from 'node:fs';
import path from 'node:path';

export const CARD_POOLS = [
  '_backlog/issues',
  '_backlog/bugs',
  '_backlog/research',
  '_backlog/_archive',
  '_backlog/_archive/issues',
  '_backlog/_archive/bugs',
  '_backlog/_archive/research',
];

export function section(text, name) {
  const lines = String(text).split('\n');
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(line.trim()));
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

export function field(body, key) {
  if (!body) return null;
  const match = String(body).match(new RegExp(`^[-*][ \\t]*${key}:[ \\t]*(.*)$`, 'm'));
  if (!match) return null;
  let value = match[1].trim();
  const rest = String(body).slice(String(body).indexOf(match[0]) + match[0].length).split('\n');
  for (const line of rest) {
    if (/^\s{2,}\S/.test(line)) value += ` ${line.trim()}`;
    else break;
  }
  return value.trim();
}

export function tokens(value) {
  if (!value) return [];
  return (String(value).match(/`[^`]+`/g) ?? String(value).split(/[,;]/))
    .map((token) => token.replaceAll('`', '').trim().replace(/^[-*]\s*/, '').trim())
    .filter((token) => token && !/^none(?:\s*:|$)/i.test(token) && token.toLowerCase() !== 'n/a');
}

export function parseHeader(text) {
  const head = String(text).split('\n').slice(0, 8).join('\n');
  return {
    head,
    status: head.match(/状态:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    type: head.match(/类型:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    created: head.match(/立卡:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    severity: head.match(/严重级别:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    fix: head.match(/修复:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
  };
}

export function parseChangeMap(text) {
  const body = section(text, 'Change map');
  if (body === null) return null;
  return {
    body,
    count: field(body, 'change_count'),
    changes: tokens(field(body, 'changes')),
    carriedBy: field(body, 'carried_by'),
    whyThisMany: field(body, 'why_this_many'),
    notSplitBecause: field(body, 'not_split_because'),
    landingOrder: field(body, 'landing_order'),
  };
}

export function isGenericPlaceholder(value) {
  if (value === null || value === undefined) return true;
  const text = String(value).replaceAll('`', '').trim();
  if (!text) return true;
  if (/^<[^>]*>/.test(text)) return true;
  if (/^(pending|tbd|n\/a)\b/i.test(text)) return true;
  return /^(待定|未定|待盘点|待决)/.test(text);
}

export function cardFile(root, id) {
  const stem = path.basename(String(id).replaceAll('`', '').trim()).replace(/\.md$/, '');
  for (const pool of CARD_POOLS) {
    const file = path.join(root, pool, `${stem}.md`);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

export function readCard(root, id) {
  const file = cardFile(root, id);
  if (!file) return null;
  const text = fs.readFileSync(file, 'utf8');
  return { file, text, header: parseHeader(text), map: parseChangeMap(text) };
}

/** Lines of `- change:` in `## 落地关联`, with the id they name. */
export function landingLines(text) {
  const body = section(text, '落地关联');
  if (!body) return [];
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s*change:/.test(line))
    .map((line) => ({
      line,
      id: line.match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/)?.[1]
        ?? line.match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/)?.[2]
        ?? null,
    }));
}
