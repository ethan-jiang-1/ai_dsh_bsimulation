import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { auditArchive } from '../audit/archive.mjs';
import { archiveIndexErrors } from '../openspec/archive-index.mjs';
import { statusAuditErrors } from '../openspec/status-audit.mjs';
import { deltaCounts } from '../openspec/delta.mjs';
import { exists, resolveChange } from './lib.mjs';
import { isGenericPlaceholder, landingLines, parseChangeMap, parseHeader, readCard } from '../backlog/card.mjs';
import { checkResearchShape } from './research.mjs';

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

const FOCUS_FIELDS = [
  'primary owner',
  'seam',
  'bounded question',
  'adjacent contracts',
  'evidence seam',
  'not in scope',
  'triggered policies',
];

const ROUTING_FIELDS = ['single home', 'discovery entry', 'earliest capture layer'];

const DELIVERY_FIELDS = ['外部行为', '影响面', '实际跑了什么', '未执行的检查'];

const SEAMS = ['config', 'skill', 'protocol', 'state', 'gate', 'ui', 'distribution'];

const NON_HUMAN = /^(operator|agent|assistant|model|ai|system|bot)\b/i;

// One change must stay reviewable as one contract. The archive's p90 is two
// capabilities and four delta requirements; above that it is a programme, and
// a programme cannot land or be reviewed in one pass.
const MAX_DELTA_CAPABILITIES = 2;
const MAX_DELTA_REQUIREMENTS = 4;
const MAX_DELTA_BLOCKS = 6;

const ISSUE_STATES = ['推敲中', '已完备', '需要人', '已结'];
const BUG_STATES = ['调查中', '修就绪', '已落修', '已修'];

function stripComments(text) {
  return String(text).replace(/<!--[\s\S]*?-->/g, '');
}

/**
 * True for an empty value, an angle-bracket placeholder, the template's choice
 * list, and the known "not filled yet" markers. A real value that starts with a
 * known word (a sentence beginning "pending review") is not guessed at: the
 * checks that need a human use explicit patterns instead.
 */
function isPlaceholderValue(value) {
  if (value === null || value === undefined) return true;
  const text = String(value).replaceAll('`', '').trim();
  if (!text) return true;
  if (/^<[^>]*>(\s*:.*)?$/.test(text)) return true;
  if (/^<[^>]*>(\s*\|\s*<[^>]*>)*$/.test(text)) return true;
  if (/^(approved\s*\|\s*rejected)$/i.test(text)) return true;
  if (/^(pending|tbd|n\/a)\b/i.test(text)) return true;
  if (new RegExp(`^(?:${SEAMS.join('|')})(?:\\s*\\|\\s*(?:${SEAMS.join('|')}))+$`, 'i').test(text)) return true;
  return false;
}

function section(text, name) {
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

function subSection(text, name) {
  const lines = String(text ?? '').split('\n');
  const start = lines.findIndex((line) => new RegExp(`^###\\s+${name}\\s*$`, 'i').test(line.trim()));
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{2,3}\s+/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

/**
 * Section body with comments and pure placeholders removed. Markdown
 * subheadings do not count as content; otherwise an empty `## Capabilities`
 * with only `### New Capabilities` would look non-empty.
 */
function cleanSection(text, name) {
  const body = section(text, name);
  if (body === null) return null;
  return stripComments(body)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^#{3,6}\s+/.test(trimmed)) return false;
      const value = trimmed.replace(/^[-*]\s*/, '').replace(/^[A-Za-z][\w /-]*:\s*/, '').trim();
      return !isPlaceholderValue(value);
    })
    .join('\n');
}

function hasContent(text, name) {
  const clean = cleanSection(text, name);
  return Boolean(clean && clean.trim());
}

