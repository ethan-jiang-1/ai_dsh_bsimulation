# Proposal: gate-streak-breaker-and-hints

## Why

During live runs, `bizsim_check` returns `{ ok: false }` with `isError: false`, so `retry-breaker.ts` clears the failure streak instead of tripping and single `edit` calls also wipe progress. Meanwhile `basis/SKILL.md` tells Lead to run `DIGEST=$(./bin/bsim digest <run>); ./bin/bsim decide ...`, which collides with `SHELL_CHAIN` in `egress.ts`; failed checks return bare errors without repair coordinates (driving `T-034` source fishing); and `case-anchor.ts` omits `lang`, non-default `method`, `blocked`, and `pending` (driving `T-036` language drift).

## 可观察断言

- 入口: `bizsim_check` / `bash ./bin/bsim check` through `ctx.tools.guard()` + `retry-breaker`, `bizsim:case-anchor` dynamic prompt context, and `presets/lead/skills/basis/SKILL.md`.
- 看到: Repeating a failing gate 3 times with the same normalized error set (or 5 times with varying errors, with a 3-time warning) trips `BIZSIM_RETRY_CIRCUIT_BREAKER` (`kind: 'gate'`) blocking repeat checks and mutating tools while sparing `read`, `bizsim_state`, and `ask_user_question`; `bizsim_check` returns up to 5 constant-derived `hints[]`; `case-anchor` includes `lang=` and conditional `method=`/`blocked=1`/`pending=` within 250 B; `basis/SKILL.md` uses zero `$()` / `;` chaining.
- 反例: Interleaving `edit` between identical failing `bizsim_check` calls fails to trip the breaker, or `DIGEST=$(./bin/bsim digest <run>); ./bin/bsim decide ... "$DIGEST"` appears in a Lead skill and `carrier-consistency.spec.ts` stays green.

## What Changes

- Split `retry-breaker.ts` into mutually exclusive `toolStreak` and `gateStreak` tracks (`OBSERVED_GATE_TOOLS = new Set(['bizsim_check'])` + `bash bsim check`); extend `ProjectionBreakerSnapshot` with optional `kind`, `gate`, and `warning`.
- Add `packages/bizsim-pack/src/lib/gate-hints.ts` deriving up to 5 structured repair hints directly from exported gate constants (zero shadow schema) and attach `hints` (plus 3x diff-error warning note) on `bizsim_check` failures.
- Extend `case-anchor.ts` within `MAX_CASE_ANCHOR_BYTES = 250` with `lang=` plus conditional `method=`, `blocked=1`, and `pending=`.
- Rewrite `basis/SKILL.md` digest authorization step to zero-chaining standalone commands reusing `bizsim_check.digest` or `./bin/bsim digest <run>`, and pin zero-chaining in `tests/contracts/carrier-consistency.spec.ts`.
- 明确不做：不改 `vendor/dsh/`、不改任何 `preset.patch.yml`（保持 `16,468 / 16,500 B`）、不新增第 33 个 verify 门禁（`GATE_LIST` 保持 32）、不放宽 `egress.ts` `SHELL_CHAIN`（`R-060`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: dual-track `gateStreak` retry circuit breaker, `bizsim_check` constant-derived `hints[]`, and expanded `<= 250 B` case anchor.
- `agent/orchestration`: zero-chaining `basis/SKILL.md` CLI snippet enforced in `carrier-consistency.spec.ts`.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/case-anchor.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/lib/gates/{basis,sources,panel}.ts`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/src/README.md`.
- Compatibility: additive optional fields on `ProjectionBreakerSnapshot` and `bizsim_check` output; `toolStreak` keeps `bizsim_check` exempt (`BUG-899`).
- Acceptance: AC1 & AC4 of Issue `04`.

## Decomposition

- source_issue: `2026-12-26-04-runtime-resilience-posture-and-rerun-diff`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: splits Issue 04 into 3 `standard` changes respecting `R-049` (`<= 2` caps, `<= 4` reqs): (1) dual-track breaker + hints + anchor + zero-chain skill; (2) `bp_only` web/research guard + `checkPanel` v14 anti-anchoring; (3) `rerun` atomic `basis/` snapshot + `bsim diff` + `sources` v14 `bp_only` + subagent skill language line.
- not_split_because: all four runtime resilience improvements (`gateStreak`, `hints[]`, `case-anchor`, `basis/SKILL.md`) share `bizsim_check` and host runtime lifecycle.
- landing_order: gate-streak-breaker-and-hints → posture-bp-only-and-panel-guard → rerun-basis-snapshot-and-diff

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/retry-breaker.ts`
- seam: protocol
- bounded question: how do we stop gate-check retry loops and eliminate source fishing / shell-chain collisions without mutating `tools/result` or adding a 33rd gate?
- adjacent contracts: `platform/host-runtime`, `agent/orchestration`
- evidence seam: `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/retry-breaker-edge-paths.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`
- not in scope: `bp_only` egress/research/sources, `checkPanel` anti-anchoring, `rerun` snapshots, UI views
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/retry-breaker.ts` + `packages/bizsim-pack/src/lib/gate-hints.ts`
- discovery entry: `bizsim_check` / `ctx.tools.guard()` / `bizsim:case-anchor`
- earliest capture layer: in-process host & carrier-consistency Vitest specs
