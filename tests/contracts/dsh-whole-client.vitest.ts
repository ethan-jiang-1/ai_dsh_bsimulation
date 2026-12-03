import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ClientRoster,
  TestClient,
  webApp,
  remoteDefaultResponses,
} from '../../vendor/dsh/packages/test-support/client-runtime/src/assembly/index.ts';
import { RemoteMock, ok, openStream } from '../../vendor/dsh/packages/test-support/remote-mock/src/index.ts';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DSH = path.join(ROOT, 'vendor/dsh');
const rootReq = createRequire(path.join(ROOT, 'package.json'));
const React = createRequire(path.join(DSH, 'packages/client/ui-renderer/package.json'))('react');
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
    if (url.includes('/bizsim/workspace')) {
      return new Response(
        JSON.stringify({ workspace: '/ws', defaultWorkspaceName: 'default-bsim-workspace' }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('/bizsim/cases')) {
      return new Response(
        JSON.stringify({ cases: fixtureWorkspaces, currentRun: null }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('/bizsim/run-settings')) {
      return new Response(
        JSON.stringify({ settings: { pace: 'auto', evidence: 'auto', output: 'auto', locale: null } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.includes('/bizsim/projection')) {
      return new Response(
        JSON.stringify({
          run: { id: 'case-alpha', type: 'decision_review', schema: 11, iteration: 0 },
          readiness: { state: 'ready', completeness: 'complete', evidence: 'supported', judgments: 'settled', missing: [], errors: [] },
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
      },
      stream: {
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
  it('mounts the composed 66-plugin roster, switches locale live, opens Cases, asserts zero unmatched RPCs, and disposes/remounts cleanly', async () => {
    const { roster, disabledNames } = await composeBizSimWebRoster();

    // 1. Dynamically derived disabled chrome rows match cordis.patch.yml and are absent from the assembled roster.
    const expectedDisabled = [
      '@deepseek-ai/dsh-client-ui-plugin-manager',
      '@deepseek-ai/dsh-client-ui-schedule',
      '@deepseek-ai/dsh-client-ui-entry-customization',
      '@deepseek-ai/dsh-client-ui-sidebar-terminal',
    ];
    for (const pkg of expectedDisabled) {
      expect(disabledNames.has(pkg)).toBe(true);
      expect(roster.rows.some((row) => row.name === pkg)).toBe(false);
    }
    expect(roster.rows.length).toBeGreaterThanOrEqual(60);

    const prevFetch = globalThis.fetch;
    const prevConsoleError = console.error;
    const slotCrashes: string[] = [];
    console.error = (...args: unknown[]) => {
      const rendered = args
        .map((item) => (item instanceof Error ? `${item.message}\n${item.stack ?? ''}` : String(item)))
        .join(' ');
      if (/slot entry crashed|without inject|SlotErrorBoundary/i.test(rendered)) {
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
            'dsh-bizsim-pack': createClient(React) as unknown as Record<string, unknown>,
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
        () => fetchedUrls.some((u) => u.includes('/bizsim/projection')) && (document.body.textContent ?? '').includes('Brief'),
        4000,
        'initial session + BizSim right-sidebar hub mount',
      );

      // 3. Click real sidebar Cases nav button and verify cross-service rendering + zero unmatched Remote calls.
      const casesButton = document.querySelector('button[aria-label="Cases"]') as HTMLElement | null;
      expect(casesButton).toBeTruthy();
      casesButton!.click();

      await waitForCondition(
        () =>
          fetchedUrls.some((u) => u.includes('/bizsim/cases'))
          && Boolean(document.querySelector('.bsim-case'))
          && (document.body.textContent ?? '').includes('Should Alpha enter DACH in Q4?'),
        4000,
        () => `Cases render (fetched=${JSON.stringify(fetchedUrls)}, hasMaster=${Boolean(document.querySelector('.bsim-cases-master'))}, panel=${JSON.stringify(ctx.layout?.panelInfo?.getSnapshot?.())})`,
      );
      expect(document.querySelector('.bsim-cases-master')).toBeTruthy();
      expect(document.body.textContent ?? '').toContain('case-alpha');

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
            'dsh-bizsim-pack': createClient(React) as unknown as Record<string, unknown>,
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
        () => remountFetchedUrls.some((u) => u.includes('/bizsim/projection')) && (document.body.textContent ?? '').includes('Brief'),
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
});
