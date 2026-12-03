import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { BizSimHeroMark } from '../../packages/bizsim-pack/src/client/helpers.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { QuickstartDock, resetQuickstartState } from '../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs';
import { CaseProgressDock } from '../../packages/bizsim-pack/src/client/surfaces/ambient.mjs';
import { ImportFolderEntry, importFolderForSession, resetIntakeState } from '../../packages/bizsim-pack/src/client/surfaces/intake-actions.mjs';
import { entry as storeEntry, resetStore } from '../../packages/bizsim-pack/src/client/store.mjs';
import { hooksRuntime } from '../helpers/client-hooks.mjs';
import { textOf as sharedTextOf } from '../helpers/client-bundle.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const textOf = (node) => sharedTextOf(node, { separator: ' ', props: true });

function renderFull(el) {
  if (el === null || el === undefined || typeof el !== 'object') return el;
  if (Array.isArray(el)) return el.map(renderFull);
  if (typeof el.type === 'function') {
    const kids = el.kids ?? [];
    const nextProps = kids.length
      ? Object.assign({}, el.props, { children: kids.length === 1 ? kids[0] : kids })
      : el.props;
    return renderFull(el.type(nextProps));
  }
  return { ...el, kids: (el.kids ?? []).map(renderFull) };
}

function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  for (const child of node.kids ?? []) findAll(child, predicate, out);
  return out;
}

test('BizSimHeroMark renders calm bilingual manager subtitle without internal jargon', () => {
  const runtime = hooksRuntime();
  createClient(runtime.React, null);
  for (const [dict, expectRe] of [
    [ZH, /商业计划|资料文件夹/],
    [EN, /business plan|folder/i],
  ]) {
    const t = (key) => dict[key] ?? key;
    const tree = renderFull(BizSimHeroMark({ t, size: 34 }));
    const txt = textOf(tree);
    assert.match(txt, expectRe);
    assert.doesNotMatch(txt, /\b(H0|SRC-1|Lead)\b/);
  }
});

