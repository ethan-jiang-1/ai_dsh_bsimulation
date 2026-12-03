import path from 'node:path';
import { readBrief, validateBrief } from './brief.mjs';
import { caseFiles, finalFile, readJsonObject } from './read.mjs';
import { parseDocument, unfencedText } from './document.mjs';
import { topHeaderValue } from './md.mjs';
import { readQuestionSafe } from './navigation.mjs';
import { languageOf, readState } from './state.mjs';

const COPY = {
  zh: {
    title: '决策包',
    caseLabel: '案件',
    statusLabel: '状态',
    legacyStatus: '旧版（schema < 9）',
    legacyNote: '说明：这个案件早于决策简报，只提供 FINAL；不重建结论。',
    notReady: '未就绪',
    missingLabel: '缺',
    notProvided: '未提供',
    question: '问题',
    recommendation: '建议',
    confidence: '置信',
    owner: '负责人',
    clock: '截止',
    reversibility: '可逆性',
    review: '复查',
    reasons: '三条理由',
    topRisk: '最大风险',
    unknown: '还不知道的',
    decision: '你的决定',
    recommended: '推荐',
    date: '日期',
    trigger: '触发条件',
    appendix: '附录',
    evidence: '证据',
    scenarios: '情景',
    panel: '评审',
    validation: '验证',
    asOf: '数据截止',
    digest: '指纹',
    noAgainst: '无已记录的反方',
    noGaps: '无已记录缺口',
    critical: '关键',
    resolve: '解决',
    kill: '止损',
    falsifier: '什么会推翻',
    data: '数据',
    rows: '条',
    usable: '可用',
    conditional: '有条件',
    missingCount: '缺',
    conflicting: '冲突',
    source: '来源',
    recommendations: {
      go: '进入',
      conditional_go: '有条件进入',
      no_go: '不进入',
      insufficient_evidence: '证据不足',
    },
    confidences: { low: '低', medium: '中', high: '高' },
    crux: { verified: '已验证', not_verified: '未验证', rejected: '被推翻' },
    separator: '：',
    listSeparator: '；',
    paren: (value) => `（${value}）`,
  },
  en: {
    title: 'Decision pack',
    caseLabel: 'Case',
    statusLabel: 'Status',
    legacyStatus: 'Legacy (schema < 9)',
    legacyNote: 'Note: this case predates the decision brief; only FINAL is available and no conclusion is rebuilt.',
    notReady: 'Not ready',
    missingLabel: 'Missing',
    notProvided: 'Not provided',
    question: 'Question',
    recommendation: 'Recommendation',
    confidence: 'Confidence',
    owner: 'Owner',
    clock: 'Deadline',
    reversibility: 'Reversibility',
    review: 'Review',
    reasons: 'Three reasons',
    topRisk: 'Top risk',
    unknown: "What we don't know",
    decision: 'Your decision',
    recommended: 'Recommended',
    date: 'Date',
    trigger: 'Trigger',
    appendix: 'Appendix',
    evidence: 'Evidence',
    scenarios: 'Scenarios',
    panel: 'Panel',
    validation: 'Validation',
    asOf: 'As of',
    digest: 'Digest',
    noAgainst: 'No recorded case against',
    noGaps: 'No recorded gaps',
    critical: 'critical',
    resolve: 'Resolve',
    kill: 'Kill',
    falsifier: 'What would change it',
    data: 'Data',
    rows: 'rows',
    usable: 'usable',
    conditional: 'conditional',
    missingCount: 'missing',
    conflicting: 'conflicting',
    source: 'Source',
    recommendations: {
      go: 'Go',
      conditional_go: 'Conditional go',
      no_go: 'No-go',
      insufficient_evidence: 'Insufficient evidence',
    },
    confidences: { low: 'Low', medium: 'Medium', high: 'High' },
    crux: { verified: 'Verified', not_verified: 'Not verified', rejected: 'Rejected' },
    separator: ': ',
    listSeparator: '; ',
    paren: (value) => ` (${value})`,
  },
};

