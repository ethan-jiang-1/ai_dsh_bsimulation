import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RECOMMENDATIONS,
  validateBrief,
} from '../../../packages/bizsim-pack/src/lib/brief-core.mjs';
import { briefStatus } from '../../../packages/bizsim-pack/src/lib/brief-readiness.mjs';
import {
  EVIDENCE_VALUES,
  OUTPUT_VALUES,
  PACE_VALUES,
  POSTURE_MAP,
  postureFromSettings,
  readRunSettingsResult,
  validateRunSettingsInput,
} from '../../../packages/bizsim-pack/src/lib/run-settings.mjs';
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.mjs';
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.mjs';
import { EN } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts';
import { ZH } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-zh.ts';
import { Brief } from '../../../packages/bizsim-pack/src/client/decision/brief.tsx';
import { ProcessTab } from '../../../packages/bizsim-pack/src/client/process/process.tsx';
import { CaseCard } from '../../../packages/bizsim-pack/src/client/cases/case-card.tsx';
import { Cases } from '../../../packages/bizsim-pack/src/client/cases/cases.tsx';
import { SettingsTab } from '../../../packages/bizsim-pack/src/client/settings/settings.tsx';
import { loadClientBundle, textOf } from '../../helpers/client-bundle.mjs';
import { childrenOf, hooksRuntime, withHookDispatcher, withInertHooks } from '../../helpers/client-hooks.mjs';
import { BP } from '../../helpers/run.mjs';
import { at, tempDir, writeFile } from '../../helpers/paths.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { writeExhaustedCandidate } from './fixtures.mjs';

const VALID_BRIEF = at('tests/fixtures/brief/valid.json');
const EN_T = (key) => EN[key] ?? key;

function renderExpanded(runtime, node) {
  if (node === null || node === undefined || typeof node === 'boolean') return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map((child) => renderExpanded(runtime, child));
  if (typeof node.type === 'function') {
    const kids = childrenOf(node);
    const mergedProps = {
      ...(node.props ?? {}),
      ...(node.props?.children !== undefined
        ? {}
        : { children: kids.length === 1 ? kids[0] : (kids.length > 1 ? kids : undefined) }),
    };
    return renderExpanded(runtime, runtime.render(node.type, mergedProps));
  }
  const kids = childrenOf(node).map((child) => renderExpanded(runtime, child));
  return {
    type: node.type,
    props: { ...(node.props ?? {}), children: kids },
    kids,
  };
}

