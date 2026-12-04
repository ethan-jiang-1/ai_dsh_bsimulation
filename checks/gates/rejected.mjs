/**
 * Single parser and repository gate for `openspec/rejected/`, the fourth
 * quadrant of the OpenSpec single-authority system (`specs/` What,
 * `rejected/` Rejected routes & forbidden seams, `triggers.md` Deferred,
 * `policies/` + `CHARTER.md` cross-cutting invariants).
 *
 * Shared by the `rejected` gate, `checks/gates/openspec.mjs`,
 * `checks/gates/archive-status.mjs`, `tools/openspec/archive-index.mjs`, and
 * `tools/openspec/archive-change.mjs`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { discoverSpecFiles, exists, repoRoot, splitLedgerRow } from './lib.mjs';

export const REJECTED_DIR = 'openspec/rejected';
export const CONSTITUTION_FILE = 'openspec/rejected/README.md';
export const REJECTED_DOMAINS = ['platform', 'agent', 'run', 'artifacts', 'cockpit', 'repo'];
export const MAX_DOMAIN_BYTES = 35_840;
export const WARN_DOMAIN_BYTES = 30_720;
export const RETIRED_LEDGER_FILES = [
  'docs/reference/decisions.md',
  'docs/reference/decision-homes.md',
];
export const ALLOWED_SEAMS = [
  'host-boundary',
  'distribution',
  'deployment',
  'skill',
  'protocol',
  'state',
  'gate',
  'ui',
  'projection',
  'testing',
  'governance',
];
export const REQUIRED_FIELDS = ['Seam', 'Rejected', 'Why', 'Instead', 'Reopen when', 'Origin'];

const ACTIVE_HEADING = /^###\s+<a id="r-(\d{3,})"><\/a>R-(\d{3,})\s+(?:—|--)\s+(.+?)\s*$/;
const SUPERSEDED_ANCHOR = /^<a id="r-(\d{3,})"><\/a>R-(\d{3,})$/;
const FIELD_LINE = /^-\s+\*\*([^*]+?)\*\*[:：]\s*(.*)$/;
const SEPARATOR_CELL = /^:?-{3,}:?$/;
const PLACEHOLDER = /^(?:(?:tbd|todo|pending|n\/a)\b|\.\.\.|<[^>]+>|待定|未定|待补)/i;

function isRejectedPlaceholder(value) {
  return PLACEHOLDER.test(String(value ?? '').replaceAll('`', '').trim());
}

const CONSTITUTION_MARKERS = [
  '## Four-quadrant',
  '## Admission',
  '## Reopen',
  'openspec/specs/',
  'openspec/triggers.md',
  'openspec/policies/',
];

function extractSections(text) {
  const lines = String(text ?? '').split('\n');
  const sections = [];
  let fenced = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = /^##\s+(.+?)\s*$/.exec(lines[i]);
    if (match) sections.push({ name: match[1].trim(), start: i });
  }
  const map = new Map();
  const order = sections.map((item) => item.name);
  for (let i = 0; i < sections.length; i += 1) {
    const end = i + 1 < sections.length ? sections[i + 1].start : lines.length;
    const body = lines.slice(sections[i].start + 1, end);
    const list = map.get(sections[i].name) ?? [];
    list.push({ startLine: sections[i].start + 2, lines: body });
    map.set(sections[i].name, list);
  }
  return { order, map };
}

function parseFieldMap(blockLines) {
  const fields = new Map();
  let currentKey = null;
  let fenced = false;
  for (const line of blockLines) {
    const trimmed = line.trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const match = FIELD_LINE.exec(trimmed);
    if (match) {
      currentKey = match[1].trim();
      fields.set(currentKey, match[2].trim());
    } else if (currentKey && trimmed && !trimmed.startsWith('### ')) {
      fields.set(currentKey, `${fields.get(currentKey)} ${trimmed}`.trim());
    }
  }
  return fields;
}

function parseActiveEntries(sectionObj, domain, rawErrors) {
  const entries = [];
  if (!sectionObj) return entries;
  const { lines, startLine } = sectionObj;
  const headingIndices = [];
  let fenced = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      fenced = !fenced;
      continue;
    }
    if (!fenced && lines[i].startsWith('### ')) headingIndices.push(i);
  }
  for (let idx = 0; idx < headingIndices.length; idx += 1) {
    const start = headingIndices[idx];
    const end = idx + 1 < headingIndices.length ? headingIndices[idx + 1] : lines.length;
    const headingLine = lines[start];
    const lineNum = startLine + start;
    const match = ACTIVE_HEADING.exec(headingLine);
    if (!match || match[1] !== match[2]) {
      rawErrors.push(`${domain}.md:${lineNum}: malformed active heading (expected '### <a id="r-NNN"></a>R-NNN — <title>')`);
      continue;
    }
    const num = Number(match[2]);
    const canonical = String(num).padStart(3, '0');
    if (match[2] !== canonical) {
      rawErrors.push(`${domain}.md:${lineNum}: non-canonical id R-${match[2]} (expected R-${canonical})`);
    }
    const id = `R-${match[2]}`;
    const blockLines = lines.slice(start + 1, end);
    const fields = parseFieldMap(blockLines);
    const origin = fields.get('Origin') ?? '';
    const legacyIds = [...new Set([...origin.matchAll(/\bD(\d{1,3})\b/g)].map((hit) => `D${hit[1]}`))];
    entries.push({
      id,
      num,
      anchor: `r-${match[2]}`,
      domain,
      title: match[3].trim(),
      seam: fields.get('Seam') ?? '',
      rejected: fields.get('Rejected') ?? '',
      why: fields.get('Why') ?? '',
      instead: fields.get('Instead') ?? '',
      reopenWhen: fields.get('Reopen when') ?? '',
      origin,
      legacyIds,
      fields,
      line: lineNum,
      raw: [headingLine, ...blockLines].join('\n').trim(),
    });
  }
  return entries;
}

function parseSupersededRows(sectionObj, domain, rawErrors) {
  const rows = [];
  if (!sectionObj) return rows;
  const { lines, startLine } = sectionObj;
  let fenced = false;
  const tableLines = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (trimmed.startsWith('### ')) {
      rawErrors.push(`${domain}.md:${startLine + i}: ## Superseded must use the 1-line tombstone table, not ### headings`);
      continue;
    }
    if (trimmed.startsWith('|')) tableLines.push({ line, lineNum: startLine + i });
  }
  if (tableLines.length === 0) return rows;
  if (tableLines.length < 2) {
    rawErrors.push(`${domain}.md: ## Superseded table must include a header and separator row`);
    return rows;
  }
  const sep = splitLedgerRow(tableLines[1].line);
  if (sep.length !== 3 || !sep.every((cell) => SEPARATOR_CELL.test(cell))) {
    rawErrors.push(`${domain}.md: ## Superseded table must have a 3-column separator row`);
    return rows;
  }
  for (const item of tableLines.slice(2)) {
    const cells = splitLedgerRow(item.line);
    if (cells.length !== 3) {
      rawErrors.push(`${domain}.md:${item.lineNum}: ## Superseded row must have 3 columns`);
      continue;
    }
    const match = SUPERSEDED_ANCHOR.exec(cells[0]);
    if (!match || match[1] !== match[2]) {
      rawErrors.push(`${domain}.md:${item.lineNum}: ## Superseded first cell must be '<a id="r-NNN"></a>R-NNN'`);
      continue;
    }
    const num = Number(match[2]);
    const canonical = String(num).padStart(3, '0');
    if (match[2] !== canonical) {
      rawErrors.push(`${domain}.md:${item.lineNum}: non-canonical id R-${match[2]} (expected R-${canonical})`);
    }
    const route = cells[1];
    const supersededBy = cells[2];
    if (!route || isRejectedPlaceholder(route)) {
      rawErrors.push(`${domain}.md:${item.lineNum}: R-${match[2]} has an empty or placeholder Rejected route`);
    }
    if (!supersededBy || isRejectedPlaceholder(supersededBy)) {
      rawErrors.push(`${domain}.md:${item.lineNum}: R-${match[2]} has an empty or placeholder Superseded by`);
    }
    rows.push({
      id: `R-${match[2]}`,
      num: Number(match[2]),
      anchor: `r-${match[2]}`,
      domain,
      route,
      supersededBy,
      line: item.lineNum,
      raw: item.line,
    });
  }
  return rows;
}

/** Parse one `openspec/rejected/<domain>.md` volume. Pure: no filesystem access. */
export function parseRejectedVolume(text, domain = 'unknown') {
  const raw = String(text ?? '');
  const bytes = Buffer.byteLength(raw, 'utf8');
  const rawErrors = [];
  const { order, map } = extractSections(raw);

  for (const required of ['Scope', 'Active', 'Superseded']) {
    const found = map.get(required) ?? [];
    if (found.length !== 1) {
      rawErrors.push(`${domain}.md: must contain exactly one '## ${required}' section (found ${found.length})`);
    }
  }
  const idxScope = order.indexOf('Scope');
  const idxActive = order.indexOf('Active');
  const idxSup = order.indexOf('Superseded');
  if (idxScope >= 0 && idxActive >= 0 && idxSup >= 0 && !(idxScope < idxActive && idxActive < idxSup)) {
    rawErrors.push(`${domain}.md: sections must appear in order Scope -> Active -> Superseded`);
  }

  const active = parseActiveEntries(map.get('Active')?.[0] ?? null, domain, rawErrors);
  const superseded = parseSupersededRows(map.get('Superseded')?.[0] ?? null, domain, rawErrors);
  return { domain, bytes, active, superseded, rawErrors };
}

