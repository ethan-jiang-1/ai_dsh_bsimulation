import fs from 'node:fs';
import path from 'node:path';
import { GrammarError, RULE, keyLines, normalizeLines, parseDocument, scanStructure } from './document.mjs';
import { assertContainedPath } from './paths.mjs';
import { readState } from './state.mjs';
import { writeTransaction } from './write.mjs';
import { caseFiles, finalFile } from './read.mjs';
import { decisionRows } from './decisions.mjs';
import {
  BRIEF_SCHEMA,
  BRIEF_SCHEMA_VERSION,
  REGION_END,
  REGION_START,
  array,
  assessmentPath,
  briefDigest,
  briefPath,
  readBrief,
  text,
  validateBrief,
} from './brief-core.mjs';

function lineSlices(raw) {
  const slices = [];
  let offset = 0;
  for (const part of raw.split(/(\r\n|\r|\n)/)) {
    if (part === '\r\n' || part === '\r' || part === '\n') {
      offset += part.length;
      continue;
    }
    slices.push({ start: offset, line: part });
    offset += part.length;
  }
  return slices;
}

/**
 * The marked region in a rendered document, or null. A marker counts only as
 * structure: a standalone line that is neither fenced nor swallowed by an HTML
 * comment. An inline-code mention of the marker is prose, not a region opening.
 * Fails closed on G4/G21.
 */
export function readRegion(documentText) {
  const raw = String(documentText ?? '');
  const slices = lineSlices(raw);
  const lines = normalizeLines(raw);
  const { fences, issues } = scanStructure(lines);
  if (issues[0]) throw new GrammarError(issues[0].rule, issues[0].message);
  // The marker is itself an HTML comment, so "is this line a comment" cannot
  // discriminate it from a hidden mention; "was a comment still open when this
  // line began" can.
  const insideComment = (index) => index > 0
    && scanStructure(lines.slice(0, index)).issues.some((issue) => issue.rule === RULE.COMMENT);
  const markerAt = (index, marker) => !fences[index]
    && lines[index] !== undefined
    && lines[index].trim() === marker
    && !insideComment(index);
  let startSlice = -1;
  for (let index = 0; index < slices.length; index += 1) {
    if (markerAt(index, REGION_START)) {
      startSlice = index;
      break;
    }
  }
  if (startSlice < 0) return null;
  // Offsets come from the raw slices: `normalizeLines` strips a BOM, so a
  // marker on line 0 of a BOM document would shift by one.
  const startInLine = slices[startSlice].line.indexOf(REGION_START);
  const start = slices[startSlice].start + startInLine;
  for (let index = startSlice; index < slices.length; index += 1) {
    if (!markerAt(index, REGION_END)) continue;
    const hit = slices[index].line.indexOf(REGION_END);
    const endOffset = slices[index].start + hit;
    return {
      start,
      end: endOffset + REGION_END.length,
      body: raw.slice(start + REGION_START.length, endOffset).trim(),
    };
  }
  return null;
}

export function regionDigest(documentText) {
  const region = readRegion(documentText);
  if (!region) return null;
  const entry = keyLines(parseDocument(region.body)).find((row) => row.key === 'brief_digest');
  return entry && /^[a-f0-9]{64}$/.test(entry.value) ? entry.value : null;
}

function list(value) {
  return array(value).map((item) => String(item)).filter(Boolean).join(', ') || 'none';
}

function renderCall(brief) {
  const call = brief.call ?? {};
  return [
    `- recommendation: ${call.recommendation ?? 'missing'}`,
    `- confidence: ${call.confidence ?? 'missing'} — ${call.confidence_reason ?? 'missing reason'}`,
    `- owner: ${call.owner ?? 'missing'}`,
    `- clock: ${call.clock || 'not declared'}`,
    `- reversibility: ${call.reversibility || 'not declared'}`,
    `- review date: ${call.review_date || 'not set'}`,
  ].join('\n');
}

function renderCrux(brief) {
  return array(brief.crux).map((item) => {
    const refs = array(item.refs).join(', ') || item.formula_ref || 'no ref';
    const hasOwnerRoute = Boolean(item.owner || item.route);
    const tail = item.status === 'verified' && !hasOwnerRoute
      ? refs
      : `${refs}; ${item.owner || 'no owner'}/${item.route || 'no route'}`;
    return `- [${item.status}] ${item.claim} — ${item.why} (${tail})`;
  }).join('\n');
}

/** One table cell: a pipe is data (G10 `\|`), and a newline cannot break the row. */
function cell(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/[\r\n]+/g, ' ');
}

