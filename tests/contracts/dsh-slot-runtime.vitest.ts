import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as realPrimitives from '../../vendor/dsh/packages/client/ui-primitives/src/index.ts';
import { SlotTestRuntime } from '../../vendor/dsh/packages/test-support/client-runtime/src/index.ts';
import { createClient } from '../../packages/bizsim-pack/src/client/index.mjs';
import { CASES_ID, ID as COCKPIT_TAB_ID } from '../../packages/bizsim-pack/src/client/constants.mjs';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { createInMemoryHostFetch } from '../helpers/in-memory-host-fetch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DSH = path.join(ROOT, 'vendor/dsh');
const React = createRequire(path.join(DSH, 'packages/client/ui-renderer/package.json'))('react');
const fc = createRequire(path.join(DSH, 'package.json'))('fast-check') as {
  assert: (prop: unknown, params?: { seed?: number; numRuns?: number }) => Promise<void>;
  asyncProperty: <A>(arbA: unknown, fn: (a: A) => Promise<void>) => unknown;
  string: (opts?: { minLength?: number; maxLength?: number }) => unknown;
  constantFrom: <T>(...vs: T[]) => unknown;
  oneof: (...arbs: unknown[]) => unknown;
  record: (spec: Record<string, unknown>) => unknown;
  boolean: () => unknown;
  option: <T>(arb: unknown) => unknown;
};

const BP = path.join(ROOT, 'tests/fixtures/bp/sample.md');
const originalFetch = globalThis.fetch;

function makeLocaleService(initialLocale: 'zh' | 'en' = 'zh') {
  let active: 'zh' | 'en' = initialLocale;
  let revision = 1;
  const namespaces = new Map<string, Record<string, Record<string, string>>>();
  const listeners = new Set<() => void>();

  const notify = () => {
    revision += 1;
    for (const fn of [...listeners]) fn();
  };

  return {
    getSnapshot: () => ({ revision }),
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    getLocale: () => ({ id: active, active, locales: ['zh', 'en'], revision }),
    setLocale: (next: 'zh' | 'en') => {
      active = next;
      notify();
    },
    register: (ns: string, dicts: Record<string, Record<string, string>>) => {
      namespaces.set(ns, dicts);
      notify();
      return () => { namespaces.delete(ns); notify(); };
    },
    bind: (ns: string) => (key: string, paramsOrFallback?: Record<string, unknown> | string) => {
      const table = namespaces.get(ns)?.[active] ?? {};
      const raw = Object.hasOwn(table, key) ? table[key] : (typeof paramsOrFallback === 'string' ? paramsOrFallback : key);
      if (paramsOrFallback && typeof paramsOrFallback === 'object') {
        return raw.replace(/\{(\w+)\}/g, (_, k) => String(paramsOrFallback[k] ?? `{${k}}`));
      }
      return raw;
    },
  };
}

