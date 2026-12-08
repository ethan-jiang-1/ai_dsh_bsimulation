# tests/helpers — fixtures and runners

`run.mjs` is the stable, flat API used by the `tests/lib` suites. It only
re-exports the artifact builders; the implementation lives in `bundle/` so each
seam can be read independently.

| Module | Owns |
|---|---|
| `run.mjs` | the flat re-export surface every `tests/lib` suite imports; the builders live under `bundle/` |
| `whole-client-harness.ts` | shared `composeBizSimWebRoster`, `makeBizSimFetchStub`, `makeWholeClientMock`, `createBizSimClientModule`, typed `readWholeClientCtx`, and `waitForCondition` for split `dsh-whole-client-*.vitest.ts` suites |
| `vitest-client-setup.ts` | Vitest `client` project setup registering global `React` and clean JSX runtime defaults for migrated `.spec` suites |
| `vitest-node-setup.ts` | Vitest `node` project setup loading `checks/test/preload.ts` and wiring `afterAll` cleanup registration |
| `adversarial.mjs` | shared adversarial-world builder (symlink placements, corrupt JSON corpus, ambient & outside byte-hash canaries) |
| `brief.mjs` | `sampleBrief(runDir)` — a complete v9 brief every run type accepts |
| `client-bundle.mjs` | the generated client bundle text plus an element-only React stub for client contract suites |
| `client-hooks.mjs` | the minimal mount/effect/state runtime used by client data-flow tests; not a renderer |
| `cockpit-client-fixture.mjs` | shared boot, mountTab, tree-query, and case-row fixtures for split `cockpit-client*.spec.mjs` suites |
| `fake-dsh.mjs` | the smallest DSH stand-in for deployment tests (`--version`, profile creation, `plugin add`) |
| `hash.mjs` | `fileHashes(dir)` — SHA-256 per file, keyed by relative path |
| `in-memory-host-fetch.mjs` | `createInMemoryHostFetch()` — mounts real `registerCockpitRoutes` in memory behind a standard `fetch()` interface for `SlotTestRuntime` integration tests |
| `legacy.mjs` | `makeLegacy(runDir)` — fill a run, then strip the v8 record fields |
| `snapshot-replay.mjs` | `bootAndReplay()` — boot the real vendored DSH host, mount `llm-replay` (with optional `childFiles` + `paceMs` + `childLogs` settlement) on one committed fixture, seed the workspace, drive one turn, return the live log; `normalizeWorkspaceText()` for a workspace oracle; no tests of its own |
| `paths.mjs` | `ROOT`, `BP`, `at()`; **`tempRoot(prefix)`**, **`tempDir(prefix)`**, **`readText(file)`**, **`writeFile(file, text)`**, and **`write(root, rel, text)`** — the one place a suite gets a throwaway directory or reads/writes a fixture file |
| `bundle/env.mjs` | `ROOT`, `BP`, CLI path, temp workspace + `runs/case-*` run, `workspaceOf`, `bsim`, `withHome` |
| `bundle/basis.mjs` | Basis markdown/json/sources, default B row |
| `bundle/assessment.mjs` | ASSESSMENT and D register, scenarios |
| `bundle/final.mjs` | FINAL sections and evidence headers |
| `bundle/panel.mjs` | panel rubric/verdicts, PEV lane |
| `bundle/candidate.mjs` | candidate plan |
| `bundle/frame.mjs` | H0 frame and confirm |
| `bundle/advance.mjs` | seed/init/advance sequences |

Dependency direction: `env`, `basis`, `assessment`, `panel`, `candidate`,
`final`, `frame` → `advance`. Lower modules never import a higher one.

## See also

- The suite map: [tests/README](../README.md)
- The requirement map: [spec-trace](../../docs/reference/spec-trace.md)

Use `tempDir()`, `readText()`, and `writeFile()` from `paths.mjs`; do not define a local copy. A
suite that needs a *miniature repository* should name its builder for what it
builds (`fixtureRepo()`, as `tests/checks/backlog/backlog-new.test.mjs` does), not
`tempRoot()`, so the shared helper and the local one cannot be confused.