/** The copy table for a case language; an unknown value falls back to Chinese. */
function copyFor(language) {
  return COPY[language] ?? COPY.zh;
}

function text(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

/** One rendered value: a line break cannot start structure, nothing else changes. */
function scalar(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ');
}

/** Fold every string in the brief once, so no nested field can inject a line. */
function foldBrief(value) {
  if (typeof value === 'string') return scalar(value);
  if (Array.isArray(value)) return value.map(foldBrief);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, foldBrief(item)]));
  }
  return value;
}

function line(label, value, c) {
  return `- ${label}${c.separator}${scalar(value)}`;
}

/** A contained case text, or null when the file is missing; an escape throws G18. */
function caseText(files, rel) {
  return files.exists(rel) ? files.read(rel) : null;
}

function evidenceAppendix(runDir, c) {
  const lines = [];
  const basisRes = readJsonObject(runDir, 'basis/basis.json');
  if (basisRes.status === 'escaped') throw basisRes.error;
  if (!basisRes.ok || !Array.isArray(basisRes.value.items)) {
    lines.push(line(c.data, c.notProvided, c));
  } else {
    const items = basisRes.value.items;
    const count = (status) => items.filter((item) => item && item.status === status).length;
    lines.push(`- ${c.data}${c.separator}${items.length} ${c.rows}${c.paren(
      `${c.usable} ${count('usable')} / ${c.conditional} ${count('conditional')} / ${c.missingCount} ${count('missing')} / ${c.conflicting} ${count('conflicting')}`,
    )}`);
  }
  const sourcesRes = readJsonObject(runDir, 'basis/sources.json');
  if (sourcesRes.status === 'escaped') throw sourcesRes.error;
  if (!sourcesRes.ok) {
    lines.push(line(c.source, c.notProvided, c));
  } else {
    const rawSources = Array.isArray(sourcesRes.value.sources) ? sourcesRes.value.sources : [];
    const sources = rawSources.map((source) => source?.source_id).filter(Boolean);
    lines.push(line(c.source, sources.length ? sources.join(', ') : c.notProvided, c));
  }
  return lines;
}

function scenarioAppendix(runDir, c) {
  const files = caseFiles(runDir);
  const raw = caseText(files, 'scenarios/SCENARIOS.md');
  if (raw === null) return [`- ${c.notProvided}`];
  let rows = [];
  try {
    rows = unfencedText(parseDocument(raw)).split('\n').filter((row) => row.trim()).slice(0, 8);
  } catch {
    return [`- ${c.notProvided}`];
  }
  return rows.length
    ? [line(c.source, 'scenarios/SCENARIOS.md', c), ...rows.map((row) => `  ${row}`)]
    : [`- ${c.notProvided}`];
}

function panelAppendix(runDir, c) {
  const files = caseFiles(runDir);
  const dir = 'panel/verdicts';
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return [`- ${c.notProvided}`];
  const lines = [];
  for (const name of files.list(dir).filter((item) => item.endsWith('.json')).sort()) {
    const raw = caseText(files, `${dir}/${name}`);
    try {
      const verdict = JSON.parse(raw);
      if (!verdict || typeof verdict !== 'object' || Array.isArray(verdict)) {
        lines.push(`- ${name}${c.separator}${c.notProvided}`);
        continue;
      }
      const confidence = typeof verdict.confidence === 'number' && Number.isFinite(verdict.confidence)
        ? `${verdict.confidence}/5`
        : text(verdict.confidence, '')
          ? `${scalar(text(verdict.confidence, ''))}/5`
          : c.notProvided;
      const lens = scalar(text(verdict.lens, name.replace(/\.json$/, '')));
      const call = scalar(text(verdict.verdict, c.notProvided));
      const dissent = text(verdict.dissent_note, '');
      lines.push(`- ${lens}${c.separator}${call}${c.paren(confidence)}${dissent ? ` — ${scalar(dissent)}` : ''}`);
    } catch {
      lines.push(`- ${name}${c.separator}${c.notProvided}`);
    }
  }
  return lines.length ? lines : [`- ${c.notProvided}`];
}

