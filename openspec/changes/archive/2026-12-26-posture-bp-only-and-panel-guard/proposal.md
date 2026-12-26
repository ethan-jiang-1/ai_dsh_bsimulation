# Proposal: posture-bp-only-and-panel-guard

## Why

`frame/GOAL.md` declares `evidence: bp_only`, yet `webEgressDecision` (`egress.ts`) and `bsim research plan|approve` ignore run posture so `bp_only` runs can still plan research and fetch external URLs. Separately, `checkPanel` (`gates/panel.ts`) accepts invented `basis_refs` (e.g. `B-999`) without checking `basis/basis.json` and lets `panel/brief.md` leak Lead conclusions/enums into blind panel reviews.

## 可观察断言

- 入口: `webEgressDecision` (`ctx.tools.guard()`), `bsim research plan|approve`, and `bsim check --gate panel` (on `v14+`).
- 看到: `evidence: bp_only` blocks `web_fetch` (`BIZSIM_WEB_BP_ONLY`) and `bsim research plan|approve`, unreadable/corrupt/symlinked `GOAL.md` fails closed (`BIZSIM_WEB_POSTURE_UNREADABLE`), and `v14+` `checkPanel` rejects unknown/non-`B-*` `basis_refs` and conclusion labels or leaked recommendation/verdict enums in `panel/brief.md` while keeping neutral questions valid and `v7–v13` exempt.
- 反例: a `bp_only` case approves a research plan and fetches an external URL, or a `v14` panel brief carries `- Recommendation: conditional_go` / verdict cites `B-999` and `checkPanel` passes.

## What Changes

- Export `EvidencePostureResult` and `readEvidencePosture(runDir)` from `src/lib/posture.ts` (unfilled placeholder -> `{ status: 'ok', evidence: null }`; corrupt/symlink/missing-evidence/invalid-enum -> `{ status: 'unreadable', error }`).
- Add `WEB_POSTURE_UNREADABLE` and `WEB_BP_ONLY` to `BIZSIM_ERROR_CODES`, enforce `readEvidencePosture` in `webEgressDecision` (after `v2+` check and `restricted`/`secret` check), and enforce it in `bsim research plan|approve`.
- Upgrade `checkPanel` strictly for `v14+`: verify every verdict `basis_refs` entry matches `^B-\d+$` present in `basis/basis.json`, and reject conclusion labels or leaked recommendation/verdict enums in `panel/brief.md` while permitting neutral decision questions (`v7–v13` exempt).
- 明确不做：不改 `vendor/dsh/`、不改 `preset.patch.yml`、不改 `gates/sources.ts`（Change 3/3 负责）、不改 `rerun`（Change 3/3 负责）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: `webEgressDecision` enforces `evidence: bp_only` and fails closed on unreadable `frame/GOAL.md` posture.
- `artifacts/expert-panel`: `v14+` `checkPanel` verifies verdict `basis_refs` in `basis/basis.json` and enforces `panel/brief.md` anti-anchoring.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/posture.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `tests/helpers/bundle/frame.ts`.
- Compatibility: `v7–v13` and `cafe-payback` (`v12`) remain exempt from `checkPanel` `v14+` rules; unversioned legacy runs stay untouched in `webEgressDecision`.
- Acceptance: AC2 & AC4 of Issue `04`.

## Decomposition

- source_issue: `2026-12-26-04-runtime-resilience-posture-and-rerun-diff`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Change 2/3 isolates posture enforcement on web/research plus `checkPanel` blind-review anti-anchoring under 2 capabilities and 3 MODIFIED requirements (`R-049`).
- not_split_because: both enforce hard runtime/review boundaries without adding `protected` approvals or bumping schema version.
- landing_order: gate-streak-breaker-and-hints → posture-bp-only-and-panel-guard → rerun-basis-snapshot-and-diff

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/posture.ts` + `packages/bizsim-pack/src/lib/gates/panel.ts`
- seam: gate
- bounded question: how do we enforce `evidence: bp_only` fail-closed at web/research boundaries and stop anchored or ungrounded `v14+` panel reviews without breaking `v7–v13` fixtures?
- adjacent contracts: `platform/host-runtime`, `artifacts/expert-panel`
- evidence seam: `tests/lib/run/posture.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/gates/artifact-gates.spec.ts`
- not in scope: `rerun` snapshots, `bsim diff`, `gates/sources.ts`, subagent `SKILL.md`
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/posture.ts` + `packages/bizsim-pack/src/lib/gates/panel.ts`
- discovery entry: `webEgressDecision` / `bsim research` / `bsim check --gate panel`
- earliest capture layer: in-process Vitest (`posture.spec.ts`, `egress.spec.ts`, `artifact-gates.spec.ts`) and CLI e2e (`research.e2e.ts`)