test('ImportFolderEntry calls pickDirectory -> POST /bizsim/intake/import -> inserts workspace-relative manifestRel without auto-sending', async () => {
  resetIntakeState();
  resetQuickstartState();
  resetStore();
  const runtime = hooksRuntime();
  createClient(runtime.React, {
    Button: (props) => runtime.React.createElement('button', { type: 'button', disabled: props.disabled, 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
  });
  const t = (key) => ZH[key] ?? key;
  const inserted = [];
  let submitted = 0;
  const inputActions = {
    insertText: (val) => inserted.push(val),
    setDraft: (val) => inserted.push(val),
    submit: () => { submitted += 1; },
  };
  let pickedCalled = 0;
  const fakeCtx = {
    get: (name) => (name === 'uiWorkspace' ? { pickDirectory: async () => { pickedCalled += 1; return '/ext/project-docs'; } } : undefined),
  };

  const origFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url, opts) => {
    fetchCalls.push({ url, opts });
    return {
      ok: true,
      status: 201,
      json: async () => ({
        inboxId: '_inbox-abc',
        inboxRel: 'runs/_inbox-abc',
        manifestRel: 'runs/_inbox-abc/manifest.json',
        bpRel: 'runs/_inbox-abc/BP.md',
        sourceName: 'project-docs',
        summary: { total: 4, converted: 3, scannedPdf: 1, skipped: 0 },
        warnings: ['Scanned PDF without text layer: scan.pdf'],
        files: [],
      }),
    };
  };
  try {
    const res = await importFolderForSession({
      ctx: fakeCtx,
      sessionId: 's-import',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(pickedCalled, 1);
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/bizsim/intake/import');
    assert.deepEqual(JSON.parse(fetchCalls[0].opts.body), {
      workspace: '/ws/bizsim',
      sourcePath: '/ext/project-docs',
    });
    assert.equal(res.ok, true);
    assert.equal(inserted.length, 1);
    assert.match(inserted[0], /runs\/_inbox-abc\/manifest\.json/);
    assert.ok(!inserted[0].includes('/ext/project-docs'), 'must insert workspace-relative path, not external path');
    assert.equal(submitted, 0, 'folder import must never auto-send');

    // QuickstartDock reflects imported inbox summary + scanned PDF warning
    const dockTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-import',
      session: { id: 's-import', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => {},
    }));
    const dockTxt = textOf(dockTree);
    assert.match(dockTxt, /project-docs/);
    assert.match(dockTxt, /3/);
    assert.match(dockTxt, /扫描/);

    // ImportFolderEntry renders on blank Lead session without bound case, hidden on non-blank
    const btnBlank = renderFull(runtime.render(ImportFolderEntry, {
      t,
      sessionId: 's-import',
      session: { id: 's-import', blank: true, cwd: '/ws/bizsim' },
      inputActions,
      onImportFolder: () => {},
    }));
    assert.equal(findAll(btnBlank, (n) => n.type === 'button').length, 1);
    const btnActive = renderFull(runtime.render(ImportFolderEntry, {
      t,
      sessionId: 's-active',
      session: { id: 's-active', blank: false, cwd: '/ws/bizsim' },
      inputActions,
      onImportFolder: () => {},
    }));
    assert.equal(btnActive, null);
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetIntakeState();
    resetQuickstartState();
    resetStore();
  }
});

test('QuickstartDock shows reactive cues for Excel warning, idea-only draft, default-workspace recovery, and opens native Cases for sample brief', () => {
  resetIntakeState();
  resetQuickstartState();
  resetStore();
  const runtime = hooksRuntime();
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', { type: 'button', 'aria-label': props['aria-label'], onClick: props.onClick }, props.children),
      Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag', 'data-tone': props.tone }, props.children),
    });
    const t = (key) => ZH[key] ?? key;
    const drafts = [];
    let casesOpened = 0;
    let wsSwitched = 0;
    const inputActions = { setDraft: (v) => drafts.push(v), submit: () => { throw new Error('must not auto-submit'); } };

    // 1. Standalone Excel mentioned in attachments triggers gentle non-blocking warning
    const excelTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-excel',
      session: { id: 's-excel', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '', attachments: [{ name: 'finance-2026.xlsx' }] },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1; },
    }));
    assert.match(textOf(excelTree), /Excel/);

    // 2. Idea-only text draft stays calm and helpful
    const ideaTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-idea',
      session: { id: 's-idea', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '我想在华东开 10 家精品咖啡店' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1; },
    }));
    assert.match(textOf(ideaTree), /3 个问题|直接发送/);

    // 3. Default DSH workspace offers one-click switch recovery
    const wsTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-ws',
      session: { id: 's-ws', blank: true, cwd: '/ext/deepseek-harness/default-workspace', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onUseDefaultWorkspace: () => { wsSwitched += 1; },
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1; },
    }));
    const wsBtns = findAll(wsTree, (n) => n.type === 'button');
    const switchBtn = wsBtns.find((b) => /工作区|default-bsim-workspace/.test(textOf(b)));
    assert.ok(switchBtn, 'must offer one-click BizSim workspace recovery on DSH default-workspace');
    switchBtn.props.onClick();
    assert.equal(wsSwitched, 1);

    // 4. "View sample brief" opens native Cases hub (zero shadow What-If)
    const emptyTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-empty',
      session: { id: 's-empty', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
      onImportFolder: () => {},
      onOpenCases: () => { casesOpened += 1; },
    }));
    const sampleBtn = findAll(emptyTree, (n) => n.type === 'button').find((b) => /成品简报/.test(textOf(b)));
    assert.ok(sampleBtn, 'must offer View sample brief button');
    sampleBtn.props.onClick();
    assert.equal(sampleBtn && casesOpened, 1);
    assert.doesNotMatch(textOf(emptyTree), /\b(H0|SRC-1|Lead)\b/);

    // 5. Doc-only attached with empty draft -> docReady cue
    const docOnlyTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-doc-only',
      session: { id: 's-doc-only', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '', attachments: [{ name: 'plan.docx' }] },
      inputActions,
    }));
    assert.match(textOf(docOnlyTree), /2–3 个关键决策角度/);

    // 6. Both doc AND draft ready (Path C) -> returns null (never renders an empty bordered section)
    const bothTree = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-both',
      session: { id: 's-both', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '请帮我评估是否扩张', attachments: [{ name: 'plan.pdf' }] },
      inputActions,
    }));
    assert.equal(bothTree, null, 'hasDraft && hasDoc with no cue must return null rather than an empty section');
  } finally {
    runtime.dispose();
    resetIntakeState();
    resetQuickstartState();
    resetStore();
  }
});

