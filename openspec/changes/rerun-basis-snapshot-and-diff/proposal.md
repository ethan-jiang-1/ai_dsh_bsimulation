# Proposal: rerun-basis-snapshot-and-diff

## Why

`bsim rerun` (`commands/rerun.ts`) omits `basis/` from `ARCHIVE_DIRS`, so updating assumptions in a new iteration overwrites the prior iteration's `B-*` values with no deterministic way to diff what changed across rounds. Separately, `v14+` `gates/sources.ts` does not enforce `evidence: bp_only` against `kind: 'url'` sources, and `panel-review`/`pev-validate` subagent skills lack a body reminder to keep natural-language fields in the case delivery language (`T-036`).

## 可观察断言

- 入口: `bsim rerun`, `bsim diff <run> [--from <n>] [--to <n>] [--json]`, `bsim check --gate sources` (`v14+`), and `panel-review`/`pev-validate` `SKILL.md`.
- 看到: `bsim rerun` atomically snapshots `basis/{basis,sources}.json` into `history/iter-<n>/basis/` (leaving live `basis/` intact and rolling back on failure/symlink); `bsim diff` reports `B-*`, metric, panel verdict, and `DECISION.json` call changes (degrading gracefully when prior `basis/` is absent); `v14+` `checkSources` rejects `kind: 'url'` under `evidence: bp_only` and corrupt `GOAL.md`; subagent skill bodies reinforce case delivery language.
- 反例: a failed rerun leaves residue in `history/iter-<n>/basis/`, a symlinked `basis/basis.json` escapes snapshot checks, or a `v14` `bp_only` case accepts `kind: 'url'` in `sources.json`.

## What Changes

- Extend `rotateRunIterationDirs` (`src/lib/write.ts`) with optional `options.snapshotFiles` (symlink/escape validation via `assertRealPath`, collision check before move, copy after move, full rollback in `undo()`), and pass `['basis/basis.json', 'basis/sources.json']` from `commands/rerun.ts`.
- Add read-only `packages/bizsim-pack/src/lib/iteration-diff.ts` (`computeIterationDiff`, `formatIterationDiffText`, DTOs) and `packages/bizsim-pack/scripts/bsim/commands/diff.ts` registered in `cli-main.ts`, `scripts/bsim/README.md`, and `src/README.md`.
- Enforce `readEvidencePosture(runDir)` in `gates/sources.ts` strictly on `v14+`: reject `kind: 'url'` under `evidence: bp_only` and fail closed on unreadable `frame/GOAL.md` (`v7–v13` exempt).
- Append 1 concise delivery-language reinforcement line to `presets/panelist/skills/panel-review/SKILL.md` and `presets/validator/skills/pev-validate/SKILL.md` bodies (`T-036`; zero frontmatter or `preset.patch.yml` edits).
- 明确不做：不改 `vendor/dsh/`、不改任何 `preset.patch.yml`（保持 `16,468 / 16,500 B`）、不新增第 33 个 verify 门禁、不改动 `posture.output` 字数。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: atomic `basis/` snapshot on `bsim rerun` plus read-only `bsim diff` iteration comparison.
- `artifacts/basis`: `v14+` `checkSources` rejects `kind: 'url'` under `evidence: bp_only` and fails closed on unreadable `frame/GOAL.md`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/scripts/bsim/commands/diff.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `snapshots/surface/assembled.json`.
- Compatibility: `iteration-diff.ts` gracefully degrades when legacy `history/iter-<n>/basis/` snapshots are missing; `v7–v13` stay exempt from `sources.ts` `bp_only` URL refusal.
- Acceptance: AC3 & AC4 of Issue `04`.

## Decomposition

- source_issue: `2026-12-26-04-runtime-resilience-posture-and-rerun-diff`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Change 3/3 finishes Issue 04 with `rerun` basis snapshotting + `bsim diff`, `v14+` `sources` `bp_only` enforcement, and subagent skill language reinforcement (`R-049`).
- not_split_because: all three close the multi-round traceability and `bp_only`/`zh` posture integrity loop together.
- landing_order: gate-streak-breaker-and-hints → posture-bp-only-and-panel-guard → rerun-basis-snapshot-and-diff

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/iteration-diff.ts` + `packages/bizsim-pack/src/lib/write.ts`
- seam: protocol
- bounded question: how do we preserve prior-iteration `basis/` atomically on rerun, diff iterations deterministically without raw `fs.*`, and enforce `bp_only` at `sources` on `v14+`?
- adjacent contracts: `run/lifecycle`, `artifacts/basis`, `agent/orchestration::User-facing run output follows the case delivery language`
- evidence seam: `tests/lib/run/round2-rerun-transaction.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/gates/sources.spec.ts`, `tests/cli/surface.e2e.ts`
- not in scope: UI Studio diff card (Issue 05 owns UI projection/rendering)
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/iteration-diff.ts` + `packages/bizsim-pack/src/lib/write.ts`
- discovery entry: `bsim rerun` / `bsim diff` / `bsim check --gate sources`
- earliest capture layer: in-process Vitest (`round2-rerun-transaction`, `sources`) + CLI e2e (`failure-rerun`, `surface`)