function latestLaneVerdict(files, dir) {
  if (!files.exists(dir) || files.kind(dir) !== 'dir') return null;
  let best = null;
  for (const name of files.list(dir).filter((item) => /^iter-\d+$/.test(item))) {
    const raw = caseText(files, `${dir}/${name}/VALIDATE.md`);
    if (raw === null) continue;
    let rawVerdict = null;
    try {
      rawVerdict = topHeaderValue(raw, 'validation_verdict');
    } catch {
      rawVerdict = null;
    }
    if (!rawVerdict) continue;
    const candidate = { dir, iteration: name, verdict: rawVerdict.split(/\s+/)[0].toLowerCase() };
    const rank = (item) => Number(item.iteration.slice(5));
    if (!best || rank(candidate) > rank(best)) best = candidate;
  }
  return best;
}

function validationAppendix(runDir, c) {
  const files = caseFiles(runDir);
  const lanes = ['pev/a', 'pev/c'];
  if (files.exists('candidates') && files.kind('candidates') === 'dir') {
    for (const candidate of files.list('candidates').sort()) {
      if (/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(candidate)) lanes.push(`candidates/${candidate}/pev/c`);
    }
  }
  const lines = [];
  for (const laneDir of lanes) {
    const best = latestLaneVerdict(files, laneDir);
    if (best) lines.push(`- ${best.iteration}${c.paren(best.dir)}${c.separator}${best.verdict}`);
  }
  return lines.length ? lines : [`- ${c.notProvided}`];
}

function recommendedLabel(ask, c) {
  const rec = ask?.recommended;
  if (Number.isInteger(rec) && rec >= 0 && Array.isArray(ask?.options) && rec < ask.options.length) {
    return text(ask.options[rec]?.label, String(rec));
  }
  return text(rec, c.notProvided);
}

/** The FINAL label every page variant shares: a symlinked FINAL reads as absent. */
function finalLabel(runDir, c) {
  try {
    return finalFile(runDir).isFile ? 'deliverables/FINAL.md' : c.notProvided;
  } catch {
    return c.notProvided;
  }
}

function footer(runDir, state, brief, c) {
  return [
    line('FINAL', finalLabel(runDir, c), c),
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.asOf, text(state.updated_at, c.notProvided), c),
    line(
      c.digest,
      text(brief?.provenance?.brief_digest, text(brief?.brief_digest, text(brief?.provenance?.source_basis_digest, c.notProvided))),
      c,
    ),
  ];
}

function legacyPage(runDir, state, c) {
  return [
    `# ${c.title}`,
    '',
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.statusLabel, c.legacyStatus, c),
    `- ${c.legacyNote}`,
    line('FINAL', finalLabel(runDir, c), c),
    '',
  ].join('\n');
}

function notReadyPage(runDir, state, c) {
  return [
    `# ${c.title}`,
    '',
    line(c.caseLabel, text(state.run_id, path.basename(runDir)), c),
    line(c.statusLabel, c.notReady, c),
    line(c.missingLabel, 'assessment/DECISION.json', c),
    line('FINAL', finalLabel(runDir, c), c),
    '',
  ].join('\n');
}

/**
 * Render one portable decision page from case files. Read-only: it never writes
 * the case, never invents a missing field, and degrades legacy/not-ready cases.
 */