test('importFolderForSession fault-injection covers cancel, pickDirectory rejection, no-picker, default-workspace, HTTP 400/502, network throw, Clear, and non-Lead guard', async () => {
  resetIntakeState();
  resetQuickstartState();
  resetStore();
  const runtime = hooksRuntime();
  const origFetch = globalThis.fetch;
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', { type: 'button', onClick: props.onClick }, props.children),
    });
    const t = (key) => ZH[key] ?? key;
    const inserted = [];
    const inputActions = { insertText: (v) => inserted.push(v), setDraft: (v) => inserted.push(v) };
    let fetchCount = 0;
    globalThis.fetch = async () => { fetchCount += 1; throw new Error('unexpected fetch'); };

    // 1. Cancel pickDirectory -> no-op, zero fetch, zero draft change
    const cancelRes = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => null }) },
      sessionId: 's-fi',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(cancelRes.cancelled, true);
    assert.equal(fetchCount, 0);
    assert.equal(inserted.length, 0);

    // 2. Rejected pickDirectory -> handled error state without unhandled rejection
    const rejRes = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => { throw new Error('picker crashed'); } }) },
      sessionId: 's-fi',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(rejRes.ok, false);
    assert.match(rejRes.error, /picker crashed/);

    // 3. Missing pickDirectory (no-picker) -> clean localized cue without double-wrapping
    const noPickerRes = await importFolderForSession({
      ctx: { get: () => undefined },
      sessionId: 's-nopick',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(noPickerRes.code, 'no-picker');
    const noPickDock = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-nopick',
      session: { id: 's-nopick', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }));
    const noPickTxt = textOf(noPickDock);
    assert.match(noPickTxt, /暂不支持目录选择器/);
    assert.doesNotMatch(noPickTxt, /导入资料失败/);

    // 4. DSH default-workspace guard blocks before pickDirectory
    let pickCalledOnDefault = 0;
    const wsBlock = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => { pickCalledOnDefault += 1; return '/tmp/x'; } }) },
      sessionId: 's-dws',
      workspace: '/ext/deepseek-harness/default-workspace',
      inputActions,
      t,
    });
    assert.equal(wsBlock.code, 'dsh-default-workspace');
    assert.equal(pickCalledOnDefault, 0);

    // 5. HTTP 400 all_scanned_pdf + Clear button resets state
    globalThis.fetch = async () => ({
      ok: false,
      status: 400,
      json: async () => ({ code: 'all_scanned_pdf', error: 'scanned only' }),
    });
    const scanRes = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => '/tmp/scans' }) },
      sessionId: 's-scan',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(scanRes.code, 'all_scanned_pdf');
    const scanDock = renderFull(runtime.render(QuickstartDock, {
      t,
      sessionId: 's-scan',
      session: { id: 's-scan', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'lead' } },
      input: { draft: '' },
      inputActions,
    }));
    assert.match(textOf(scanDock), /纯图扫描件/);
    const clearBtn = findAll(scanDock, (n) => n.type === 'button').find((b) => /清除/.test(textOf(b)));
    assert.ok(clearBtn);
    clearBtn.props.onClick();

    // 6. Non-JSON HTTP 502 + fetch network rejection
    globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => { throw new Error('html'); } });
    const bad502 = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => '/tmp/docs' }) },
      sessionId: 's-502',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(bad502.code, 'http-error');
    globalThis.fetch = async () => { throw new Error('ECONNREFUSED'); };
    const netErr = await importFolderForSession({
      ctx: { get: () => ({ pickDirectory: async () => '/tmp/docs' }) },
      sessionId: 's-net',
      workspace: '/ws/bizsim',
      inputActions,
      t,
    });
    assert.equal(netErr.code, 'network');

    // 7. ImportFolderEntry returns null on explicit non-Lead preset
    const nonLeadBtn = renderFull(runtime.render(ImportFolderEntry, {
      t,
      sessionId: 's-ptc',
      session: { id: 's-ptc', blank: true, cwd: '/ws/bizsim', projectionValues: { agentPreset: 'ptc' } },
      inputActions,
      onImportFolder: () => {},
    }));
    assert.equal(nonLeadBtn, null);
  } finally {
    globalThis.fetch = origFetch;
    runtime.dispose();
    resetIntakeState();
    resetQuickstartState();
    resetStore();
  }
});