function renderChange(brief) {
  const rows = array(brief.change).map((item) => {
    const current = item.current ?? item.baseline ?? 'not stated';
    const threshold = (typeof item.threshold === 'number' && Number.isFinite(item.threshold))
      ? String(item.threshold)
      : (text(item.threshold) || 'not computed');
    const source = text(item.source) || array(item.refs).join(', ') || text(item.reason) || 'not stated';
    return `| ${cell(item.variable)} | ${cell(current)} | ${cell(threshold)} | ${cell(item.effect)} | ${cell(item.unit)} | ${cell(item.period)} | ${cell(source)} |`;
  });
  return ['| variable | current | threshold | effect | unit | period | source |', '|---|---|---|---|---|---|---|', ...rows].join('\n');
}

function renderAgainst(brief) {
  const dissent = array(brief.against?.dissent).map((item) => {
    const claim = text(item.claim) || text(item.dissent) || '(not provided)';
    const resolve = text(item.what_would_resolve) || text(item.resolved_by) || '(not stated)';
    return `- dissent ${text(item.lens) || '(unnamed lens)'}: ${claim} — resolve: ${resolve}`;
  });
  const red = array(brief.against?.red_team).map((item) => {
    const failure = text(item.failure_mode) || text(item.criterion) || '(not named)';
    const kill = text(item.kill_criterion) || text(item.criterion) || '(not stated)';
    return `- red team: ${failure} — kill: ${kill}`;
  });
  return [...dissent, ...red].join('\n') || '- none recorded';
}

function renderGaps(brief) {
  return array(brief.gaps).map((item) => {
    const kind = String(item.route_kind ?? '');
    const rawRoute = String(item.route ?? '');
    const prefix = `${kind}:`;
    const route = kind && rawRoute.toLowerCase().startsWith(prefix.toLowerCase())
      ? rawRoute.slice(prefix.length).trimStart()
      : rawRoute;
    return `- ${item.gap}${item.critical ? ' (critical)' : ''} — ${item.impact}; owner ${item.owner}; route ${kind}:${route}; due ${item.due}`;
  }).join('\n') || '- none';
}

function renderInstrument(brief) {
  const instrument = brief.instrument ?? {};
  const panel = instrument.panel ?? {};
  const validation = instrument.validation ?? {};
  const conditions = array(validation.conditions).map((item) => `${item.id} ${item.severity} ${item.status}: ${item.text}`).join('; ') || 'none';
  return [
    `- inputs: ${instrument.inputs ?? 'missing'}`,
    `- analysis: ${instrument.analysis ?? 'missing'}`,
    `- panel: ${panel.nature ?? 'missing'}; ${panel.confidence ?? '?'} on ${panel.scale ?? 'missing scale'}`,
    `- validation: assessment ${validation.assessment ?? 'missing'}; candidate ${validation.candidate ?? 'missing'}; conditions ${conditions}`,
    `- not done: ${instrument.not_done ?? 'missing'}`,
  ].join('\n');
}

function renderAsk(brief) {
  const ask = brief.ask ?? {};
  const options = array(ask.options).map((item) => `- ${item.label} — ${item.consequence} (protocol: ${item.protocol_option})`).join('\n');
  return [`Question: ${ask.question ?? 'missing'}`, '', options, '', `Recommended: ${ask.recommended ?? 'not stated'}`].join('\n');
}

export function renderBriefText(brief, digest) {
  return [
    REGION_START,
    '',
    '## Decision brief',
    '',
    `- brief_digest: ${digest}`,
    `- as_of: ${brief.provenance?.as_of ?? 'missing'}`,
    `- schema: ${brief.schema ?? BRIEF_SCHEMA}`,
    '',
    '### The call',
    '',
    renderCall(brief),
    '',
    '### The crux',
    '',
    renderCrux(brief),
    '',
    '### What would change the answer',
    '',
    renderChange(brief),
    '',
    '### The case against',
    '',
    renderAgainst(brief),
    '',
    "### What we don't know",
    '',
    renderGaps(brief),
    '',
    '### How this run was made',
    '',
    renderInstrument(brief),
    '',
    '### Your call',
    '',
    renderAsk(brief),
    '',
    '### Provenance',
    '',
    `- decisions recorded: ${list(brief.provenance?.decisions_recorded)}`,
    `- source iteration: ${brief.provenance?.source_iteration ?? 'missing'}`,
    `- source basis digest: ${brief.provenance?.source_basis_digest ?? 'null'}`,
    '',
    REGION_END,
  ].join('\n');
}

