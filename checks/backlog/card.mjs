import fs from 'node:fs';
import path from 'node:path';
import { resolveChange } from '../gates/lib.mjs';
import { parseFrontmatter } from './frontmatter.mjs';

export const CARD_POOLS = [
  '_backlog/issues',
  '_backlog/bugs',
  '_backlog/research',
  '_backlog/_archive/issues',
  '_backlog/_archive/bugs',
  '_backlog/_archive/research',
];

/** One status enum per track. The five gates are shared; the words are not. */
export const STATES = {
  issues: ['推敲中', '待落地', '需要人', '已结'],
  bugs: ['调查中', '修就绪', '已落修', '需要人', '已修', '不修'],
  research: ['调研中', '已定性'],
};

/** Terminal states; an issue/bug terminal is archived, a research terminal may be live. */
export const TERMINAL = {
  issues: ['已结'],
  bugs: ['已修', '不修'],
  research: [],
};

/** States that require a recorded review. */
export const REVIEWED = {
  issues: ['已结'],
  bugs: ['已修', '不修'],
  research: ['已定性'],
};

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

/** Legacy header reader for archived cards written before frontmatter. */
export function parseHeader(text) {
  const head = String(text).split('\n').slice(0, 8).join('\n');
  return {
    head,
    status: head.match(/状态:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    type: head.match(/类型:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    created: head.match(/立卡:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    severity: head.match(/严重级别:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    fix: head.match(/修复:\s*([^|\n]+)/)?.[1]?.trim() ?? null,
    legacy: true,
  };
}

/** A field whose legal "nothing" spellings must not read as a carried change. */
function absent(value) {
  return value === null || value === undefined || /^(none|n\/a|-|—|--)$/i.test(String(value).trim())
    ? null
    : value;
}

export function parseChangeMap(text) {
  const body = section(text, 'Change map');
  if (body === null) return null;
  return {
    body,
    count: field(body, 'change_count'),
    changes: tokens(field(body, 'changes')),
    carriedBy: absent(field(body, 'carried_by')),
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

export function poolOf(file) {
  const normalized = String(file).replaceAll('\\', '/');
  if (/\/_backlog\/(?:_archive\/)?research\//.test(normalized)) return 'research';
  if (/\/_backlog\/(?:_archive\/)?bugs\//.test(normalized)) return 'bugs';
  if (/\/_backlog\/(?:_archive\/)?issues\//.test(normalized)) return 'issues';
  return null;
}

export function cardFile(root, id) {
  const stem = path.basename(String(id).replaceAll('`', '').trim()).replace(/\.md$/, '');
  for (const archived of [false, true]) {
    for (const pool of ['issues', 'bugs', 'research']) {
      const dir = archived
        ? path.join(root, '_backlog/_archive', pool)
        : path.join(root, '_backlog', pool);
      const file = pool === 'research' ? path.join(dir, stem, 'README.md') : path.join(dir, `${stem}.md`);
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}

export function readCard(root, id) {
  const file = cardFile(root, id);
  if (!file) return null;
  const text = fs.readFileSync(file, 'utf8');
  const parsed = parseFrontmatter(text);
  const header = parsed
    ? {
      status: parsed.data.status ?? null,
      type: parsed.data.type ?? null,
      created: parsed.data.opened ?? null,
      severity: parsed.data.severity ?? null,
      fix: parsed.data.fix ?? null,
      head: parsed.head,
      legacy: false,
    }
    : parseHeader(text);
  return {
    file,
    pool: poolOf(file),
    text,
    fm: parsed?.data ?? null,
    fmErrors: parsed?.errors ?? [],
    hasFrontmatter: Boolean(parsed),
    header,
    map: parseChangeMap(text),
  };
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

/** The change ids a card owns or is carried by. */
export function namedChangesOf(card) {
  if (!card) return [];
  if (card.pool === 'issues') {
    const ids = [...(card.map?.changes ?? [])];
    if (card.map?.carriedBy) ids.push(String(card.map.carriedBy).replaceAll('`', '').trim());
    return [...new Set(ids.filter(Boolean))];
  }
  if (card.pool === 'bugs') {
    const fix = String(card.fm?.fix ?? card.header?.fix ?? '').replaceAll('`', '').trim();
    return fix && !/^(none|direct)$/i.test(fix) ? [fix] : [];
  }
  return [];
}

/** Read the class/metadata the review level depends on, active or archived. */
export function changeFacts(root, id) {
  const change = resolveChange(root, id);
  if (!change) return { id, found: false };
  let meta = '';
  let proposal = '';
  try {
    meta = fs.readFileSync(path.join(change.path, '.openspec.yaml'), 'utf8');
  } catch {
    meta = '';
  }
  try {
    proposal = fs.readFileSync(path.join(change.path, 'proposal.md'), 'utf8');
  } catch {
    proposal = '';
  }
  const skipSpecs = /^skip_specs:\s*true/m.test(meta);
  const routing = section(proposal, 'Routing') ?? '';
  const klass = (field(routing, 'class') ?? '').trim() || 'contract';
  const specs = path.join(change.path, 'specs');
  let hasDelta = false;
  try {
    hasDelta = fs.existsSync(specs)
      && fs.readdirSync(specs, { recursive: true }).some((file) => String(file).endsWith('spec.md'));
  } catch {
    hasDelta = false;
  }
  return {
    id,
    found: true,
    archived: change.archived,
    date: change.date,
    skipSpecs,
    class: klass,
    hasDelta,
    malformed: !proposal,
  };
}

/**
 * The review level comes from the landed carrier, not from taste:
 * protected → user; contract with a delta → agent|user; skip_specs / 0-change
 * (and research, whose outputs carry their own reviews) → skipped is allowed
 * with a reason. Mechanical checks never enter this function.
 */
export function reviewErrors(root, card, fields = card.fm ?? {}) {
  const errors = [];
  const review = String(fields.review ?? '').trim();
  if (!review) return ['missing review (agent|user|skipped)'];
  if (!['agent', 'user', 'skipped'].includes(review)) {
    errors.push(`review "${review}" is not one of agent|user|skipped`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fields.reviewed ?? '').trim())) {
    errors.push('reviewed must be YYYY-MM-DD');
  }
  const reviewer = String(fields.reviewer ?? '').trim();
  const note = String(fields.review_note ?? '').trim();
  if (review === 'skipped') {
    if (!note) errors.push('review: skipped needs review_note');
  } else if (review === 'user') {
    if (!/^human:\s*\S+/i.test(reviewer)) errors.push('review: user needs reviewer: human:<name>');
  } else if (review === 'agent') {
    if (!/^(agent|subagent)\b/i.test(reviewer)) errors.push('review: agent needs reviewer: agent|subagent');
  }

  const ids = namedChangesOf(card);
  const facts = ids.map((id) => changeFacts(root, id));
  const missing = facts.filter((fact) => !fact.found).map((fact) => fact.id);
  if (missing.length > 0) errors.push(`named change not found: ${missing.join(', ')}`);
  const protectedChange = facts.some((fact) => fact.found && fact.class === 'protected');
  const contractChange = facts.some(
    (fact) => fact.found && (fact.malformed || (fact.class === 'contract' && !fact.skipSpecs && fact.hasDelta)),
  );
  if (protectedChange && review !== 'user') errors.push('a protected change requires review: user');
  else if (contractChange && !['agent', 'user'].includes(review)) {
    errors.push('a contract change requires review: agent|user');
  }
  return errors;
}
