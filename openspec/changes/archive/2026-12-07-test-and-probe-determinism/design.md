# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-604 | Parallel `pnpm test:coverage` / `release:preflight` delays `bsim purge` spawn past 1000ms | `lock-holder.mjs` exits early and `blockedPurge` returns 0 (`AssertionError: purge must refuse while another process holds the lock`) | `tests/cli/concurrency.e2e.mjs` :: `restore and purge wait for a live writer lock` |
| BUG-605 | Operator dev home (`runtime/harness-home`) registers `default-bsim-workspace` in `storages/workspace.json` | `decision-signedin.mjs` writes `case-fixture` into unregistered `runtime/workspaces/page-decision/project`, causing 400 cross-workspace bind refusal | `tests/checks/e2e/e2e-preflight.test.mjs` :: `decision-signedin resolves target workspace cleanly without cross-workspace bind refusal` |
| BUG-607 | DSH `0.2.2` Vitest `4.1.11` emits ANSI SGR color sequences in its `Tests` summary line | `vitestCounts` returns `passed: 0`, making `pnpm backlog:prove-red` fail on passing `*.vitest.ts` regressions | `tests/checks/backlog/prove-red.test.mjs` :: `vitestCounts parses ANSI-colored Vitest 4 Tests summary lines` |

## Context

- Plane: non-pack verification harness (`tests/`, `probes/`, `tools/backlog/`).
- Checked rejected: `R-001`, `R-059` (`openspec/rejected/platform.md`). Confirmed zero edits to `vendor/dsh`, zero writes to `~/.dsh`, and `/bizsim/session/enter` cross-workspace containment kept intact.

## Goals / Non-Goals

- Goals:
  - Eliminate fixed-sleep lock-refusal timing races across all pure lock-refusal cases in `concurrency.e2e.mjs` via explicit stdin release protocol in `lock-holder.mjs`.
  - Resolve `decision-signedin.mjs` target workspace from `<home>/storages/workspace.json` when `--workspace` is omitted so `pnpm test:page:decision` passes on standard dev homes without weakening containment.
  - Strip ANSI SGR escape sequences in `tools/backlog/prove-red.mjs::vitestCounts` so Vitest 4 `*.vitest.ts` regressions parse deterministically without false `0 passed` failures.
- Non-Goals:
  - Do not touch `packages/bizsim-pack/**` or `openspec/specs/**`.

## Decisions

1. **Manual-release lock fixture (`tests/fixtures/lock-holder.mjs`)**: When invoked with 3rd arg `'--manual'`, block inside `withLock` reading stdin (`fs.readSync(0, ...)`) until newline/EOF instead of `Atomics.wait(..., ms)`. Existing 2-arg numeric callers (`comparison-set.e2e.mjs`, wait-budget tests) remain unchanged.
2. **Registered workspace discovery (`probes/e2e/decision-signedin.mjs`)**: Export `resolveSignedInWorkspace(home, explicitWorkspace, root)` preferring `--workspace`, then `storages/workspace.json` `defaultWorkspaceId`, then first existing registered workspace, then legacy fallback `runtime/workspaces/page-decision/project`. Guard `main()` behind direct-invocation check so unit tests import cleanly without spawning Chrome.
3. **ANSI-safe Vitest 4 count parsing (`tools/backlog/prove-red.mjs`)**: Strip ANSI SGR sequences (`/\x1b\[[0-9;]*m/g`) before matching `/^\s*Tests\s+/` in `vitestCounts`.

## Alternatives

- Raising `hold(archivedDir2, 1000)` to `5000`: rejected because fixed sleeps violate `docs/engineering/testing.md` anti-flake iron law and slow down the suite.
- Promote to openspec/rejected/: no (existing anti-flake iron law already governs test synchronization)

## Risks / Trade-offs

- `decision-signedin.mjs` temporarily creates `<workspace>/runs/case-fixture` and removes it in `finally`; verified non-destructive to existing cases in `default-bsim-workspace`.

## Migration Plan

- none.