export function renderDecisionPack(runDir) {
  const state = readState(runDir);
  const c = copyFor(languageOf(state));
  const legacy = (state.run_schema_version ?? 0) < 9;
  if (legacy) return { markdown: legacyPage(runDir, state, c), degraded: true, errors: [] };

  let brief = null;
  let errors = [];
  try {
    brief = readBrief(runDir).brief;
  } catch (error) {
    errors = [`assessment/DECISION.json: ${error.message}`];
  }
  if (!brief) return { markdown: notReadyPage(runDir, state, c), degraded: true, errors };
  // A scalar that carries a line break would inject structure into the page:
  // the page still renders, folded, but it is not a clean page.
  const invalid = validateBrief(brief, { runType: state.run_type });
  const injectable = invalid.errors.filter((line) => /single line/.test(line));
  const degraded = injectable.length > 0;
  errors = [...errors, ...injectable.map((line) => `assessment/DECISION.json: ${line}`)];
  const safe = foldBrief(brief);

  const call = safe.call ?? {};
  const crux = (safe.crux ?? []).slice(0, 3);
  const against = safe.against ?? {};
  const gaps = (safe.gaps ?? []).slice(0, 3);
  const ask = safe.ask ?? {};
  const question = readQuestionSafe(runDir) ?? text(ask.question, c.notProvided);
  const recommendation = c.recommendations[call.recommendation] ?? text(call.recommendation, c.notProvided);
  const confidence = c.confidences[call.confidence] ?? text(call.confidence, c.notProvided);
  const topRisk = (against.dissent ?? [])[0] ?? (against.red_team ?? [])[0] ?? null;

  const lines = [
    `# ${c.title}`,
    '',
    line(c.question, text(question, c.notProvided), c),
    line(c.recommendation, recommendation, c),
    line(c.confidence, `${confidence}${call.confidence_reason ? ` — ${call.confidence_reason}` : ''}`, c),
    line(c.owner, text(call.owner, c.notProvided), c),
    line(c.clock, text(call.clock, c.notProvided), c),
    line(c.reversibility, text(call.reversibility, c.notProvided), c),
    line(c.review, text(call.review_date, c.notProvided), c),
    '',
    `## ${c.reasons}`,
    '',
    ...(crux.length
      ? crux.map((item, index) => `${index + 1}. ${text(item.claim, c.notProvided)} — ${text(item.why, c.notProvided)}${item.status ? `${c.paren(`${c.crux[item.status] ?? item.status}${c.listSeparator}${c.falsifier}${c.separator}${text(item.falsifier, c.notProvided)}`)}` : ''}`)
      : [`- ${c.notProvided}`]),
    '',
    `## ${c.topRisk}`,
    '',
    topRisk
      ? `- ${topRisk.claim ? `${text(topRisk.lens, c.notProvided)}${c.separator}${text(topRisk.claim, c.notProvided)}` : text(topRisk.failure_mode, c.notProvided)}${topRisk.what_would_resolve ? ` — ${c.resolve}${c.separator}${topRisk.what_would_resolve}` : ''}${topRisk.kill_criterion ? ` — ${c.kill}${c.separator}${topRisk.kill_criterion}` : ''}`
      : `- ${c.noAgainst}`,
    '',
    `## ${c.unknown}`,
    '',
    ...(gaps.length
      ? gaps.map((item) => `- ${text(item.gap, c.notProvided)} — ${c.owner}${c.separator}${text(item.owner, c.notProvided)} / ${c.clock}${c.separator}${text(item.due, c.notProvided)}${item.critical ? `${c.paren(c.critical)}` : ''}`)
      : [`- ${c.noGaps}`]),
    '',
    `## ${c.decision}`,
    '',
    `${c.question}${c.separator}${text(ask.question, text(question, c.notProvided))}`,
    '',
    ...(ask.options ?? []).map((option, index) => `${index + 1}. ${text(option.label, c.notProvided)}${option.consequence ? ` — ${option.consequence}` : ''}`),
    '',
    line(c.recommended, recommendedLabel(ask, c), c),
    '',
    `## ${c.review}`,
    '',
    line(c.date, text(call.review_date, c.notProvided), c),
    line(c.trigger, text(call.trigger, c.notProvided), c),
    '',
    `## ${c.appendix}`,
    '',
    `### ${c.evidence}`,
    '',
    ...evidenceAppendix(runDir, c),
    '',
    `### ${c.scenarios}`,
    '',
    ...scenarioAppendix(runDir, c),
    '',
    `### ${c.panel}`,
    '',
    ...panelAppendix(runDir, c),
    '',
    `### ${c.validation}`,
    '',
    ...validationAppendix(runDir, c),
    '',
    '---',
    '',
    ...footer(runDir, state, brief, c),
    '',
  ];
  return { markdown: lines.join('\n'), degraded, errors };
}