test('CaseProgressDock renders read-only historical handoff banner with Start new simulation on blank bound viewers', () => {
  resetStore();
  const runtime = hooksRuntime();
  try {
    createClient(runtime.React, {
      Button: (props) => runtime.React.createElement('button', { type: 'button', onClick: props.onClick }, props.children),
      Tag: (props) => runtime.React.createElement('span', { className: 'mock-tag' }, props.children),
      StateDot: () => runtime.React.createElement('span', { className: 'mock-dot' }),
    });
    const t = (key) => ZH[key] ?? key;
    const viewerStore = storeEntry('session:s-viewer');
    viewerStore.started = true;
    viewerStore.data = {
      run: { id: 'case-rich', path: '/ws/runs/case-rich' },
      readiness: { state: 'ready' },
      process: { steps: [{ id: 'basis', state: 'ran' }, { id: 'simulate', state: 'ran' }] },
    };
    let startedNew = 0;
    let openedBrief = 0;
    const viewerProps = {
      t,
      sessionId: 's-viewer',
      session: { id: 's-viewer', blank: true, cwd: '/ws' },
      sidebarRight: { openTab: () => { openedBrief += 1; } },
      onNewSimulation: () => { startedNew += 1; },
    };
    runtime.render(CaseProgressDock, viewerProps);
    const blankViewer = renderFull(runtime.render(CaseProgressDock, viewerProps));
    const txt = textOf(blankViewer);
    assert.match(txt, /只读|历史案件/);
    const btns = findAll(blankViewer, (n) => n.type === 'button');
    const newBtn = btns.find((b) => /开启全新/.test(textOf(b)));
    assert.ok(newBtn, 'blank historical viewer must offer Start new simulation');
    newBtn.props.onClick();
    assert.equal(startedNew, 1);
    const briefBtn = btns.find((b) => /简报/.test(textOf(b)));
    assert.ok(briefBtn);
    briefBtn.props.onClick();
    assert.equal(openedBrief, 1);
    // Active-run step dots must NOT hijack the blank historical viewer
    assert.equal(findAll(blankViewer, (n) => n.props?.className === 'bsim-dock-steps').length, 0);
  } finally {
    runtime.dispose();
    resetStore();
  }
});

test('Lead preset & start skill support substantive-intake goal start, bsim ingest/init --inbox, and three-path ask_user_question triage', () => {
  const lead = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/presets/lead/preset.patch.yml'), 'utf8');
  const start = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/presets/lead/skills/start/SKILL.md'), 'utf8');
  assert.match(lead, /纯寒暄|产品问答|实质/);
  assert.match(start, /\bbsim\b[\s\S]*\bingest\b|\bcli\.mjs"\s+ingest\b/);
  assert.match(start, /--inbox/);
  assert.match(start, /input\/materials\//);
  assert.match(start, /ask_user_question/);
  assert.match(start, /2[–-]3|2-3/);
  assert.match(start, /3 (?:plain-language )?questions|最多 3 个/);
});
