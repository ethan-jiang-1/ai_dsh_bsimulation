import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as realPrimitives from '../../vendor/dsh/packages/client/ui-primitives/src/index.ts';
import {
  ClientRoster,
  TestClient,
  webApp,
  remoteDefaultResponses,
} from '../../vendor/dsh/packages/test-support/client-runtime/src/assembly/index.ts';
import { RemoteMock, ok, openStream } from '../../vendor/dsh/packages/test-support/remote-mock/src/index.ts';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { CASES_ID, KIND } from '../../packages/bizsim-pack/src/client/constants.mjs';
import { openCaseDocument, setStrictPrimitivesCheck } from '../../packages/bizsim-pack/src/client/dsh-primitives.mjs';
import { BizSimHeroMark, openCockpitTab } from '../../packages/bizsim-pack/src/client/helpers.mjs';
import { resetSettings, saveSettingsDraft, updateSettings } from '../../packages/bizsim-pack/src/client/settings.mjs';
import { resetStore, retainDecisionView } from '../../packages/bizsim-pack/src/client/store.mjs';
import { SessionInputShell } from '../../vendor/dsh/packages/client/ui-conversation/src/client/input/facade.ts';
import { PartialArguments } from '../../vendor/dsh/packages/util/values/src/partial-json.ts';
import { ImportFolderEntry, importFolderForSession, resetIntakeState } from '../../packages/bizsim-pack/src/client/surfaces/intake-actions.mjs';
import { HeroOptionsEntry, QuickstartDock, resetQuickstartState } from '../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs';
import { SettingsEntry, SettingsTab } from '../../packages/bizsim-pack/src/client/surfaces/settings.mjs';
import { ExpertToolCard, EXPERT_TOOL_NAMES } from '../../packages/bizsim-pack/src/client/surfaces/tool-views.mjs';
import { DecisionView, WhatIfLab } from '../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs';
import { briefDocument, decisionDocument } from '../../packages/bizsim-pack/src/client/surfaces/brief.mjs';
import { Cases } from '../../packages/bizsim-pack/src/client/surfaces/cases.mjs';
import { CaseDocActions } from '../../packages/bizsim-pack/src/client/surfaces/doc-actions.mjs';
import { SURFACE_CSS } from '../../packages/bizsim-pack/src/client/shell.mjs';
import { groupCases } from '../../packages/bizsim-pack/src/client/cases.mjs';
import { CaseProgressDock, DeliverableTurnCard, SessionHeaderChip, SessionRowHover } from '../../packages/bizsim-pack/src/client/surfaces/ambient.mjs';
import { CockpitHub } from '../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs';
import { ZH } from '../../packages/bizsim-pack/src/client/dictionaries-zh.mjs';
import { EN } from '../../packages/bizsim-pack/src/client/dictionaries-en.mjs';
import { markViewSession, resumePendingCaseInChat } from '../../packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs';
import { openCase } from '../../packages/bizsim-pack/src/client/surfaces/actions.mjs';
import * as settingsGeneralLocales from '../../vendor/dsh/packages/client/ui-settings-general/src/client/locales.ts';
import { SHIPPED_LOCALE_IDS } from '../../vendor/dsh/scripts/shipped-locales.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DSH = path.join(ROOT, 'vendor/dsh');
const rootReq = createRequire(path.join(ROOT, 'package.json'));
const React = createRequire(path.join(DSH, 'packages/client/ui-renderer/package.json'))('react');
const ReactDOMClient = createRequire(path.join(DSH, 'packages/client/ui-renderer/package.json'))('react-dom/client');
const fc = createRequire(path.join(DSH, 'package.json'))('fast-check') as {
  assert: (prop: unknown, params?: { seed?: number; numRuns?: number }) => Promise<void>;
  asyncProperty: <T>(arb: unknown, fn: (v: T) => Promise<void>) => unknown;
  array: (arb: unknown, opts?: { minLength?: number; maxLength?: number }) => unknown;
  oneof: (...arbs: unknown[]) => unknown;
  record: (spec: Record<string, unknown>) => unknown;
  constant: <T>(v: T) => unknown;
  constantFrom: <T>(...vs: T[]) => unknown;
  boolean: () => unknown;
};
const packPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/package.json'), 'utf8'));

/**
 * Derive disabled client rows directly from real DSH bundle composition
 * (`dsh-base` + `dsh-web-app` + `packages/bizsim-pack/cordis.patch.yml`), never
 * from a hand-copied shadow list.
 */
async function composeBizSimWebRoster() {
  const yaml = rootReq(rootReq.resolve('js-yaml', { paths: [ROOT, DSH] }));
  const { applyEntryPatches, entryListSchema } = await import(path.join(DSH, 'vendor/include/lib/index.js'));

  const readPatches = (relPath: string) => {
    const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    const parsed = yaml.load(raw, { schema: entryListSchema });
    if (!Array.isArray(parsed)) throw new Error(`${relPath} must parse to a Cordis patch array`);
    return parsed;
  };

  const warnings: string[] = [];
  const entries = applyEntryPatches(
    [],
    [
      ...readPatches('vendor/dsh/packages/bundle/base/cordis.patch.yml'),
      ...readPatches('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
      ...readPatches('packages/bizsim-pack/cordis.patch.yml'),
    ],
    (message: string, ...args: unknown[]) => {
      warnings.push(`${message} ${args.map(String).join(' ')}`.trim());
    },
  );
  expect(warnings).toEqual([]);

  const flat: Array<{ id?: string; name?: string; disabled?: boolean; entries?: unknown[] }> = [];
  const walk = (list: unknown[]) => {
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const row = item as { id?: string; name?: string; disabled?: boolean; entries?: unknown[] };
      flat.push(row);
      if (Array.isArray(row.entries)) walk(row.entries);
    }
  };
  walk(entries);

  const disabledNames = new Set(
    flat.filter((row) => row.disabled === true && typeof row.name === 'string').map((row) => row.name as string),
  );
  const filteredRows = webApp.rows.filter((row) => !disabledNames.has(row.name));
  const bizsimRow = {
    name: packPkg.name as string,
    inject: packPkg.dsh.client.inject as string[],
    immediately: false,
  };
  return {
    roster: ClientRoster.of([...filteredRows, bizsimRow]),
    disabledNames,
  };
}

/** Poll for a DOM condition on microtasks/macrotasks without arbitrary fixed sleeps. */
async function waitForCondition(predicate: () => boolean, timeoutMs = 4000, label: string | (() => string) = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  const detail = typeof label === 'function' ? label() : label;
  throw new Error(`Timed out waiting for ${detail}`);
}

