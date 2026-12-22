# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1049` | side-effect/`require`/commented `import()`/`import.meta.resolve` to `vendor/dsh` or `scripts/bsim` | `checkHostBoundary` returned `ok: true` | `tests/checks/gates/repo-gates.test.ts` :: `host-boundary rejects side-effect, require, commented dynamic import, and resolve forms` |
| `BUG-1050` | unstaged porcelain edit on line 1 (`" M path"`) | `changedPaths` truncated first char; `scaffold/*.md` routed as `docs` | `tests/checks/dev/pre-push-route.test.ts` :: `changedPaths preserves line 1 leading status space for unstaged porcelain edits` |
| `BUG-1051` | aliased/bracket/dynamic `import()`/extracted/destructured/`promises` `fs` usage | `no-raw-case-fs` returned `[]` | `tests/checks/gates/document-only.test.ts` :: `no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases` |
| `BUG-1052` | `process.env['DSH_HOME']`, destructured env, named `homedir`/`cwd`, `cleanCommand` | `no-ambient-default-in-destructive-cli` returned `[]` | `tests/checks/gates/document-only.test.ts` :: `no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names` |
| `BUG-1053` | dynamic `import()`, `ImportTypeNode`, `../../../src/client/...` re-entry | `checkClientDomainGraph` returned `ok: true` | `tests/checks/gates/ts-structural-guards.test.ts` :: `client-domain-graph catches dynamic imports, import types, and repo re-entry paths` |
| `BUG-1054` | `catch (e)` with `'e'` in callee/literal, or `if (true) return null` / `const out = null; return out` | `no-silent-error-collapse` returned `[]` | `tests/checks/gates/document-only.test.ts` :: `no-silent-error-collapse ignores single-letter substring hits and catches wrapped partial-catch returns` |
| `BUG-1055` | `/* @ts-ignore */`, `/** @ts-expect-error */`, `/* @ts-nocheck */` | `FORBIDDEN_SUPPRESSION` missed block comments | `tests/checks/gates/static-shapes.test.ts` :: `static-shapes rejects block-comment ts-ignore, ts-expect-error, and ts-nocheck suppressions` |
| `BUG-1056` | appended Oxlint override turning rule `off` | `baselineRelaxationProblems` returned `[]` | `tests/checks/gates/baseline-guard.test.ts` :: `baseline-guard rejects appended oxlint overrides that disable or downgrade rules` |
| `BUG-1057` | `--only=M1`, `--files=...`, `--record-baselin`, spawn error | `selectMutants` ran all; spawn error became `KILLED` | `tests/checks/quality/mutants.test.ts` :: `selectMutants supports --flag=value and rejects unknown flags instead of running all` |
| `BUG-1058` | `extends FakeError` / `extends fake.Service` | `analyzePluginEntryExports` allowed arbitrary classes | `tests/checks/gates/ts-structural-guards.test.ts` :: `plugin-entry-exports rejects classes extending fake Error or Service bindings` |
| `BUG-1059` | `${HOME}/.dsh`, `homedir() + "/.dsh"`, `--port=3080`, `--port  3080` | `checkDevIsolation` returned `ok: true` | `tests/checks/gates/repo-gates.test.ts` :: `dev-isolation rejects braced HOME, homedir join, and alternate port 3080 spellings` |
| `BUG-1060` | fast exit leaves watchdog `sleep` orphaned; second boundary races exit 1 into 124 | orphan `sleep` PID 1 and false timeout exit 124 | `tests/checks/dev/run-silent.test.ts` :: `run-silent watchdog exits cleanly without orphaning sleep or converting exit 1 into 124` |

## Context

- Plane: deterministic repo verification plane (`checks/`, `tools/dev/`).
- Checked rejected: none: checked `openspec/rejected/repo.md` and no active R-NNN forbids tightening static gates or fixing runner parsing

## Goals / Non-Goals

- Goal: Replace fragile regex/text shortcuts in 6 static gates and 3 dev runners with AST/binding checks and explicit error/timeout states.
- Non-goal: No changes to shipped `packages/bizsim-pack/` code or `vendor/dsh/`.

## Decisions

1. Reuse existing AST `collectModuleSpecifiers` in `host-boundary.ts` for all three boundary checks (`vendor/dsh`, `scripts/bsim`, experimental packages).
2. Expand `verify-client-domain-graph.ts` to inspect dynamic imports, `require`, `import.meta.resolve`, `ImportTypeNode`, and `../../../src/client/...` re-entry paths.
3. Track real Cordis `Service` imports and unshadowed `Error` in `verify-plugin-entry-exports.ts`.
4. Use fixed-point binding tracking + element-access handling in `document-only.ts` (`no-raw-case-fs`, `no-ambient-default-in-destructive-cli`), and AST argument-identifier tracking + 1-hop derived error variable tracking in `no-silent-error-collapse`.
5. Keep `GLOBAL_HOME_GUARD_ALLOW` limited strictly to the 4 existing isolation-guard modules that compute the global home path solely to refuse it (`dev-instance.ts`, `e2e-sandbox.ts`, `runs.ts`, `session.ts`).
6. Preserve raw stdout from `git status --porcelain` in `lane-router.ts` via `gitOutRaw`.
7. In `mutants/run.ts`, return `'passed' | 'failed' | 'error'` from `spawnPassFail` (mapping `'error'` to `'INVALID'`) and parse `--flag=val` + reject unknown flags in `selectMutants`.
8. In `run-silent.sh`, trap `TERM INT` in the watchdog to kill its child `sleep`, and gate exit 124 on an explicit timeout flag file instead of `elapsed >= timeout_s`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| static gates (`host-boundary`, `document-only`, `client-domain-graph`, `plugin-entry-exports`, `static-shapes`, `baseline-guard`, `dev-isolation`) | empty scan fails closed | syntax/non-canonical import or flag fails closed | baseline overrides checked at `0..n-1` | appended overrides `>= n` checked against `error` floor | stateless per scan | deterministic |
| `mutants/run.ts` + `lane-router.ts` + `run-silent.sh` | missing flag value fails closed | unknown flag / spawn crash yields error/`INVALID` | n/a | `--flag=val` and line-1 unstaged porcelain paths handled | stateless per run | no orphaned watchdog sleep |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes tightening existing invariants)

## Risks / Trade-offs

- Tightened `no-silent-error-collapse` required listing legitimate repo reporters (`send`, `logHost`, `emitHostTrace`, `noteArtifactError`, `recordReadFailure`, `pushUniqueError`) and `errorCodeOf`. Verified live repo passes `checkDocumentOnly` with 0 errors.

## Migration Plan

none