function findNodes(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findNodes(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  for (const child of childrenOf(node)) findNodes(child, predicate, out);
  return out;
}

function seedCase({ schema = 11, status = 'draft_by_agent', phase = 'simulated' } = {}) {
  const dir = tempDir('bsim-reach-');
  const runDir = path.join(dir, 'project', 'runs', 'case-reach');
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  const statePath = path.join(runDir, 'state.json');
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  state.run_schema_version = schema;
  state.status = status;
  state.phase = phase;
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  return { root: dir, workspace: path.join(dir, 'project'), runDir, state };
}

test('Brief validator and renderer align across recommendations, empty recommended, closed_unpublished, and degraded states', () => {
  const runtime = hooksRuntime();
  try {
    const { exported } = loadClientBundle({ react: runtime.React });
    const baseBrief = JSON.parse(fs.readFileSync(VALID_BRIEF, 'utf8'));

    for (const recommendation of RECOMMENDATIONS) {
      const brief = structuredClone(baseBrief);
      brief.call.recommendation = recommendation;
      const validated = validateBrief(brief, { runType: 'quick_review' });
      assert.deepEqual(validated.errors, [], `recommendation=${recommendation} passes validateBrief`);

      const { runDir } = seedCase({ status: 'closed_unpublished', phase: 'closed' });
      writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2));
      const projection = buildProjection(runDir);
      assert.equal(projection.readiness.state, 'ready_with_gaps');
      const tree = renderExpanded(runtime, withInertHooks(() => exported.briefDocument({ t: EN_T, p: projection, cwd: runDir })));
      const rendered = textOf(tree, { separator: ' ', props: true });
      assert.ok(rendered.includes(EN[`recommendation.${recommendation}`]), `renders ${recommendation}`);
    }

    for (const emptyRec of ['', null, undefined]) {
      const brief = structuredClone(baseBrief);
      if (emptyRec === undefined) delete brief.ask.recommended;
      else brief.ask.recommended = emptyRec;
      assert.deepEqual(validateBrief(brief, { runType: 'quick_review' }).errors, [], `ask.recommended=${String(emptyRec)} validates`);

      const { runDir } = seedCase({ status: 'accepted_working_view', phase: 'closed' });
      writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2));
      const status = briefStatus(runDir);
      assert.equal(status.readiness.completeness, 'complete');
      const projection = buildProjection(runDir);
      const tree = renderExpanded(runtime, withInertHooks(() => exported.briefDocument({ t: EN_T, p: projection, cwd: runDir })));
      const rendered = textOf(tree, { separator: ' ', props: true });
      assert.ok(!rendered.includes(EN['brief.unreadable']), 'empty ask.recommended renders cleanly');
    }

    // Blocked HITL branch reaches briefDocument next-step banner
    const { runDir: blockedDir } = seedCase({ status: 'blocked', phase: 'reviewed' });
    writeFile(path.join(blockedDir, 'assessment/DECISION.json'), JSON.stringify(baseBrief, null, 2));
    writeExhaustedCandidate(blockedDir);
    const existingDecs = fs.readFileSync(path.join(blockedDir, 'decisions/DECISIONS.md'), 'utf8');
    fs.writeFileSync(
      path.join(blockedDir, 'decisions/DECISIONS.md'),
      existingDecs.replace(
        '| DEC-001 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
        '| DEC-001 | review_route | reviewed | candidates | none | user | confirmed | |\n| DEC-002 | candidate_selection | reviewed | select | C1 | user | confirmed | |',
      ),
      'utf8',
    );
    const blockedProj = buildProjection(blockedDir);
    assert.equal(blockedProj.ask.hitl?.type, 'blocked');
    const blockedText = textOf(
      renderExpanded(runtime, withInertHooks(() => exported.briefDocument({ t: EN_T, p: blockedProj, cwd: blockedDir }))),
      { separator: ' ', props: true },
    );
    assert.ok(blockedText.includes(EN['hitl.blocked']), 'blocked state renders hitl.blocked');

    // Reverse reachability: corrupt/null DECISION.json -> unreadable:brief -> briefNotReady unreadable branch
    const { runDir: badDir } = seedCase();
    writeFile(path.join(badDir, 'assessment/DECISION.json'), 'null\n');
    const badProjection = buildProjection(badDir);
    assert.equal(badProjection.readiness.state, 'not_ready');
    assert.equal(badProjection.readiness.completeness, 'unreadable:brief');
    const badText = textOf(
      renderExpanded(runtime, withInertHooks(() => exported.briefNotReady({ t: EN_T, p: badProjection, cwd: badDir }))),
      { separator: ' ', props: true },
    );
    assert.ok(badText.includes(EN['brief.unreadable']));
    assert.ok(badText.includes(EN['brief.unreadableHint']));

    // No-workspace branch in Brief surface
    const noWsText = textOf(renderExpanded(runtime, runtime.render(Brief, { t: EN_T })), { separator: ' ', props: true });
    assert.ok(noWsText.includes(EN['brief.noWorkspace']));
  } finally {
    runtime.dispose();
  }
});