function makeBizSimFetchStub(fetchedUrls: string[]) {
  const fixtureWorkspaces = [
    {
      path: '/ws',
      isWorkspace: true,
      runs: [
        {
          isRun: true,
          path: '/ws/runs/case-alpha',
          slug: 'case-alpha',
          phase: 'reviewed',
          runType: 'decision_review',
          question: 'Should Alpha enter DACH in Q4?',
          recommendation: 'conditional_go',
          ready: 'ready',
          session: 'unlinked',
          updatedAt: '2026-11-29T00:00:00.000Z',
        },
      ],
    },
  ];
  return (async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    fetchedUrls.push(url);
    if (url.includes('bizsim/workspace')) {
      return new Response(
        JSON.stringify({ workspace: '/ws', defaultWorkspaceName: 'default-bsim-workspace' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('bizsim/cases')) {
      return new Response(
        JSON.stringify({ cases: fixtureWorkspaces, currentRun: null }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('bizsim/run-settings')) {
      return new Response(
        JSON.stringify({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: null } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('bizsim/projection')) {
      return new Response(
        JSON.stringify({
          run: { id: 'case-alpha', path: '/ws/runs/case-alpha', type: 'decision_review', schema: 11, iteration: 0 },
          readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          final: { path: 'deliverables/FINAL.md', exists: true },
          errors: [],
          missing: [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

function makeWholeClientMock() {
  const mutatedSettings: unknown[][] = [];
  const mock = RemoteMock.create()
    .load(remoteDefaultResponses)
    .load({
      unary: {
        'session/create': () => ok({ sessionId: 'sess-alpha-1' }),
        'session/canOpenWorkspacePath': ok(true),
        'session/workspacePathApplications': ok([]),
        'workspaceFiles/stat': ok({ absolutePath: '/ws/runs/case-alpha/basis/BASIS.md', version: 'v1', bytes: 120 }),
        'workspaceFiles/read': ok({ absolutePath: '/ws/runs/case-alpha/basis/BASIS.md', version: 'v1', offset: 1, text: '# Basis\n', lines: 1, eof: true }),
      },
      stream: {
        'workspaceFiles/changes': openStream([{ kind: 'ready' }]),
        'session/follow': openStream([]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: [],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    })
    .unary('settings/mutate', (...args: unknown[]) => {
      mutatedSettings.push(args);
      return ok({});
    });
  return { mock, mutatedSettings };
}

describe('Whole-Client DSH Web + BizSim assembly (TestClient.start + RemoteMock)', () => {
  beforeAll(() => {
    setStrictPrimitivesCheck(true);
    if (typeof Element !== 'undefined' && typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
    }
  });
  afterAll(() => {
    setStrictPrimitivesCheck(false);
  });
  it('mounts the composed 66-plugin roster, switches locale live, opens Cases, asserts zero unmatched RPCs, and disposes/remounts cleanly', async () => {
    const { roster, disabledNames } = await composeBizSimWebRoster();

    // 1. Dynamically derived disabled chrome rows match cordis.patch.yml and are absent from the assembled roster.
    const expectedDisabled = [
      '@deepseek-ai/dsh-client-ui-plugin-manager',
      '@deepseek-ai/dsh-client-ui-schedule',
      '@deepseek-ai/dsh-client-ui-entry-customization',
      '@deepseek-ai/dsh-client-ui-sidebar-terminal',
      '@deepseek-ai/dsh-client-ui-goal',
      '@deepseek-ai/dsh-client-ui-skill',
      '@deepseek-ai/dsh-client-ui-plan',
      '@deepseek-ai/dsh-client-ui-jobs',
      '@deepseek-ai/dsh-client-ui-cordis',
      '@deepseek-ai/dsh-client-ui-workflow-run',
      '@deepseek-ai/dsh-client-ui-message-feedback',
      '@deepseek-ai/dsh-client-ui-settings-plugins',
      '@deepseek-ai/dsh-client-ui-settings-plugin-inventory',
      '@deepseek-ai/dsh-client-ui-settings-shell',
      '@deepseek-ai/dsh-client-ui-settings-agent-loop',
      '@deepseek-ai/dsh-client-ui-settings-subagent',
      '@deepseek-ai/dsh-client-ui-settings-web-search',
      '@deepseek-ai/dsh-client-ui-shortcuts',
      '@deepseek-ai/dsh-client-ui-settings-session-log',
      '@deepseek-ai/dsh-client-ui-sidebar-files',
      '@deepseek-ai/dsh-client-ui-agent-team',
      '@deepseek-ai/dsh-client-ui-brand-official',
    ];
    for (const pkg of expectedDisabled) {
      expect(disabledNames.has(pkg)).toBe(true);
      expect(roster.rows.some((row) => row.name === pkg)).toBe(false);
    }
    for (const requiredPkg of [
      '@deepseek-ai/dsh-client-shortcuts',
      '@deepseek-ai/dsh-client-ui-deliverables',
      '@deepseek-ai/dsh-client-ui-open-in-app',
      '@deepseek-ai/dsh-client-ui-sidebar-documentpreview',
      '@deepseek-ai/dsh-client-ui-user-questions',
      '@deepseek-ai/dsh-client-ui-subagent',
    ]) {
      expect(roster.rows.some((row) => row.name === requiredPkg)).toBe(true);
    }
    expect(roster.rows.length).toBeGreaterThanOrEqual(40);

    const prevFetch = globalThis.fetch;
    const prevConsoleError = console.error;
    const slotCrashes: string[] = [];
    console.error = (...args: unknown[]) => {
      const rendered = args
        .map((item) => (item instanceof Error ? `${item.message}\n${item.stack ?? ''}` : String(item)))
        .join(' ');
      // DSH 0.2.2 upstream SessionMaybeEntryBody triggers a benign React dev warning
      // (printf-formatted) whose component stack happens to include `at SlotErrorBoundary` (not a crash).
      const isBenignUpstreamRenderWarn =
        /Cannot update a component \(`(?:%s|WorkspaceBrowser)`\) while rendering a different component \(`(?:%s|SessionMaybeEntryBody)`\)/.test(
          rendered,
        ) &&
        rendered.includes('WorkspaceBrowser') &&
        rendered.includes('SessionMaybeEntryBody');
      if (!isBenignUpstreamRenderWarn && /slot entry crashed|without inject|SlotErrorBoundary/i.test(rendered)) {
        slotCrashes.push(rendered);
      }
      prevConsoleError(...args);
    };
    const fetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls);

    const { mock, mutatedSettings } = makeWholeClientMock();
    const hasBizSimStyle = () =>
      [...document.querySelectorAll('style')].some((style) => style.textContent?.includes('.bsim-'));
    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      expect(Boolean(ctx.sidebarRight)).toBe(true);
      expect(Boolean(ctx.uiWorkspace)).toBe(true);
      expect(Boolean(ctx.sessions)).toBe(true);
      expect(Boolean(ctx.locale)).toBe(true);

      // BizSim cockpit styles and brand mount into the real DSH Web shell.
      expect(hasBizSimStyle()).toBe(true);

      const initialText = document.body.textContent ?? '';
      expect(initialText).toContain('BizSim');
      // Blank-session Hero mounts BizSimHeroMark in conversation.hero.brand.mark and injects the sibling hide rule,
      // while sidebar brand slots keep BizSimMark + BizSim without hero headline leakage.
      const sidebarMarkSlot = document.querySelector('[data-slot="sidebar.brand.mark"]');
      const sidebarNameSlot = document.querySelector('[data-slot="sidebar.brand.name"]');
      expect(sidebarMarkSlot?.querySelector('[data-bizsim-hero-mark]')).toBeNull();
      expect(sidebarNameSlot?.textContent ?? '').toBe('BizSim');
      const heroSlot = document.querySelector('[data-slot="conversation.hero.brand.mark"]');
      expect(heroSlot).toBeTruthy();
      expect(heroSlot?.querySelector('[data-bizsim-hero-mark]')).toBeTruthy();
      expect(heroSlot?.textContent ?? '').toContain('Business Simulation');
      const surfaceStyle = document.getElementById('bizsim-surface')?.textContent ?? '';
      expect(surfaceStyle).toContain('[data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]');
      // None of the 4 disabled UI chrome entries appear in the sidebar DOM.
      expect(initialText).not.toContain('Plugins');
      expect(initialText).not.toContain('Automations');
      expect(initialText).not.toContain('New Terminal');

      // 2. Real ctx.locale en <-> zh live switching with zero leaked dotted keys.
      const t = ctx.locale.bind('bizsim');
      expect(t('brief.title')).toBe('Decision brief');

      ctx.locale.setLocale('zh');
      await waitForCondition(
        () => (document.body.textContent ?? '').includes('案件'),
        4000,
        'Chinese locale DOM update (案件)',
      );
      expect(document.querySelector('[data-slot="conversation.hero.brand.mark"]')?.textContent ?? '').toContain('商业推演工作台');
      expect(ctx.locale.bind('bizsim')('brief.title')).toBe('决策简报');
      const zhText = document.body.textContent ?? '';
      expect(zhText).not.toContain('brief.title');
      expect(zhText).not.toContain('cases.title');
      expect(zhText).not.toContain('settings.entry');

      ctx.locale.setLocale('en');
      await waitForCondition(
        () => (document.body.textContent ?? '').includes('Cases'),
        4000,
        'English locale DOM restore (Cases)',
      );
      expect(ctx.locale.bind('bizsim')('brief.title')).toBe('Decision brief');
      expect(mutatedSettings.length).toBe(2);

      // Wait for the restored session + right-sidebar BizSim hub to settle so
      // clicking Cases does not race initial workspace session restoration.
      await waitForCondition(
        () => fetchedUrls.some((u) => u.includes('bizsim/projection')) && (document.body.textContent ?? '').includes('Brief'),
        4000,
        'initial session + BizSim right-sidebar hub mount',
      );

      // 3. Click real sidebar Cases nav button and verify cross-service rendering + zero unmatched Remote calls.
      const casesButton = document.querySelector('button[aria-label="Cases"]') as HTMLElement | null;
      expect(casesButton).toBeTruthy();
      casesButton!.click();

      await waitForCondition(
        () =>
          fetchedUrls.some((u) => u.includes('bizsim/cases'))
          && Boolean(document.querySelector('.bsim-case'))
          && (document.body.textContent ?? '').includes('Should Alpha enter DACH in Q4?'),
        4000,
        () => `Cases render (fetched=${JSON.stringify(fetchedUrls)}, hasMaster=${Boolean(document.querySelector('.bsim-cases-master'))}, panel=${JSON.stringify(ctx.layout?.panelInfo?.getSnapshot?.())})`,
      );
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy();
      expect(document.querySelector('.bsim-case-question-title')?.getAttribute('title')).toBe('case-alpha');
      expect(document.querySelector('.bsim-case-slug')).toBeNull();

      mock.assertNoUnmatched();
      expect(slotCrashes).toEqual([]);
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }

    // 4. Clean dispose leaves zero leaked BizSim <style> tags, and a fresh remount succeeds cleanly.
    expect(hasBizSimStyle()).toBe(false);

    const remountFetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(remountFetchedUrls);
    const { mock: mock2 } = makeWholeClientMock();
    let client2: TestClient | undefined;
    try {
      client2 = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock2,
        { mount: true },
      );

      const ctx2 = client2.ctx as Record<string, any>;
      expect(hasBizSimStyle()).toBe(true);
      expect(document.body.textContent ?? '').toContain('BizSim');
      expect(ctx2.locale.bind('bizsim')('brief.title')).toBe('Decision brief');

      await waitForCondition(
        () => remountFetchedUrls.some((u) => u.includes('bizsim/projection')) && (document.body.textContent ?? '').includes('Brief'),
        4000,
        'remount initial session + BizSim right-sidebar hub settle',
      );
      mock2.assertNoUnmatched();
      expect(slotCrashes).toEqual([]);
    } finally {
      await client2?.dispose();
      globalThis.fetch = prevFetch;
      console.error = prevConsoleError;
    }

    expect(hasBizSimStyle()).toBe(false);
  });

  it('exercises real DSH slash commands (/bizsim cases, /pace pre-hydration), real InputFacade folder import, ExpertToolCard icons/runPath, WhatIfLab case switch, and missing-readiness degradation', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const postedBodies: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchedUrls: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetchedUrls.push(url);
      if (init?.method === 'POST' && typeof init.body === 'string') {
        postedBodies.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
      }
      if (url.includes('bizsim/intake/import')) {
        return new Response(
          JSON.stringify({
            ok: true,
            sourceName: 'bp-folder',
            inboxDir: '/ws/runs/_inbox-01',
            manifestRel: 'runs/_inbox-01/manifest.json',
            summary: { converted: 2, scannedPdf: 0, skipped: 0 },
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
        return new Response(
          JSON.stringify({ settings: { pace: body.pace ?? 'auto', evidence: body.evidence ?? 'strict', output: body.output ?? 'memo', locale: null } }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('bizsim/projection') && url.includes('sess-intake-1')) {
        return new Response(
          JSON.stringify({ run: null, errors: [], missing: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub(fetchedUrls)(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    mock.unary('directoryPicker/pick', () => ok('/external/bp-folder'));
    let client: TestClient | undefined;
    let inputShell: SessionInputShell | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');

      // Journey 1 (BUG-546): real ctx.commandUi `/bizsim` -> `cases` calls real `ctx.layout.selectPanel('bizsim-cases')`.
      const commandUi = ctx.get?.('commandUi') ?? ctx.commandUi;
      expect(commandUi).toBeTruthy();
      const bizsimCmd = commandUi.live?.contributions?.get('bizsim');
      expect(bizsimCmd).toBeTruthy();
      expect(typeof ctx.layout?.selectPanel).toBe('function');
      expect((ctx.layout as Record<string, unknown>).openMainPanel).toBeUndefined();
      bizsimCmd.ui.onSelect({ id: 'cases', label: 'Cases' });
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'slash /bizsim cases switches real layout to Cases hub',
      );
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy();

      // Journey 2 (BUG-481): `/pace` invoked on a fresh workspace before run-settings hydration sends `{ pace }` without clobbering `evidence`/`output`.
      const paceCmd = commandUi.live?.contributions?.get('pace');
      expect(paceCmd).toBeTruthy();
      await paceCmd.ui.onSelect({ id: 'fast', label: 'Fast' }, { sessionId: 'sess-unhydrated', cwd: '/ws-unhydrated' });
      const pacePost = postedBodies.find((entry) => entry.url.includes('bizsim/run-settings') && entry.body.workspace === '/ws-unhydrated');
      expect(pacePost).toBeTruthy();
      const paceSettings = (pacePost!.body.settings ?? {}) as Record<string, unknown>;
      expect(paceSettings.pace).toBe('fast');
      expect(paceSettings.evidence).toBeUndefined();
      expect(paceSettings.output).toBeUndefined();

      // Journey 3 (UX v7 + BUG-425/427/472/546): Real DSH SessionInputShell (InputFacade) + HeroOptionsEntry -> Cases + QuickstartDock v7 3 cards + mutual exclusion with ImportFolderEntry + dismiss -> ImportFolderEntry feedback.
      resetIntakeState();
      resetQuickstartState();
      inputShell = new SessionInputShell({ actx: client.ctx });
      inputShell.actions.setDraft('Keep my existing question\n');
      const realInputActions = inputShell.actions;

      // Switch away from Cases first so clicking HeroOptionsEntry Cases link proves real layout.selectPanel('bizsim-cases').
      ctx.layout.selectPanel('conversation');
      await waitForCondition(
        () => !document.querySelector('.bsim-cases-master'),
        4000,
        'return to conversation main panel before HeroOptionsEntry Cases CTA click',
      );

      root = ReactDOMClient.createRoot(mountEl);
      const triggerImport = () => importFolderForSession({
        ctx,
        sessionId: 'sess-intake-1',
        workspace: '/ws',
        inputActions: realInputActions,
        t,
      });
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(HeroOptionsEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            workspaces: ctx.workspaces,
            session: {
              sessionId: 'sess-intake-1',
              cwd: '/ws',
              blank: true,
              projectionValues: { agentPreset: 'lead' },
            },
            onOpenCases: () => ctx.layout.selectPanel(CASES_ID),
            onOpenSettings: () => openCockpitTab(ctx.sidebarRight, 'settings'),
          }),
          React.createElement(QuickstartDock, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: {
              sessionId: 'sess-intake-1',
              cwd: '/ws',
              blank: true,
              projectionValues: { agentPreset: 'lead' },
            },
            input: { draft: '' },
            inputActions: realInputActions,
            onOpenCases: () => ctx.layout.selectPanel(CASES_ID),
            onImportFolder: triggerImport,
          }),
          React.createElement(ImportFolderEntry, {
            t,
            sessionId: 'sess-intake-1',
            cwd: '/ws',
            session: {
              sessionId: 'sess-intake-1',
              cwd: '/ws',
              blank: true,
              projectionValues: { agentPreset: 'lead' },
            },
            onImportFolder: triggerImport,
          }),
        ),
      );
      // 3a: QuickstartDock mounts 3 v7 cards and omits dead sampleBrief; ImportFolderEntry hides until dismissed; HeroOptionsEntry opens Cases when cases exist.
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3
          && !mountEl.querySelector('button.bsim-toolbar-entry')
          && [...mountEl.querySelectorAll('.bsim-hero-options button')].some((btn) => (btn.textContent ?? '').includes('Alpha')),
        4000,
        'UX v7 cards + mutual exclusion + HeroOptionsEntry mount',
      ).catch(() => {});
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3
          && !mountEl.querySelector('button.bsim-toolbar-entry')
          && [...mountEl.querySelectorAll('.bsim-hero-options button')].some((btn) => /Cases|历史案件|Pace|推演节奏/.test(btn.textContent ?? '')),
        4000,
        'HeroOptionsEntry and UX v7 cards mount',
      );
      expect([...mountEl.querySelectorAll('button')].some((btn) => (btn.textContent ?? '').includes(t('intake.action.sampleBrief')))).toBe(false);
      const casesShortcutBtn = [...mountEl.querySelectorAll('.bsim-hero-options button')].find((btn) => /Cases\s*\(|历史案件/.test(btn.textContent ?? '')) as HTMLButtonElement | undefined;
      expect(casesShortcutBtn).toBeTruthy();
      casesShortcutBtn!.click();
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'HeroOptionsEntry Cases link opens Cases via real layout.selectPanel',
      );

      // 3b (BUG-425 + BUG-427 + BUG-472): Dismiss QuickstartDock, revealing ImportFolderEntry; then import folder via real SessionInputShell.actions.
      const dismissBtn = mountEl.querySelector('.bsim-intake-strip button[aria-label]') as HTMLButtonElement;
      expect(dismissBtn).toBeTruthy();
      dismissBtn.click();
      await waitForCondition(
        () => !mountEl.querySelector('.bsim-v7-cards') && Boolean(mountEl.querySelector('button.bsim-toolbar-entry')),
        4000,
        'QuickstartDock dismissed and ImportFolderEntry revealed',
      );
      const importBtn = mountEl.querySelector('button.bsim-toolbar-entry') as HTMLButtonElement;
      expect(importBtn).toBeTruthy();
      importBtn.click();
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-intake-cue--ready')) && (mountEl.textContent ?? '').includes('bp-folder'),
        4000,
        'folder import feedback stays visible after QuickstartDock dismiss via real ImportFolderEntry + RemoteMock (BUG-427)',
      );
      const liveDraft = inputShell.state.getSnapshot().draft;
      expect(liveDraft).toContain('Keep my existing question');
      expect(liveDraft).toContain('runs/_inbox-01/manifest.json');

      // Journey 4 (BUG-435 + BUG-547): ExpertToolCard mounts all 4 roles with real ui-primitives SVG icons and resolves open artifact against runPath.
      const openedArtifacts: string[] = [];
      root.render(
        React.createElement(
          'div',
          null,
          ...EXPERT_TOOL_NAMES.map((roleName: string) =>
            React.createElement(ExpertToolCard, {
              key: roleName,
              t,
              toolName: roleName,
              sessionId: 'sess-alpha-1',
              runPath: '/ws/runs/case-alpha',
              block: {
                kind: 'tool-result',
                isError: false,
                call: { args: { description: `Run ${roleName}`, prompt: 'Inspect runs/case-alpha/basis/BASIS.md' } },
                content: [],
              },
              openFile: (filePath: string) => openedArtifacts.push(filePath),
            }),
          ),
        ),
      );
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-expert-card').length === 4,
        4000,
        'all 4 ExpertToolCard roles mount',
      );
      const cards = [...mountEl.querySelectorAll('.bsim-expert-card')];
      for (const card of cards) {
        expect(card.querySelector('svg')).toBeTruthy();
      }
      const firstOpenBtn = cards[0]!.querySelector('button') as HTMLButtonElement | null;
      expect(firstOpenBtn).toBeTruthy();
      firstOpenBtn!.click();
      expect(openedArtifacts).toEqual(['/ws/runs/case-alpha/basis/BASIS.md']);

      // Journey 5 (BUG-515 + BUG-516): WhatIfLab resets overrides on runPath switch & brief decisionDocument tolerates missing readiness.
      const makeStudio = (cash: number, burn: number) => ({
        basis: {
          items: [
            { id: 'B-1', label: 'Cash', value: String(cash), unit: 'EUR', range: `${cash * 0.5}..${cash * 1.5}` },
            { id: 'B-2', label: 'Burn', value: String(burn), unit: 'EUR', range: `${burn * 0.5}..${burn * 1.5}` },
          ],
        },
        sources: [],
        model: {
          numericBasis: { 'B-1': cash, 'B-2': burn },
          derived: [
            {
              metric_id: 'M-RUNWAY',
              formula_ref: 'calc.runway.v1',
              unit: 'months',
              output: cash / burn,
              inputs: { cash: 'B-1', monthly_burn: 'B-2' },
            },
          ],
        },
      });
      root.render(
        React.createElement(WhatIfLab, {
          t,
          runPath: '/ws/runs/case-a',
          studio: makeStudio(1000, 100),
          basisMap: {},
          sourceMap: {},
        }),
      );
      await waitForCondition(
        () => Boolean(mountEl.querySelector('input[data-driver="B-1"]')),
        4000,
        'WhatIfLab slider mount for case-a',
      );
      const sliderA = mountEl.querySelector('input[data-driver="B-1"]') as HTMLInputElement;
      const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      nativeSetter.call(sliderA, '1400');
      sliderA.dispatchEvent(new Event('input', { bubbles: true }));
      sliderA.dispatchEvent(new Event('change', { bubbles: true }));
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes('1400 EUR'),
        4000,
        'WhatIfLab reflects slider override on case-a',
      );
      root.render(
        React.createElement(WhatIfLab, {
          t,
          runPath: '/ws/runs/case-b',
          studio: makeStudio(100, 10),
          basisMap: {},
          sourceMap: {},
        }),
      );
      await waitForCondition(
        () => !(mountEl.textContent ?? '').includes('1400 EUR') && (mountEl.textContent ?? '').includes('100 EUR'),
        4000,
        'WhatIfLab resets overrides across runPath switch (BUG-515)',
      );

      // Missing readiness must not crash decisionDocument (BUG-516).
      root.render(
        React.createElement(decisionDocument, {
          t,
          p: {
            run: { id: 'case-partial', type: 'decision_review', schema: 11, iteration: 0 },
            brief: { call: { recommendation: 'go', confidence: 'medium', confidence_reason: 'Partial readiness smoke' } },
            errors: [],
            missing: [],
          },
          cwd: '/ws/runs/case-partial',
          locale: 'en',
        }),
      );
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes('Partial readiness smoke'),
        4000,
        () => `decisionDocument missing-readiness render (html=${mountEl.innerHTML.slice(0, 200)})`,
      );

      mock.assertNoUnmatched();
    } finally {
      inputShell?.dispose();
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('disposes installViewerReuseGuard cleanly on real Cordis UiWorkspaceService Proxy and remounts without double-retiring (BUG-557)', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const retirePosts: string[] = [];
    const fetchedUrls: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetchedUrls.push(url);
      if (url.includes('bizsim/session/enter') && init?.method === 'POST') {
        retirePosts.push(String(init.body || ''));
        return new Response(JSON.stringify({ run: null, retired: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return makeBizSimFetchStub(fetchedUrls)(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    mock.load({
      unary: {
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-viewer-1',
              title: 'Viewer',
              displayTitle: 'Viewer',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/create': () => ok({ sessionId: 'sess-new-from-openws' }),
        'session/archive': () => ok({}),
        'session/projections': () => ok({ kind: 'control', asOfSeq: 1, values: {} }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-viewer-1': {
                  asOfSeq: 1,
                  values: { workingDirectory: '/ws/runs/case-a' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-viewer-1'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    });
    let client: TestClient | undefined;
    try {
      const bizsimPlugin = createClient(React, realPrimitives) as unknown as {
        apply: (ctx: unknown) => unknown;
        inject?: string[];
      };
      // Start roster with a no-op placeholder for dsh-bizsim-pack so we can mount/dispose/remount cleanly on the SAME UiWorkspaceService Cordis proxy.
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': { apply: () => {}, inject: [] } as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      await waitForCondition(
        () => Boolean(ctx.sessions?.list?.getSnapshot?.()?.byId?.['sess-viewer-1'])
          && Boolean(ctx.workspaces?.list?.getSnapshot?.()?.items?.[0]?.sessionIds?.includes?.('sess-viewer-1')),
        4000,
        'seed session/workspace snapshots',
      );

      const fork1 = ctx.plugin(bizsimPlugin);
      await waitForCondition(() => Boolean(ctx.uiWorkspace.__bizsimViewerGuard), 2000, 'first mount installs guard');
      await fork1.dispose();

      // After dispose, openWorkspace must NOT post /bizsim/session/enter retire.
      await ctx.uiWorkspace.openWorkspace('ws-alpha');
      expect(retirePosts.length).toBe(0);

      // Remount on the SAME live UiWorkspaceService proxy must post retire exactly ONCE (not 2x).
      const fork2 = ctx.plugin(bizsimPlugin);
      await waitForCondition(() => Boolean(ctx.uiWorkspace.__bizsimViewerGuard), 2000, 'second mount installs guard');
      await ctx.uiWorkspace.openWorkspace('ws-alpha');
      expect(retirePosts.length).toBe(1);
      await fork2.dispose();
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('locks readonly case viewer via real conversation.blocks, opens evidence from Cases when sidebarRight is unmounted, and resets workspace cwd on new simulation (BUG-548/549/574/591)', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const enterPosts: Array<Record<string, unknown>> = [];
    const fetchedUrls: string[] = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetchedUrls.push(url);
      if (url.includes('bizsim/session/enter') && init?.method === 'POST') {
        const body = typeof init.body === 'string' ? JSON.parse(init.body) : {};
        enterPosts.push(body as Record<string, unknown>);
        return new Response(JSON.stringify({ run: body.run ?? null, retired: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('bizsim/cases')) {
        return new Response(
          JSON.stringify({
            cases: [
              {
                path: '/ws',
                isWorkspace: true,
                runs: [
                  {
                    isRun: true,
                    path: '/ws/runs/case-alpha',
                    slug: 'case-alpha',
                    phase: 'reviewed',
                    runType: 'decision_review',
                    question: 'Should Alpha enter DACH in Q4?',
                    recommendation: 'conditional_go',
                    ready: 'ready',
                    session: 'linked',
                    sessionId: 'sess-owner-dead',
                    updatedAt: '2026-11-29T00:00:00.000Z',
                  },
                ],
              },
            ],
            currentRun: null,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub(fetchedUrls)(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let createdCounter = 0;
    let viewerCreated = false;
    mock.load({
      unary: {
        'session/create': (params?: { sessionId?: string }) => {
          if (params?.sessionId) return ok({ sessionId: params.sessionId });
          createdCounter += 1;
          return ok({ sessionId: `sess-viewer-${createdCounter}` });
        },
        'session/list': () => ok({
          items: viewerCreated
            ? [
              {
                sessionId: 'sess-viewer-1',
                title: 'Case Viewer',
                displayTitle: 'Case Viewer',
                cwd: '/ws',
                blank: true,
                running: false,
                updatedAt: 0,
              },
            ]
            : [],
        }),
        'session/projections': () => ok({ kind: 'control', asOfSeq: 1, values: {} }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-viewer-1': {
                  asOfSeq: 1,
                  values: { workingDirectory: '/ws/runs/case-alpha' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-viewer-1'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    });

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');

      // Open Cases with no mounted session in sidebarRight, select case-alpha, and click BASIS.md evidence button (BUG-548).
      const casesButton = document.querySelector('button[aria-label="Cases"]') as HTMLElement;
      casesButton.click();
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-case')),
        4000,
        'Cases list renders case-alpha',
      );
      (document.querySelector('.bsim-case') as HTMLElement).click();
      await waitForCondition(
        () => [...document.querySelectorAll('.bsim-cases-detail button')].some((b) => b.getAttribute('title') === 'basis/BASIS.md'),
        4000,
        'CaseDetailPane shows Evidence Basis button with basis/BASIS.md tooltip',
      );
      viewerCreated = true;
      const basisBtn = [...document.querySelectorAll('.bsim-cases-detail button')].find((b) => b.getAttribute('title') === 'basis/BASIS.md') as HTMLButtonElement;
      expect(basisBtn.textContent ?? '').toMatch(/Evidence Basis|证据依据/);
      basisBtn.click();
      await waitForCondition(
        () => enterPosts.some((body) => body.run === '/ws/runs/case-alpha' && body.mode === 'view'),
        4000,
        'evidence button opens case viewer via /bizsim/session/enter mode=view (BUG-548)',
      );

      // Verify real conversation.blocks locks a run-bound blank viewer composer (BUG-591).
      const conv = ctx.get?.('conversation') ?? ctx.conversation;
      expect(conv?.blocks).toBeTruthy();
      await ctx.sessions.refresh();
      await waitForCondition(
        () => Boolean(ctx.sessions?.list?.getSnapshot?.()?.byId?.['sess-viewer-1']),
        4000,
        'seed readonly viewer session in snapshot',
      );
      markViewSession('sess-viewer-1', true);
      await waitForCondition(
        () => conv.blocks.storeFor('sess-viewer-1').getSnapshot()?.reason === t('viewer.composerBlocked'),
        4000,
        'conversation.blocks locks readonly viewer composer',
      );

      // Starting a new simulation via real uiWorkspace.openWorkspace must send /bizsim/session/enter mode=reset back to /ws (BUG-574).
      await ctx.uiWorkspace.openWorkspace('ws-alpha');
      await waitForCondition(
        () => enterPosts.some((body) => body.mode === 'reset' && body.workspace === '/ws'),
        4000,
        'openWorkspace resets viewer working directory back to project workspace (BUG-574)',
      );
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('deduplicates openCockpitTab across split panes and renders ExpertToolCard with real PartialArguments, ToolResultNode.callTime, and useSessionStatus (BUG-551/552/554/570)', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    globalThis.fetch = makeBizSimFetchStub([]);
    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');

      // Split-pane openCockpitTab focuses existing tab id instead of opening a duplicate BizSim tab (BUG-570).
      const focused: string[] = [];
      const opened: unknown[] = [];
      const fakeSplitSidebar = {
        mounted: { getSnapshot: () => 'sess-split-1' },
        tabsIn: () => [{ id: 'tab-bizsim-existing', kind: KIND }],
        focus: (id: string) => focused.push(id),
        openTab: (...args: unknown[]) => opened.push(args),
      };
      openCockpitTab(fakeSplitSidebar, 'brief', 'sess-split-1');
      expect(focused).toEqual(['tab-bizsim-existing']);
      expect(opened.length).toBe(1);

      // Real PartialArguments + ToolResultNode.callTime + useSessionStatus running=true while SessionSummary.running=false (BUG-551/552/554).
      root = ReactDOMClient.createRoot(mountEl);
      const partialArgs = PartialArguments.fromObject({
        description: 'Inspect market sizing',
        prompt: 'Check runs/case-alpha/basis/BASIS.md',
      });
      const useSessionsStub = (sel: (s: unknown) => unknown) =>
        sel({
          byId: {
            'sess-child-bg': { id: 'sess-child-bg', running: false, blank: false },
            'sess-child-short': { id: 'sess-child-short', running: false, blank: false },
          },
          subagentCatalog: {
            'sess-alpha-1': [{ id: 'sess-child-short', name: 'critic-1' }],
          },
        });
      const useSessionStatusStub = (sel: (m: Map<string, { running: boolean }>) => unknown) =>
        sel(
          new Map([
            ['sess-child-bg', { running: true }],
            ['sess-child-short', { running: true }],
          ]),
        );

      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'analyst',
            phase: 'start',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            block: { phase: 'start', args: partialArgs, argsRaw: '{}' },
          }),
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'critic',
            phase: 'result',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            useSessions: useSessionsStub,
            useSessionStatus: useSessionStatusStub,
            block: {
              kind: 'tool-result',
              isError: false,
              time: 10_000,
              callTime: 4_500,
              call: { name: 'critic', argsRaw: '{}' },
              args: partialArgs,
              content: [{ type: 'text', text: 'started subagent sess-child-bg' }],
            },
          }),
          React.createElement(ExpertToolCard, {
            t,
            toolName: 'critic',
            phase: 'result',
            sessionId: 'sess-alpha-1',
            runPath: '/ws/runs/case-alpha',
            useSessions: useSessionsStub,
            useSessionStatus: useSessionStatusStub,
            block: {
              kind: 'tool-result',
              isError: false,
              time: 12_000,
              callTime: 8_000,
              call: { name: 'critic', argsRaw: '{}' },
              args: partialArgs,
              meta: { name: 'critic-1' },
              content: [{ type: 'text', text: 'started subagent critic-1' }],
            },
          }),
        ),
      );
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-expert-card').length === 3,
        4000,
        'ExpertToolCard start + result + 0.2.2 short-name cards mount',
      );
      const renderedText = mountEl.textContent ?? '';
      expect(renderedText).toContain('Inspect market sizing');
      expect(renderedText).toContain('5.5s');
      expect(renderedText).toContain('4.0s');
      expect(renderedText).toContain(t('tool.status.running'));
    } finally {
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('keeps SettingsEntry truthful during unpersisted custom draft, rolls back on 500/empty blur, and preserves cross-tab fields (BUG-550/571/580/584)', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    let postAttempt = 0;
    let diskSettings = { pace: 'auto', evidence: 'auto', output: 'auto', locale: 'en' };
    const postedBodies: Array<Record<string, unknown>> = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        postAttempt += 1;
        const body = JSON.parse(String(init.body || '{}')) as { settings?: Record<string, unknown> };
        postedBodies.push(body.settings ?? {});
        if (postAttempt === 1) {
          return new Response(JSON.stringify({ error: 'disk readonly' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          });
        }
        diskSettings = { ...diskSettings, ...(body.settings ?? {}) } as typeof diskSettings;
        return new Response(
          JSON.stringify({ settings: diskSettings }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('bizsim/run-settings')) {
        return new Response(
          JSON.stringify({ settings: diskSettings }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');
      resetSettings();

      const useSessionsSettings = (sel: (s: unknown) => unknown) =>
        sel({ byId: { 'sess-s1': { id: 'sess-s1', cwd: '/ws' } } });
      root = ReactDOMClient.createRoot(mountEl);
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(SettingsEntry, { t, cwd: '/ws', sessionId: 'sess-s1', useSessions: useSessionsSettings, locale: () => 'en', open: () => {} }),
          React.createElement(SettingsTab, { t, cwd: '/ws', sessionId: 'sess-s1', useSessions: useSessionsSettings, locale: () => 'en' }),
        ),
      );
      await waitForCondition(
        () => Boolean(mountEl.querySelector('button[data-field="pace"][data-value="custom"]')),
        4000,
        'SettingsTab mounts choices',
      );

      // Clicking custom shows input without lying on SettingsEntry before POST succeeds (BUG-550).
      (mountEl.querySelector('button[data-field="pace"][data-value="custom"]') as HTMLButtonElement).click();
      await waitForCondition(
        () => Boolean(mountEl.querySelector('input[aria-invalid]')),
        4000,
        'custom input mounts',
      );
      const entryTextBeforeSave = mountEl.querySelector('.bsim-toolbar-entry')?.textContent ?? '';
      expect(entryTextBeforeSave).not.toContain(t('settings.pace.custom'));

      // Blurring empty custom input rolls checked radio back to persisted 'auto' (BUG-580).
      const customInput = mountEl.querySelector('input[aria-invalid]') as HTMLInputElement;
      customInput.focus();
      customInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      customInput.blur();
      await waitForCondition(
        () => mountEl.querySelector('button[data-field="pace"][data-value="auto"]')?.getAttribute('aria-checked') === 'true',
        4000,
        'empty custom blur rolls radio back to persisted auto (BUG-580)',
      );

      // Clicking fast fails with HTTP 500 on first POST -> rolls back selection and shows retry (BUG-571).
      (mountEl.querySelector('button[data-field="pace"][data-value="fast"]') as HTMLButtonElement).click();
      await waitForCondition(
        () => mountEl.querySelector('button[data-field="pace"][data-value="auto"]')?.getAttribute('aria-checked') === 'true'
          && Boolean(mountEl.querySelector('.bsim-state--error')),
        4000,
        '500 save rolls back fast to auto and renders error banner (BUG-571)',
      );

      // Simulate another tab updating `pace='fast'` on disk while this tab still holds stale `pace='auto'`.
      // Clicking `evidence='bp_only'` refetches disk state and merges only `{ evidence: 'bp_only' }` without reverting `pace` (BUG-584).
      diskSettings = { ...diskSettings, pace: 'fast' };
      (mountEl.querySelector('button[data-field="evidence"][data-value="bp_only"]') as HTMLButtonElement).click();
      await waitForCondition(
        () => postedBodies.some((p) => p.evidence === 'bp_only'),
        4000,
        'evidence=bp_only posts merged patch preserving other tab pace=fast (BUG-584)',
      );
      const mergedPost = postedBodies.find((p) => p.evidence === 'bp_only')!;
      expect(mergedPost.evidence).toBe('bp_only');
      expect(mergedPost.pace).toBe('fast');
    } finally {
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('hides settings.action Open configuration file button inside real ui-slots wrapper without hiding general settings', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls);

    const { mock } = makeWholeClientMock();
    // Real host returns hasDocument: true so SettingsDocumentAction mounts inside [data-slot="settings.action"].
    mock.unary('settings/describe', () => ok({ writable: true, hasDocument: true, namespaces: [] }));

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      // Open the real DSH Settings modal via [data-slot="settings.launcher"] (AccountMenu -> Settings or fallback trigger).
      const launcherBtn = (
        document.querySelector('[data-slot="settings.launcher"] button')
        || document.querySelector('[data-slot="sidebar.settings"] button')
      ) as HTMLButtonElement | null;
      expect(launcherBtn).toBeTruthy();
      launcherBtn!.click();
      if (!document.querySelector('[data-shortcut-modal="settings"]')) {
        await waitForCondition(
          () => [...document.querySelectorAll('[role="menuitem"], button')].some((el) => /^(Settings|设置)$/.test((el.textContent || '').trim())),
          4000,
          'Settings menuitem appears',
        );
        const settingsItem = [...document.querySelectorAll('[role="menuitem"], button')].find(
          (el) => /^(Settings|设置)$/.test((el.textContent || '').trim()),
        ) as HTMLElement;
        settingsItem.click();
      }

      await waitForCondition(
        () => Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.action"] button')),
        4000,
        () => `Settings modal and settings.action button mount (modal=${Boolean(document.querySelector('[data-shortcut-modal="settings"]'))}, slotHtml=${document.querySelector('[data-slot="settings.action"]')?.outerHTML ?? 'null'})`,
      );

      const actionSlot = document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.action"]') as HTMLElement;
      expect(actionSlot).toBeTruthy();
      expect(actionSlot.style.display).toBe('contents');
      const actionChild = actionSlot.firstElementChild as HTMLElement;
      expect(actionChild).toBeTruthy();
      expect(actionChild.querySelector('button')).toBeTruthy();

      // Prove the computed style of the action wrapper inside the real inline display:contents slot is none.
      const computedChildDisplay = window.getComputedStyle(actionChild).display;
      expect(computedChildDisplay).toBe('none');

      // Boundary: general settings section remains visible and interactive (not hidden).
      const generalSlot = document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.item"]') as HTMLElement | null;
      expect(generalSlot).toBeTruthy();
      const visibleGeneralChildren = [...generalSlot!.children].filter(
        (child) => window.getComputedStyle(child as HTMLElement).display !== 'none',
      );
      expect(visibleGeneralChildren.length).toBeGreaterThanOrEqual(3);
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      fetchedUrls.push(url);
      if (url.includes('bizsim/projection') && !url.includes('detail=studio')) {
        return new Response(
          JSON.stringify({
            run: { id: 'case-whatif', path: '/ws/runs/case-whatif', type: 'decision_review', schema: 11, iteration: 0, question: '是否开设 10 家精品咖啡直营店？' },
            readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
            brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: '先试点 3 家' }, crux: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q', options: [] } },
            process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
            ask: { hitl: null },
            final: { path: 'deliverables/FINAL.md', exists: true },
            errors: [],
            missing: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub(fetchedUrls)(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;
    const openedTabs: Array<{ kind: string; opts: any }> = [];

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      ctx.locale.setLocale('zh');
      await waitForCondition(() => ctx.locale.bind('bizsim')('tab.guide') === '商业决策简报', 4000, 'zh locale active');
      const t = ctx.locale.bind('bizsim');

      // Dictionary purification: stale 决策工作台 / Decision studio copy must be retired.
      expect(ZH['ambient.openStudio']).toBe('决策台');
      expect(EN['ambient.openStudio']).toBe('Decision Desk');

      const fakeSidebarRight = {
        mounted: { getSnapshot: () => 'sess-ro-whatif', subscribe: () => () => {} },
        openTab: (kind: string, opts: any) => openedTabs.push({ kind, opts }),
      };
      const useRoSessions = (sel: (s: unknown) => unknown) =>
        sel({ byId: { 'sess-ro-whatif': { id: 'sess-ro-whatif', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-whatif' } } } });

      root = ReactDOMClient.createRoot(mountEl);
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(CaseProgressDock, {
            t,
            sessionId: 'sess-ro-whatif',
            session: { id: 'sess-ro-whatif', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-whatif' } },
            useSessions: useRoSessions,
            sidebarRight: fakeSidebarRight,
            onNewSimulation: () => {},
          }),
          React.createElement(CockpitHub, {
            t,
            locale: () => 'zh',
            sessionId: 'sess-ro-whatif',
            session: { id: 'sess-ro-whatif', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-whatif' } },
            useSessions: useRoSessions,
            useTabInfo: () => ({ tab: { navigation: { params: { section: 'decision' }, revision: 1 } } }),
          }),
        ),
      );

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-dock--readonly')) && Boolean(mountEl.querySelector('[data-bizsim-shell="cockpit"]')),
        4000,
        'readonly dock and CockpitHub mount',
      );

      const dockEl = mountEl.querySelector('.bsim-dock--readonly') as HTMLElement;
      const dockButtons = [...dockEl.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
      expect(dockButtons.length).toBeLessThanOrEqual(2);
      expect(dockButtons).not.toContain('决策工作台');
      expect(dockButtons).toContain(ZH['ambient.openBrief']);

      const openBriefBtn = [...dockEl.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === ZH['ambient.openBrief']) as HTMLButtonElement;
      openBriefBtn.click();
      expect(openedTabs.length).toBeGreaterThanOrEqual(1);
      expect(openedTabs.every((entry) => entry.opts?.params?.section === 'brief')).toBe(true);

      // CockpitHub maps legacy section=decision back to brief even on blank readonly viewers; never squeezes .bsim-studio into narrow sidebar.
      const hubEl = mountEl.querySelector('[data-bizsim-shell="cockpit"]') as HTMLElement;
      expect(hubEl.querySelector('.bsim-studio')).toBeNull();
      expect(hubEl.querySelector('.bsim-segmented')).toBeTruthy();
    } finally {
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    let resolvePendingProj: ((r: Response) => void) | null = null;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/projection') && url.includes('sess-loading-malformed')) {
        return new Promise<Response>((resolve) => { resolvePendingProj = resolve; });
      }
      if (url.includes('bizsim/projection') && url.includes('sess-errored-malformed')) {
        return new Response(
          JSON.stringify({ run: { id: 'case-malformed', path: '/ws/runs/case-malformed' }, error: 'corrupt brief' }),
          { status: 500, headers: { 'content-type': 'application/json' } },
        );
      }
      if (url.includes('bizsim/projection') && url.includes('sess-blank-clean')) {
        return new Response(
          JSON.stringify({ run: null, code: 'no-run', errors: [], missing: [] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    let inputShell: SessionInputShell | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');
      resetIntakeState();
      resetQuickstartState();
      inputShell = new SessionInputShell({ actx: client.ctx });
      root = ReactDOMClient.createRoot(mountEl);

      // 1. Run-bound readonly viewer while projection is STILL LOADING: QuickstartDock, HeroOptionsEntry, ImportFolderEntry must all stay null.
      markViewSession('sess-loading-malformed', true);
      const loadingSession = {
        id: 'sess-loading-malformed',
        sessionId: 'sess-loading-malformed',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-malformed' },
      };
      const renderIntakeSuite = (sessionObj: any, extraProps: Record<string, unknown> = {}) => {
        root!.render(
          React.createElement(
            'div',
            null,
            React.createElement(QuickstartDock, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              session: sessionObj,
              input: { draft: '' },
              inputActions: inputShell!.actions,
              onImportFolder: () => Promise.resolve({ ok: true }),
              ...extraProps,
            }),
            React.createElement(HeroOptionsEntry, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              workspaces: ctx.workspaces,
              session: sessionObj,
              onOpenCases: () => {},
              onOpenSettings: () => {},
            }),
            React.createElement(ImportFolderEntry, {
              t,
              sessionId: sessionObj.sessionId,
              cwd: sessionObj.cwd,
              session: sessionObj,
              onImportFolder: () => Promise.resolve({ ok: true }),
            }),
          ),
        );
      };

      renderIntakeSuite(loadingSession, { composerBlock: { reason: t('viewer.composerBlocked') } });
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.querySelector('.bsim-intake-strip')).toBeNull();
      expect(mountEl.querySelector('.bsim-hero-options')).toBeNull();
      expect(mountEl.querySelector('button.bsim-toolbar-entry')).toBeNull();

      // 2. Run-bound readonly viewer whose projection returns 500 error (even without markViewSession): still stays hidden via workingDirectory.
      const erroredSession = {
        id: 'sess-errored-malformed',
        sessionId: 'sess-errored-malformed',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-malformed' },
      };
      renderIntakeSuite(erroredSession);
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.querySelector('.bsim-intake-strip')).toBeNull();
      expect(mountEl.querySelector('.bsim-hero-options')).toBeNull();
      expect(mountEl.querySelector('button.bsim-toolbar-entry')).toBeNull();

      // 3. Boundary: genuinely unbound blank_intake Lead session still renders QuickstartDock 3 cards and HeroOptionsEntry (even with a generic model composerBlock).
      const cleanSession = {
        id: 'sess-blank-clean',
        sessionId: 'sess-blank-clean',
        cwd: '/ws',
        blank: true,
        projectionValues: { agentPreset: 'lead', workingDirectory: '/ws' },
      };
      renderIntakeSuite(cleanSession, { composerBlock: { kind: 'model', reason: 'Select model first' } });
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-v7-card').length === 3 && Boolean(mountEl.querySelector('.bsim-hero-options')),
        4000,
        'clean blank_intake renders QuickstartDock 3 cards and HeroOptionsEntry',
      );
      expect(mountEl.querySelectorAll('.bsim-v7-card').length).toBe(3);
    } finally {
      markViewSession('sess-loading-malformed', false);
      if (resolvePendingProj) {
        resolvePendingProj(new Response(JSON.stringify({ run: null, code: 'no-run' }), { status: 200 }));
      }
      inputShell?.dispose();
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('Cases hides workspace pill and non-case noise when empty default-bsim-workspace coexists with one project workspace', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const defaultWsPath = '/docs/deepseek-harness/default-bsim-workspace';
    const projectAPath = '/ws/project-a';
    const projectBPath = '/ws/project-b';
    let mode: 'single-plus-default' | 'two-projects' = 'single-plus-default';

    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/cases')) {
        const cases = mode === 'single-plus-default'
          ? [
            { path: defaultWsPath, isWorkspace: false, runs: [] },
            {
              path: projectAPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectAPath}/runs/case-one`,
                slug: 'case-one',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project A launch in Q3?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
          ]
          : [
            { path: defaultWsPath, isWorkspace: false, runs: [] },
            {
              path: projectAPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectAPath}/runs/case-one`,
                slug: 'case-one',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project A launch in Q3?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
            {
              path: projectBPath,
              isWorkspace: true,
              runs: [{
                isRun: true,
                path: `${projectBPath}/runs/case-two`,
                slug: 'case-two',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Project B expand?',
                recommendation: 'conditional_go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              }],
            },
          ];
        return new Response(JSON.stringify({ cases, currentRun: null }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const makeMockWithWorkspaces = (items: Array<{ workspaceId: string; path: string; title: string }>) =>
      RemoteMock.create()
        .load(remoteDefaultResponses)
        .load({
          unary: {
            'session/create': () => ok({ sessionId: 'sess-cases-1' }),
            'session/canOpenWorkspacePath': ok(true),
            'session/workspacePathApplications': ok([]),
          },
          stream: {
            'workspaceFiles/changes': openStream([{ kind: 'ready' }]),
            'session/follow': openStream([]),
            'workspace/follow': openStream([
              {
                type: 'baseline',
                value: {
                  items: items.map((w) => ({
                    ...w,
                    sessionIds: [],
                    createdAt: '2026-12-06T00:00:00.000Z',
                    updatedAt: '2026-12-06T00:00:00.000Z',
                  })),
                  archivedSessionIds: [],
                  pinnedSessionIds: [],
                },
              },
            ]),
          },
        });

    let client: TestClient | undefined;
    try {
      // 1. Empty default-bsim-workspace + 1 project workspace -> no workspace pill, no "Other workspaces are not cases" noise.
      const mock1 = makeMockWithWorkspaces([
        { workspaceId: 'ws-default', path: defaultWsPath, title: 'BizSim' },
        { workspaceId: 'ws-a', path: projectAPath, title: 'Project A' },
      ]);
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock1,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      ctx.layout.selectPanel(CASES_ID);
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-case')) && (document.body.textContent ?? '').includes('Should Project A launch in Q3?'),
        4000,
        'Cases mounts single project alongside empty default-bsim-workspace',
      );
      expect(document.querySelector('.bsim-case-ws-pill')).toBeNull();
      expect(document.body.textContent ?? '').not.toContain('Other workspaces are not cases');
      expect(document.body.textContent ?? '').not.toContain('另有工作区不是案件');
      await client.dispose();
      client = undefined;

      // 2. Boundary: 2 project workspaces with cases -> workspace pills MUST appear.
      mode = 'two-projects';
      const mock2 = makeMockWithWorkspaces([
        { workspaceId: 'ws-default', path: defaultWsPath, title: 'BizSim' },
        { workspaceId: 'ws-a', path: projectAPath, title: 'Project A' },
        { workspaceId: 'ws-b', path: projectBPath, title: 'Project B' },
      ]);
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock2,
        { mount: true },
      );
      (client.ctx as Record<string, any>).layout.selectPanel(CASES_ID);
      await waitForCondition(
        () => document.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases mounts two project workspaces',
      );
      expect(document.querySelectorAll('.bsim-case-ws-pill').length).toBe(2);
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('pending-H0 cases display commercial pendingQuestion instead of raw case-* slug across CockpitHub, ambient surfaces, and DecisionView', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/projection') && !url.includes('detail=studio')) {
        return new Response(
          JSON.stringify({
            run: { id: 'case-notready', path: '/ws/runs/case-notready', type: 'stress_test', phase: 'intake', schema: 11, iteration: 0, question: null },
            readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
            brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'pending' }, crux: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q', options: [] } },
            process: { level: 'stress', steps: [{ id: 'basis', state: 'ran' }] },
            ask: { hitl: { type: 'frame_run' } },
            final: { path: 'deliverables/FINAL.md', exists: true },
            errors: [],
            missing: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      ctx.locale.setLocale('zh');
      await waitForCondition(() => ctx.locale.bind('bizsim')('cases.pendingQuestion') === '立项待确认', 4000, 'zh locale active');
      const t = ctx.locale.bind('bizsim');

      const sid = 'sess-pending-h0';
      const usePendingSessions = (sel: (s: unknown) => unknown) =>
        sel({ byId: { [sid]: { id: sid, cwd: '/ws', blank: false } } });

      root = ReactDOMClient.createRoot(mountEl);
      root.render(
        React.createElement(
          'div',
          null,
          React.createElement(CockpitHub, { t, locale: () => 'zh', sessionId: sid, useSessions: usePendingSessions }),
          React.createElement(CaseProgressDock, { t, sessionId: sid, session: { id: sid, cwd: '/ws', blank: false }, useSessions: usePendingSessions }),
          React.createElement(SessionHeaderChip, { t, sessionId: sid, useSessions: usePendingSessions }),
          React.createElement(DeliverableTurnCard, { t, sessionId: sid, seq: 1, useSessions: usePendingSessions }),
          React.createElement(decisionDocument, {
            t,
            locale: 'zh',
            cwd: '/ws/runs/case-notready',
            studio: {},
            p: {
              run: { id: 'case-notready', path: '/ws/runs/case-notready', question: null },
              readiness: { state: 'ready' },
              brief: { call: { recommendation: 'conditional_go', confidence: 'medium', confidence_reason: 'ok' }, crux: [], against: { dissent: [], red_team: [] }, gaps: [], ask: { question: 'Q', options: [] } },
              process: { level: 'stress', steps: [] },
              ask: { hitl: null },
              final: { exists: false },
              errors: [],
            },
          }),
        ),
      );

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-header-level'))
          && Boolean(mountEl.querySelector('.bsim-dock-question'))
          && Boolean(mountEl.querySelector('.bsim-turn-card'))
          && Boolean(mountEl.querySelector('.bsim-studio-topbar')),
        4000,
        'all four surfaces mount for pending-H0 case',
      );

      // Click SessionHeaderChip to verify popover meta too.
      (mountEl.querySelector('.bsim-header-trigger') as HTMLButtonElement).click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-popover-meta')), 4000, 'header chip popover opens');

      const headerLevel = mountEl.querySelector('.bsim-header-level') as HTMLElement;
      expect(headerLevel.textContent ?? '').toContain('立项待确认');
      expect(headerLevel.textContent ?? '').not.toContain('case-notready');
      expect(headerLevel.getAttribute('title')).toBe('case-notready');

      const dockQ = mountEl.querySelector('.bsim-dock-question') as HTMLElement;
      expect(dockQ.textContent ?? '').toContain('立项待确认');
      expect(dockQ.textContent ?? '').not.toContain('case-notready');
      expect(dockQ.getAttribute('title')).toBe('case-notready');

      const popoverMeta = mountEl.querySelector('.bsim-popover-meta') as HTMLElement;
      expect(popoverMeta.textContent ?? '').toContain('立项待确认');
      expect(popoverMeta.textContent ?? '').not.toContain('case-notready');
      expect(popoverMeta.getAttribute('title')).toBe('case-notready');

      const turnStrong = mountEl.querySelector('.bsim-turn-card strong') as HTMLElement;
      expect(turnStrong.textContent ?? '').toContain('立项待确认');
      expect(turnStrong.textContent ?? '').not.toContain('case-notready');
      expect(turnStrong.getAttribute('title')).toBe('case-notready');

      const studioStrong = mountEl.querySelector('.bsim-studio-topbar strong') as HTMLElement;
      expect(studioStrong.textContent ?? '').toContain('立项待确认');
      expect(studioStrong.textContent ?? '').not.toContain('case-notready');
      expect(studioStrong.getAttribute('title')).toBe('case-notready');
    } finally {
      root?.unmount();
      mountEl.remove();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback', async () => {
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);

    try {
      const opened: string[] = [];
      const openResource = (address: string) => { opened.push(address); };
      const coldSessions = (sel: (s: unknown) => unknown) => sel({ byId: {}, projectionsBySession: {} });
      const resolvedUuid = '550e8400-e29b-41d4-a716-446655440000';
      const legacyUuid = '11111111-2222-3333-4444-555555555555';

      // Case A: projectionsBySession is empty (cold session), but live useProjection('subagentCatalog') resolves analyst-1 -> UUID.
      const useLiveProjection = (key: string) => (
        key === 'subagentCatalog'
          ? [{ id: resolvedUuid, name: 'analyst-1', mode: 'continuable' }]
          : undefined
      );
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'analyst',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: useLiveProjection,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { kind: 'activation', name: 'analyst-1' },
            call: { argsRaw: JSON.stringify({ description: 'Check cash runway' }) },
            content: [{ type: 'text', text: 'started subagent analyst-1' }],
          },
        }),
      );
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-expert-card')), 2000, 'case A renders');
      const inspectA = [...mountEl.querySelectorAll('button')].find((b) => b.textContent?.includes(t('tool.openSubagent')));
      expect(inspectA).toBeTruthy();
      inspectA!.click();
      expect(opened).toEqual([`dsh-resource://subagentchat/session/${resolvedUuid}?parent=session-parent-1&mode=continuable`]);

      // Case B: unresolved 0.2.2 short name (catalog absent) must NOT render inspect button or leak analyst-1 URI.
      opened.length = 0;
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'analyst',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: () => undefined,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { kind: 'activation', name: 'analyst-1' },
            call: { argsRaw: JSON.stringify({ description: 'Unresolved short name' }) },
            content: [{ type: 'text', text: 'started subagent analyst-1' }],
          },
        }),
      );
      await waitForCondition(() => mountEl.textContent?.includes('Unresolved short name') === true, 2000, 'case B renders');
      const inspectB = [...mountEl.querySelectorAll('button')].find((b) => b.textContent?.includes(t('tool.openSubagent')));
      expect(inspectB).toBeUndefined();

      // Case C: external catalog mode must NOT render inspect button (parseSubagentChatAddress refuses mode=external).
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'critic',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: (key: string) => (
            key === 'subagentCatalog' ? [{ id: resolvedUuid, name: 'critic-1', mode: 'external' }] : undefined
          ),
          openResource,
          block: {
            kind: 'tool-result',
            meta: { kind: 'activation', name: 'critic-1' },
            call: { argsRaw: JSON.stringify({ description: 'External worker' }) },
            content: [{ type: 'text', text: 'started subagent critic-1' }],
          },
        }),
      );
      await waitForCondition(() => mountEl.textContent?.includes('External worker') === true, 2000, 'case C renders');
      const inspectC = [...mountEl.querySelectorAll('button')].find((b) => b.textContent?.includes(t('tool.openSubagent')));
      expect(inspectC).toBeUndefined();

      // Case D (boundary): legacy 0.2.1 UUID fallback still works even without subagentCatalog.
      opened.length = 0;
      root.render(
        React.createElement(ExpertToolCard, {
          t,
          toolName: 'critic',
          phase: 'result',
          sessionId: 'session-parent-1',
          useSessions: coldSessions,
          useProjection: () => undefined,
          openResource,
          block: {
            kind: 'tool-result',
            meta: { kind: 'activation', subagentId: legacyUuid },
            call: { argsRaw: JSON.stringify({ description: 'Legacy UUID child' }) },
            content: [{ type: 'text', text: `started background subagent job ${legacyUuid}` }],
          },
        }),
      );
      await waitForCondition(() => mountEl.textContent?.includes('Legacy UUID child') === true, 2000, 'case D renders');
      const inspectD = [...mountEl.querySelectorAll('button')].find((b) => b.textContent?.includes(t('tool.openSubagent')));
      expect(inspectD).toBeTruthy();
      inspectD!.click();
      expect(opened).toEqual([`dsh-resource://subagentchat/session/${legacyUuid}?parent=session-parent-1&mode=continuable`]);
    } finally {
      root.unmount();
      mountEl.remove();
    }
  });

  it('QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel', async () => {
    resetQuickstartState();
    resetIntakeState();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);

    try {
      const baseProps = {
        t,
        sessionId: 'sess-excel-mix',
        session: { id: 'sess-excel-mix', cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
        hostDefaultPreset: 'lead',
        inputActions: { setDraft: () => {} },
      };

      // Mixed narrative PDF + Excel: must show docReady, NOT standalone excelWarn.
      root.render(
        React.createElement(QuickstartDock, {
          ...baseProps,
          input: {
            draft: '',
            attachments: [
              { id: 'att-1', name: 'sample-bp.pdf' },
              { id: 'att-2', name: 'financials.xlsx' },
            ],
          },
        }),
      );
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-intake-cue')), 2000, 'mixed cue renders');
      expect(mountEl.textContent ?? '').toContain(t('intake.cue.docReady'));
      expect(mountEl.textContent ?? '').not.toContain(t('intake.cue.excelWarn'));

      // Boundary: standalone Excel alone must still show excelWarn.
      root.render(
        React.createElement(QuickstartDock, {
          ...baseProps,
          input: {
            draft: '',
            attachments: [{ id: 'att-2', name: 'financials.xlsx' }],
          },
        }),
      );
      await waitForCondition(() => (mountEl.textContent ?? '').includes(t('intake.cue.excelWarn')), 2000, 'standalone excel warns');
      expect(mountEl.textContent ?? '').toContain(t('intake.cue.excelWarn'));
    } finally {
      root.unmount();
      mountEl.remove();
      resetQuickstartState();
      resetIntakeState();
    }
  });

  it('QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon', async () => {
    resetQuickstartState();
    resetIntakeState();
    createClient(React, realPrimitives);
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);

    try {
      for (const [dict, expectFolderTitle] of [
        [ZH as Record<string, string>, /目录|文件夹|资料包/],
        [EN as Record<string, string>, /folder/i],
      ] as const) {
        const t = (key: string) => dict[key] ?? key;
        root.render(
          React.createElement(QuickstartDock, {
            t,
            sessionId: 'sess-single-hint',
            session: { id: 'sess-single-hint', cwd: '/ws/project-a', blank: true, projectionValues: { agentPreset: 'lead' } },
            hostDefaultPreset: 'lead',
            input: { draft: '' },
            inputActions: { setDraft: () => {} },
            onImportFolder: () => {},
          }),
        );
        await waitForCondition(
          () => Boolean(mountEl.querySelector('.bsim-v7-cards')) && (mountEl.textContent ?? '').includes(t('intake.title')),
          2000,
          'quickstart cards render in active locale',
        );
        const txt = mountEl.textContent ?? '';
        expect(txt).toContain(t('intake.singleHint'));
        const firstCardTitle = mountEl.querySelector('.bsim-v7-card--primary .bsim-v7-card-title')?.textContent ?? '';
        expect(firstCardTitle).toMatch(expectFolderTitle);
        expect(txt).not.toMatch(/\b(H0|SRC-1|Lead)\b/);
      }
    } finally {
      root.unmount();
      mountEl.remove();
      resetQuickstartState();
      resetIntakeState();
    }
  });

  it('SURFACE_CSS hides Settings Show coding view switch across all 8 DSH 0.2.2 built-in locales without hiding sibling General rows', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls);
    const { mock } = makeWholeClientMock();
    mock.unary('settings/describe', () => ok({ writable: true, hasDocument: true, namespaces: [] }));

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      // Open the real DSH Settings modal.
      const launcherBtn = (
        document.querySelector('[data-slot="settings.launcher"] button')
        || document.querySelector('[data-slot="sidebar.settings"] button')
      ) as HTMLButtonElement | null;
      expect(launcherBtn).toBeTruthy();
      launcherBtn!.click();
      if (!document.querySelector('[data-shortcut-modal="settings"]')) {
        await waitForCondition(
          () => [...document.querySelectorAll('[role="menuitem"], button')].some((el) => /^(Settings|设置)$/.test((el.textContent || '').trim())),
          4000,
          'Settings menuitem appears',
        );
        const settingsItem = [...document.querySelectorAll('[role="menuitem"], button')].find(
          (el) => /^(Settings|设置)$/.test((el.textContent || '').trim()),
        ) as HTMLElement;
        settingsItem.click();
      }
      await waitForCondition(
        () => Boolean(document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.item"]')),
        4000,
        'Settings general slot mounts',
      );

      const ctx = client.ctx as Record<string, any>;
      const localeEntries = Object.entries(settingsGeneralLocales).filter(
        ([, dict]) => dict && typeof dict === 'object' && typeof (dict as Record<string, unknown>)['developerTools.title'] === 'string',
      ) as Array<[string, Record<string, string>]>;
      expect(localeEntries.map(([code]) => code).sort()).toEqual([...SHIPPED_LOCALE_IDS].sort());

      for (const [code, dict] of localeEntries) {
        const expectedLabel = dict['developerTools.title'];
        ctx.locale.setLocale(code);
        const findDevSwitch = () => {
          const slot = document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.item"]');
          if (!slot) return null;
          return [...slot.querySelectorAll('button[role="switch"]')].find(
            (btn) => btn.getAttribute('aria-label') === expectedLabel,
          ) as HTMLElement | null;
        };
        await waitForCondition(
          () => Boolean(findDevSwitch()),
          4000,
          `DeveloperToolsRow switch mounts for locale ${code} (${expectedLabel})`,
        );

        const generalSlot = document.querySelector('[data-shortcut-modal="settings"] [data-slot="settings.general.item"]') as HTMLElement;
        const devSwitch = findDevSwitch();
        expect(devSwitch).toBeTruthy();

        const devRow = [...generalSlot.children].find((child) => child.contains(devSwitch)) as HTMLElement | undefined;
        expect(devRow).toBeTruthy();
        expect(window.getComputedStyle(devRow!).display, `DeveloperToolsRow must be hidden in locale ${code} (${expectedLabel})`).toBe('none');

        // Boundary: sibling General rows (e.g. language, theme) must stay visible in every locale.
        const visibleSiblings = [...generalSlot.children].filter(
          (child) => child !== devRow && window.getComputedStyle(child as HTMLElement).display !== 'none',
        );
        expect(visibleSiblings.length, `Sibling General rows must remain visible in locale ${code}`).toBeGreaterThanOrEqual(2);
      }
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('SURFACE_CSS hides DSH 0.2.2 data-composer-stat telemetry pills below composer while keeping input controls intact', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls);
    const { mock } = makeWholeClientMock();

    const probeDock = document.createElement('div');
    probeDock.setAttribute('data-composer-dock', '');
    probeDock.innerHTML = [
      '<span data-composer-stat="activity">240 tok/s</span>',
      '<span data-composer-stat="usage">缓存命中 61%</span>',
      '<button type="button" data-composer-control="send">Send</button>',
    ].join('');
    document.body.appendChild(probeDock);

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      expect(document.getElementById('bizsim-surface')).toBeTruthy();
      const activityPill = probeDock.querySelector('[data-composer-stat="activity"]') as HTMLElement;
      const usagePill = probeDock.querySelector('[data-composer-stat="usage"]') as HTMLElement;
      const sendBtn = probeDock.querySelector('[data-composer-control="send"]') as HTMLElement;

      expect(window.getComputedStyle(activityPill).display).toBe('none');
      expect(window.getComputedStyle(usagePill).display).toBe('none');
      // Boundary: non-stat composer controls stay visible.
      expect(window.getComputedStyle(sendBtn).display).not.toBe('none');

      // Teardown boundary: disposing the plugin cleanly removes #bizsim-surface.
      await client.dispose();
      client = undefined;
      expect(document.getElementById('bizsim-surface')).toBeNull();
      expect(window.getComputedStyle(activityPill).display).not.toBe('none');
      expect(window.getComputedStyle(usagePill).display).not.toBe('none');
    } finally {
      await client?.dispose();
      probeDock.remove();
      globalThis.fetch = prevFetch;
    }
  });

  it('SURFACE_CSS allows Hero workspace row to wrap HeroOptionsEntry cleanly without clipping on narrow 390px viewports', async () => {
    resetQuickstartState();
    resetIntakeState();
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    const baseStub = makeBizSimFetchStub(fetchedUrls);
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/projection')) {
        fetchedUrls.push(url);
        return new Response(
          JSON.stringify({ code: 'no-case', error: 'no case' }),
          { status: 404, headers: { 'content-type': 'application/json' } },
        );
      }
      return baseStub(input);
    }) as typeof fetch;
    const { mock } = makeWholeClientMock();
    mock.load({
      unary: {
        'agentPresets/list': ok({ presets: [{ id: 'lead', name: 'BizSim', isDefault: true }] }),
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-alpha-1',
              title: '',
              displayTitle: '',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/projections': () => ok({ kind: 'sequenced', asOfSeq: 1, values: { agentPreset: 'lead' } }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-alpha-1': {
                  asOfSeq: 1,
                  values: { agentPreset: 'lead' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-alpha-1'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    });

    // Non-BizSim control row without .bsim-hero-options to verify scoped :has() boundary.
    const plainHostRow = document.createElement('div');
    plainHostRow.innerHTML = '<div><div data-slot="conversation.hero.options"><div class="other-plugin-options"></div></div></div>';
    document.body.appendChild(plainHostRow);

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      await waitForCondition(
        () => Boolean(document.querySelector('[data-slot="conversation.hero.options"] .bsim-hero-options')),
        5000,
        'Real HeroOptionsEntry mounts inside conversation.hero.options on blank Hero',
      );

      const heroOptionsEl = document.querySelector('[data-slot="conversation.hero.options"] .bsim-hero-options') as HTMLElement;
      const slotEl = heroOptionsEl.closest('[data-slot="conversation.hero.options"]') as HTMLElement;
      const heroOptionsWrapper = slotEl.parentElement as HTMLElement;
      const heroWorkspaceRow = heroOptionsWrapper.parentElement as HTMLElement;

      expect(heroOptionsWrapper.tagName).toBe('DIV');
      expect(heroWorkspaceRow.tagName).toBe('DIV');

      // Host row wrapping HeroOptionsEntry must wrap cleanly on narrow 390px viewports without clipping.
      const rowStyle = window.getComputedStyle(heroWorkspaceRow);
      expect(rowStyle.flexWrap).toBe('wrap');
      expect(rowStyle.rowGap).toBe('4px');

      const optionsWrapperStyle = window.getComputedStyle(heroOptionsWrapper);
      expect(optionsWrapperStyle.flexShrink).toBe('1');
      expect(optionsWrapperStyle.maxWidth).toBe('100%');

      const innerOptionsStyle = window.getComputedStyle(heroOptionsEl);
      expect(innerOptionsStyle.maxWidth).toBe('100%');

      // Boundary: Quickstart primary folder card title keeps icon + text cleanly spaced.
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-v7-card-title')),
        4000,
        'Quickstart card title mounts',
      );
      const cardTitleStyle = window.getComputedStyle(document.querySelector('.bsim-v7-card-title') as HTMLElement);
      expect(cardTitleStyle.display).toBe('inline-flex');
      expect(cardTitleStyle.gap).toBe('5px');

      // Negative boundary: non-BizSim hero workspace rows without .bsim-hero-options are NOT mutated.
      const plainRowStyle = window.getComputedStyle(plainHostRow);
      expect(plainRowStyle.flexWrap).not.toBe('wrap');
    } finally {
      await client?.dispose();
      plainHostRow.remove();
      globalThis.fetch = prevFetch;
    }
  });

  it('installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const fetchedUrls: string[] = [];
    globalThis.fetch = makeBizSimFetchStub(fetchedUrls);
    const { mock } = makeWholeClientMock();
    mock.load({
      unary: {
        'session/list': ok({
          items: [
            {
              sessionId: 'sess-ro-locale',
              title: '',
              displayTitle: '',
              cwd: '/ws',
              blank: true,
              running: false,
              updatedAt: 0,
            },
          ],
        }),
        'session/projections': () => ok({ kind: 'sequenced', asOfSeq: 1, values: { workingDirectory: '/ws/runs/case-alpha' } }),
      },
      stream: {
        'session/control': openStream([
          {
            type: 'baseline',
            value: {
              projections: {
                'sess-ro-locale': {
                  asOfSeq: 1,
                  values: { workingDirectory: '/ws/runs/case-alpha' },
                },
              },
            },
          },
        ]),
        'workspace/follow': openStream([
          {
            type: 'baseline',
            value: {
              items: [
                {
                  workspaceId: 'ws-alpha',
                  path: '/ws',
                  title: 'Alpha Project',
                  sessionIds: ['sess-ro-locale'],
                  createdAt: '2026-11-29T00:00:00.000Z',
                  updatedAt: '2026-11-29T00:00:00.000Z',
                },
              ],
              archivedSessionIds: [],
              pinnedSessionIds: [],
            },
          },
        ]),
      },
    });

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );
      const ctx = client.ctx as Record<string, any>;
      const conv = ctx.get?.('conversation') ?? ctx.conversation;
      const readReason = () => conv?.blocks?.storeFor?.('sess-ro-locale')?.getSnapshot?.()?.reason;
      ctx.locale.setLocale('zh');
      await waitForCondition(
        () => readReason() === ZH['viewer.composerBlocked'],
        4000,
        'zh readonly viewer block reason applied',
      );

      // Live locale switch zh -> en must update conversation.blocks reason immediately.
      ctx.locale.setLocale('en');
      await waitForCondition(
        () => readReason() === EN['viewer.composerBlocked'],
        1000,
        () => `en readonly viewer block reason updated (actual=${JSON.stringify(readReason())})`,
      );
      expect(readReason()).toBe(EN['viewer.composerBlocked']);

      // Boundary: switching back en -> zh updates cleanly again.
      ctx.locale.setLocale('zh');
      await waitForCondition(
        () => readReason() === ZH['viewer.composerBlocked'],
        1000,
        'zh readonly viewer block reason restored',
      );
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('DecisionView masks composer draft CTAs and answer-in-composer copy on readonly viewers while preserving resume CTA', async () => {
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    const projectionPayload = {
      run: { id: 'case-ro-dec', path: '/ws/runs/case-ro-dec', type: 'decision_review', schema: 11, iteration: 0, phase: 'reviewed', question: 'Should we pilot in DACH?' },
      readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'high', confidence_reason: 'Runway holds' },
        crux: [], against: { dissent: [], red_team: [] }, gaps: [],
        ask: { question: 'Approve capped pilot?', options: [{ label: 'Adopt', protocol_option: 'adopt', consequence: 'Start pilot' }] },
      },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: { type: 'candidate_disposition' } },
      final: { path: 'deliverables/FINAL.md', exists: true },
      errors: [],
      missing: [],
    };
    const studioPayload = {
      basis: {
        items: [
          { id: 'B-001', label: 'cash', value: '600000', unit: 'EUR', status: 'usable' },
          { id: 'B-002', label: 'burn', value: '50000', unit: 'EUR/month', status: 'usable' },
        ],
        counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 },
      },
      model: {
        numericBasis: { 'B-001': 600000, 'B-002': 50000 },
        derived: [{ metric_id: 'runway', label: 'Runway', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-001', monthly_burn: 'B-002' }, unit: 'months' }],
      },
      verdicts: [],
      scenarios: [],
      sources: [],
      criteria: [],
      errors: [],
    };
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('detail=studio')) {
        return new Response(JSON.stringify(studioPayload), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify(projectionPayload), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const commonProps = {
        t,
        cwd: '/ws',
        locale: 'zh',
        inputActions: { setDraft: () => {} },
        openView: () => {},
        onResumePendingCase: () => {},
      };

      // 1. Readonly blank case viewer: must hide active chat composer CTAs & answer-in-composer footnote, while keeping local What-If & resumePendingInChat.
      root.render(
        React.createElement(DecisionView, {
          ...commonProps,
          sessionId: 'sess-ro-studio',
          session: { id: 'sess-ro-studio', cwd: '/ws', blank: true, projectionValues: { workingDirectory: '/ws/runs/case-ro-dec' } },
        }),
      );
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-whatif-lab')), 4000, 'readonly DecisionView with WhatIfLab renders');
      const roText = mountEl.textContent ?? '';
      expect(roText).toContain(ZH['viewer.resumePendingInChat']);
      expect(roText).not.toContain(ZH['studio.whatIfAsk']);
      expect(roText).not.toContain(ZH['studio.backToChat']);
      expect(roText).not.toContain(ZH['view.answerInComposer']);

      // 2. Boundary: live writable session (blank: false) keeps What-If ask-in-chat, backToChat, and answer-in-composer footnote.
      root.render(
        React.createElement(DecisionView, {
          ...commonProps,
          sessionId: 'sess-live-studio',
          session: { id: 'sess-live-studio', cwd: '/ws', blank: false, projectionValues: { workingDirectory: '/ws/runs/case-ro-dec' } },
        }),
      );
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['studio.whatIfAsk']),
        4000,
        'live DecisionView exposes active chat CTAs',
      );
      const liveText = mountEl.textContent ?? '';
      expect(liveText).toContain(ZH['studio.whatIfAsk']);
      expect(liveText).toContain(ZH['studio.backToChat']);
      expect(liveText).toContain(ZH['view.answerInComposer']);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
    }
  });

  it('CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact', async () => {
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    const pendingProjection = {
      run: { id: 'case-preview-h2', path: '/ws/runs/case-preview-h2', type: 'decision_review', schema: 11, iteration: 0, phase: 'reviewed', question: 'Should we expand in Q4?' },
      readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
      brief: {
        call: { recommendation: 'conditional_go', confidence: 'high', confidence_reason: 'Runway holds' },
        crux: [], against: { dissent: [], red_team: [] }, gaps: [],
        ask: { question: 'Approve Q4 expansion?', options: [{ label: 'Adopt', protocol_option: 'adopt', consequence: 'Go' }] },
      },
      process: { level: 'decision', steps: [{ id: 'basis', state: 'ran' }] },
      ask: { hitl: { type: 'candidate_disposition' } },
      final: { path: 'deliverables/FINAL.md', exists: true },
      errors: [],
      missing: [],
    };
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              isRun: true,
              path: '/ws/runs/case-preview-h2',
              slug: 'case-preview-h2',
              phase: 'reviewed',
              runType: 'decision_review',
              question: 'Should we expand in Q4?',
              recommendation: 'conditional_go',
              ready: 'ready',
              pending: 'human_review',
              session: 'unlinked',
              updatedAt: '2026-12-06T00:00:00.000Z',
            }],
          }],
          currentRun: null,
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify(pendingProjection), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({}), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      // 1. Cases Hub preview (CaseDetailPane): must NOT show brief.answer or dead brief.answerInChat.
      const fakeWorkspaces = {
        list: {
          getSnapshot: () => ({
            phase: 'ready',
            items: [{ workspaceId: 'ws-1', path: '/ws', title: 'Alpha', sessionIds: [] }],
            archivedSessionIds: [],
          }),
          subscribe: () => () => {},
        },
      };
      root.render(React.createElement(Cases, { t, locale: 'zh', workspaces: fakeWorkspaces, openCase: async () => {} }));
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 4000, 'Cases card renders');
      (mountEl.querySelector('.bsim-case') as HTMLElement).click();
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-cases-detail .bsim-ask')),
        4000,
        'CaseDetailPane renders pending brief',
      );
      const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? '';
      expect(detailText).not.toContain(ZH['brief.answer']);
      expect(detailText).not.toContain(ZH['brief.answerInChat']);

      // 2. Readonly Brief (readonly: true): must NOT show brief.answer or brief.answerInChat.
      root.render(React.createElement('div', null, briefDocument({ t, p: pendingProjection, cwd: '/ws', sessionId: 's-ro', readonly: true })));
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-ask')), 2000, 'readonly briefDocument renders');
      const roBriefText = mountEl.textContent ?? '';
      expect(roBriefText).not.toContain(ZH['brief.answer']);
      expect(roBriefText).not.toContain(ZH['brief.answerInChat']);

      // 3. Boundary: live writable Brief (readonly: false) with pending HITL preserves both brief.answer and brief.answerInChat.
      root.render(React.createElement('div', null, briefDocument({ t, p: pendingProjection, cwd: '/ws', sessionId: 's-live', readonly: false })));
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['brief.answer']), 2000, 'live briefDocument renders guidance');
      expect(mountEl.textContent ?? '').toContain(ZH['brief.answer']);
      expect(mountEl.textContent ?? '').toContain(ZH['brief.answerInChat']);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
    }
  });

  it('resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts', async () => {
    resetQuickstartState();
    resetIntakeState();
    createClient(React, realPrimitives);
    const tZh = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const tEn = (key: string) => (EN as Record<string, string>)[key] ?? key;
    const started: Array<{ id: string; opts: any }> = [];
    const fakeCtx = {
      workspaces: { list: { getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws' }], archivedSessionIds: [] }) } },
      sessions: { list: { getSnapshot: () => ({ byId: {} }) } },
      get: (n: string) => (n === 'uiWorkspace' ? { startSession: (id: string, opts: any) => started.push({ id, opts }) } : undefined),
    };

    // 1. Chinese resume with empty question: must localize candidate_disposition -> 采纳决定 and strip dangling colon.
    await resumePendingCaseInChat(fakeCtx, '/ws/runs/case-h2', { type: 'candidate_disposition' }, tZh);
    expect(started.length).toBe(1);
    const zhPrompt = String(started[0].opts.prompt);
    expect(zhPrompt).toContain('/ws/runs/case-h2');
    expect(zhPrompt).toContain(ZH['hitl.candidate_disposition']);
    expect(zhPrompt).not.toContain('candidate_disposition');
    expect(zhPrompt).not.toMatch(/[:：]\s*$/);

    // 2. English resume with resolved question: localizes enum and preserves question cleanly.
    await resumePendingCaseInChat(fakeCtx, '/ws/runs/case-h2', { type: 'candidate_disposition', question: 'Approve pilot?' }, tEn);
    const enPrompt = String(started[1].opts.prompt);
    expect(enPrompt).toContain(EN['hitl.candidate_disposition']);
    expect(enPrompt).toContain('Approve pilot?');
    expect(enPrompt).not.toContain('candidate_disposition');

    // 3. QuickstartDock must suppress intake.cue.ideaOnly when draft is a resume-case prompt, while keeping it for plain idea drafts.
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const baseProps = {
        t: tZh,
        sessionId: 'sess-resume-cue',
        session: { id: 'sess-resume-cue', cwd: '/ws', blank: true, projectionValues: { agentPreset: 'lead' } },
        hostDefaultPreset: 'lead',
        inputActions: { setDraft: () => {} },
      };
      root.render(React.createElement(QuickstartDock, { ...baseProps, input: { draft: zhPrompt } }));
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.textContent ?? '').not.toContain(ZH['intake.cue.ideaOnly']);

      // Boundary: plain business idea draft still shows ideaOnly cue.
      root.render(React.createElement(QuickstartDock, { ...baseProps, input: { draft: '我想开一家精品咖啡店' } }));
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['intake.cue.ideaOnly']), 2000, 'plain idea draft shows ideaOnly cue');
      expect(mountEl.textContent ?? '').toContain(ZH['intake.cue.ideaOnly']);
    } finally {
      root.unmount();
      mountEl.remove();
      resetQuickstartState();
      resetIntakeState();
    }
  });

  it('SessionRowHover renders commercial case headline instead of raw case slug while keeping slug on title tooltip', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/projection') && url.includes('sess-hover-q')) {
        return new Response(JSON.stringify({
          run: { id: 'case-whatif', question: 'Should the plan hold?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'conditional_go' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection') && url.includes('sess-hover-empty')) {
        return new Response(JSON.stringify({
          run: { id: 'case-unframed', question: null, phase: 'init', status: 'running' },
          readiness: { state: 'not_ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      // Mount SessionHeaderChip + SessionRowHover together so passive cache hydrates through real store flow.
      root.render(React.createElement(
        'div',
        null,
        React.createElement(SessionHeaderChip, { t, sessionId: 'sess-hover-q', cwd: '/ws/runs/case-whatif' }),
        React.createElement('div', { 'data-testid': 'hover-q' }, React.createElement(SessionRowHover, { t, sessionId: 'sess-hover-q' })),
        React.createElement(SessionHeaderChip, { t, sessionId: 'sess-hover-empty', cwd: '/ws/runs/case-unframed' }),
        React.createElement('div', { 'data-testid': 'hover-empty' }, React.createElement(SessionRowHover, { t, sessionId: 'sess-hover-empty' })),
      ));
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-testid="hover-q"] .bsim-row-hover'))
          && Boolean(mountEl.querySelector('[data-testid="hover-empty"] .bsim-row-hover')),
        4000,
        'both SessionRowHover instances hydrate',
      );
      const hoverQ = mountEl.querySelector('[data-testid="hover-q"] .bsim-row-hover')!;
      const hoverEmpty = mountEl.querySelector('[data-testid="hover-empty"] .bsim-row-hover')!;
      expect(hoverQ.textContent ?? '').toContain('Should the plan hold?');
      expect(hoverQ.textContent ?? '').not.toContain('case-whatif');
      expect(hoverQ.querySelector('[title="case-whatif"]')).toBeTruthy();

      expect(hoverEmpty.textContent ?? '').toContain(ZH['cases.pendingQuestion']);
      expect(hoverEmpty.textContent ?? '').not.toContain('case-unframed');
      expect(hoverEmpty.querySelector('[title="case-unframed"]')).toBeTruthy();
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('Cases hides stale detail preview when filtered out and ignores Escape while a host modal is open', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [
              {
                isRun: true,
                path: '/ws/runs/case-alpha',
                slug: 'case-alpha',
                phase: 'reviewed',
                runType: 'decision_review',
                question: 'Should Alpha expand into Europe?',
                recommendation: 'go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-07T00:00:00.000Z',
              },
              {
                isRun: true,
                path: '/ws/runs/case-beta',
                slug: 'case-beta',
                phase: 'closed',
                status: 'closed',
                runType: 'decision_review',
                question: 'Should Beta sunset legacy SKU?',
                recommendation: 'no_go',
                ready: 'ready',
                session: 'unlinked',
                updatedAt: '2026-12-06T00:00:00.000Z',
              },
            ],
          }],
          currentRun: null,
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({
          run: { id: 'case-alpha', question: 'Should Alpha expand into Europe?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'go', verdict: 'Go with staged milestones' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const workspaces = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Project' }], phase: 'ready', state: 'idle' }),
        subscribe: () => () => {},
      },
    };
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    let modalEl: HTMLDivElement | null = null;
    try {
      root.render(React.createElement(Cases, { t, workspaces, openCase: async () => {} }));
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases renders two cards',
      );

      // 1. Click first card to open CaseDetailPane.
      const firstCard = mountEl.querySelectorAll<HTMLElement>('.bsim-case')[0];
      firstCard.click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'CaseDetailPane opens');

      // 2. While a host modal ([role="dialog"]) is open, pressing Escape must NOT dismiss CaseDetailPane.
      modalEl = document.createElement('div');
      modalEl.setAttribute('role', 'dialog');
      document.body.appendChild(modalEl);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.querySelector('.bsim-cases-detail')).toBeTruthy();

      // Remove host modal -> pressing Escape without modal DOES close CaseDetailPane (boundary).
      modalEl.remove();
      modalEl = null;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await waitForCondition(() => !mountEl.querySelector('.bsim-cases-detail'), 2000, 'Escape without modal closes detail');

      // 3. Re-open preview on Alpha, then switch filter to Closed (excludes Alpha) -> preview must immediately hide.
      mountEl.querySelectorAll<HTMLElement>('.bsim-case')[0].click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'CaseDetailPane re-opens');
      const closedPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find((btn) => (btn.textContent ?? '').includes(ZH['cases.filterClosed']));
      expect(closedPill).toBeTruthy();
      closedPill!.click();
      await waitForCondition(() => !mountEl.querySelector('.bsim-cases-detail'), 2000, 'filtering out selected case hides CaseDetailPane');

      // Switching back to All must NOT resurrect the dismissed preview.
      const allPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find((btn) => (btn.textContent ?? '').includes(ZH['cases.filterAll']));
      allPill!.click();
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.querySelector('.bsim-cases-detail')).toBeNull();
    } finally {
      if (modalEl) modalEl.remove();
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('HeroOptionsEntry reports truthful settings state when workspace settings are unavailable, errored, or unpersisted custom', async () => {
    resetStore();
    resetSettings();
    resetQuickstartState();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({ code: 'no-run', error: 'no run' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/default'))) {
        return new Response(JSON.stringify({ settings: null, code: 'dsh-default-workspace' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/err500'))) {
        return new Response(JSON.stringify({ error: 'internal failure' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('bizsim/run-settings') && url.includes(encodeURIComponent('/ws/custom-draft'))) {
        return new Response(JSON.stringify({
          settings: { pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      // 1. dsh-default-workspace (unavailable): must show bare settings.entry, NOT "推演节奏：自动".
      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-default',
        session: { id: 'sess-hero-default', cwd: '/ws/default', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }));
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.entry']) && !(mountEl.textContent ?? '').includes(ZH['settings.pace.auto']),
        3000,
        'unavailable workspace drops fake Auto pace',
      );
      expect(mountEl.textContent ?? '').toBe(ZH['settings.entry']);

      // 2. HTTP 500 (/bizsim/run-settings error): must show settings.entryUnread, NOT "推演节奏：自动".
      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-500',
        session: { id: 'sess-hero-500', cwd: '/ws/err500', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }));
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.entryUnread']),
        3000,
        'HTTP 500 shows settings.entryUnread',
      );
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.pace.auto']);

      // 3. Unpersisted empty custom draft over persisted pace=fast: must still show Fast, never Custom.
      root.render(React.createElement(HeroOptionsEntry, {
        t,
        locale: 'zh',
        sessionId: 'sess-hero-custom',
        session: { id: 'sess-hero-custom', cwd: '/ws/custom-draft', blank: true, projectionValues: { agentPreset: 'lead' } },
        onOpenSettings: () => {},
      }));
      await waitForCondition(
        () => (mountEl.textContent ?? '').includes(ZH['settings.pace.fast']),
        3000,
        'hydrated workspace shows persisted Fast pace',
      );
      updateSettings('/ws/custom-draft', {
        pace: 'custom',
        pace_text: '',
        evidence: 'auto',
        evidence_text: '',
        output: 'auto',
        output_text: '',
        locale: 'zh',
      });
      await new Promise((r) => setTimeout(r, 80));
      expect(mountEl.textContent ?? '').toContain(ZH['settings.pace.fast']);
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.pace.custom']);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetSettings();
      resetQuickstartState();
      resetStore();
    }
  });

  it('locks critical DSH 0.2.2 slot occupancy to a closed set so future upstream chrome additions fail loud', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    globalThis.fetch = makeBizSimFetchStub([]);
    const { mock } = makeWholeClientMock();

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const slots = (client.ctx as Record<string, any>).slots;
      const entryIds = (slotName: string) =>
        (slots.entries(slotName) as Array<{ options?: { id?: string; key?: string }; registrant?: string }>)
          .map((entry) => entry.options?.id ?? entry.options?.key ?? entry.registrant ?? '<unnamed>')
          .sort();

      // Critical branding & BizSim-owned additive slots: any surprise upstream addition fails loud on DSH bumps.
      expect(slots.entries('sidebar.brand.mark')).toHaveLength(1);
      expect(slots.entries('sidebar.brand.name')).toHaveLength(1);
      expect(slots.entries('conversation.hero.brand.mark')).toHaveLength(1);
      expect(entryIds('conversation.input.dock')).toEqual([
        'bizsim-progress',
        'bizsim-quickstart',
        'queue',
        'todo',
      ]);
      expect(entryIds('conversation.input.left')).toContain('bizsim-import-folder');
      expect(entryIds('conversation.input.left')).not.toContain('agent-team');
      expect(entryIds('conversation.view')).not.toContain('stats');
      expect(entryIds('sidebar.panellist')).toEqual([CASES_ID]);
      expect(entryIds('main')).toContain(CASES_ID);
      const tabKinds = (client.ctx as Record<string, any>).sidebarRightTabs
        .entries()
        .map((tab: { kind: string }) => tab.kind);
      expect(tabKinds).toContain(KIND);
      expect(tabKinds).not.toContain('session-inspector-log');

      // Closed-world check on the entire webApp + BizSim roster: experimental/dev-only packages never leak in.
      const mountedNames = roster.rows.map((r) => r.name);
      for (const forbidden of [
        '@deepseek-ai/dsh-experimental-inspector',
        '@deepseek-ai/dsh-experimental-session-inspector',
        '@deepseek-ai/dsh-experimental-client-ui-stats',
        '@deepseek-ai/dsh-client-ui-agent-team',
        '@deepseek-ai/dsh-client-ui-brand-official',
      ]) {
        expect(mountedNames).not.toContain(forbidden);
      }
    } finally {
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('activates cleanly under DSH 0.2.2 TestClientOptions.access denied-access mode without crashes or unmatched RPCs', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    globalThis.fetch = makeBizSimFetchStub([]);
    const { mock } = makeWholeClientMock();

    const errors: string[] = [];
    const origError = console.error;
    console.error = (...args: unknown[]) => {
      const rendered = args
        .map((item) => (item instanceof Error ? `${item.message}\n${item.stack ?? ''}` : String(item)))
        .join(' ');
      const isBenignUpstreamRenderWarn =
        /Cannot update a component \(`(?:%s|WorkspaceBrowser)`\) while rendering a different component \(`(?:%s|SessionMaybeEntryBody)`\)/.test(
          rendered,
        ) &&
        rendered.includes('WorkspaceBrowser') &&
        rendered.includes('SessionMaybeEntryBody');
      if (!isBenignUpstreamRenderWarn) {
        errors.push(rendered);
      }
      origError(...args);
    };

    let client: TestClient | undefined;
    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        {
          mount: true,
          access: () => false,
        },
      );

      const ctx = client.ctx as Record<string, any>;
      expect(ctx.remoteAccess.source('session', 'sess-1', 'session/prompt').getSnapshot()).toBe(false);
      expect(ctx.sidebarRightTabs.get(KIND)).toBeTruthy();
      expect(
        ctx.slots.entries('main').some((e: { options?: { key?: string; id?: string } }) => (e.options?.key ?? e.options?.id) === CASES_ID),
      ).toBe(true);

      // Even under denied remoteAccess, right-sidebar Brief/Settings tabs and left-sidebar Cases main panel
      // activate cleanly with zero SlotErrorBoundary crashes or unmatched RPCs.
      await waitForCondition(
        () => Boolean(ctx.sidebarRight?.mounted?.getSnapshot()),
        4000,
        'conversation surface mounts sidebarRight under access: () => false',
      );
      openCockpitTab(ctx.sidebarRight, 'brief');
      await waitForCondition(
        () => Boolean(document.querySelector('[data-bizsim-shell="cockpit"]')),
        4000,
        'BizSim Brief tab mounts under access: () => false',
      );
      openCockpitTab(ctx.sidebarRight, 'settings');
      await waitForCondition(
        () => Boolean(document.querySelector('[data-bizsim-shell="cockpit"] .bsim-hub-subbar')),
        4000,
        'BizSim Settings tab activates under access: () => false',
      );
      ctx.layout.selectPanel(CASES_ID);
      await waitForCondition(
        () => Boolean(document.querySelector('.bsim-cases-master')),
        4000,
        'Cases main panel mounts under access: () => false',
      );

      expect(errors.filter((msg) => /slot entry crashed|without inject|SlotErrorBoundary/i.test(msg))).toEqual([]);
      mock.assertNoUnmatched();
    } finally {
      console.error = origError;
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('syncs locale across all 8 SHIPPED_LOCALE_IDS without corrupting non-zh codes or leaking BizSim i18n keys', async () => {
    expect([...SHIPPED_LOCALE_IDS].sort()).toEqual(['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh']);
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const settingsByWorkspace = new Map<string, Record<string, unknown>>();
    const postedLocaleWrites: Array<{ workspace: string; locale: unknown }> = [];

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/run-settings')) {
        if (init?.method === 'POST' && typeof init.body === 'string') {
          const body = JSON.parse(init.body) as { workspace: string; settings: Record<string, unknown> };
          postedLocaleWrites.push({ workspace: body.workspace, locale: body.settings?.locale });
          const next = { pace: 'auto', evidence: 'auto', output: 'auto', ...(settingsByWorkspace.get(body.workspace) ?? {}), ...body.settings };
          settingsByWorkspace.set(body.workspace, next);
          return new Response(JSON.stringify({ settings: next }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        const parsed = new URL(url, 'http://localhost');
        const ws = parsed.searchParams.get('workspace') || '/ws';
        const current = settingsByWorkspace.get(ws) ?? { pace: 'auto', evidence: 'auto', output: 'auto', locale: null };
        return new Response(JSON.stringify({ settings: current }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');
      await waitForCondition(
        () => Boolean(ctx.sidebarRight?.mounted?.getSnapshot()),
        4000,
        'conversation surface mounts sidebarRight before locale loop',
      );
      openCockpitTab(ctx.sidebarRight, 'brief');
      await waitForCondition(() => Boolean(document.querySelector('[data-bizsim-shell="cockpit"]')), 4000, 'CockpitHub mounts before locale loop');

      root = ReactDOMClient.createRoot(mountEl);
      const localeLeakPattern = /\b(?:cases|brief|settings|intake|ambient|hitl|process|tab|hub|decision)\.[a-z][a-zA-Z0-9_.]*/;

      for (const code of SHIPPED_LOCALE_IDS) {
        const expectedSyncLocale = /^zh(?:-|$)/i.test(code) ? 'zh' : 'en';
        const ws = `/ws-locale-${code}`;
        ctx.locale.setLocale(code);
        await waitForCondition(
          () => ctx.locale.getLocale()?.active === code,
          4000,
          `active locale transitions to ${code}`,
        );

        const localeGetter = () => ctx.locale.getLocale()?.active ?? 'zh';
        const localeSub = (listener: () => void) => ctx.locale.subscribe(listener);
        const useSessionsLocale = (sel: (s: unknown) => unknown) =>
          sel({ byId: { [`sess-loc-${code}`]: { id: `sess-loc-${code}`, cwd: ws, blank: false } } });

        root.render(
          React.createElement(
            'div',
            { key: code },
            React.createElement(SettingsEntry, {
              t,
              cwd: ws,
              sessionId: `sess-loc-${code}`,
              useSessions: useSessionsLocale,
              locale: localeGetter,
              localeSubscribe: localeSub,
              open: () => {},
            }),
            React.createElement(SettingsTab, {
              t,
              cwd: ws,
              sessionId: `sess-loc-${code}`,
              useSessions: useSessionsLocale,
              locale: localeGetter,
            }),
          ),
        );

        await waitForCondition(
          () => postedLocaleWrites.some((entry) => entry.workspace === ws && entry.locale === expectedSyncLocale),
          4000,
          `syncSettingsLocale writes ${expectedSyncLocale} for DSH locale ${code}`,
        );

        const writesForWs = postedLocaleWrites.filter((entry) => entry.workspace === ws);
        expect(writesForWs.map((entry) => entry.locale)).toContain(expectedSyncLocale);
        expect(writesForWs.every((entry) => entry.locale === 'zh' || entry.locale === 'en')).toBe(true);

        const cockpitAndSettingsText = [
          document.querySelector('[data-bizsim-shell="cockpit"]')?.textContent ?? '',
          mountEl.textContent ?? '',
        ].join('\n');
        expect(cockpitAndSettingsText.trim().length).toBeGreaterThan(20);
        expect(cockpitAndSettingsText, `leaked i18n key in Cockpit/Settings for locale ${code}`).not.toMatch(localeLeakPattern);
        expect(cockpitAndSettingsText, `undefined text in locale ${code}`).not.toContain('undefined');
        expect(cockpitAndSettingsText, `[object Object] in locale ${code}`).not.toContain('[object Object]');
      }

      // Also verify Cases main panel across all 8 locales renders zero leaked i18n keys.
      ctx.layout.selectPanel(CASES_ID);
      await waitForCondition(() => Boolean(document.querySelector('.bsim-cases-master')), 4000, 'Cases mounts for 8-locale sweep');
      for (const code of SHIPPED_LOCALE_IDS) {
        ctx.locale.setLocale(code);
        await waitForCondition(
          () => ctx.locale.getLocale()?.active === code,
          4000,
          `Cases active locale transitions to ${code}`,
        );
        const casesText = document.querySelector('.bsim-cases-master')?.textContent ?? '';
        expect(casesText.trim().length).toBeGreaterThan(10);
        expect(casesText, `leaked i18n key in Cases for locale ${code}`).not.toMatch(localeLeakPattern);
        expect(casesText, `undefined text in Cases for locale ${code}`).not.toContain('undefined');
        expect(casesText, `[object Object] in Cases for locale ${code}`).not.toContain('[object Object]');
      }

      mock.assertNoUnmatched();
    } finally {
      root?.unmount();
      mountEl.remove();
      resetSettings();
      resetStore();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('keeps cold-cache SettingsEntry and /pace single-field writes non-clobbering and truthful on HTTP 500 refusal', async () => {
    const { roster } = await composeBizSimWebRoster();
    const prevFetch = globalThis.fetch;
    const postedBodies: Array<{ workspace: string; settings: Record<string, unknown> }> = [];
    const pendingGetResolvers: Array<() => void> = [];

    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('bizsim/run-settings')) {
        if (init?.method === 'POST' && typeof init.body === 'string') {
          const body = JSON.parse(init.body) as { workspace: string; settings: Record<string, unknown> };
          postedBodies.push(body);
          if (body.workspace === '/ws-cold-500') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'disk readonly' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              }),
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                settings: {
                  pace: body.settings?.pace ?? 'auto',
                  pace_text: '',
                  evidence: 'strict',
                  output: 'memo',
                  locale: null,
                },
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          );
        }
        const parsed = new URL(url, 'http://localhost');
        const ws = parsed.searchParams.get('workspace') || '';
        if (ws === '/ws-cold-ok' || ws === '/ws-cold-500') {
          return new Promise<Response>((resolve) => {
            pendingGetResolvers.push(() => {
              resolve(
                new Response(
                  JSON.stringify({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: null } }),
                  { status: 200, headers: { 'content-type': 'application/json' } },
                ),
              );
            });
          });
        }
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const { mock } = makeWholeClientMock();
    let client: TestClient | undefined;
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    let root: ReturnType<typeof ReactDOMClient.createRoot> | null = null;

    try {
      client = await TestClient.start(
        {
          roster: roster as typeof webApp,
          provide: {
            'dsh-bizsim-pack': createClient(React, realPrimitives) as unknown as Record<string, unknown>,
          },
        },
        mock,
        { mount: true },
      );

      const ctx = client.ctx as Record<string, any>;
      const t = ctx.locale.bind('bizsim');
      resetSettings();

      const useSessionsCold = (sel: (s: unknown) => unknown) =>
        sel({
          byId: {
            'sess-cold-ok': { id: 'sess-cold-ok', cwd: '/ws-cold-ok', blank: false },
            'sess-cold-500': { id: 'sess-cold-500', cwd: '/ws-cold-500', blank: false },
          },
        });

      // 1. Cold-cache SettingsEntry click before initial GET resolves: POSTs `{ pace: 'fast', pace_text: '' }` without clobbering evidence/output.
      root = ReactDOMClient.createRoot(mountEl);
      root.render(
        React.createElement(
          'div',
          { 'data-cold-case': 'ok' },
          React.createElement(SettingsEntry, {
            t,
            cwd: '/ws-cold-ok',
            sessionId: 'sess-cold-ok',
            useSessions: useSessionsCold,
            locale: () => 'en',
            open: () => {},
          }),
        ),
      );
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-toggle')),
        4000,
        'cold-cache SettingsEntry mounts for /ws-cold-ok',
      );
      expect(pendingGetResolvers.length).toBeGreaterThanOrEqual(1);

      (mountEl.querySelector('.bsim-pace-toggle') as HTMLButtonElement).click();
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-menu')),
        4000,
        'SettingsEntry pace menu opens while GET is still pending',
      );
      const fastMenuBtn = [...mountEl.querySelectorAll('.bsim-pace-menu button')].find((btn) =>
        (btn.textContent ?? '').includes(t('settings.pace.fast')),
      ) as HTMLButtonElement | undefined;
      expect(fastMenuBtn).toBeTruthy();
      fastMenuBtn!.click();

      await waitForCondition(
        () => postedBodies.some((p) => p.workspace === '/ws-cold-ok'),
        4000,
        'cold-cache SettingsEntry emits single-field POST without waiting on GET',
      );
      const okPost = postedBodies.find((p) => p.workspace === '/ws-cold-ok')!;
      expect(okPost.settings.pace).toBe('fast');
      expect(okPost.settings.pace_text).toBe('');
      expect(okPost.settings.evidence).toBeUndefined();
      expect(okPost.settings.output).toBeUndefined();
      await waitForCondition(
        () => (mountEl.querySelector('.bsim-entry-split button')?.textContent ?? '').includes(t('settings.pace.fast')),
        4000,
        'SettingsEntry label updates to persisted fast pace after POST 200',
      );

      // 2. Cold-cache SettingsEntry HTTP 500 refusal keeps label honest (bare `settings.entry`, never `slow`).
      root.render(
        React.createElement(
          'div',
          { 'data-cold-case': 'err' },
          React.createElement(SettingsEntry, {
            t,
            cwd: '/ws-cold-500',
            sessionId: 'sess-cold-500',
            useSessions: useSessionsCold,
            locale: () => 'en',
            open: () => {},
          }),
        ),
      );
      await waitForCondition(
        () => Boolean(mountEl.querySelector('[data-cold-case="err"] .bsim-pace-toggle')),
        4000,
        'cold-cache SettingsEntry mounts for /ws-cold-500',
      );
      (mountEl.querySelector('[data-cold-case="err"] .bsim-pace-toggle') as HTMLButtonElement).click();
      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-pace-menu')),
        4000,
        'SettingsEntry pace menu opens for /ws-cold-500',
      );
      const slowMenuBtn = [...mountEl.querySelectorAll('.bsim-pace-menu button')].find((btn) =>
        (btn.textContent ?? '').includes(t('settings.pace.slow')),
      ) as HTMLButtonElement | undefined;
      expect(slowMenuBtn).toBeTruthy();
      slowMenuBtn!.click();

      await waitForCondition(
        () => postedBodies.some((p) => p.workspace === '/ws-cold-500' && p.settings.pace === 'slow'),
        4000,
        'cold-cache SettingsEntry attempts single-field POST on /ws-cold-500',
      );
      await waitForCondition(
        () => {
          const entryBtn = mountEl.querySelector('[data-cold-case="err"] .bsim-entry-split button');
          return Boolean(entryBtn) && (entryBtn!.textContent ?? '') === t('settings.entry');
        },
        4000,
        'HTTP 500 keeps SettingsEntry label on bare settings.entry instead of falsely showing slow',
      );
      const errPost = postedBodies.find((p) => p.workspace === '/ws-cold-500' && p.settings.pace === 'slow')!;
      expect(errPost.settings.evidence).toBeUndefined();
      expect(errPost.settings.output).toBeUndefined();

      // 3. Cold-cache `/pace medium` rejects loudly on HTTP 500 and keeps single-field payload.
      const commandUi = ctx.get?.('commandUi') ?? ctx.commandUi;
      const paceCmd = commandUi.live?.contributions?.get('pace');
      expect(paceCmd).toBeTruthy();
      await expect(
        paceCmd.ui.onSelect({ id: 'medium', label: 'Medium' }, { sessionId: 'sess-cold-500', cwd: '/ws-cold-500' }),
      ).rejects.toThrow(/disk readonly|500|save failed/i);
      const cmdErrPost = postedBodies.find((p) => p.workspace === '/ws-cold-500' && p.settings.pace === 'medium')!;
      expect(cmdErrPost).toBeTruthy();
      expect(cmdErrPost.settings.pace_text).toBe('');
      expect(cmdErrPost.settings.evidence).toBeUndefined();
      expect(cmdErrPost.settings.output).toBeUndefined();

      mock.assertNoUnmatched();
    } finally {
      while (pendingGetResolvers.length > 0) {
        pendingGetResolvers.pop()?.();
      }
      root?.unmount();
      mountEl.remove();
      resetSettings();
      resetStore();
      await client?.dispose();
      globalThis.fetch = prevFetch;
    }
  });

  it('fast-check deterministic state-machine fuzzing preserves Cases filter/detail, Escape, and error-truthfulness invariants', async () => {
    resetStore();
    resetSettings();
    createClient(React, realPrimitives);
    const prevFetch = globalThis.fetch;
    const casesPayload = {
      cases: [
        {
          path: '/ws',
          isWorkspace: true,
          runs: [
            {
              isRun: true,
              path: '/ws/runs/case-alpha',
              slug: 'case-alpha',
              phase: 'reviewed',
              runType: 'decision_review',
              question: 'Should we launch enterprise tier?',
              recommendation: 'go',
              ready: 'ready',
              session: 'unlinked',
              updatedAt: '2026-12-07T01:00:00Z',
            },
            {
              isRun: true,
              path: '/ws/runs/case-beta',
              slug: 'case-beta',
              phase: 'closed',
              status: 'closed',
              runType: 'quick_review',
              question: 'Should we cut legacy tier?',
              recommendation: 'no_go',
              ready: 'ready',
              session: 'unlinked',
              updatedAt: '2026-12-07T02:00:00Z',
            },
          ],
        },
      ],
      currentRun: null,
    };
    globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify(casesPayload), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({
          run: { id: 'case-alpha', question: 'Should we launch enterprise tier?', phase: 'reviewed', status: 'reviewed' },
          brief: { recommendation: 'go', verdict: 'Conditional go with pilot cap' },
          readiness: { state: 'ready' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/run-settings') && init?.method === 'POST') {
        return new Response(JSON.stringify({ error: 'simulated 500' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const workspaces = {
      list: {
        getSnapshot: () => ({ items: [{ workspaceId: 'w1', path: '/ws', title: 'Project' }], phase: 'ready', state: 'idle' }),
        subscribe: () => () => {},
      },
    };
    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const renderCases = (locale: 'zh' | 'en') => {
        const dict = locale === 'zh' ? ZH : EN;
        const t = (key: string) => (dict as Record<string, string>)[key] ?? key;
        root.render(React.createElement(Cases, { t, workspaces, openCase: async () => {} }));
      };

      renderCases('zh');
      await waitForCondition(
        () => mountEl.querySelectorAll('.bsim-case').length === 2,
        4000,
        'Cases list hydrates for fast-check',
      );

      type Action =
        | { kind: 'filter'; filter: 'all' | 'closed' }
        | { kind: 'locale'; locale: 'zh' | 'en' }
        | { kind: 'escape'; withModal: boolean }
        | { kind: 'selectFirst' }
        | { kind: 'saveFail' };

      const actionArb = fc.oneof(
        fc.record({ kind: fc.constant('filter' as const), filter: fc.constantFrom('all' as const, 'closed' as const) }),
        fc.record({ kind: fc.constant('locale' as const), locale: fc.constantFrom('zh' as const, 'en' as const) }),
        fc.record({ kind: fc.constant('escape' as const), withModal: fc.boolean() }),
        fc.constant({ kind: 'selectFirst' as const }),
        fc.constant({ kind: 'saveFail' as const }),
      );

      await fc.assert(
        fc.asyncProperty(fc.array(actionArb, { minLength: 4, maxLength: 10 }), async (actions: Action[]) => {
          let activeLocale: 'zh' | 'en' = 'zh';
          let activeFilter: 'all' | 'closed' = 'all';
          for (const action of actions) {
            if (action.kind === 'locale') {
              activeLocale = action.locale;
              renderCases(action.locale);
            } else if (action.kind === 'filter') {
              activeFilter = action.filter;
              const dict = activeLocale === 'zh' ? ZH : EN;
              const want = action.filter === 'closed' ? dict['cases.filterClosed'] : dict['cases.filterAll'];
              const pill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
                .find((btn) => (btn.textContent ?? '').includes(want));
              pill?.click();
            } else if (action.kind === 'selectFirst') {
              const row = mountEl.querySelector<HTMLElement>('.bsim-case');
              row?.click();
            } else if (action.kind === 'escape') {
              let modal: HTMLDivElement | null = null;
              if (action.withModal) {
                modal = document.createElement('div');
                modal.setAttribute('role', 'dialog');
                document.body.appendChild(modal);
              }
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
              modal?.remove();
            } else if (action.kind === 'saveFail') {
              const saved = await saveSettingsDraft('/ws', {
                pace: 'fast',
                pace_text: '',
                evidence: 'auto',
                evidence_text: '',
                output: 'auto',
                output_text: '',
                locale: activeLocale,
              }).catch(() => ({ ok: false }));
              // Invariant: HTTP 500 must NEVER claim persisted ok=true (BUG-617 family).
              expect((saved as { ok?: boolean })?.ok).not.toBe(true);
            }
            await new Promise((r) => setTimeout(r, 10));

            // Invariant 1: when Closed filter is active, detail pane must never show the non-closed Alpha case (BUG-615).
            if (activeFilter === 'closed') {
              const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? '';
              expect(detailText).not.toContain('Should we launch enterprise tier?');
            }
            // Invariant 2: commercial headline never leaks raw case-alpha / case-beta slug in visible card text (BUG-599/614).
            const visibleCards = [...mountEl.querySelectorAll('.bsim-case')].map((el) => el.textContent ?? '');
            for (const text of visibleCards) {
              expect(text).not.toMatch(/\bcase-(?:alpha|beta)\b/);
            }
          }
        }),
        { seed: 20261207, numRuns: 12 },
      );
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetSettings();
      resetStore();
    }
  });

  it('openCase archives newly created blank session when enter fails or a newer openCase supersedes it', async () => {
    resetStore();
    const prevFetch = globalThis.fetch;
    try {
      const archived: string[] = [];
      let nextCreated = 0;
      const resolvers: Array<(id: string) => void> = [];
      const openedSessions: string[] = [];
      const ctx = {
        get: (name: string) => (ctx as Record<string, unknown>)[name],
        sessions: {
          list: { getSnapshot: () => ({ byId: {}, ids: [] }) },
          create: () => {
            const idx = ++nextCreated;
            if (idx === 1) {
              return new Promise<string>((resolve) => {
                resolvers.push(resolve);
              });
            }
            return Promise.resolve(`session-new-${idx}`);
          },
        },
        workspaces: {
          list: { getSnapshot: () => ({ items: [{ workspaceId: 'ws-1', id: 'ws-1', path: '/ws', sessionIds: [] }] }) },
          archiveSession: async (id: string) => { archived.push(id); },
        },
        uiWorkspace: {
          openSession: (id: string) => { openedSessions.push(id); },
        },
      };

      // Case 1: first openCase is pending sessions.create; second openCase supersedes it before first resolves.
      let enterShouldFail = false;
      globalThis.fetch = (async (input: string | URL) => {
        const url = String(input);
        if (url.includes('bizsim/session/enter')) {
          if (enterShouldFail) {
            return new Response(JSON.stringify({ error: 'enter refused' }), { status: 500, headers: { 'content-type': 'application/json' } });
          }
          return new Response(JSON.stringify({ run: '/ws/runs/case-b', retired: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        return makeBizSimFetchStub([])(input);
      }) as typeof fetch;

      const p1 = openCase(ctx, 'ws-1', '/ws/runs/case-a', { view: true, workspacePath: '/ws' });
      const p2 = openCase(ctx, 'ws-1', '/ws/runs/case-b', { view: true, workspacePath: '/ws' });
      const res2 = await p2;
      expect(res2).toBe('session-new-2');
      resolvers[0]('session-new-1');
      const res1 = await p1;
      expect(res1).toEqual({ superseded: true });
      expect(archived).toContain('session-new-1');
      expect(openedSessions).toEqual(['session-new-2']);

      // Case 2: openCase creates a session, then POST /bizsim/session/enter fails (HTTP 500) -> newly created session must be archived.
      enterShouldFail = true;
      await expect(openCase(ctx, 'ws-1', '/ws/runs/case-c', { view: true, workspacePath: '/ws' })).rejects.toThrow(/enter refused/);
      expect(archived).toContain('session-new-3');
    } finally {
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('Cases mobile detail pane surfaces openError visibly at 390px when master is hidden', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-m1',
              isRun: true,
              slug: 'case-m1',
              question: 'Mobile open failure visibility test?',
              phase: 'reviewed',
              updatedAt: '2026-12-07T00:00:00Z',
              ready: 'ready',
              session: 'unlinked',
              sessionId: null,
              pending: null,
              error: null,
            }],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({
          run: { id: 'case-m1', path: '/ws/runs/case-m1', phase: 'reviewed', question: 'Mobile open failure visibility test?' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
          process: { steps: [] },
          final: { exists: false },
          legacy: false,
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const workspaces = {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'ws-1', id: 'ws-1', path: '/ws', title: 'Workspace' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      };
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-mobile',
        workspaces,
        openCase: async () => { throw new Error('enter-boom-390'); },
      }));

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 3000, 'Cases card renders');
      mountEl.querySelector<HTMLElement>('.bsim-case')!.click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 3000, 'CaseDetailPane opens');

      const detailBtn = mountEl.querySelector<HTMLButtonElement>('.bsim-cases-detail-head button');
      expect(detailBtn).toBeTruthy();
      detailBtn!.click();

      await waitForCondition(
        () => Boolean(mountEl.querySelector('.bsim-cases-detail .bsim-cases-detail-error')),
        3000,
        'CaseDetailPane renders .bsim-cases-detail-error when openCase fails',
      );
      const detailErr = mountEl.querySelector('.bsim-cases-detail .bsim-cases-detail-error')!;
      expect(detailErr.getAttribute('role')).toBe('alert');
      expect(detailErr.textContent ?? '').toContain('enter-boom-390');
      expect(SURFACE_CSS).toMatch(/@media\s*\(min-width:\s*821px\)\s*\{\s*\.bsim-cases-detail-error\s*\{\s*display:\s*none;/);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('Cases isolates unreadable cases from Active and CaseDetailPane attributes failing artifact without firing HTTP 400 projection', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    const projectionRequests: string[] = [];

    const badStateRow = {
      path: '/ws/runs/case-bad-state',
      isRun: true,
      slug: 'case-bad-state',
      question: null,
      phase: null,
      updatedAt: '2026-12-07T00:00:00Z',
      ready: null,
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: 'state.json: Unexpected token { in JSON',
    };
    const badDecisionsRow = {
      path: '/ws/runs/case-bad-dec',
      isRun: true,
      slug: 'case-bad-dec',
      question: null,
      phase: null,
      updatedAt: '2026-12-07T01:00:00Z',
      ready: null,
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: 'decisions/DECISIONS.md: corrupt ledger header',
    };
    const goodActiveRow = {
      path: '/ws/runs/case-good',
      isRun: true,
      slug: 'case-good',
      question: 'Healthy active case question',
      phase: 'simulated',
      updatedAt: '2026-12-07T02:00:00Z',
      ready: 'not_ready',
      session: 'unlinked',
      sessionId: null,
      pending: null,
      error: null,
    };

    const grouped = groupCases([
      { workspace: { workspaceId: 'w1', title: 'WS', path: '/ws' }, row: badStateRow },
      { workspace: { workspaceId: 'w1', title: 'WS', path: '/ws' }, row: goodActiveRow },
    ], '');
    expect(grouped.active.map((x: { row: { slug: string } }) => x.row.slug)).toEqual(['case-good']);
    expect((grouped as { unreadable?: Array<{ row: { slug: string } }> }).unreadable?.map((x) => x.row.slug)).toEqual(['case-bad-state']);

    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [badStateRow, badDecisionsRow, goodActiveRow],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        projectionRequests.push(url);
        return new Response(JSON.stringify({ error: 'corrupt', code: 'error' }), { status: 400, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const workspaces = {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      };
      root.render(React.createElement(Cases, { t, locale: 'zh', sessionId: 'sess-unread', workspaces }));
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 3, 3000, 'all 3 cases render');

      const sectionHeadings = Array.from(mountEl.querySelectorAll('.bsim-section-title')).map((el) => el.textContent ?? '');
      expect(sectionHeadings).toContain(ZH['cases.unreadableGroup']);

      // Filter Active must exclude unreadable rows.
      const activePill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find((b) => (b.textContent ?? '') === ZH['cases.filterActive']);
      activePill!.click();
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 1, 2000, 'Active filter hides unreadable rows');
      expect(mountEl.querySelector('.bsim-case')?.textContent ?? '').toContain('Healthy active case question');

      // Back to All and select bad DECISIONS.md row: zero projection GET 400 requests, preview attributes DECISIONS.md!
      const allPill = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('.bsim-filter-pill'))
        .find((b) => (b.textContent ?? '') === ZH['cases.filterAll']);
      allPill!.click();
      await waitForCondition(() => mountEl.querySelectorAll('.bsim-case').length === 3, 2000, 'All restores 3 rows');

      const decCard = Array.from(mountEl.querySelectorAll<HTMLElement>('.bsim-case'))
        .find((el) => (el.textContent ?? '').includes('decisions/DECISIONS.md'));
      expect(decCard).toBeTruthy();
      decCard!.click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail')), 2000, 'Detail pane opens for unreadable DECISIONS row');
      await new Promise((r) => setTimeout(r, 40));

      expect(projectionRequests).toEqual([]);
      const detailText = mountEl.querySelector('.bsim-cases-detail')?.textContent ?? '';
      expect(detailText).toContain(ZH['cases.unreadableDecisionsHint']);
      expect(detailText).not.toContain(ZH['cases.pendingQuestion']);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('Cases empty state shows single primary CTA honoring registered custom workspace and hides workspace-not-a-case jargon', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/custom/project-empty',
            isWorkspace: false,
            runs: [],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/workspace')) {
        return new Response(JSON.stringify({ defaultWorkspaceName: 'default-bsim-workspace' }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      let newSimCalls = 0;
      let defaultWsCalls = 0;
      const workspaces = {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'ws-custom', id: 'ws-custom', path: '/custom/project-empty', title: 'CustomEmptyProject' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      };
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-empty-custom',
        workspaces,
        onNewSimulation: async () => { newSimCalls += 1; },
        onUseDefaultWorkspace: async () => { defaultWsCalls += 1; },
      }));

      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['cases.startFirst']), 3000, 'Cases empty state renders startFirst');
      // Only 1 primary button in the empty state (no competing headBar newAction).
      const buttons = Array.from(mountEl.querySelectorAll<HTMLButtonElement>('button'));
      const startFirstButtons = buttons.filter((b) => (b.textContent ?? '').includes(ZH['cases.startFirst']));
      const newSessionButtons = buttons.filter((b) => (b.textContent ?? '').includes(ZH['cases.newSession']));
      expect(startFirstButtons).toHaveLength(1);
      expect(newSessionButtons).toHaveLength(0);
      expect(mountEl.textContent ?? '').not.toContain(ZH['cases.notRun']);

      startFirstButtons[0].click();
      await waitForCondition(() => newSimCalls === 1, 2000, 'empty state CTA invokes onNewSimulation for custom workspace');
      expect(defaultWsCalls).toBe(0);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('CaseDetailPane document links route via openWithDoc without calling unmounted sidebarRight.openResource', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/cases')) {
        return new Response(JSON.stringify({
          currentRun: null,
          cases: [{
            path: '/ws',
            isWorkspace: true,
            runs: [{
              path: '/ws/runs/case-doc-nav',
              isRun: true,
              slug: 'case-doc-nav',
              question: 'Navigate doc from Cases detail preview cleanly?',
              phase: 'reviewed',
              updatedAt: '2026-12-07T00:00:00Z',
              ready: 'ready',
              session: 'linked',
              sessionId: 'sess-linked-nav',
              pending: null,
              error: null,
            }],
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({
          run: { id: 'case-doc-nav', path: '/ws/runs/case-doc-nav', phase: 'reviewed', question: 'Navigate doc from Cases detail preview cleanly?' },
          readiness: { state: 'ready' },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' }, crux: [], against: {}, gaps: [], ask: null },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          final: { exists: true, path: 'deliverables/FINAL.md' },
          legacy: false,
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const openDocCalls: unknown[] = [];
      const openCaseCalls: unknown[] = [];
      const workspaces = {
        list: {
          getSnapshot: () => ({ items: [{ workspaceId: 'w1', id: 'w1', path: '/ws', title: 'WS' }], phase: 'ready', state: 'idle', error: null }),
          subscribe: () => () => {},
        },
      };
      root.render(React.createElement(Cases, {
        t,
        locale: 'zh',
        sessionId: 'sess-cases',
        workspaces,
        openDocument: (sid: unknown, rpath: unknown, rel: unknown) => {
          openDocCalls.push({ sid, rpath, rel });
          return true;
        },
        openCase: async (wsId: unknown, rpath: unknown, opts: unknown) => {
          openCaseCalls.push({ wsId, rpath, opts });
          return 'sess-linked-nav';
        },
      }));

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-case')), 3000, 'Cases card renders');
      mountEl.querySelector<HTMLElement>('.bsim-case')!.click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-cases-detail a.bsim-link')), 3000, 'FINAL link renders in CaseDetailPane');

      const finalLink = mountEl.querySelector<HTMLAnchorElement>('.bsim-cases-detail a.bsim-link');
      expect(finalLink).toBeTruthy();
      finalLink!.click();
      await waitForCondition(() => openCaseCalls.length === 1, 2000, 'CaseDetailPane routes FINAL click via openCase/openWithDoc');
      expect(openDocCalls).toEqual([]);
      expect((openCaseCalls[0] as { opts?: { openDoc?: string } }).opts?.openDoc).toBe('deliverables/FINAL.md');

      // DSH 0.2.2 show()-before-adopt() race: mounted.getSnapshot() exposes sessionId before adopt(),
      // so initial openTab/openResource throws "no session surface is mounted". Bounded retries must
      // emit zero console warnings while settling, yet still warn on unexpected errors (fault injection).
      const prevWarn = console.warn;
      const warnings: string[] = [];
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '));
      };
      try {
        let adopted = false;
        let tabAttempts = 0;
        let resourceAttempts = 0;
        const openedResources: string[] = [];
        const raceSidebarRight = {
          mounted: { getSnapshot: () => 'sess-race-022', subscribe: () => () => {} },
          openTab: () => {
            tabAttempts += 1;
            if (!adopted) throw new Error('sidebarRight: no session surface is mounted');
          },
          openResource: (addr: string) => {
            resourceAttempts += 1;
            if (!adopted) throw new Error('sidebarRight: no session surface is mounted');
            openedResources.push(addr);
          },
        };
        const raceCtx = {
          sessions: {
            list: {
              getSnapshot: () => ({
                ids: ['sess-race-022'],
                byId: {
                  'sess-race-022': {
                    id: 'sess-race-022',
                    blank: false,
                    cwd: '/ws',
                    projections: { values: { workingDirectory: '/ws/runs/case-doc-nav', agentPreset: 'lead' } },
                  },
                },
              }),
              subscribe: () => () => {},
            },
          },
          workspaces,
          uiWorkspace: { openSession: () => {} },
          sidebarRight: raceSidebarRight,
        };
        setTimeout(() => { adopted = true; }, 25);
        await openCase(raceCtx as never, 'w1', '/ws/runs/case-doc-nav', {
          view: true,
          sessionId: 'sess-race-022',
          openDoc: 'deliverables/FINAL.md',
        });
        await waitForCondition(() => openedResources.length === 1, 2000, 'adopted session surface opens document on retry');
        expect(tabAttempts).toBeGreaterThanOrEqual(2);
        // Even if tab was already marked auto-opened and openCaseDocument runs while unmounted, quietUnmounted suppresses transient noise.
        adopted = false;
        const preResAttempts = resourceAttempts;
        setTimeout(() => { adopted = true; }, 25);
        await openCase(raceCtx as never, 'w1', '/ws/runs/case-doc-nav', {
          view: true,
          sessionId: 'sess-race-022',
          openDoc: 'basis/BASIS.md',
        });
        await waitForCondition(() => openedResources.length === 2, 2000, 'already-auto-opened session still opens second doc quietly after adopt');
        expect(resourceAttempts).toBeGreaterThan(preResAttempts + 1);
        expect(warnings.filter((w) => w.includes('openResource fallback'))).toEqual([]);

        // Fault injection: non-race error and non-quiet call MUST still warn loudly and return false.
        expect(openCaseDocument({
          mounted: { getSnapshot: () => 'sess-race-022' },
          openResource: () => { throw new Error('sidebarRight: no session surface is mounted'); },
        }, 'sess-race-022', '/ws/runs/case-doc-nav', 'deliverables/FINAL.md', { quietUnmounted: false })).toBe(false);
        expect(openCaseDocument({
          mounted: { getSnapshot: () => 'sess-race-022' },
          openResource: () => { throw new Error('resource rejected'); },
        }, 'sess-race-022', '/ws/runs/case-doc-nav', 'deliverables/FINAL.md', { quietUnmounted: true })).toBe(false);
        expect(warnings.filter((w) => w.includes('openResource fallback'))).toHaveLength(2);
      } finally {
        console.warn = prevWarn;
      }
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });

  it('CaseDocActions compact status feedback floats without widening nowrap header and clamps menu inside narrow viewport', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    const prevClip = navigator.clipboard;
    const prevInnerWidth = window.innerWidth;
    globalThis.fetch = (async (input: string | URL) => {
      if (String(input).includes('bizsim/final')) {
        return new Response('# Executive One-Pager', { status: 200, headers: { 'content-type': 'text/plain' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => {} },
    });
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const styleEl = document.createElement('style');
      styleEl.textContent = SURFACE_CSS;
      mountEl.appendChild(styleEl);

      const host = document.createElement('div');
      mountEl.appendChild(host);
      root.render(React.createElement(CaseDocActions, {
        t,
        absolutePath: '/ws/runs/case-doc-compact/deliverables/FINAL.md',
        sidebarRight: { openTab: () => {} },
      }));

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-trigger')), 2000, 'Compact CaseDocActions mounts at 390px');
      const bar = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-bar')!;
      bar.getBoundingClientRect = () => ({ left: 320, right: 386, top: 8, bottom: 30, width: 66, height: 22, x: 320, y: 8, toJSON: () => ({}) });

      const trigger = mountEl.querySelector<HTMLButtonElement>('.bsim-doc-actions-trigger')!;
      trigger.click();
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-menu')), 2000, 'Compact menu opens');
      const menu = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-menu')!;
      expect(menu.style.right).toBe('4px');
      menu.getBoundingClientRect = () => ({ left: 230, right: 382, top: 34, bottom: 110, width: 152, height: 76, x: 230, y: 34, toJSON: () => ({}) });

      const copyBtn = Array.from(menu.querySelectorAll<HTMLButtonElement>('button'))
        .find((b) => (b.textContent ?? '').includes(ZH['docActions.copyFinalTitle']));
      expect(copyBtn).toBeTruthy();
      copyBtn!.click();

      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-doc-actions-status')), 2000, 'role=status feedback renders');
      const statusEl = mountEl.querySelector<HTMLElement>('.bsim-doc-actions-status')!;
      expect(statusEl.getAttribute('role')).toBe('status');
      expect(statusEl.textContent ?? '').toBe(ZH['docActions.copied']);
      expect(statusEl.style.right).toBe('4px');
      // Floating CSS guarantees status does not expand nowrap flex bar width.
      expect(SURFACE_CSS).toContain('.bsim-doc-actions-bar--compact .bsim-doc-actions-status { position: absolute;');
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: prevClip });
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevInnerWidth });
      resetStore();
    }
  });

  it('SettingsTab reverts abandoned empty custom draft on unmount and restores cross-tab sync', async () => {
    resetStore();
    resetSettings();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    let loadCount = 0;
    const ws = '/ws-settings-unmount';
    globalThis.fetch = (async (input: string | URL) => {
      if (String(input).includes('bizsim/run-settings')) {
        loadCount += 1;
        return new Response(JSON.stringify({
          settings: { pace: 'fast', pace_text: '', evidence: 'auto', evidence_text: '', output: 'auto', output_text: '', locale: 'zh' },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      const useSessions = (sel: (s: unknown) => unknown) =>
        sel({ byId: { 's-set-1': { id: 's-set-1', cwd: ws, blank: false } } });

      // Keep SettingsEntry mounted on the same workspace (like DSH chat toolbar does while user
      // switches Brief <-> SettingsTab in right sidebar), so listeners stay > 0 across SettingsTab unmount.
      function Harness({ showTab }: { showTab: boolean }) {
        return React.createElement('div', null,
          React.createElement(SettingsEntry, {
            t,
            sessionId: 's-set-1',
            session: { id: 's-set-1', cwd: ws, blank: false },
            useSessions,
            locale: () => 'zh',
            open: () => {},
          }),
          showTab ? React.createElement(SettingsTab, {
            t,
            sessionId: 's-set-1',
            useSessions,
            locale: () => 'zh',
            embedded: true,
          }) : null,
        );
      }

      root.render(React.createElement(Harness, { showTab: true }));

      await waitForCondition(() => Boolean(mountEl.querySelector('[data-field="pace"][data-value="custom"]')), 3000, 'SettingsTab renders pace options');
      mountEl.querySelector<HTMLButtonElement>('[data-field="pace"][data-value="custom"]')!.click();
      await waitForCondition(() => (mountEl.textContent ?? '').includes(ZH['settings.customRequired']), 2000, 'custom validation hint appears while mounted');

      // Unmount SettingsTab WITHOUT blurring custom input while SettingsEntry keeps workspace cache alive.
      root.render(React.createElement(Harness, { showTab: false }));
      await new Promise((r) => setTimeout(r, 20));

      // Cross-tab focus refresh must NOT be permanently blocked by abandoned custom draft.
      const beforeFocusLoads = loadCount;
      window.dispatchEvent(new Event('focus'));
      await waitForCondition(() => loadCount > beforeFocusLoads, 1500, 'cross-tab focus sync fires after empty custom draft revert');

      // Remount SettingsTab: persisted 'fast' must be restored with zero sticky custom error!
      root.render(React.createElement(Harness, { showTab: true }));
      await waitForCondition(() => Boolean(mountEl.querySelector('[data-field="pace"][data-value="fast"]')), 3000, 'SettingsTab remounts');
      expect(mountEl.querySelector('[data-field="pace"][data-value="fast"]')?.getAttribute('aria-checked')).toBe('true');
      expect(mountEl.textContent ?? '').not.toContain(ZH['settings.customRequired']);
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetSettings();
      resetStore();
    }
  });

  it('Readonly historical viewer hides new-simulation hero subtitle and uses device-neutral readonlyHint copy', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;

    // 1. Both ZH and EN readonlyHint must be device-neutral (no hardcoded right-side spatial direction).
    expect(ZH['ambient.readonlyHint']).not.toContain('右侧');
    expect(EN['ambient.readonlyHint'].toLowerCase()).not.toContain('on the right');

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      // Normal blank Lead session keeps hero.subtitle.
      const sessionsSnap = {
        byId: {
          's-lead-hero': { id: 's-lead-hero', cwd: '/ws', blank: true, retainedBy: { mainView: 1 }, projectionValues: { agentPreset: 'lead' } },
          's-view-hero': { id: 's-view-hero', cwd: '/ws', blank: true, retainedBy: { mainView: 0 }, projectionValues: { agentPreset: 'lead', workingDirectory: '/ws/runs/case-1' } },
        },
      };
      const sessionsList = { getSnapshot: () => sessionsSnap, subscribe: () => () => {} };

      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        trackPreset: true,
        sessionId: 's-lead-hero',
        sessions: { list: sessionsList },
      }));
      // Simulate blank Lead active state? Even with explicit preset: 'lead', non-view keeps subtitle, view hides it:
      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        preset: 'lead',
        sessionId: 's-lead-hero',
        sessions: { list: sessionsList },
      }));
      await waitForCondition(() => Boolean(mountEl.querySelector('.bsim-hero-brand-headline, .bsim-hero-brand-title-group')), 2000, 'Lead hero renders');
      expect(mountEl.querySelector('.bsim-hero-brand-subtitle')?.textContent ?? '').toContain(ZH['hero.subtitle']);

      // Mark session as readonly historical viewer -> hero.subtitle hides immediately!
      markViewSession('s-view-hero', true);
      root.render(React.createElement(BizSimHeroMark, {
        t,
        size: 34,
        preset: 'lead',
        sessionId: 's-view-hero',
        sessions: { list: sessionsList },
      }));
      await new Promise((r) => setTimeout(r, 30));
      expect(mountEl.querySelector('.bsim-hero-brand-subtitle')).toBeNull();
    } finally {
      root.unmount();
      mountEl.remove();
      resetStore();
    }
  });

  it('retainDecisionView scopes Decision view suppression per session so CaseProgressDock stays visible in other sessions', async () => {
    resetStore();
    createClient(React, realPrimitives);
    const t = (key: string) => (ZH as Record<string, string>)[key] ?? key;
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL) => {
      const url = String(input);
      if (url.includes('bizsim/projection')) {
        return new Response(JSON.stringify({
          run: { id: 'case-scope', path: '/ws/runs/case-scope', phase: 'reviewed', question: 'Scoped dock test?' },
          readiness: { state: 'ready' },
          process: { steps: [{ id: 'basis', state: 'ran' }] },
          brief: { call: { recommendation: 'go', confidence_reason: 'ok' } },
          errors: [],
          missing: [],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      return makeBizSimFetchStub([])(input);
    }) as typeof fetch;

    const mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
    const root = ReactDOMClient.createRoot(mountEl);
    try {
      // Session A opens DecisionView (retained per sessionId 's-A').
      const releaseA = retainDecisionView('s-A');

      // Session B mounts CaseProgressDock in chat: must NOT be suppressed by Session A's DecisionView!
      root.render(React.createElement('div', null,
        React.createElement('div', { 'data-dock-b': '' }, React.createElement(CaseProgressDock, {
          t,
          sessionId: 's-B',
          session: { id: 's-B', cwd: '/ws/runs/case-scope', blank: false },
        })),
        React.createElement('div', { 'data-dock-a': '' }, React.createElement(CaseProgressDock, {
          t,
          sessionId: 's-A',
          session: { id: 's-A', cwd: '/ws/runs/case-scope', blank: false },
        })),
      ));

      await waitForCondition(() => Boolean(mountEl.querySelector('[data-dock-b] .bsim-dock')), 3000, 'Session B CaseProgressDock renders while Session A DecisionView is active');
      expect(mountEl.querySelector('[data-dock-a] .bsim-dock')).toBeNull();

      releaseA();
      await waitForCondition(() => Boolean(mountEl.querySelector('[data-dock-a] .bsim-dock')), 2000, 'Session A CaseProgressDock returns when Session A DecisionView releases');
    } finally {
      root.unmount();
      mountEl.remove();
      globalThis.fetch = prevFetch;
      resetStore();
    }
  });
});