function replaceRegion(documentText, block) {
  const region = readRegion(documentText);
  if (!region) return null;
  const prefix = documentText
    .slice(0, region.start)
    .replace(/(?:^|\n)##\s+Decision brief[ \t]*\r?\n\s*$/i, (match) => (match.startsWith('\n') ? '\n' : ''));
  return `${prefix}${block}${documentText.slice(region.end)}`;
}

/**
 * Render the brief into ASSESSMENT (required) and FINAL (when it exists).
 * Returns the digest and the files written; refuses before writing anything.
 */
/** A writable regular file inside the case, with no symlinked component. */
function targetProblem(runDir, file) {
  try {
    assertContainedPath(runDir, file, { rejectSymlinks: true });
  } catch (error) {
    return error.message;
  }
  const rel = path.relative(runDir, file);
  // bizsim-lint-allow no-raw-case-fs: existence/writable precheck after assertContainedPath(rejectSymlinks)
  if (!fs.existsSync(file)) return `${rel} is missing`;
  try {
    // bizsim-lint-allow no-raw-case-fs: W_OK precheck after assertContainedPath(rejectSymlinks)
    fs.accessSync(file, fs.constants.W_OK);
  } catch {
    return `${rel} is not writable`;
  }
  return null;
}

function syncRecordedDecisions(runDir, brief) {
  const confirmed = decisionRows(runDir)
    .filter((row) => String(row.status ?? '').toLowerCase() === 'confirmed')
    .map((row) => row.id);
  if (confirmed.length === 0) return brief;
  const current = array(brief.provenance?.decisions_recorded)
    .map((item) => text(item))
    .filter(Boolean);
  const merged = [...new Set([...current, ...confirmed])];
  return { ...brief, provenance: { ...(brief.provenance ?? {}), decisions_recorded: merged } };
}

export function writeBrief(runDir, deps = {}) {
  const rename = deps.rename ?? fs.renameSync;
  let brief;
  try {
    ({ brief } = readBrief(runDir));
  } catch (error) {
    return { ok: false, errors: [error.message] };
  }
  if (!brief) return { ok: false, errors: ['assessment/DECISION.json is missing'] };
  const state = readState(runDir);
  if (!Number.isInteger(state.run_schema_version) || state.run_schema_version < BRIEF_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [`run_schema_version ${state.run_schema_version ?? 'legacy'} is brief-legacy; --write requires v${BRIEF_SCHEMA_VERSION} and does not migrate`],
    };
  }
  let synced;
  try {
    synced = syncRecordedDecisions(runDir, brief);
  } catch (error) {
    return { ok: false, errors: [error.message] };
  }
  const validation = validateBrief(synced, { runType: state.run_type, state });
  if (validation.errors.length > 0) return { ok: false, errors: validation.errors };
  const digest = briefDigest(runDir, synced);
  const block = renderBriefText(synced, digest);
  if (/(?::|\|)\s*undefined(?:\s*[—|]|\s*$)/m.test(block) || block.includes('[object Object]')) {
    return {
      ok: false,
      errors: ['rendered brief contains undefined or [object Object]; name against.dissent[].claim, against.red_team[].failure_mode/kill_criterion, and change[].current/source'],
    };
  }
  const targets = [assessmentPath(runDir)];
  const final = finalFile(runDir);
  if (final.isFile) targets.push(final.path);
  const decisionFile = briefPath(runDir);
  const problems = [...targets, decisionFile].map((file) => targetProblem(runDir, file)).filter(Boolean);
  if (problems.length > 0) return { ok: false, errors: problems };
  const writes = [];
  for (const file of targets) {
    const sourceText = caseFiles(runDir).read(file);
    let replaced = null;
    try {
      replaced = replaceRegion(sourceText, block);
      if (replaced !== null && readRegion(replaced) === null) {
        return { ok: false, errors: [`${path.relative(runDir, file)}: rendered brief breaks ${REGION_START}/${REGION_END} region boundaries`] };
      }
    } catch (error) {
      return { ok: false, errors: [`${path.relative(runDir, file)}: ${error.message}`] };
    }
    if (replaced === null) return { ok: false, errors: [`${path.relative(runDir, file)} has no marked ${REGION_START} region`] };
    writes.push({ file, text: replaced });
  }
  const next = { ...synced, provenance: { ...(synced.provenance ?? {}), brief_digest: digest } };
  try {
    writeTransaction(
      runDir,
      [...writes, { file: decisionFile, text: `${JSON.stringify(next, null, 2)}\n` }],
      { rename, rejectSymlinks: true },
    );
  } catch (error) {
    return { ok: false, errors: [error.message] };
  }
  return { ok: true, digest, files: targets.map((file) => path.relative(runDir, file)) };
}