test('Process projection scopes, blocked exceptions, and truncation reach ProcessTab and processDocument branches', () => {
  const runtime = hooksRuntime();
  try {
    const { exported } = loadClientBundle({ react: runtime.React });

    const scopeCases = [
      {
        name: 'simulated',
        decisions: '| DEC-001 | frame_run | intake | confirm | none | operator | confirmed | sim |\n',
        status: 'accepted_working_view',
        expectLabel: EN['process.scopeSimulated'],
      },
      {
        name: 'human',
        decisions: '| DEC-001 | frame_run | intake | confirm | none | user | confirmed | human |\n',
        status: 'accepted_working_view',
        expectLabel: EN['process.scopeHuman'],
      },
      {
        name: 'mixed',
        decisions: [
          '| DEC-001 | frame_run | intake | confirm | none | operator | confirmed | sim |',
          '| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | human |',
        ].join('\n'),
        status: 'blocked',
        expectLabel: EN['process.scopeMixed'].replace('{o}', '1').replace('{u}', '1'),
      },
      {
        name: 'unknown',
        decisions: '',
        status: 'draft_by_agent',
        expectLabel: EN['process.scopeUnknown'],
      },
    ];

    for (const scenario of scopeCases) {
      const { runDir, state } = seedCase({ status: scenario.status, phase: 'reviewed' });
      const checkRows = ['| timestamp | gate | result | detail |', '|---|---|---|---|'];
      for (let i = 0; i < 205; i += 1) {
        const hh = String(Math.floor(i / 60)).padStart(2, '0');
        const mm = String(i % 60).padStart(2, '0');
        checkRows.push(`| 2026-11-23T${hh}:${mm}:00.000Z | check:frame | PASS | row ${i} |`);
      }
      writeFile(path.join(runDir, 'logs/checks.md'), `${checkRows.join('\n')}\n`);
      writeFile(
        path.join(runDir, 'decisions/DECISIONS.md'),
        `| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n${scenario.decisions}`,
      );
      const projection = buildProjection(runDir);
      const detail = buildProcessDetail(runDir, state);
      assert.equal(detail.scope.kind, scenario.name);
      assert.equal(detail.truncated, true, `${scenario.name} triggers truncated check indicator`);
      if (scenario.status === 'blocked') {
        assert.ok(detail.phases.some((p) => p.exception?.key === 'blocked'));
      }
      const rendered = textOf(
        renderExpanded(runtime, withInertHooks(() => exported.processDocument({ t: EN_T, p: projection, d: detail, cwd: runDir }))),
        { separator: ' ', props: true },
      );
      assert.ok(rendered.includes(scenario.expectLabel), `expected ${scenario.expectLabel} in rendered output`);
      assert.ok(rendered.includes(EN['process.truncated']));
      if (scenario.status === 'blocked') {
        assert.ok(rendered.includes(EN['process.exceptionTitle']));
      }
    }

    const noWs = textOf(renderExpanded(runtime, runtime.render(ProcessTab, { t: EN_T })), { separator: ' ', props: true });
    assert.ok(noWs.includes(EN['brief.noWorkspace']));
  } finally {
    runtime.dispose();
  }
});

test('Cases reader and CaseCard render corrupt/unreadable rows as disabled unreadable and expose empty/error states', () => {
  const runtime = hooksRuntime();
  try {
    loadClientBundle({ react: runtime.React });
    const dir = tempDir('bsim-cases-reach-');
    const ws = path.join(dir, 'workspace');
    const goodRun = path.join(ws, 'runs', 'case-good');
    const badRun = path.join(ws, 'runs', 'case-corrupt');
    initRun({ runDir: goodRun, bpPath: BP, runType: 'quick_review' });
    initRun({ runDir: badRun, bpPath: BP, runType: 'quick_review' });
    fs.writeFileSync(path.join(badRun, 'state.json'), '{broken json', 'utf8');

    const [wsView] = readCases([ws]);
    assert.equal(wsView.isWorkspace, true);
    const goodRow = wsView.runs.find((r) => r.slug === 'case-good');
    const badRow = wsView.runs.find((r) => r.slug === 'case-corrupt');
    assert.ok(goodRow && goodRow.error === null);
    assert.ok(badRow && typeof badRow.error === 'string' && badRow.error.length > 0);

    const goodTree = renderExpanded(runtime, runtime.render(CaseCard, { t: EN_T, row: goodRow, workspace: { title: 'ws' }, busy: false }));
    const goodButtons = findNodes(goodTree, (n) => n.type === 'button');
    assert.equal(goodButtons.length, 1);
    assert.equal(goodButtons[0].props.disabled, false);

    const badTree = renderExpanded(runtime, runtime.render(CaseCard, { t: EN_T, row: badRow, workspace: { title: 'ws' }, busy: false }));
    const badText = textOf(badTree, { separator: ' ', props: true });
    assert.ok(badText.includes(EN['cases.unreadable']));
    assert.ok(badText.includes(EN['cases.unreadableHint']));
    const badButtons = findNodes(badTree, (n) => n.type === 'button');
    assert.equal(badButtons.length, 1);
    assert.equal(badButtons[0].props.disabled, true, 'corrupt case Open button must stay disabled');

    const [legacyRunView] = readCases([goodRun]);
    assert.equal(legacyRunView.legacyRun, true);
    assert.equal(legacyRunView.isWorkspace, false);

    const noServiceTree = renderExpanded(runtime, runtime.render(Cases, { t: EN_T, workspaces: null }));
    assert.ok(textOf(noServiceTree, { separator: ' ', props: true }).includes(EN['cases.noService']));
  } finally {
    runtime.dispose();
  }
});