/** Expected domains: unique domains from `openspec/specs/` + `repo`, falling back to REJECTED_DOMAINS. */
export function expectedRejectedDomains(root = repoRoot()) {
  const specsDir = path.join(root, 'openspec/specs');
  const specFiles = discoverSpecFiles(specsDir);
  const nested = new Set();
  for (const entry of specFiles) {
    if (entry.capability.includes('/')) nested.add(entry.capability.split('/')[0]);
  }
  if (nested.size === 0) return [...REJECTED_DOMAINS];
  nested.delete('repo');
  return [...[...nested].sort(), 'repo'];
}

/** Load every domain volume under `openspec/rejected/`. */
export function loadRejectedCorpus(root = repoRoot()) {
  const dir = path.join(root, REJECTED_DIR);
  const domains = expectedRejectedDomains(root);
  const volumes = new Map();
  const active = [];
  const superseded = [];
  const errors = [];
  if (!exists(dir)) {
    return { domains, volumes, active, superseded, all: [], byId: new Map(), errors: [`missing ${REJECTED_DIR}/`] };
  }
  for (const domain of domains) {
    const file = path.join(dir, `${domain}.md`);
    if (!exists(file)) continue;
    const parsed = parseRejectedVolume(fs.readFileSync(file, 'utf8'), domain);
    volumes.set(domain, parsed);
    active.push(...parsed.active);
    superseded.push(...parsed.superseded);
  }
  const all = [...active, ...superseded].sort((a, b) => a.num - b.num);
  return {
    domains,
    volumes,
    active,
    superseded,
    all,
    byId: new Map(all.map((item) => [item.id, item])),
    errors,
  };
}