/** First `- key: value` in a section, including indented continuation lines. */
function field(body, key) {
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

function tokens(value) {
  if (!value) return [];
  return (String(value).match(/`[^`]+`/g) ?? String(value).split(/[,;]/))
    .map((token) => token.replaceAll('`', '').trim().replace(/^[-*]\s*/, '').trim())
    .filter((token) => token && !/^none(?:\s*:|$)/i.test(token) && token.toLowerCase() !== 'n/a');
}

/** Capability declarations are list lines, not comma-separated prose: a
 * semicolon inside "none: ..." must not become a capability. */
function capabilityTokens(body) {
  const out = [];
  for (const line of stripComments(body ?? '').split('\n')) {
    const item = line.trim().match(/^[-*]\s+(.*)$/);
    if (!item) continue;
    const value = item[1].trim();
    if (!value || /^none(?:\s*:|$)/i.test(value)) continue;
    const backtick = value.match(/`([^`]+)`/);
    if (backtick) {
      out.push(backtick[1].trim());
      continue;
    }
    out.push(value.split(/[;:]/)[0].trim());
  }
  return out.filter(Boolean);
}

function nonScope(proposal) {
  const body = section(proposal, 'What Changes');
  if (body === null) return null;
  const match = stripComments(body).match(/^[-*]\s*明确不做[：:]\s*(.*)$/m);
  return match ? match[1].trim() : null;
}

function decisionExists(root, id) {
  const file = path.join(root, 'docs/decisions.md');
  if (!exists(file)) return false;
  return new RegExp(`^\\|\\s*${id}\\s*\\|`, 'm').test(fs.readFileSync(file, 'utf8'));
}

function changeExists(root, id) {
  return Boolean(resolveChange(root, id));
}

function capabilityOf(specsDir, file) {
  return path.relative(specsDir, file).split(path.sep).slice(0, -1).join('/');
}

/** Shape of one active change directory. Returns a list of human-readable errors. */
export function checkChangeShape(root, changeDir) {
  const errors = [];
  const changeId = path.basename(changeDir);
  const proposalFile = path.join(changeDir, 'proposal.md');
  const proposal = exists(proposalFile) ? fs.readFileSync(proposalFile, 'utf8') : null;
  if (!proposal) return ['missing proposal.md'];

  const metadataFile = path.join(changeDir, '.openspec.yaml');
  const metadata = exists(metadataFile) ? fs.readFileSync(metadataFile, 'utf8') : '';
  if (!exists(metadataFile)) errors.push('missing .openspec.yaml');
  else if (!/^schema:\s*bizsim\s*$/m.test(metadata)) {
    errors.push('.openspec.yaml schema must be bizsim (the project schema owns the change shape)');
  }
  const skipSpecs = /^skip_specs:\s*true/m.test(metadata);

  for (const name of PROPOSAL_SECTIONS) {
    if (section(proposal, name) === null) errors.push(`proposal.md missing section: ${name}`);
    else if (!hasContent(proposal, name)) errors.push(`proposal.md empty section: ${name}`);
  }

  const decomposition = stripComments(section(proposal, 'Decomposition') ?? '');
  const fields = {};
  for (const name of DECOMPOSITION_FIELDS) {
    fields[name] = field(decomposition, name);
    if (!fields[name]) errors.push(`Decomposition.${name} is empty`);
    else if (isPlaceholderValue(fields[name])) errors.push(`Decomposition.${name} is a placeholder`);
  }
  if (fields.change_count && !/^(0|1|N|\d+)$/.test(fields.change_count)) {
    errors.push(`Decomposition.change_count must be 0, 1, N, or a number (got ${fields.change_count})`);
  }
  const sources = tokens(fields.source_issue);
  if (fields.change_count && fields.change_count !== '0' && sources.length === 0) {
    errors.push('Decomposition.source_issue is empty for a non-zero change');
  }
  if (sources.length > 1) {
    errors.push('Decomposition.source_issue names more than one card; use carried_issues for co-delivery');
  }

  for (const source of sources) {
    const card = readCard(root, source);
    if (!card) {
      errors.push(`source_issue does not resolve: ${source}`);
      continue;
    }
    const { header, map } = card;
    if (header.severity !== null) {
      if (!['修就绪', '已落修'].includes(header.status)) {
        errors.push(`source bug ${source} is not ready (status ${header.status ?? 'missing'})`);
      }
      const fix = (header.fix ?? '').replaceAll('`', '').trim();
      if (fix && !/^none\b/i.test(fix) && fix !== changeId && resolveChange(root, fix)?.id !== changeId) {
        errors.push(`source bug ${source} names a different fix: ${fix}`);
      }
      continue;
    }
    if (header.status !== '已完备') {
      errors.push(`source issue ${source} is not 已完备 (status ${header.status ?? 'missing'})`);
    }
    if (!map) {
      errors.push(`source issue ${source} has no Change map`);
      continue;
    }
    if (map.count === 'pending') {
      errors.push(`source issue ${source} has a pending Change map; decide it before opening a change`);
      continue;
    }
    if (map.count === '0') {
      errors.push(`source issue ${source} claims no owned change; use carried_by for co-delivery`);
      continue;
    }
    const ownsChange = map.changes.some((id) => id === changeId || resolveChange(root, id)?.id === changeId);
    if (!ownsChange) errors.push(`source issue ${source} does not name this change in its Change map`);
    if (fields.change_count && map.count && fields.change_count !== map.count) {
      errors.push(`Decomposition.change_count ${fields.change_count} does not match source issue ${source} count ${map.count}`);
    }
    if (/^\d+$/.test(map.count ?? '') && Number(map.count) > 1) {
      const thisChange = field(decomposition, 'this_change');
      if (!thisChange) {
        errors.push('Decomposition.this_change is empty for a multi-change source');
      } else {
        const match = thisChange.match(/^(\d+)\/(\d+|N)$/);
        if (!match) errors.push(`Decomposition.this_change must be n/N (got ${thisChange})`);
        else if (match[2] !== 'N' && Number(match[2]) !== Number(map.count)) {
          errors.push(`Decomposition.this_change denominator ${match[2]} does not match source count ${map.count}`);
        } else if (Number(match[1]) < 1 || (match[2] !== 'N' && Number(match[1]) > Number(match[2]))) {
          errors.push(`Decomposition.this_change is outside 1..${match[2]}`);
        }
      }
    }
  }

  const carried = tokens(field(decomposition, 'carried_issues'));
  for (const id of carried) {
    const card = readCard(root, id);
    if (!card) {
      errors.push(`carried_issues does not resolve: ${id}`);
      continue;
    }
    if (card.header.status !== '已完备') {
      errors.push(`carried issue ${id} is not 已完备 (status ${card.header.status ?? 'missing'})`);
    }
    if (!card.map) {
      errors.push(`carried issue ${id} has no Change map`);
      continue;
    }
    if (card.map.count !== '0' || card.map.changes.length > 0) {
      errors.push(`carried issue ${id} must use change_count: 0 with changes: none`);
    }
    if ((card.map.carriedBy ?? '').replaceAll('`', '').trim() !== changeId) {
      errors.push(`carried issue ${id} must name carried_by: ${changeId}`);
    }
  }

  const whatChanges = section(proposal, 'What Changes');
  if (whatChanges !== null) {
    const scope = nonScope(proposal);
    if (scope === null) errors.push('What Changes must carry `- 明确不做：<non-scope>`');
    else if (!scope || isPlaceholderValue(scope)) errors.push('What Changes non-scope is empty or a placeholder');
  }

  const impact = stripComments(section(proposal, 'Impact') ?? '');
  for (const name of ['Owner files', 'Compatibility', 'Acceptance']) {
    const value = field(impact, name);
    if (!value) errors.push(`Impact.${name} is empty`);
    else if (isPlaceholderValue(value)) errors.push(`Impact.${name} is a placeholder`);
  }

  const routing = stripComments(section(proposal, 'Routing') ?? '');
  const changeClass = field(routing, 'class');
  if (!changeClass) errors.push('Routing.class is empty');
  else if (!/^(contract|protected)$/.test(changeClass)) {
    errors.push(`Routing.class must be contract or protected (got ${changeClass})`);
  }
  for (const name of ROUTING_FIELDS) {
    const value = field(routing, name);
    if (!value) errors.push(`Routing.${name} is empty`);
    else if (isPlaceholderValue(value)) errors.push(`Routing.${name} is a placeholder`);
  }

  const approval = stripComments(section(proposal, 'Approval') ?? '');
  const noneMatch = approval.match(/^[-*]\s*none[：:]\s*(.*)$/m);
  const approvalNone = noneMatch ? noneMatch[1].trim() : null;

  if (changeClass === 'contract') {
    if (approvalNone === null) {
      errors.push('a contract change must write `- none: not a protected surface`; a named approval belongs to protected');
    } else if (!approvalNone || isPlaceholderValue(approvalNone)) {
      errors.push('Approval.none needs a real reason');
    }
  }

  if (changeClass === 'protected') {
    if (approvalNone !== null) errors.push('a protected change needs a named approval, not `none`');
    const approver = field(approval, 'approver');
    if (!approver) errors.push('Approval.approver is empty');
    else if (!/^human:\s*\S+/i.test(approver)) errors.push('a protected change needs `approver: human: <name>`');
    else if (NON_HUMAN.test(approver.replace(/^human:\s*/i, ''))) {
      errors.push('Approval.approver must be a human, not an operator/agent/system');
    } else if (/^(human:\s*)?(pending|tbd|n\/a)\b/i.test(approver)) {
      errors.push('Approval.approver must name a human, not pending/TBD/n/a');
    }
    const decision = field(approval, 'decision');
    if (!decision) errors.push('Approval.decision is empty');
    else if (decision !== 'approved') errors.push('a protected change needs `decision: approved`');
    const approvalDate = field(approval, 'date');
    if (!approvalDate) errors.push('Approval.date is empty');
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(approvalDate)) errors.push('Approval.date must be YYYY-MM-DD');
    const conditions = field(approval, 'conditions');
    if (!conditions) errors.push('Approval.conditions is empty');
    else if (isPlaceholderValue(conditions)) errors.push('Approval.conditions is a placeholder');
    const decisionId = field(approval, 'decision_id');
    if (!decisionId) errors.push('Approval.decision_id is empty; a protected change needs a `D<n>` line');
    else if (!/^D\d+$/.test(decisionId)) errors.push('Approval.decision_id must be D<n>');
    else if (!decisionExists(root, decisionId)) errors.push(`Approval.decision_id does not resolve: ${decisionId}`);
  }

  const focus = stripComments(section(proposal, 'Change Focus') ?? '');
  for (const name of FOCUS_FIELDS) {
    const value = field(focus, name);
    if (!value) errors.push(`Change Focus.${name} is empty`);
    else if (isPlaceholderValue(value)) errors.push(`Change Focus.${name} is a placeholder`);
  }
  const seam = field(focus, 'seam');
  if (seam && !SEAMS.includes(seam)) errors.push(`Change Focus.seam must be one of ${SEAMS.join('|')}`);
  const policies = field(focus, 'triggered[_ ]policies');
  if (policies && !/^none\b/i.test(policies)) {
    for (const rel of tokens(policies)) {
      if (!exists(path.join(root, rel))) errors.push(`triggered policy does not resolve: ${rel}`);
    }
  }

  const tasksFile = path.join(changeDir, 'tasks.md');
  const tasks = exists(tasksFile) ? fs.readFileSync(tasksFile, 'utf8') : null;
  if (!tasks) {
    errors.push('missing tasks.md');
  } else {
    if (!/^- \[[ x]\]/m.test(tasks)) errors.push('tasks.md has no task checkbox');
    const delivery = section(tasks, 'Delivery Record');
    if (delivery === null) errors.push('tasks.md missing Delivery Record');
    else {
      for (const label of DELIVERY_FIELDS) {
        const value = field(stripComments(delivery), label);
        if (!value) errors.push(`Delivery Record.${label} is empty`);
        else if (isPlaceholderValue(value)) errors.push(`Delivery Record.${label} is a placeholder`);
      }
    }
    const deviation = section(tasks, 'Deviation Register');
    if (deviation === null) errors.push('tasks.md missing Deviation Register');
    else if (!hasContent(tasks, 'Deviation Register')) errors.push('tasks.md Deviation Register is empty');
  }

  const designFile = path.join(changeDir, 'design.md');
  const design = exists(designFile) ? fs.readFileSync(designFile, 'utf8') : null;
  if (!design) {
    errors.push('missing design.md');
  } else {
    for (const name of DESIGN_SECTIONS) {
      if (section(design, name) === null) errors.push(`design.md missing section: ${name}`);
      else if (!hasContent(design, name)) errors.push(`design.md empty section: ${name}`);
    }
  }

  const specsDir = path.join(changeDir, 'specs');
  const specFiles = exists(specsDir)
    ? fs.readdirSync(specsDir, { recursive: true })
      .filter((file) => String(file).endsWith('spec.md'))
      .map((file) => path.join(specsDir, String(file)))
    : [];
  const deltaCapabilities = new Set(specFiles.map((file) => capabilityOf(specsDir, file)));

  const capabilitiesBody = section(proposal, 'Capabilities') ?? '';
  const declaredTokens = [
    ...capabilityTokens(subSection(capabilitiesBody, 'New Capabilities')),
    ...capabilityTokens(subSection(capabilitiesBody, 'Modified Capabilities')),
  ];
  const declared = new Set();
  for (const capability of declaredTokens) {
    if (isPlaceholderValue(capability)) {
      errors.push(`Capabilities contains a placeholder: ${capability}`);
      continue;
    }
    declared.add(capability);
  }

  if (skipSpecs) {
    if (specFiles.length > 0) errors.push('skip_specs change has delta specs; remove them or drop skip_specs');
    if (declared.size > 0) errors.push('skip_specs change declares capabilities; a tooling change must declare none');
  } else if (specFiles.length === 0) {
    errors.push('no delta spec under specs/ (set skip_specs: true in .openspec.yaml for a docs/tooling change)');
  } else if (!specFiles.some((file) => /^##\s+(ADDED|MODIFIED|REMOVED|RENAMED) Requirements/m.test(fs.readFileSync(file, 'utf8')))) {
    errors.push('delta spec has no ADDED/MODIFIED/REMOVED/RENAMED Requirements heading');
  } else {
    if (deltaCapabilities.size > MAX_DELTA_CAPABILITIES) {
      errors.push(`delta spans ${deltaCapabilities.size} capabilities (${[...deltaCapabilities].sort().join(', ')}); at most ${MAX_DELTA_CAPABILITIES} — split at a landing boundary`);
    }
    for (const capability of declared) {
      if (!deltaCapabilities.has(capability)) errors.push(`declared capability has no delta spec: ${capability}`);
    }
    for (const capability of deltaCapabilities) {
      if (!declared.has(capability)) errors.push(`delta capability is not declared in proposal: ${capability}`);
    }
    const counts = deltaCounts(changeDir);
    const requirements = counts.added + counts.modified;
    if (requirements > MAX_DELTA_REQUIREMENTS) {
      errors.push(`delta carries ${requirements} added/modified requirements; at most ${MAX_DELTA_REQUIREMENTS} — split or re-scope the issue`);
    }
    if (counts.total > MAX_DELTA_BLOCKS) {
      errors.push(`delta carries ${counts.total} requirement blocks (A/M/R ${counts.added}/${counts.modified}/${counts.removed}); at most ${MAX_DELTA_BLOCKS} — split or re-scope the issue`);
    }
  }

  return errors;
}