test('RunSettings enums align with POSTURE_MAP and unreadable settings reach SettingsTab and settingsEntryLabel error branches', () => {
  const runtime = hooksRuntime();
  try {
    const { exported } = loadClientBundle({ react: runtime.React });

    for (const pace of PACE_VALUES) {
      for (const evidence of EVIDENCE_VALUES) {
        for (const output of OUTPUT_VALUES) {
          const payload = {
            pace,
            pace_text: pace === 'custom' ? 'tight deadline' : '',
            evidence,
            evidence_text: evidence === 'custom' ? 'internal ERP log' : '',
            output,
            output_text: output === 'custom' ? 'board appendix' : '',
          };
          assert.equal(validateRunSettingsInput(payload), true);
          const posture = postureFromSettings(payload);
          assert.equal(posture.run_type, POSTURE_MAP.pace[pace]);
          assert.equal(posture.evidence, POSTURE_MAP.evidence[evidence]);
          assert.equal(posture.output, POSTURE_MAP.output[output]);
        }
      }
    }

    const dir = tempDir('bsim-settings-reach-');
    const ws = path.join(dir, 'ws');
    fs.mkdirSync(path.join(ws, 'runs'), { recursive: true });
    fs.writeFileSync(path.join(ws, 'runs', '_run-settings.json'), '{bad json', 'utf8');
    const badSettings = readRunSettingsResult(ws);
    assert.equal(badSettings.ok, false);
    assert.equal(badSettings.code, 'settings-unreadable');

    const unreadLabel = exported.settingsEntryLabel(EN_T, {
      error: badSettings.error,
      settings: null,
    });
    assert.equal(unreadLabel, EN['settings.entryUnread'].replace('{entry}', EN['settings.entry']));

    const localeLostLabel = exported.settingsEntryLabel(EN_T, {
      settings: { pace: 'fast' },
      localeError: 'write failed',
    });
    assert.equal(localeLostLabel, EN['settings.entryLocaleLost'].replace('{entry}', EN['settings.entry']));

    const noWsSettings = renderExpanded(runtime, runtime.render(SettingsTab, { t: EN_T }));
    assert.ok(textOf(noWsSettings, { separator: ' ', props: true }).includes(EN['settings.noWorkspace']));
  } finally {
    runtime.dispose();
  }
});

test('readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable', () => {
  const dir = tempDir('bsim-settings-bug234-');
  const ws = path.join(dir, 'ws');
  const runsDir = path.join(ws, 'runs');
  fs.mkdirSync(runsDir, { recursive: true });
  const settingsFile = path.join(runsDir, '_run-settings.json');

  for (const payload of ['null\n', '[]\n', '"fast"\n']) {
    fs.writeFileSync(settingsFile, payload, 'utf8');
    const res = readRunSettingsResult(ws);
    assert.equal(res.ok, false, `expected ${payload.trim()} to fail`);
    assert.equal(res.code, 'settings-unreadable');
  }

  const outside = path.join(dir, 'outside-settings.json');
  fs.writeFileSync(outside, JSON.stringify({ v: 1, pace: 'slow', evidence: 'auto', output: 'auto', locale: 'en' }), 'utf8');
  fs.rmSync(settingsFile, { force: true });
  fs.symlinkSync(outside, settingsFile);
  const symRes = readRunSettingsResult(ws);
  assert.equal(symRes.ok, false, 'symlinked _run-settings.json must be rejected');
  assert.equal(symRes.code, 'settings-unreadable');

  // Boundary: missing file remains absent: true with defaults.
  fs.rmSync(settingsFile, { force: true });
  const absentRes = readRunSettingsResult(ws);
  assert.equal(absentRes.ok, true);
  assert.equal(absentRes.absent, true);
});

