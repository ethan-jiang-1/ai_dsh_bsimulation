# tests/helpers — fixtures and runners

`run.ts` is the stable, flat API used by the `tests/lib` suites. It only
re-exports the artifact builders; the implementation lives in `bundle/` so each
seam can be read independently.

| Module | Owns |
|---|---|
| `run.ts` | the flat re-export surface every `tests/lib` suite imports; the builders live under `bundle/` |
| `whole-client-harness.ts` | shared `composeBizSimWebRoster`, `makeBizSimFetchStub`, `makeWholeClientMock`, `createBizSimClientModule`, typed `readWholeClientCtx`, and `waitForCondition` for split `dsh-whole-client-*.vitest.ts` suites |
| `vitest-client-setup.ts` | Vitest `client` project setup registering global `React` and clean JSX runtime defaults for migrated `.spec` suites |
| `vitest-node-setup.ts` | Vitest `node` project setup loading `checks/test/preload.ts` and wiring `afterAll` cleanup registration |
| `adversarial.ts` | shared adversarial-world builder (symlink placements, corrupt JSON corpus, ambient & outside byte-hash canaries) |
| `brief.ts` | `sampleBrief(runDir)` — a complete v9 brief every run type accepts |
| `client-bundle.ts` | the generated client bundle text plus an element-only React stub for client contract suites |
| `client-hooks.ts` | the minimal mount/effect/state runtime used by client data-flow tests; not a renderer |
| `cockpit-client-fixture.ts` | shared boot, mountTab, tree-query, and case-row fixtures for split `cockpit-client*.spec.ts` suites |
| `fake-dsh.ts` | the smallest DSH stand-in for deployment tests (`--version`, profile creation, `plugin add`) |
| `hash.ts` | `fileHashes(dir)` — SHA-256 per file, keyed by relative path |
| `guard-contract.ts` | `assertGuardContract()` — executable 6-cell + `symlink` / `unreadable` Guard Decision Table harness |
| `refusal.ts` | `refusalOf(fn)` — the error a command threw, so a refusal test can assert the half-committed world first and the message second |
| `raw-tar.ts` | `buildRawTar(entries)` — raw USTAR builder solely for negative `readTar`/`importCase` fixtures that must contain duplicate or case-colliding entries `buildTar` refuses |
| `session-events.ts` | shared producer-shaped DSH v4 session-event builder: `sessionHeader`, `toolCallEvent` (JSON-string `data.arguments`), the `writeSessionEvents` / `readSessionEvents` JSONL round-trip, and `producerShapeErrors` for the golden/counterexample fixtures |
| `in-memory-host-fetch.ts` | `createInMemoryHostFetch()` — mounts real `registerCockpitRoutes` in memory behind a standard `fetch()` interface for `SlotTestRuntime` integration tests |
| `legacy.ts` | `makeLegacy(runDir)` — fill a run, then strip the v8 record fields |
| `snapshot-replay.ts` | `bootAndReplay()` — boot the real vendored DSH host, mount `llm-replay` (with optional `childFiles` + `paceMs` + `childLogs` settlement) on one committed fixture, seed the workspace, drive one turn, return the live log; `normalizeWorkspaceText()` for a workspace oracle; no tests of its own |
| `paths.ts` | `ROOT`, `BP`, `at()`; **`tempRoot(prefix)`**, **`tempDir(prefix)`**, **`readText(file)`**, **`writeFile(file, text)`**, and **`write(root, rel, text)`** — the one place a suite gets a throwaway directory or reads/writes a fixture file |
| `bundle/env.ts` | `ROOT`, `BP`, CLI path, temp workspace + `runs/case-*` run, `workspaceOf`, `bsim`, `withHome` |
| `bundle/basis.ts` | Basis markdown/json/sources, default B row |
| `bundle/assessment.ts` | ASSESSMENT and D register, scenarios |
| `bundle/final.ts` | FINAL sections and evidence headers |
| `bundle/panel.ts` | panel rubric/verdicts, PEV lane |
| `bundle/candidate.ts` | candidate plan |
| `bundle/frame.ts` | H0 frame and confirm |
| `bundle/advance.ts` | seed/init/advance sequences |

Dependency direction: `env`, `basis`, `assessment`, `panel`, `candidate`,
`final`, `frame` → `advance`. Lower modules never import a higher one.

## See also

- The suite map: [tests/README](../README.md)
- The requirement map: [spec-trace](../../docs/reference/spec-trace.md)

Use `tempDir()`, `readText()`, and `writeFile()` from `paths.ts`; do not define a local copy. A
suite that needs a *miniature repository* should name its builder for what it
builds (`fixtureRepo()`, as `tests/checks/backlog/backlog-new.test.ts` does), not
`tempRoot()`, so the shared helper and the local one cannot be confused.
