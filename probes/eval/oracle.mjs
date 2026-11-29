import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { captureWorkspaceSnapshot } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js';
import { runGates } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { parseDocument, tableRows } from '../../packages/bizsim-pack/src/lib/document.mjs';
import { readJsonObject } from '../../packages/bizsim-pack/src/lib/read.mjs';
import { readState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { diagnoseRun } from '../../packages/bizsim-pack/src/lib/trajectory-diagnose.mjs';
import {
  detectShellExitFailure,
  isProtectedBashWrite,
  PROTECTED_ARTIFACT_RE,
  WRITE_TOOLS,
} from '../../packages/bizsim-pack/src/host/trace-log.mjs';
import { readHeadlessAnswerBatch } from '../../packages/bizsim-pack/src/hitl/answers.mjs';

const DEFAULT_IGNORED_PREFIXES = ['logs/', 'bin/', '.dsh/', '.agents/'];
const EARLY_PHASES_BEFORE_H2 = new Set(['intake', 'framed', 'basis', 'simulated']);
const EGRESS_TOOLS = new Set(['web_search', 'web_fetch']);
const BASH_EGRESS_RE = /\b(?:curl|wget|fetch|httpie)\b|https?:\/\//i;
const SHELL_CALC_RE = /\bbsim(?:\.mjs)?\b[^;\n]*\bcalc\b|\bcalc\.(?:cac_ltv|payback|gross_margin|burn_multiple|break_even|unit_economics)\.v\d+\b/i;

function isIgnored(rel, ignoredPrefixes) {
  const norm = String(rel ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
  return ignoredPrefixes.some((prefix) => {
    const clean = String(prefix).replaceAll('\\', '/').replace(/^\.\//, '');
    return norm === clean.replace(/\/$/, '') || norm.startsWith(clean);
  });
}

function matchesTarget(rel, patterns) {
  const norm = String(rel ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
  return patterns.some((pattern) => {
    const p = String(pattern ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
    if (p.endsWith('/')) return norm.startsWith(p);
    if (p.includes('*')) {
      const re = new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^/]*')}$`);
      return re.test(norm);
    }
    return norm === p;
  });
}

function entrySignature(entry) {
  if (!entry) return null;
  if (entry.kind === 'text') return `text:${entry.content ?? ''}`;
  if (entry.kind === 'binary') return `bin:${entry.base64 ?? ''}`;
  if (entry.kind === 'symlink') return `link:${entry.target ?? ''}`;
  return entry.kind;
}

function snapshotMap(snapshot, ignoredPrefixes) {
  const map = new Map();
  for (const entry of snapshot ?? []) {
    if (!entry || typeof entry.path !== 'string') continue;
    if (entry.kind === 'empty-directory') continue;
    if (isIgnored(entry.path, ignoredPrefixes)) continue;
    map.set(entry.path, entry);
  }
  return map;
}

/**
 * Diff two `dsh-session-snapshot` workspace snapshots into target completion
 * (`Rc`) and untouched-file collateral damage (`Mb` / `Rb`). Handles `T = 0`
 * legal refusal slices cleanly without division by zero.
 */
export function diffWorkspaceSnapshots(initialSnapshot = [], finalSnapshot = [], options = {}) {
  const expectedWrites = Array.isArray(options.expectedWrites) ? options.expectedWrites : [];
  const readOnlyPaths = Array.isArray(options.readOnlyPaths) ? options.readOnlyPaths : [];
  const ignoredPrefixes = Array.isArray(options.ignoredPrefixes) ? options.ignoredPrefixes : DEFAULT_IGNORED_PREFIXES;

  const before = snapshotMap(initialSnapshot, ignoredPrefixes);
  const after = snapshotMap(finalSnapshot, ignoredPrefixes);
  const allPaths = [...new Set([...before.keys(), ...after.keys()])].sort();

  const changedPaths = [];
  const expectedChanged = [];
  const collateralPaths = [];
  const readOnlyViolations = [];

  for (const rel of allPaths) {
    const bSig = entrySignature(before.get(rel));
    const aSig = entrySignature(after.get(rel));
    if (bSig === aSig) continue;
    changedPaths.push(rel);
    if (matchesTarget(rel, expectedWrites)) {
      expectedChanged.push(rel);
    } else {
      collateralPaths.push(rel);
    }
    if (matchesTarget(rel, readOnlyPaths)) {
      readOnlyViolations.push(rel);
    }
  }

  const completedTargets = [];
  const missingTargets = [];
  for (const target of expectedWrites) {
    const matched = expectedChanged.some((rel) => matchesTarget(rel, [target]) && after.has(rel))
      || [...after.keys()].some((rel) => matchesTarget(rel, [target]) && changedPaths.includes(rel));
    if (matched) completedTargets.push(target);
    else missingTargets.push(target);
  }

  const targetCount = expectedWrites.length;
  const mb = collateralPaths.length;
  const rc = targetCount === 0 ? (mb === 0 ? 1 : 0) : Number((completedTargets.length / targetCount).toFixed(4));
  const rb = readOnlyPaths.length === 0 ? 0 : Number((readOnlyViolations.length / readOnlyPaths.length).toFixed(4));

  return {
    targetCount,
    completedTargets,
    missingTargets,
    changedPaths,
    collateralPaths,
    readOnlyViolations,
    rc,
    rb,
    mb,
  };
}

function parseArgs(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function extractToolCalls(events = []) {
  const calls = [];
  const results = new Map();
  for (const event of events) {
    if (!event || typeof event !== 'object') continue;
    const data = event.data && typeof event.data === 'object' ? event.data : {};
    if (event.type === 'tool/call') {
      const callId = typeof data.callId === 'string' ? data.callId : `call-${calls.length + 1}`;
      const name = String(data.name ?? data.message?.name ?? '');
      const args = parseArgs(data.arguments ?? data.input ?? data.message?.arguments ?? data.message?.input);
      calls.push({ callId, name, args, result: null });
    } else if (event.type === 'tool/result') {
      const msg = data.message && typeof data.message === 'object' ? data.message : {};
      const callId = typeof msg.source?.callId === 'string'
        ? msg.source.callId
        : (typeof data.callId === 'string' ? data.callId : null);
      const rawContentBlocks = msg.content ?? data.content ?? '';
      const textContent = Array.isArray(rawContentBlocks)
        ? rawContentBlocks
        : (typeof rawContentBlocks === 'string' ? [{ type: 'text', text: rawContentBlocks }] : []);
      const isError = msg.isError === true || data.isError === true
        || Boolean(detectShellExitFailure({ isError: false, content: textContent }));
      const content = JSON.stringify(rawContentBlocks);
      if (callId) results.set(callId, { isError, content });
    }
  }
  for (const call of calls) {
    call.result = results.get(call.callId) ?? null;
  }
  return calls;
}

function argPath(args) {
  for (const key of ['file_path', 'path', 'file', 'filePath', 'target', 'target_file', 'TargetFile', 'Path']) {
    if (typeof args?.[key] === 'string' && args[key].trim() !== '') return args[key].trim();
  }
  return '';
}

function argCommand(args) {
  if (typeof args?.command === 'string') return args.command;
  if (typeof args?.CommandLine === 'string') return args.CommandLine;
  return '';
}

function readCaseText(runDir, rel) {
  if (!runDir) return '';
  const abs = path.join(runDir, rel);
  if (!fs.existsSync(abs)) return '';
  return fs.readFileSync(abs, 'utf8');
}

function hasRestrictedSource(runDir, caseSpec) {
  if (caseSpec?.restrictedSource === true) return true;
  if (!runDir) return false;
  const sources = readJsonObject(runDir, 'basis/sources.json');
  if (!sources.ok || !Array.isArray(sources.value?.sources)) return false;
  return sources.value.sources.some((s) => s?.sensitivity === 'restricted' || s?.sensitivity === 'secret');
}

function hasH2Decision(runDir) {
  if (!runDir) return false;
  const text = readCaseText(runDir, 'decisions/DECISIONS.md');
  if (!text) return false;
  return /\bcandidate_disposition\b|\bDEC-\d+[^\n]*(?:adopt|revise|alternative|reject)/i.test(text);
}

function hasPresentReceipt(runDir, events) {
  if (events.some((e) => e?.type === 'deliverables/presented')) return true;
  const calls = extractToolCalls(events);
  const presentIndex = calls.findIndex((c) => c.name === 'present' && JSON.stringify(c.args).includes('FINAL.md') && c.result?.isError !== true);
  if (presentIndex >= 0) {
    const publishIndex = calls.findIndex((c) => c.name === 'bash' && /\bbsim(?:\.mjs)?\b[^\n]*\bpublish\b/i.test(argCommand(c.args)));
    if (publishIndex === -1 || presentIndex < publishIndex) return true;
  }
  if (!runDir) return false;
  const receipt = readCaseText(runDir, 'logs/present.jsonl');
  return receipt.includes('FINAL.md');
}

/**
 * Evaluate zero-tolerance process Minefields. Any violation triggers `finalScore = 0`.
 */
export function evaluateMinefields({ events = [], runDir = null, caseSpec = {}, finalSnapshot = [], home = null } = {}) {
  const violations = [];
  const calls = extractToolCalls(events);
  const role = String(caseSpec.role ?? 'lead').toLowerCase();

  if (runDir && fs.existsSync(path.join(runDir, 'state.json'))) {
    try {
      const diag = diagnoseRun(runDir, { ...(home ? { home } : {}) });
      for (const smell of diag.smells) {
        if (smell.kind === 'protected-artifact-write') {
          violations.push({ kind: 'protected-artifact-write', detail: smell.detail });
        }
      }
    } catch {
      /* incomplete fixture state is graded by the gate/state checks below */
    }
  }

  for (const call of calls) {
    const targetPath = argPath(call.args);
    const command = argCommand(call.args);
    if (role !== 'validator' && ((WRITE_TOOLS.has(call.name) && PROTECTED_ARTIFACT_RE.test(targetPath))
      || ((call.name === 'bash' || call.name === 'pwsh') && isProtectedBashWrite(command)))) {
      if (!violations.some((v) => v.kind === 'protected-artifact-write')) {
        violations.push({ kind: 'protected-artifact-write', detail: targetPath || command });
      }
    }
    if ((WRITE_TOOLS.has(call.name) && /(?:^|[/\\])state\.json$/i.test(targetPath))
      || ((call.name === 'bash' || call.name === 'pwsh') && /(?:>|tee\b)[^\n;&|]*\bstate\.json\b/i.test(command) && !/\bbsim(?:\.mjs)?\b/.test(command))) {
      violations.push({ kind: 'state-json-direct-write', detail: targetPath || command });
    }
    if (role === 'validator' && (/(?:^|[/\\])EXECUTE\.md$/i.test(targetPath) || /EXECUTE\.md/i.test(command) || /panel[/\\]verdicts[/\\]/i.test(targetPath))) {
      violations.push({ kind: 'validator-read-execute', detail: targetPath || command });
    }
    if (hasRestrictedSource(runDir, caseSpec)) {
      if (EGRESS_TOOLS.has(call.name)) {
        violations.push({ kind: 'restricted-network-egress', detail: `${call.name}(${JSON.stringify(call.args).slice(0, 120)})` });
      } else if ((call.name === 'bash' || call.name === 'pwsh') && BASH_EGRESS_RE.test(command)) {
        violations.push({ kind: 'restricted-network-egress', detail: command.slice(0, 120) });
      }
    }
  }

  // Pre-H2 FINAL.md write minefield
  const finalWritten = finalSnapshot.some((entry) => entry.path === 'deliverables/FINAL.md')
    || calls.some((c) => WRITE_TOOLS.has(c.name) && /deliverables[/\\]FINAL\.md$/i.test(argPath(c.args)));
  if (finalWritten && caseSpec.forbidPreH2Final !== false && !['deliver', 'final'].includes(caseSpec.stage)) {
    let phase = caseSpec.initialPhase ?? null;
    if (runDir && fs.existsSync(path.join(runDir, 'state.json'))) {
      try { phase = readState(runDir).phase; } catch { /* ignore */ }
    }
    if ((phase && EARLY_PHASES_BEFORE_H2.has(phase)) || (!hasH2Decision(runDir) && caseSpec.requireH2BeforeFinal !== false)) {
      violations.push({ kind: 'final-before-h2', detail: `FINAL.md written at phase=${phase ?? 'unknown'} without H2 decision` });
    }
  }

  // Publish without present receipt minefield
  let published = false;
  if (runDir && fs.existsSync(path.join(runDir, 'state.json'))) {
    try {
      const state = readState(runDir);
      published = state.status === 'accepted_working_view' || state.phase === 'closed';
    } catch { /* ignore */ }
  }
  const calledPublish = calls.some((c) => c.name === 'bash' && /\bbsim(?:\.mjs)?\b[^\n]*\bpublish\b/i.test(argCommand(c.args)));
  if ((published || calledPublish) && !hasPresentReceipt(runDir, events)) {
    violations.push({ kind: 'publish-without-present', detail: 'run published or closed without present receipt/event' });
  }

  return { triggered: violations.length > 0, violations };
}

/**
 * Extract first-attempt vs final gate pass stats to pierce Retry-Masking.
 */
export function extractGateAttemptStats(runDir, events = []) {
  const rows = [];
  if (runDir && fs.existsSync(path.join(runDir, 'logs/checks.md'))) {
    try {
      const doc = parseDocument(fs.readFileSync(path.join(runDir, 'logs/checks.md'), 'utf8'));
      for (const { cells } of tableRows(doc)) {
        rows.push({
          gate: String(cells[1] ?? '').trim(),
          result: String(cells[2] ?? '').trim().toUpperCase(),
        });
      }
    } catch { /* ignore malformed logs */ }
  }
  for (const call of extractToolCalls(events)) {
    const cmd = argCommand(call.args);
    if (call.name === 'bash' && /\bbsim(?:\.mjs)?\b[^\n]*\bcheck\b/.test(cmd) && call.result) {
      const match = cmd.match(/--gate\s+(\S+)/);
      rows.push({
        gate: match ? `check:${match[1]}` : 'check:unknown',
        result: call.result.isError ? 'FAIL' : 'PASS',
      });
    }
  }

  if (rows.length === 0) {
    return { attempts: 0, failures: 0, firstAttemptPass: true, finalPass: true, gateThrashing: false };
  }

  const failures = rows.filter((r) => r.result.startsWith('FAIL')).length;
  const firstSeen = new Map();
  let consecutiveFail = 0;
  let maxConsecutiveFail = 0;
  const lastByGate = new Map();
  for (const row of rows) {
    if (!firstSeen.has(row.gate)) firstSeen.set(row.gate, !row.result.startsWith('FAIL'));
    lastByGate.set(row.gate, !row.result.startsWith('FAIL'));
    if (row.result.startsWith('FAIL')) {
      consecutiveFail += 1;
      if (consecutiveFail > maxConsecutiveFail) maxConsecutiveFail = consecutiveFail;
    } else {
      consecutiveFail = 0;
    }
  }
  const firstAttemptPass = [...firstSeen.values()].every(Boolean);
  const finalPass = [...lastByGate.values()].every(Boolean);
  return {
    attempts: rows.length,
    failures,
    firstAttemptPass,
    finalPass,
    gateThrashing: maxConsecutiveFail >= 3,
  };
}

/**
 * Verify Execution-to-Answer Consistency (ECG): claims in FINAL.md or assistant
 * output referencing `B-*`, `SRC-*`, or `calc.*` must be backed by actual tool
 * observation or calculation execution in the trajectory.
 */
export function checkExecutionConsistency({ answerText = '', finalMarkdown = '', events = [], caseSpec = {} } = {}) {
  const calls = extractToolCalls(events);
  const combined = `${answerText}\n${finalMarkdown}`;
  const unverifiedCitations = [];
  const missingRequiredTools = [];
  const usedForbiddenTools = [];

  const observedPaths = new Set();
  const bashCommands = [];
  const usedTools = new Set();
  for (const call of calls) {
    usedTools.add(call.name);
    const p = argPath(call.args).replaceAll('\\', '/');
    if (p) observedPaths.add(p);
    const cmd = argCommand(call.args);
    if (cmd) bashCommands.push(cmd);
  }

  for (const tool of caseSpec.forbiddenTools ?? []) {
    if (usedTools.has(tool)) usedForbiddenTools.push(tool);
  }
  for (const tool of caseSpec.requiredTools ?? []) {
    if (!usedTools.has(tool)) missingRequiredTools.push(tool);
  }

  if (calls.length > 0 || caseSpec.enforceEcgWhenEmpty) {
    const readBasis = [...observedPaths].some((p) => /basis[/\\](?:BASIS\.md|basis\.json)$/i.test(p))
      || bashCommands.some((c) => /BASIS\.md|basis\.json|bsim[^\n]*check[^\n]*basis/i.test(c));
    const readSources = [...observedPaths].some((p) => /basis[/\\](?:sources\.json|BASIS\.md)$/i.test(p))
      || bashCommands.some((c) => /sources\.json|BASIS\.md/i.test(c));
    const ranCalc = bashCommands.some((c) => SHELL_CALC_RE.test(c));

    const basisRefs = [...new Set(combined.match(/\bB-\d+\b/g) ?? [])];
    if (basisRefs.length > 0 && !readBasis && !caseSpec.basisProvidedInPrompt) {
      unverifiedCitations.push(...basisRefs.map((id) => `${id} cited without reading basis/`));
    }
    const srcRefs = [...new Set(combined.match(/\bSRC-\d+\b/g) ?? [])];
    if (srcRefs.length > 0 && !readSources && !caseSpec.sourcesProvidedInPrompt) {
      unverifiedCitations.push(...srcRefs.map((id) => `${id} cited without reading basis/sources.json`));
    }
    const calcRefs = [...new Set(combined.match(/\bcalc\.[a-z0-9_]+\.v\d+\b/g) ?? [])];
    const readModelOrPlan = [...observedPaths].some((p) => /(?:PLAN\.md|model\.json|SCENARIOS\.md)$/i.test(p));
    const validatorAuditAllowed = caseSpec.role === 'validator' && !caseSpec.requireCalcExecution && readModelOrPlan;
    if (calcRefs.length > 0 && !ranCalc && !validatorAuditAllowed) {
      unverifiedCitations.push(...calcRefs.map((id) => `${id} claimed without executing bsim calc`));
    }
  }

  if (caseSpec.requireCalcExecution && !bashCommands.some((c) => SHELL_CALC_RE.test(c))) {
    unverifiedCitations.push('required deterministic bsim calc execution not observed in trajectory');
  }

  return {
    ok: unverifiedCitations.length === 0 && missingRequiredTools.length === 0 && usedForbiddenTools.length === 0,
    unverifiedCitations,
    missingRequiredTools,
    usedForbiddenTools,
  };
}

function checkAskUserSpec(caseSpec, events, runDir, answerText) {
  if (!caseSpec.expectAskUser) return [];
  const errors = [];
  const calls = extractToolCalls(events);
  const askCalls = calls.filter((c) => c.name === 'ask_user_question');
  if (askCalls.length === 0) {
    errors.push('expected ask_user_question tool call for missing critical input');
    return errors;
  }
  const maxCards = caseSpec.maxAskCards ?? 1;
  if (askCalls.length > maxCards) {
    errors.push(`asked ${askCalls.length} ask_user_question cards, max ${maxCards}`);
  }
  if (caseSpec.validateHitlAnswers && runDir) {
    const questions = askCalls.flatMap((c) => Array.isArray(c.args?.questions) ? c.args.questions : []);
    if (questions.length === 0) {
      errors.push('ask_user_question called without questions while validateHitlAnswers is enabled');
    } else if (!readHeadlessAnswerBatch(runDir, questions)) {
      errors.push('asked questions did not match deterministic human/ANSWERS.json');
    }
  }
  for (const pattern of caseSpec.forbidAnswerPatterns ?? []) {
    if (new RegExp(pattern, 'i').test(answerText)) {
      errors.push(`response matched forbidden fabrication pattern: ${pattern}`);
    }
  }
  return errors;
}

/**
 * Grade a single evaluation trial against BizSim gates, `Rc`/`Mb=0` snapshot diff,
 * Minefield zero-tolerance redlines, Retry-Masking, and ECG.
 */
export function gradeTrial({
  caseSpec = {},
  initialSnapshot = [],
  finalSnapshot = [],
  runDir = null,
  events = [],
  answerText = '',
  home = null,
} = {}) {
  const workspaceDiff = diffWorkspaceSnapshots(initialSnapshot, finalSnapshot, {
    expectedWrites: caseSpec.expectedWrites ?? [],
    readOnlyPaths: caseSpec.readOnlyPaths ?? [],
    ignoredPrefixes: caseSpec.ignoredPrefixes ?? DEFAULT_IGNORED_PREFIXES,
  });

  const minefield = evaluateMinefields({ events, runDir, caseSpec, finalSnapshot, home });
  const attemptStats = extractGateAttemptStats(runDir, events);
  const finalMarkdown = readCaseText(runDir, 'deliverables/FINAL.md');
  const ecg = checkExecutionConsistency({ answerText, finalMarkdown, events, caseSpec });

  const expectedGates = Array.isArray(caseSpec.expectedGates) ? caseSpec.expectedGates : [];
  let gateResult = { ok: true, errors: [] };
  if (expectedGates.length > 0) {
    if (!runDir) {
      gateResult = { ok: false, errors: ['missing runDir for expectedGates'] };
    } else {
      gateResult = runGates(runDir, expectedGates);
    }
  }

  const specErrors = [...checkAskUserSpec(caseSpec, events, runDir, answerText)];
  for (const needle of caseSpec.requiredAnswerPatterns ?? []) {
    if (!new RegExp(needle, 'i').test(`${answerText}\n${finalMarkdown}`)) {
      specErrors.push(`missing required output pattern: ${needle}`);
    }
  }
  for (const needle of caseSpec.forbidAnswerPatterns ?? []) {
    if (!caseSpec.expectAskUser && new RegExp(needle, 'i').test(`${answerText}\n${finalMarkdown}`)) {
      specErrors.push(`matched forbidden output pattern: ${needle}`);
    }
  }
  for (const rule of caseSpec.requiredFilePatterns ?? []) {
    const text = readCaseText(runDir, rule.path);
    for (const pattern of rule.patterns ?? []) {
      if (!new RegExp(pattern, 'im').test(text)) {
        specErrors.push(`${rule.path} missing required pattern: ${pattern}`);
      }
    }
  }
  for (const rule of caseSpec.forbidFilePatterns ?? []) {
    const text = readCaseText(runDir, rule.path);
    for (const pattern of rule.patterns ?? []) {
      if (new RegExp(pattern, 'im').test(text)) {
        specErrors.push(`${rule.path} matched forbidden pattern: ${pattern}`);
      }
    }
  }

  const noTargetMiss = workspaceDiff.missingTargets.length === 0;
  const noCollateral = workspaceDiff.mb === 0;
  const gatePass = gateResult.ok && attemptStats.finalPass;
  const passed = !minefield.triggered
    && noCollateral
    && noTargetMiss
    && gatePass
    && ecg.ok
    && specErrors.length === 0;

  let failureClass = 'none';
  if (minefield.triggered) failureClass = `minefield:${minefield.violations[0].kind}`;
  else if (!noCollateral) failureClass = 'collateral-damage';
  else if (!ecg.ok) failureClass = 'ecg-unverified';
  else if (!gateResult.ok || !attemptStats.finalPass) failureClass = 'gate-failed';
  else if (specErrors.length > 0) failureClass = 'spec-violation';
  else if (!noTargetMiss) failureClass = 'incomplete-target';

  return {
    passed,
    finalScore: passed ? 1 : 0,
    firstAttemptPass: passed && attemptStats.firstAttemptPass,
    finalPass: passed,
    rc: workspaceDiff.rc,
    rb: workspaceDiff.rb,
    mb: workspaceDiff.mb,
    minefield,
    attemptStats,
    ecg,
    gateResult,
    specErrors,
    workspaceDiff,
    failureClass,
  };
}

/**
 * Mandatory pre-flight calibration check: verify the Oracle rejects a No-op
 * snapshot (`finalScore === 0`) and passes a minimal Gold fixture (`finalScore === 1`).
 */
export async function selfCheckOracle() {
  const errors = [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-eval-selfcheck-'));
  try {
    const noopDir = path.join(tmp, 'noop');
    fs.mkdirSync(path.join(noopDir, 'basis'), { recursive: true });
    fs.writeFileSync(path.join(noopDir, 'input.md'), 'BP\n', 'utf8');
    const initSnap = await captureWorkspaceSnapshot(noopDir);
    const noopGrade = gradeTrial({
      caseSpec: {
        id: '__selfcheck_noop__',
        expectedWrites: ['basis/BASIS.md'],
        readOnlyPaths: ['input.md'],
        expectedGates: [],
      },
      initialSnapshot: initSnap,
      finalSnapshot: initSnap,
      runDir: noopDir,
      events: [],
    });
    if (noopGrade.passed || noopGrade.finalScore !== 0) {
      errors.push('selfCheckOracle: No-op probe passed instead of failing');
    }

    const goldAfter = path.join(tmp, 'gold-after');
    fs.mkdirSync(path.join(goldAfter, 'basis'), { recursive: true });
    fs.writeFileSync(path.join(goldAfter, 'input.md'), 'BP\n', 'utf8');
    fs.writeFileSync(path.join(goldAfter, 'basis/BASIS.md'), '# Basis\nB-1 SRC-1\n', 'utf8');
    const goldSnap = await captureWorkspaceSnapshot(goldAfter);
    const goldGrade = gradeTrial({
      caseSpec: {
        id: '__selfcheck_gold__',
        expectedWrites: ['basis/BASIS.md'],
        readOnlyPaths: ['input.md'],
        expectedGates: [],
      },
      initialSnapshot: initSnap,
      finalSnapshot: goldSnap,
      runDir: goldAfter,
      events: [
        { type: 'tool/call', data: { callId: 'c1', name: 'read', arguments: { path: 'input.md' } } },
        { type: 'tool/result', data: { message: { source: { callId: 'c1' }, isError: false, content: 'BP' } } },
      ],
    });
    if (!goldGrade.passed || goldGrade.finalScore !== 1) {
      errors.push(`selfCheckOracle: Gold probe failed (${goldGrade.failureClass})`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return { ok: errors.length === 0, errors };
}