test('SettingsTab and ProcessTab render without throwing when settings or readiness is null', () => {
  const walkRendered = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walkRendered); return; }
    if (typeof node.type === 'function') { walkRendered(node.type(node.props || {})); return; }
    for (const child of childrenOf(node)) walkRendered(child);
  };
  const makeOverrideDispatcher = (override) => ({
    readContext: (ctx) => ctx?._currentValue,
    useContext: (ctx) => ctx?._currentValue,
    useState: (init) => [override(typeof init === 'function' ? init() : init), () => {}],
    useReducer: (_r, init, fn) => [typeof fn === 'function' ? fn(init) : init, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useInsertionEffect: () => {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v }),
    useId: () => 'r-override',
    useSyncExternalStore: (_sub, getSnapshot) => getSnapshot(),
    useTransition: () => [false, (cb) => cb()],
    useDeferredValue: (v) => v,
    useImperativeHandle: () => {},
    useDebugValue: () => {},
  });

  withHookDispatcher(makeOverrideDispatcher((v) => (
    v === '' ? '/tmp/ws' : (v && typeof v === 'object' && 'settings' in v
      ? { ...v, loading: false, settings: null, error: null }
      : v)
  )), () => {
    walkRendered(SettingsTab({ t: EN_T, locale: 'en' }));
  });

  let dataHookIndex = 0;
  withHookDispatcher(makeOverrideDispatcher((v) => {
    if (v && typeof v === 'object' && 'data' in v && 'loading' in v) {
      dataHookIndex += 1;
      if (dataHookIndex === 1) {
        return { loading: false, failure: null, error: null, data: { run: { id: 'case-1', as_of: null }, readiness: null } };
      }
      return { loading: false, failure: null, error: null, data: null };
    }
    return v;
  }), () => {
    walkRendered(ProcessTab({ t: EN_T, sessionId: 's1', useSessions: (s) => s({ byId: { s1: { cwd: '/ws' } } }) }));
  });
});

test('CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json', () => {
  const runtime = hooksRuntime();
  const ZH_T = (key) => ZH[key] ?? key;
  try {
    loadClientBundle({ react: runtime.React });
    const dir = tempDir('bsim-cases-bad-decisions-');
    const ws = path.join(dir, 'workspace');
    const badDecRun = path.join(ws, 'runs', 'case-bad-decisions');
    const badStateRun = path.join(ws, 'runs', 'case-bad-state');
    initRun({ runDir: badDecRun, bpPath: BP, runType: 'quick_review' });
    initRun({ runDir: badStateRun, bpPath: BP, runType: 'quick_review' });
    fs.rmSync(path.join(badDecRun, 'decisions/DECISIONS.md'), { force: true });
    fs.mkdirSync(path.join(badDecRun, 'decisions/DECISIONS.md'));
    fs.writeFileSync(path.join(badStateRun, 'state.json'), '{', 'utf8');

    const [wsView] = readCases([ws]);
    const badDecRow = wsView.runs.find((r) => r.slug === 'case-bad-decisions');
    const badStateRow = wsView.runs.find((r) => r.slug === 'case-bad-state');
    assert.match(badDecRow.error, /^decisions\/DECISIONS\.md:/);
    assert.ok(typeof badStateRow.error === 'string' && badStateRow.error.length > 0);

    for (const [label, tFn, dict] of [['en', EN_T, EN], ['zh', ZH_T, ZH]]) {
      const decBody = textOf(
        renderExpanded(runtime, runtime.render(CaseCard, { t: tFn, row: badDecRow, workspace: { title: 'ws' }, busy: false })),
        { separator: ' ', props: false },
      );
      assert.equal(typeof dict['cases.unreadableDecisionsHint'], 'string', `${label} defines cases.unreadableDecisionsHint`);
      assert.ok(decBody.includes(dict['cases.unreadableDecisionsHint']), `${label} CaseCard shows decisions/DECISIONS.md hint`);
      assert.ok(!decBody.includes('state.json'), `${label} CaseCard must not blame state.json for bad decisions/DECISIONS.md`);

      const stateBody = textOf(
        renderExpanded(runtime, runtime.render(CaseCard, { t: tFn, row: badStateRow, workspace: { title: 'ws' }, busy: false })),
        { separator: ' ', props: false },
      );
      assert.ok(stateBody.includes(dict['cases.unreadableHint']), `${label} CaseCard keeps state.json hint for bad state.json`);
    }
  } finally {
    runtime.dispose();
  }
});