function sha256File(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

async function flushUi(ms = 35): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

describe('SlotTestRuntime + real in-memory registerCockpitRoutes integration', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  beforeEach(() => {
    globalThis.fetch = originalFetch;
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function mountWithRealHost(options?: {
    locale?: 'zh' | 'en';
    createCase?: boolean;
    failCases?: boolean;
  }) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-slot-rt-'));
    const home = path.join(tmp, 'home');
    const ws = path.join(tmp, 'workspace');
    const runDir = path.join(ws, 'runs', 'case-alpha');
    fs.mkdirSync(home, { recursive: true });
    fs.mkdirSync(ws, { recursive: true });
    if (options?.createCase !== false) {
      initRun({ runDir, bpPath: BP, runType: 'quick_review' });
    }

    const inMem = createInMemoryHostFetch({
      defaultWorkspace: { directoryName: 'workspace', home },
      workingDirectory: { get: () => ws },
    });
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(input);
      if (options?.failCases && urlStr.includes('/bizsim/cases')) {
        return {
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          headers: { get: () => 'application/json' },
          async text() { return JSON.stringify({ error: 'injected host fault' }); },
          async json() { return { error: 'injected host fault' }; },
        } as unknown as Response;
      }
      return inMem.fetch(input, init) as unknown as Promise<Response>;
    }) as typeof fetch;

    const runtime = await SlotTestRuntime.create();
    const locale = makeLocaleService(options?.locale ?? 'zh');
    runtime.ctx.provide('locale', locale as never);
    runtime.slots.installLocale(locale as never);
    runtime.ctx.provide('sidebarRightTabs', { register: () => () => {} } as never);
    runtime.ctx.provide('sidebarRight', {
      openTab: () => {},
      openDocument: () => {},
      openResource: () => {},
    } as never);

    const sessionId = '11111111-1111-4111-8111-111111111111';
    await runtime.workspaces.update((draft) => {
      draft.items = [
        {
          workspaceId: 'ws-main' as never,
          title: 'workspace',
          path: ws,
          sessionIds: [sessionId as never],
        } as never,
      ];
    });
    await runtime.sessions.add({
      id: sessionId,
      summary: { displayTitle: 'Case Alpha', updatedAt: 1000 },
      snapshot: { cwd: ws },
    });
    const sessionRef = runtime.sessions.retain(sessionId);

    const plugin = createClient(React, realPrimitives);
    await runtime.mount(plugin as never);
    await runtime.declare({
      main: { kind: 'keyed', scope: 'root' },
      'conversation.input.left': { kind: 'list', scope: 'session' },
      'conversation.session.header.utilities': { kind: 'list', scope: 'session' },
      'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session' },
    } as never);

    cleanups.push(async () => {
      sessionRef.release();
      await runtime.dispose();
      inMem.dispose();
      fs.rmSync(tmp, { recursive: true, force: true });
    });

    return { runtime, locale, sessionRef, sessionId, ws, home, runDir, inMem };
  }

  it('mounts real client slots over SlotTestRuntime backed by real registerCockpitRoutes', async () => {
    const { runtime, sessionRef } = await mountWithRealHost({ locale: 'en' });

    const casesView = runtime.renderSlot('main', {} as never, { entryKey: CASES_ID });
    const headerView = runtime.renderSlot('conversation.session.header.utilities', {} as never, { session: sessionRef });
    const leftView = runtime.renderSlot('conversation.input.left', {} as never, { session: sessionRef });
    const tabView = runtime.renderSlot('sidebar.right.pane.tab', {} as never, {
      session: sessionRef,
      entryKey: COCKPIT_TAB_ID,
    });

    for (let i = 0; i < 15; i += 1) {
      await flushUi(25);
      await runtime.flush();
      if (casesView.container.innerHTML.includes('case-alpha')) break;
    }

    expect(casesView.container.innerHTML).toContain('case-alpha');
    expect(casesView.container.textContent).toContain('1 cases');
    expect(casesView.container.textContent).toContain('Framing pending');
    expect(leftView.container.textContent?.length ?? 0).toBeGreaterThan(0);
    expect(headerView.container).toBeTruthy();
    expect(tabView.container).toBeTruthy();
    expect(casesView.container.textContent).not.toContain('cases.title');
    expect(tabView.container.textContent).not.toContain('tab.title');
  });

  it('enforces real HTTP 400 fail-closed validation on write routes and surfaces fault state cleanly in SlotTestRuntime', async () => {
    const unhandled: unknown[] = [];
    const onRejection = (reason: unknown) => { unhandled.push(reason); };
    process.on('unhandledRejection', onRejection);
    try {
      const { inMem, ws, runtime } = await mountWithRealHost({ locale: 'zh', failCases: true });

      const badJsonRes = await inMem.fetch('http://localhost/bizsim/intake/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{not-valid-json',
      });
      expect(badJsonRes.status).toBe(400);
      expect((await badJsonRes.json()).code).toBe('invalid-json');

      const badPathRes = await inMem.fetch('http://localhost/bizsim/intake/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ workspace: ws, sourcePath: '../relative/escape.md' }),
      });
      expect(badPathRes.status).toBe(400);
      expect((await badPathRes.json()).code).toBe('invalid_source_path');

      const notRunRes = await inMem.fetch(`http://localhost/bizsim/projection?run=${encodeURIComponent(path.join(ws, 'runs', 'missing-case'))}`);
      expect(notRunRes.status).toBe(404);
      expect((await notRunRes.json()).code).toBe('not-a-run');

      const casesView = runtime.renderSlot('main', {} as never, { entryKey: CASES_ID });
      await flushUi(50);
      await runtime.flush();
      expect(casesView.container).toBeTruthy();
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onRejection);
    }
  });

  it('fast-check property: arbitrary read queries never 500 and write fuzzing never mutates state.json', async () => {
    const { inMem, ws, runDir, runtime, locale } = await mountWithRealHost({ locale: 'zh' });
    const stateFile = path.join(runDir, 'state.json');
    const beforeStateDigest = sha256File(stateFile);

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          run: fc.oneof(
            fc.constant(''),
            fc.constant(ws),
            fc.constant(runDir),
            fc.constant('../escape'),
            fc.string({ minLength: 0, maxLength: 32 }),
          ),
          detail: fc.option(fc.constantFrom('process', 'studio', 'unknown', '')),
        }),
        async ({ run, detail }) => {
          const qs = new URLSearchParams();
          if (run) qs.set('run', run);
          if (detail !== null && detail !== undefined) qs.set('detail', detail);
          const projRes = await inMem.fetch(`http://localhost/bizsim/projection?${qs.toString()}`);
          expect(projRes.status).toBeLessThan(500);
          const projText = await projRes.text();
          expect(() => JSON.parse(projText)).not.toThrow();

          const finalRes = await inMem.fetch(`http://localhost/bizsim/final?${qs.toString()}`);
          expect(finalRes.status).toBeLessThan(500);
        },
      ),
      { seed: 20261207, numRuns: 40 },
    );

    await fc.assert(
      fc.asyncProperty(
        fc.record({
          endpoint: fc.constantFrom('/bizsim/intake/import', '/bizsim/cases/new', '/bizsim/run-settings', '/bizsim/session/enter'),
          rawBody: fc.oneof(
            fc.constant('null'),
            fc.constant('[]'),
            fc.constant('{malformed'),
            fc.string({ minLength: 0, maxLength: 40 }),
          ),
          method: fc.constantFrom('POST', 'GET'),
        }),
        async ({ endpoint, rawBody, method }) => {
          const res = await inMem.fetch(`http://localhost${endpoint}`, {
            method,
            headers: { 'content-type': 'application/json' },
            ...(method === 'POST' ? { body: rawBody } : {}),
          });
          expect(res.status).toBeLessThan(500);
          expect([200, 400, 403, 405]).toContain(res.status);
          const text = await res.text();
          expect(() => JSON.parse(text)).not.toThrow();
        },
      ),
      { seed: 20261208, numRuns: 40 },
    );

    await fc.assert(
      fc.asyncProperty(fc.constantFrom<'zh' | 'en'>('zh', 'en'), async (lang) => {
        locale.setLocale(lang);
        const view = runtime.renderSlot('main', {} as never, { entryKey: CASES_ID });
        await flushUi(15);
        await runtime.flush();
        expect(view.container.textContent).not.toContain('cases.title');
      }),
      { seed: 20261209, numRuns: 6 },
    );

    expect(sha256File(stateFile)).toBe(beforeStateDigest);
  });
});
