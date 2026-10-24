import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { auditArchive } from '../audit/archive.mjs';
import { archiveIndexErrors } from '../openspec/archive-index.mjs';
import { exists } from './lib.mjs';

const PROPOSAL_SECTIONS = [
  'Why',
  'What Changes',
  'Capabilities',
  'Impact',
  'Decomposition',
  'Change Focus',
  'Approval',
  'Routing',
];

const DECOMPOSITION_FIELDS = ['source_issue', 'change_count', 'why_this_many', 'not_split_because', 'landing_order'];

const DESIGN_SECTIONS = ['Context', 'Goals / Non-Goals', 'Decisions', 'Alternatives', 'Risks / Trade-offs'];

// One change must stay reviewable as one contract. The archive's p90 is two
// capabilities and four delta requirements; above that it is a programme, and
// a programme cannot land or be reviewed in one pass.
const MAX_DELTA_CAPABILITIES = 2;
const MAX_DELTA_REQUIREMENTS = 4;

const CARD_POOLS = [
  '_backlog/issues',
  '_backlog/bugs',
  '_backlog/research',
  '_backlog/_archive',
  '_backlog/_archive/issues',
  '_backlog/_archive/bugs',
  '_backlog/_archive/research',
];

const ISSUE_STATES = ['推敲中', '已完备', '需要人', '已结'];
const BUG_STATES = ['调查中', '修就绪', '已落修', '已修'];

function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(line.trim()));
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

/** First `- key: value` in a section, including indented continuation lines. */
function field(body, key) {
  if (!body) return null;
  const match = body.match(new RegExp(`^[-*][ \\t]*${key}:[ \\t]*(.*)$`, 'm'));
  if (!match) return null;
  let value = match[1].trim();
  const rest = body.slice(body.indexOf(match[0]) + match[0].length).split('\n');
  for (const line of rest) {
    if (/^\s{2,}\S/.test(line)) value += ` ${line.trim()}`;
    else break;
  }
  return value.trim();
}