export function seamTokens(value) {
  return String(value ?? '')
    .replaceAll('`', '')
    .split(/[,|/]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * True when an `Origin` or `Superseded by` field names `changeId` as a whole
 * token (accepting either the bare slug or `<YYYY-MM-DD>-<slug>`), avoiding
 * prefix false positives such as `workspace-session` matching
 * `workspace-session-identity`.
 */
export function mentionsChangeId(text, changeId) {
  const raw = String(changeId ?? '').trim();
  const bare = raw.replace(/^\d{4}-\d{2}-\d{2}-/, '').trim();
  if (!bare) return false;
  const datedPrefix = /^\d{4}-\d{2}-\d{2}-/.test(raw) ? raw.slice(0, 11) : null;
  const datePart = datedPrefix ? `(?:${escapeRegExp(datedPrefix)})?` : '(?:\\d{4}-\\d{2}-\\d{2}-)?';
  const token = `${datePart}${escapeRegExp(bare)}`;
  const pathForm = new RegExp(`(?:^|[^A-Za-z0-9_-])(?:changes|archive)/${token}(?:/|(?![A-Za-z0-9_-]|\\.[A-Za-z0-9]))`);
  const bareForm = new RegExp(`(?:^|(?<![A-Za-z0-9_./-]))${token}(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9])`);
  const src = String(text ?? '');
  return pathForm.test(src) || bareForm.test(src);
}

function validateEntry(entry, errors) {
  for (const key of REQUIRED_FIELDS) {
    const val = entry.fields.get(key) ?? '';
    if (!val) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} missing required field **${key}**`);
    } else if (isRejectedPlaceholder(val)) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} field **${key}** is a placeholder (${val})`);
    }
  }
  const seams = seamTokens(entry.seam);
  if (seams.length === 0) {
    errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} declares no seam`);
  }
  for (const seam of seams) {
    if (!ALLOWED_SEAMS.includes(seam)) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} uses unknown seam '${seam}'`);
    }
  }
  if (entry.origin.includes('_backlog/')) {
    errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} Origin must not cite _backlog/ (${entry.origin})`);
  }
}

function validateConstitution(root, errors) {
  const file = path.join(root, CONSTITUTION_FILE);
  if (!exists(file)) {
    errors.push(`missing ${CONSTITUTION_FILE}`);
    return;
  }
  const text = fs.readFileSync(file, 'utf8');
  for (const marker of CONSTITUTION_MARKERS) {
    if (!text.includes(marker)) {
      errors.push(`${CONSTITUTION_FILE}: constitution missing required section or reference '${marker}'`);
    }
  }
}

function validateDirectoryParity(root, expectedDomains, errors) {
  const dir = path.join(root, REJECTED_DIR);
  if (!exists(dir)) {
    errors.push(`missing ${REJECTED_DIR}/ directory`);
    return;
  }
  const allowedFiles = new Set(['README.md', ...expectedDomains.map((d) => `${d}.md`)]);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.isDirectory()) {
      errors.push(`${REJECTED_DIR}/${entry.name}/: unexpected subdirectory (keep flat 1-file-per-domain volumes)`);
      continue;
    }
    if (!allowedFiles.has(entry.name)) {
      errors.push(`${REJECTED_DIR}/${entry.name}: unexpected file (domains must match openspec/specs/ domains + repo)`);
    }
  }
  for (const domain of expectedDomains) {
    if (!exists(path.join(dir, `${domain}.md`))) {
      errors.push(`missing ${REJECTED_DIR}/${domain}.md`);
    }
  }
}

function validateGlobalIds(corpus, errors) {
  if (corpus.active.length === 0) {
    errors.push(`${REJECTED_DIR}: no active R-NNN entries found (an empty corpus proves nothing)`);
    return;
  }
  const seen = new Map();
  for (const item of corpus.all) {
    if (seen.has(item.num)) {
      const prev = seen.get(item.num);
      errors.push(`duplicate ${item.id} (conflicts with ${prev.id}) in ${prev.domain}.md and ${item.domain}.md`);
    } else {
      seen.set(item.num, item);
    }
  }
  const nums = [...seen.values()].map((item) => item.num).sort((a, b) => a - b);
  if (nums[0] !== 1) errors.push(`R-NNN ids start at R-${String(nums[0]).padStart(3, '0')}; they must start at R-001`);
  const max = nums[nums.length - 1];
  const present = new Set(nums);
  const missing = [];
  for (let n = 1; n <= max; n += 1) {
    if (!present.has(n)) missing.push(`R-${String(n).padStart(3, '0')}`);
  }
  if (missing.length > 0) errors.push(`R-NNN ids are not contiguous; missing ${missing.join(', ')}`);

  for (const [domain, vol] of corpus.volumes) {
    for (const [label, list] of [['Active', vol.active], ['Superseded', vol.superseded]]) {
      for (let i = 1; i < list.length; i += 1) {
        if (list[i].num <= list[i - 1].num) {
          errors.push(`${domain}.md ${label} entries must be in strictly ascending R-NNN order (${list[i - 1].id} -> ${list[i].id})`);
        }
      }
    }
  }
}

/** Mechanical checks for `openspec/rejected/` and retired decision-ledger absence. */
export function checkRejected(root = repoRoot()) {
  const errors = [];
  const warnings = [];

  for (const rel of RETIRED_LEDGER_FILES) {
    if (exists(path.join(root, rel))) {
      errors.push(`retired ledger ${rel} must not reappear; record rejected routes in ${REJECTED_DIR}/`);
    }
  }

  validateConstitution(root, errors);
  const expectedDomains = expectedRejectedDomains(root);
  validateDirectoryParity(root, expectedDomains, errors);

  const corpus = loadRejectedCorpus(root);
  for (const [domain, vol] of corpus.volumes) {
    if (vol.bytes > MAX_DOMAIN_BYTES) {
      errors.push(`${REJECTED_DIR}/${domain}.md is ${vol.bytes} bytes; exceeds ${MAX_DOMAIN_BYTES}-byte domain cap`);
    } else if (vol.bytes > WARN_DOMAIN_BYTES) {
      warnings.push(`${REJECTED_DIR}/${domain}.md is ${vol.bytes} bytes; nearing ${MAX_DOMAIN_BYTES}-byte domain cap`);
    }
    errors.push(...vol.rawErrors);
    for (const item of vol.active) validateEntry(item, errors);
  }
  validateGlobalIds(corpus, errors);

  return { ok: errors.length === 0, errors, warnings };
}
