# Design

## Context

- Plane: deterministic software plane (host `/bizsim/cases` route + browser `Cases` surface)
- Checked rejected: `R-037` (read-only cases listing), `R-042` (bilingual copy), `R-043` (`rolldown` bundle), `R-045` (strictly registered workspaces, never scanning filesystem roots), `R-046` (browser-free 66-plugin runtime).

## Goals / Non-Goals

- Goal: Compute `showWorkspace` from actual distinct workspaces that contain cases (`joined.workspaceCount > 1`), and exclude empty managed default BizSim workspaces (both default `default-bsim-workspace` and profile-configured custom `directoryName`) from `notRun` noise.
- Non-Goal: Suppressing workspace pills when `>= 2` project workspaces contain cases, or hiding real non-case workspaces / errors.

## Decisions

- Delete the naive `loaded.items.length > 1` check in `surfaces/cases.mjs` and replace it with `joined.workspaceCount > 1` derived in `client/cases.mjs::joinCases`.
- Tag empty managed default workspaces with `isDefaultWorkspace: true` in `cockpit/cases.mjs::readCases` (wired from `cockpit/routes.mjs::casesRoute` via `defaultBsimWorkspacePath(defaultWorkspaceConfig)`), placed strictly *after* `runSetDir(dir)` so symlinked `runs/` still rejects 400.
- Also recognize `.../deepseek-harness/default-bsim-workspace` in `client/cases.mjs::isEmptyDefaultBsimWorkspace` so older hosts or client tests mocking `{ isWorkspace: false, runs: [] }` stay noise-free without needing an extra `/bizsim/workspace` roundtrip.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| 1 project + empty `default-bsim-workspace` | `.bsim-case-ws-pill` hidden; no `cases.notRun` banner | unchanged | unchanged | unchanged | unchanged |
| 2+ projects with cases | `.bsim-case-ws-pill` shown on cards & detail pane | unchanged | unchanged | unchanged | unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-api-workspace-controller` (`workspace/follow`) | `workspaceRegistry` baseline items list `[default-bsim-workspace, project-a]` | `Cases` receives all registered DSH workspaces via `ctx.workspaces.list` |

- [x] Failure & degraded error paths (ordinary non-case folder still increments `notRun`; symlink `runs/` still 400; `row.error` never suppressed) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (pure derivation inside `joinCases`)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (removing redundant pills reduces horizontal pressure)
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Creating an empty `runs/.bizsim-run-set` marker inside `default-bsim-workspace` during boot: would still leave `loaded.items.length > 1` forcing workspace pills onto single-project users and would pollute disk on unused homes.
- Promote to openspec/rejected/: no (local bugfix conforming directly to existing `cockpit/ui::Cases hub` contract)

## Risks / Trade-offs

- None; strictly additive optional boolean `isDefaultWorkspace` on empty managed default rows.

## Migration Plan

none