function tokens(value) {
  if (!value) return [];
  return (value.match(/`[^`]+`/g) ?? value.split(/[,;]/))
    .map((token) => token.replaceAll('`', '').trim())
    .filter((token) => token && token.toLowerCase() !== 'none' && token.toLowerCase() !== 'n/a');
}

function cardExists(root, id) {
  const stem = path.basename(String(id).replaceAll('`', '').trim()).replace(/\.md$/, '');
  return CARD_POOLS.some((pool) => exists(path.join(root, pool, `${stem}.md`)));
}

function changeExists(root, id) {
  const dir = path.join(root, 'openspec/changes');
  return exists(path.join(dir, id)) || exists(path.join(dir, 'archive', id));
}

/** Shape of one active change directory. Returns a list of human-readable errors. */
export function checkChangeShape(root, changeDir) {
  const errors = [];
  const proposal = exists(path.join(changeDir, 'proposal.md')) ? fs.readFileSync(path.join(changeDir, 'proposal.md'), 'utf8') : null;
  if (!proposal) return ['missing proposal.md'];

  for (const name of PROPOSAL_SECTIONS) {
    if (!section(proposal, name)?.trim()) errors.push(`proposal.md missing section: ${name}`);
  }

  const decomposition = section(proposal, 'Decomposition');
  const fields = {};
  for (const name of DECOMPOSITION_FIELDS) {
    fields[name] = field(decomposition, name);
    if (!fields[name]) errors.push(`Decomposition.${name} is empty`);
  }
  if (fields.change_count && !/^(0|1|N|\d+)$/.test(fields.change_count)) {
    errors.push(`Decomposition.change_count must be 0, 1, N, or a number (got ${fields.change_count})`);
  }
  const sources = tokens(fields.source_issue);
  if (fields.change_count && fields.change_count !== '0' && sources.length === 0) {
    errors.push('Decomposition.source_issue is empty for a non-zero change');
  }
  for (const source of sources) {
    if (!cardExists(root, source)) errors.push(`source_issue does not resolve: ${source}`);
  }

  const routing = section(proposal, 'Routing') ?? '';
  const changeClass = field(routing, 'class');
  if (!changeClass) errors.push('Routing.class is empty');
  else if (!/^(contract|protected)$/.test(changeClass)) {
    errors.push(`Routing.class must be contract or protected (got ${changeClass})`);
  }

  const approval = section(proposal, 'Approval') ?? '';
  const approvalWaived = /^[-*]\s*none:/m.test(approval);
  if (changeClass === 'protected' && approvalWaived) {
    errors.push('a protected change needs a named approval, not `none`');
  }
  if (!approvalWaived) {
    for (const name of ['approver', 'date', 'decision', 'conditions']) {
      if (!field(approval, name)) errors.push(`Approval.${name} is empty`);
    }
    if (!/^[-*]\s*decision:/m.test(approval)) errors.push('Approval.decision is missing');
    else if (/^[-*]\s*decision:\s*rejected/im.test(approval)) errors.push('Approval.decision is rejected');
    const approver = field(approval, 'approver');
    if (approver && /^(pending|tbd|n\/a)\b/i.test(approver)) {
      errors.push('Approval.approver must name a person or a real instruction, not pending/TBD/n/a');
    }
    const approvalDate = field(approval, 'date');
    if (approvalDate && !/^\d{4}-\d{2}-\d{2}$/.test(approvalDate)) {
      errors.push('Approval.date must be YYYY-MM-DD');
    }
  }

  const focus = section(proposal, 'Change Focus') ?? '';
  const policies = field(focus, 'triggered[_ ]policies');
  if (!policies) {
    errors.push('Change Focus.triggered policies is empty; name a policy or `none: <reason>`');
  } else if (!/^none\b/i.test(policies)) {
    for (const rel of tokens(policies)) {
      if (!exists(path.join(root, rel))) errors.push(`triggered policy does not resolve: ${rel}`);
    }
  }

  const tasks = exists(path.join(changeDir, 'tasks.md')) ? fs.readFileSync(path.join(changeDir, 'tasks.md'), 'utf8') : null;
  if (!tasks) {
    errors.push('missing tasks.md');
  } else {
    if (!/^- \[[ x]\]/m.test(tasks)) errors.push('tasks.md has no task checkbox');
    const delivery = section(tasks, 'Delivery Record');
    if (delivery === null) errors.push('tasks.md missing Delivery Record');
    else if (!delivery.trim()) errors.push('tasks.md Delivery Record is empty');
    const deviation = section(tasks, 'Deviation Register');
    if (deviation === null) errors.push('tasks.md missing Deviation Register');
    else if (!deviation.trim()) errors.push('tasks.md Deviation Register is empty');
  }

  const design = exists(path.join(changeDir, 'design.md')) ? fs.readFileSync(path.join(changeDir, 'design.md'), 'utf8') : null;
  if (!design) {
    errors.push('missing design.md');
  } else {
    for (const name of DESIGN_SECTIONS) {
      if (!section(design, name)?.trim()) errors.push(`design.md missing section: ${name}`);
    }
  }

  const metadata = exists(path.join(changeDir, '.openspec.yaml')) ? fs.readFileSync(path.join(changeDir, '.openspec.yaml'), 'utf8') : '';
  const skipSpecs = /^skip_specs:\s*true/m.test(metadata);
  if (!skipSpecs) {
    const specsDir = path.join(changeDir, 'specs');
    const specFiles = exists(specsDir)
      ? fs.readdirSync(specsDir, { recursive: true }).filter((file) => String(file).endsWith('spec.md')).map((file) => path.join(specsDir, String(file)))
      : [];
    if (specFiles.length === 0) {
      errors.push('no delta spec under specs/ (set skip_specs: true in .openspec.yaml for a docs/tooling change)');
    } else if (!specFiles.some((file) => /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED) Requirements/m.test(fs.readFileSync(file, 'utf8')))) {
      errors.push('delta spec has no ADDED/MODIFIED/REMOVED/RENAMED Requirements heading');
    } else {
      const capabilities = new Set(specFiles.map((file) => path.relative(specsDir, file).split(path.sep)[0]));
      if (capabilities.size > MAX_DELTA_CAPABILITIES) {
        errors.push(`delta spans ${capabilities.size} capabilities (${[...capabilities].sort().join(', ')}); at most ${MAX_DELTA_CAPABILITIES} — split at a landing boundary`);
      }
      let requirements = 0;
      for (const file of specFiles) {
        for (const block of fs.readFileSync(file, 'utf8').split(/^## /m).slice(1)) {
          if (!/^(ADDED|MODIFIED)\s+Requirements/i.test(block.split('\n', 1)[0].trim())) continue;
          requirements += (block.match(/^### Requirement:/gm) ?? []).length;
        }
      }
      if (requirements > MAX_DELTA_REQUIREMENTS) {
        errors.push(`delta carries ${requirements} added/modified requirements; at most ${MAX_DELTA_REQUIREMENTS} — split or re-scope the issue`);
      }
    }
  }
  return errors;
}

/** Shape of one live `_backlog` card. */
export function checkCardShape(root, file) {
  const errors = [];
  const text = fs.readFileSync(file, 'utf8');
  const head = text.split('\n').slice(0, 6).join('\n');
  const isBug = /严重级别:/.test(head);
  if (isBug) {
    const status = head.match(/状态:\s*([^|\n]+)/)?.[1]?.trim();
    if (!status) errors.push('bug card missing 状态');
    else if (!BUG_STATES.includes(status)) errors.push(`bug status "${status}" is not one of ${BUG_STATES.join('|')}`);
    for (const sectionName of ['症状', '根因', '复现', '修好判据', '修复关联']) {
      if (!new RegExp(`^##\\s+${sectionName}`, 'm').test(text)) errors.push(`bug card missing ${sectionName}`);
    }
    return errors;
  }

  if (!/立卡:/.test(head)) errors.push('issue card missing 立卡');
  if (!/类型:/.test(head)) errors.push('issue card missing 类型');
  const status = head.match(/状态:\s*([^|\n]+)/)?.[1]?.trim();
  if (!status) errors.push('issue card missing 状态');
  else if (!ISSUE_STATES.includes(status)) errors.push(`issue status "${status}" is not one of ${ISSUE_STATES.join('|')}`);
  const changeMap = section(text, 'Change map');
  if (!changeMap) {
    errors.push('issue card missing ## Change map');
  } else {
    const count = field(changeMap, 'change_count');
    const named = tokens(field(changeMap, 'changes'));
    if (!count) errors.push('Change map.change_count is empty');
    if (!field(changeMap, 'changes') && count !== '0') errors.push('Change map.changes is empty for a non-zero change');
    if (count === '0' && named.length > 0) errors.push('Change map.change_count: 0 but names changes');
    if (/^\d+$/.test(count ?? '') && Number(count) !== named.length) {
      errors.push(`Change map.change_count is ${count} but names ${named.length} change(s)`);
    }
    if (count === 'N' && named.length < 2) errors.push('Change map.change_count: N needs at least two changes');
  }
  if (!section(text, '验收标准')?.trim()) errors.push('issue card missing 验收标准');

  const graduated = /毕业门:\s*已过/.test(head);
  if (graduated && changeMap) {
    for (const id of tokens(field(changeMap, 'changes'))) {
      if (!changeExists(root, id)) errors.push(`graduated issue names a missing change: ${id}`);
    }
  }
  return errors;
}

export function resolveCli(root) {
  const local = path.join(root, 'node_modules/.bin/openspec');
  return exists(local) ? local : 'openspec';
}

/**
 * Repository gate for the intent → contract bridge: the OpenSpec CLI must be
 * present and green, every active change must carry the repo's shape, and every
 * live card must be actionable.
 */
export function checkOpenSpec(root) {
  const errors = [];
  const warnings = [];
  const cli = resolveCli(root);

  try {
    const version = execFileSync(cli, ['--version'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    if (!/^1\.14\./.test(version)) warnings.push(`openspec ${version} (expected 1.14.x)`);
  } catch {
    errors.push('openspec CLI not found; run `pnpm install` (the CLI is a pinned devDependency)');
  }

  if (errors.length === 0) {
    try {
      execFileSync(cli, ['validate', '--all', '--strict'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      const detail = `${error.stdout ?? ''}${error.stderr ?? ''}`
        .trim()
        .split('\n')
        .filter(Boolean)
        .slice(0, 6)
        .map((line) => (line.length > 240 ? `${line.slice(0, 240)}…` : line))
        .join(' | ');
      errors.push(`openspec validate --all --strict failed: ${detail || error.message}`);
    }
  }

  const changesDir = path.join(root, 'openspec/changes');
  if (exists(changesDir)) {
    for (const name of fs.readdirSync(changesDir)) {
      if (name === 'archive' || name.startsWith('.')) continue;
      const dir = path.join(changesDir, name);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const error of checkChangeShape(root, dir)) errors.push(`change ${name}: ${error}`);
    }
  }

  for (const pool of ['_backlog/issues', '_backlog/bugs']) {
    const dir = path.join(root, pool);
    if (!exists(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue;
      const file = path.join(dir, name);
      for (const error of checkCardShape(root, file)) errors.push(`${pool}/${name}: ${error}`);
    }
  }

  // Archived changes are history, but an archived record with open closeout
  // boxes is not trustworthy. This is the pre-archive check applied after the
  // fact; it is green today and goes red on the next incomplete archive.
  for (const result of auditArchive(root)) {
    for (const error of result.errors) errors.push(`archive ${result.name}: ${error}`);
  }

  for (const error of archiveIndexErrors(root)) errors.push(`archive index: ${error}`);

  return { ok: errors.length === 0, errors, warnings };
}
