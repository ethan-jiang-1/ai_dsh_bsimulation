# Proposal: fix-host-session-isolation-and-home-priority

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Single-run session resolution (`resolveRunForSession`) leaked a case already owned by another `session_id` to a new foreign session under default `allowSingle = true` (`BUG-539`), while host session log lookup and runtime evidence readers (`session-log.mjs`, `gates/pev.mjs`, `paths.mjs::dshHome`, `trajectory-diagnose.mjs`) prioritized ambient `BSIM_HOME` over the active `DSH_HOME` (`BUG-541`).

## 可观察断言

- 入口: DSH host plugin turn hooks (`sessionDirectoryOf`, `installSessionLink`) and CLI/gate evidence readers (`checkPev`, `diagnoseRun`, `traceFacts`).
- 看到: A foreign session never inherits a single-run workspace case already owned by another `session_id`, and `DSH_HOME` always outranks ambient `BSIM_HOME` when reading session logs and validator child evidence.
- 反例: Reversing the `sessionOwnerOf` check in `resolveRunForSession` or restoring `BSIM_HOME || DSH_HOME` in `configuredHome` turns the regression tests in `tests/lib/host/host-workspace.spec.mjs` and `tests/lib/evidence/session-log.spec.mjs` red.

## What Changes

- Enforce case ownership and fail-closed state parsing on the single-run fallback in `resolveRunForSession`.
- Prioritize `DSH_HOME` ahead of `BSIM_HOME` across `session-log.mjs`, `gates/pev.mjs`, `paths.mjs::dshHome`, and `trajectory-diagnose.mjs`.
- 明确不做：Does not change `scripts/bsim/env.mjs::resolveHome` CLI setup precedence (`BSIM_HOME > DSH_HOME` covered by `tests/installation/home-resolution.spec.mjs`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `checks/test/suite-census.json`
- Compatibility: backward-compatible; unowned single runs continue resolving via `single` fallback and `BSIM_HOME`-only environments keep working.
- Acceptance: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/installation/home-resolution.spec.mjs`, `pnpm verify:fast`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-539-session-dir-single-run-leaks-owned-case`
- change_count: 1
- this_change: `fix-host-session-isolation-and-home-priority`
- carried_issues: `BUG-541-session-log-bsim-home-overrides-dsh-home`
- why_this_many: Both bugs belong to DSH host-to-case session binding and active DSH_HOME session-log resolution.
- not_split_because: Both ship on the host session-link / session-directory boundary and share verification across session/workspace specs.
- landing_order: Single cluster landing (`workspace.mjs` single-run owner check + `DSH_HOME` priority across session readers).

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: protocol
- bounded question: Does a foreign session isolate from an owned single-run bundle while active `DSH_HOME` consistently outranks stale `BSIM_HOME`?
- adjacent contracts: `platform/host-boundary`, `run/evidence`
- evidence seam: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`
- not in scope: CLI setup home resolution (`scripts/bsim/env.mjs`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/workspace.mjs` + `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: host session resolution & session log lookup
- earliest capture layer: L0 (`tests/lib/host/host-workspace.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`)
