import fs from 'node:fs';
import path from 'node:path';
import { readBrief } from './brief.mjs';
import { readQuestion } from './navigation.mjs';
import { readState } from './state.mjs';

const RECOMMENDATIONS = {
  go: '进入',
  conditional_go: '有条件进入',
  no_go: '不进入',
  insufficient_evidence: '证据不足',
};

const CONFIDENCES = { low: '低', medium: '中', high: '高' };
const CRUX_STATUSES = { verified: '已验证', not_verified: '未验证', rejected: '被推翻' };

function text(value, fallback = '未提供') {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function readQuestionSafe(runDir) {
  try {
    return readQuestion(runDir);
  } catch {
    return null;
  }
}

function evidenceAppendix(runDir) {
  const lines = [];
  const basisFile = path.join(runDir, 'basis/basis.json');
  if (!fs.existsSync(basisFile)) {
    lines.push('- 数据：未提供');
  } else {
    try {
      const items = JSON.parse(fs.readFileSync(basisFile, 'utf8')).items;
      const count = (status) => items.filter((item) => item && item.status === status).length;
      lines.push(`- 数据：${items.length} 条（可用 ${count('usable')} / 有条件 ${count('conditional')} / 缺 ${count('missing')} / 冲突 ${count('conflicting')}）`);
    } catch {
      lines.push('- 数据：未提供');
    }
  }
  const sourcesFile = path.join(runDir, 'basis/sources.json');
  if (fs.existsSync(sourcesFile)) {
    try {
      const sources = (JSON.parse(fs.readFileSync(sourcesFile, 'utf8')).sources ?? []).map((source) => source.source_id).filter(Boolean);
      lines.push(`- 来源：${sources.length ? sources.join(', ') : '未提供'}`);
    } catch {
      lines.push('- 来源：未提供');
    }
  } else {
    lines.push('- 来源：未提供');
  }
  return lines;
}

function scenarioAppendix(runDir) {
  const file = path.join(runDir, 'scenarios/SCENARIOS.md');
  if (!fs.existsSync(file)) return ['- 未提供'];
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter((line) => line.trim()).slice(0, 8);
  return rows.length ? ['- 来源：scenarios/SCENARIOS.md', ...rows.map((line) => `  ${line}`)] : ['- 未提供'];
}

function panelAppendix(runDir) {
  const dir = path.join(runDir, 'panel/verdicts');
  if (!fs.existsSync(dir)) return ['- 未提供'];
  const lines = [];
  for (const name of fs.readdirSync(dir).filter((item) => item.endsWith('.json')).sort()) {
    try {
      const verdict = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      const confidence = verdict.confidence === null || verdict.confidence === undefined ? '未提供' : `${verdict.confidence}/5`;
      lines.push(`- ${text(verdict.lens, name.replace(/\.json$/, ''))}：${text(verdict.verdict, '未提供')}（${confidence}）${verdict.dissent_note ? ` — ${verdict.dissent_note}` : ''}`);
    } catch {
      lines.push(`- ${name}：未提供`);
    }
  }
  return lines.length ? lines : ['- 未提供'];
}

function validationAppendix(runDir) {
  let best = null;
  for (const lane of ['a', 'c']) {
    const dir = path.join(runDir, 'pev', lane);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).filter((item) => /^iter-\d+$/.test(item))) {
      const file = path.join(dir, name, 'VALIDATE.md');
      if (!fs.existsSync(file)) continue;
      const match = fs.readFileSync(file, 'utf8').match(/validation_verdict:\s*([a-z_]+)/i);
      if (!match) continue;
      const candidate = { lane, iteration: name, verdict: match[1].toLowerCase() };
      const rank = (item) => Number(item.iteration.slice(5));
      if (!best || rank(candidate) > rank(best) || (rank(candidate) === rank(best) && lane === 'c')) best = candidate;
    }
  }
  return best ? [`- ${best.iteration}（pev/${best.lane}）：${best.verdict}`] : ['- 未提供'];
}

function footer(runDir, state, brief) {
  const final = path.join(runDir, 'deliverables/FINAL.md');
  return [
    '- FINAL：' + (fs.existsSync(final) ? 'deliverables/FINAL.md' : '未提供'),
    '- 案件：' + text(state.run_id, path.basename(runDir)),
    '- 数据截止：' + text(state.updated_at),
    '- 指纹：' + text(brief?.brief_digest, text(brief?.provenance?.source_basis_digest)),
  ];
}