/** Shape of one live `_backlog` card. */
export function checkCardShape(root, file) {
  const errors = [];
  const text = fs.readFileSync(file, 'utf8');
  const header = parseHeader(text);
  const isBug = header.severity !== null;
  if (isBug) {
    if (!header.status) errors.push('bug card missing 状态');
    else if (!BUG_STATES.includes(header.status)) errors.push(`bug status "${header.status}" is not one of ${BUG_STATES.join('|')}`);
    for (const sectionName of ['症状', '根因', '复现', '修好判据', '修复关联']) {
      if (!new RegExp(`^##\\s+${sectionName}`, 'm').test(text)) errors.push(`bug card missing ${sectionName}`);
    }
    return errors;
  }

  if (!header.created) errors.push('issue card missing 立卡');
  if (!header.type) errors.push('issue card missing 类型');
  if (!header.status) errors.push('issue card missing 状态');
  else if (!ISSUE_STATES.includes(header.status)) errors.push(`issue status "${header.status}" is not one of ${ISSUE_STATES.join('|')}`);

  const needsMap = ['已完备', '已结'].includes(header.status);
  const map = parseChangeMap(text);
  if (!map && needsMap) errors.push('issue card missing ## Change map');

  if (map) {
    const fields = [
      ['change_count', map.count],
      ['changes', field(map.body, 'changes')],
      ['why_this_many', map.whyThisMany],
      ['not_split_because', map.notSplitBecause],
      ['landing_order', map.landingOrder],
    ];
    for (const [name, value] of fields) {
      if (!value) errors.push(`Change map.${name} is empty`);
    }
    const count = map.count;
    if (count && !/^(pending|0|1|N|\d+)$/.test(count)) {
      errors.push(`Change map.change_count must be pending, 0, 1, N, or a number (got ${count})`);
    }
    if (count === 'pending') {
      if (map.changes.length > 0) errors.push('Change map.change_count: pending must not name changes');
      if (map.carriedBy) errors.push('Change map.change_count: pending must not carry a change');
      if (isGenericPlaceholder(map.whyThisMany)) errors.push('Change map.pending needs a real reason in why_this_many');
    } else if (count === '0') {
      if (map.changes.length > 0) errors.push('Change map.change_count: 0 but names changes');
      if (isGenericPlaceholder(map.whyThisMany)) errors.push('Change map.change_count: 0 needs a direct/decision reason');
    } else if (count === 'N') {
      if (map.changes.length < 2) errors.push('Change map.change_count: N needs at least two changes');
    } else if (/^\d+$/.test(count ?? '')) {
      if (Number(count) !== map.changes.length) {
        errors.push(`Change map.change_count is ${count} but names ${map.changes.length} change(s)`);
      }
    }
    if (map.carriedBy && count !== '0') {
      errors.push('Change map.carried_by is only valid with change_count: 0 and changes: none');
    }
    for (const [name, value] of [['why_this_many', map.whyThisMany], ['not_split_because', map.notSplitBecause], ['landing_order', map.landingOrder]]) {
      if (value && count !== 'pending' && isGenericPlaceholder(value)) {
        errors.push(`Change map.${name} is a placeholder for a decided map`);
      }
    }
  }

  if (!hasContent(text, '验收标准')) errors.push('issue card missing 验收标准');
  if (needsMap && !hasContent(text, '问题与期望结果')) errors.push('issue card missing 问题与期望结果');

  if (header.status === '已结') {
    const lines = landingLines(text);
    if (lines.length === 0) errors.push('closed issue card missing ## 落地关联 change line');
    if (map) {
      if (map.count === 'pending') errors.push('closed issue card still has a pending Change map');
      const needed = [...map.changes, ...(map.carriedBy ? [map.carriedBy] : [])];
      for (const id of needed) {
        if (!changeExists(root, id)) errors.push(`closed issue card names a missing change: ${id}`);
      }
      if (map.count === '0' && !map.carriedBy) {
        const none = lines.find((item) => /^[-*]\s*change:\s*none\b/i.test(item.line));
        if (!none) errors.push('closed issue with 0 changes needs `- change: none (<reason>)`');
        else if (!/^[-*]\s*change:\s*none\s*[（(].+[)）]\s*$/i.test(none.line)) {
          errors.push('closed issue with 0 changes needs a reason on `- change: none (...)`');
        }
      }
    }
  }

  // Legacy compatibility: archived cards and old live cards may still carry
  // `毕业门`. It no longer drives the state model, but a card that claims it
  // must still name changes that exist.
  const graduated = /毕业门:\s*已过/.test(header.head);
  if (graduated && map) {
    for (const id of map.changes) {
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
 * present and green, the project schema must validate, every active change must
 * carry the repo's shape, every live card must be actionable, and both research
 * shelves must keep the thread index / title page shape that makes a thread's
 * archive criterion decidable.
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
      execFileSync(cli, ['schema', 'validate', 'bizsim'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      const detail = `${error.stdout ?? ''}${error.stderr ?? ''}`
        .trim()
        .split('\n')
        .filter(Boolean)
        .slice(0, 6)
        .map((line) => (line.length > 240 ? `${line.slice(0, 240)}…` : line))
        .join(' | ');
      errors.push(`openspec schema validate bizsim failed: ${detail || error.message}`);
    }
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

  // The research shelf is the other half of the `_backlog` shape contract: a
  // thread's title page is what makes "the last consumer left" decidable.
  for (const error of checkResearchShape(root).errors) errors.push(error);

  // Archived changes are history, but an archived record with open closeout
  // boxes is not trustworthy. This is the pre-archive check applied after the
  // fact; it is green today and goes red on the next incomplete archive.
  for (const result of auditArchive(root)) {
    for (const error of result.errors) {
      if (result.version === 'v1') warnings.push(`archive ${result.name}: ${error}`);
      else errors.push(`archive ${result.name}: ${error}`);
    }
  }

  for (const error of archiveIndexErrors(root)) errors.push(`archive index: ${error}`);
  for (const error of statusAuditErrors(root)) errors.push(`archive status: ${error}`);

  return { ok: errors.length === 0, errors, warnings };
}