function legacyPage(runDir, state) {
  return [
    '# 决策包',
    '',
    `- 案件：${text(state.run_id, path.basename(runDir))}`,
    '- 状态：旧版（schema < 9）',
    '- 说明：这个案件早于决策简报，只提供 FINAL；不重建结论。',
    `- FINAL：${fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')) ? 'deliverables/FINAL.md' : '未提供'}`,
    '',
  ].join('\n');
}

function notReadyPage(runDir, state) {
  return [
    '# 决策包',
    '',
    `- 案件：${text(state.run_id, path.basename(runDir))}`,
    '- 状态：未就绪',
    '- 缺：assessment/DECISION.json',
    `- FINAL：${fs.existsSync(path.join(runDir, 'deliverables/FINAL.md')) ? 'deliverables/FINAL.md' : '未提供'}`,
    '',
  ].join('\n');
}

/**
 * Render one portable decision page from case files. Read-only: it never writes
 * the case, never invents a missing field, and degrades legacy/not-ready cases.
 */
export function renderDecisionPack(runDir) {
  const state = readState(runDir);
  const legacy = (state.run_schema_version ?? 0) < 9;
  if (legacy) return { markdown: legacyPage(runDir, state), degraded: true, errors: [] };

  let brief = null;
  let errors = [];
  try {
    brief = readBrief(runDir).brief;
  } catch (error) {
    errors = [`assessment/DECISION.json: ${error.message}`];
  }
  if (!brief) return { markdown: notReadyPage(runDir, state), degraded: true, errors };

  const call = brief.call ?? {};
  const crux = (brief.crux ?? []).slice(0, 3);
  const against = brief.against ?? {};
  const gaps = (brief.gaps ?? []).slice(0, 3);
  const ask = brief.ask ?? {};
  const question = readQuestionSafe(runDir) ?? text(ask.question);
  const recommendation = RECOMMENDATIONS[call.recommendation] ?? text(call.recommendation);
  const confidence = CONFIDENCES[call.confidence] ?? text(call.confidence);
  const topRisk = (against.dissent ?? [])[0] ?? (against.red_team ?? [])[0] ?? null;

  const lines = [
    '# 决策包',
    '',
    `- 问题：${text(question)}`,
    `- 建议：${recommendation}`,
    `- 置信：${confidence}${call.confidence_reason ? ` — ${call.confidence_reason}` : ''}`,
    `- 负责人：${text(call.owner)}`,
    `- 截止：${text(call.clock)}`,
    `- 可逆性：${text(call.reversibility)}`,
    `- 复查：${text(call.review_date)}`,
    '',
    '## 三条理由',
    '',
    ...(crux.length
      ? crux.map((item, index) => `${index + 1}. ${text(item.claim)} — ${text(item.why)}${item.status ? `（${CRUX_STATUSES[item.status] ?? item.status}；什么会推翻：${text(item.falsifier)}）` : ''}`)
      : ['- 未提供']),
    '',
    '## 最大风险',
    '',
    topRisk
      ? `- ${topRisk.claim ? `${text(topRisk.lens)}：${text(topRisk.claim)}` : text(topRisk.failure_mode)}${topRisk.what_would_resolve ? ` — 解决：${topRisk.what_would_resolve}` : ''}${topRisk.kill_criterion ? ` — 止损：${topRisk.kill_criterion}` : ''}`
      : '- 无已记录的反方',
    '',
    '## 还不知道的',
    '',
    ...(gaps.length
      ? gaps.map((item) => `- ${text(item.gap)} — 负责人：${text(item.owner)} / 期限：${text(item.due)}${item.critical ? '（关键）' : ''}`)
      : ['- 无已记录缺口']),
    '',
    '## 你的决定',
    '',
    `问题：${text(ask.question, text(question))}`,
    '',
    ...(ask.options ?? []).map((option, index) => `${index + 1}. ${text(option.label)}${option.consequence ? ` — ${option.consequence}` : ''}`),
    '',
    `推荐：${text(ask.recommended, '未提供')}`,
    '',
    '## 复查',
    '',
    `- 日期：${text(call.review_date)}`,
    `- 触发条件：${text(call.trigger)}`,
    '',
    '## 附录',
    '',
    '### 证据',
    '',
    ...evidenceAppendix(runDir),
    '',
    '### 情景',
    '',
    ...scenarioAppendix(runDir),
    '',
    '### 评审',
    '',
    ...panelAppendix(runDir),
    '',
    '### 验证',
    '',
    ...validationAppendix(runDir),
    '',
    '---',
    '',
    ...footer(runDir, state, brief),
    '',
  ];
  return { markdown: lines.join('\n'), degraded: false, errors };
}
