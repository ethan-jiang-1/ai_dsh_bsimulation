# Proposal: agent-projection-levers

## Why

Five deterministic copy-bound workflows are still left to the model during a simulation run (`SRC-1` and ingest blind-spot seeding, `## Derived Metrics` / `## Scenario Matrix` projection, mechanical header/digest/iteration/round prefill across `assessment`/`pev`/`candidate`/`final`, blind `panel/brief.md` and `panel/PANEL.md` tallying, and `bsim init` reading workspace `_run-settings.json` plus `FINAL.md` mechanical section sync). In addition, `./bin/bsim check` lacks `--json` parity with `bizsim_check` (`deriveGateHints()` and stable `BIZSIM_ERROR_CODES` error codes).

## 可观察断言

- 入口: `./bin/bsim check <run> --gate <name> --json`、`./bin/bsim basis <run> --seed-sources`、`./bin/bsim calc <run> --project`、`./bin/bsim scaffold <assessment|pev|candidate|final> <run>`、`./bin/bsim panel <brief|tally> <run>`、`./bin/bsim init`（省略 `--type`）、`./bin/bsim brief <run> --sync-final`
- 看到: `check --json` 与 `bizsim_check` 输出同源 `hints[]` 与稳定 `BIZSIM_GATE_FAILED` 错误码；5 个杠杆在锁内原子且幂等地只投影机械段/字段并保留正文与判断列
- 反例: 破坏 `SRC-1` 哈希、损坏 `model.json`、在 H2 前调 `scaffold final --write`、传入 `--iter 4` 或 `<3` 个 panel verdicts 时返回非零退出码及 `BIZSIM_PROJECTION_INVALID`；若 `check --json` 绕过 `deriveGateHints()` 则 `tests/cli/check-json-hints.e2e.ts` 转红

## What Changes

- Add `BIZSIM_ERROR_CODES.GATE_FAILED` and `BIZSIM_ERROR_CODES.PROJECTION_INVALID` in `src/shared/contracts.ts`.
- Add `--json` to `bsim check` reusing `deriveGateHints()` from `src/lib/gate-hints.ts` while preserving default human output and `logs/checks.md` failure audit rows.
- Add 5 idempotent, locked (`withGuardedCaseLock`), atomic, section-scoped projection/scaffold levers on existing `bsim` binary (zero new CLI binary, zero new gate):
  1. `bsim basis <runDir> --seed-sources [--write] [--json]` (`src/lib/basis-render.ts` reusing `gates/sources.ts` + `shared/ingest-contract.ts`)
  2. `bsim calc <runDir> [--project] [--json]` (`src/lib/scenario-render.ts` reusing `methods/what-if.ts` `V6_DERIVED_COLUMNS`)
  3. `bsim scaffold <assessment|pev|candidate|final> <runDir> ... [--write] [--json]` (`src/lib/scaffold.ts` reusing `digest.ts` + `decisions.ts`)
  4. `bsim panel <brief|tally> <runDir> [--write] [--json]` (`src/lib/panel-render.ts` reusing `gates/panel.ts` `findBriefAnchoringErrors` + `PANEL_VERDICTS` + `panelVerdictClass`)
  5. `bsim init` reading workspace `_run-settings.json` `pace` when `--type` is omitted (`run-settings.ts`), and `bsim brief <runDir> --sync-final [--write] [--json]` (`src/lib/brief-render.ts` reusing `decisions.ts:FINAL_OUTCOME_BY_DISPOSITION` + `scenario-render.ts:renderScenarioSummaryTable`).
- Add concise 1-line CLI pointers in Lead skills (`basis`, `simulate`, `synthesize`, `deliver`) without altering `start/SKILL.md`, `preset.patch.yml`, or `scaffold/`.
- 明确不做：不新增第 33 道门禁，不新增 CLI 二进制，不改 `vendor/dsh/`，不改受保护的 `role-guard.ts` / `PROTECTED_WRITE_FILES` / `EXECUTE.md` 退役或 H1 冻结（留给 3/3 `subagent-receipts-and-h1-guard`），不在本 change 拆分 `COMMUNICATION.md`/`OPERATIONS.md` 或改 `panelist` 配额（留给 2/3 `agent-surface-budget`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: extend `bsim check` requirement with `--json` parity (`deriveGateHints()`, `parts[]`, `digest`, `BIZSIM_ERROR_CODES.GATE_FAILED`) while preserving human default output and failure audit semantics.
- `agent/orchestration`: add requirement governing the five deterministic, idempotent, locked, section-scoped `bsim` projection and scaffold levers.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/{basis-render,scenario-render,scaffold,panel-render,brief-render,brief,decisions}.ts`, `packages/bizsim-pack/src/lib/gates/{final,panel,sources}.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/scripts/bsim/{args,cli-main,README}.ts|md`, `packages/bizsim-pack/scripts/bsim/commands/{check,basis,calc,brief,lifecycle,scaffold,panel}.ts`, `packages/bizsim-pack/presets/lead/skills/{basis,simulate,synthesize,deliver}/SKILL.md`.
- Compatibility: `v7..v14` compatibility preserved (R-028); `snapshots/session/lead-bsim-init/` and `snapshots/session/lead-short/` stay intact because `scaffold/` and `preset.patch.yml` are untouched and `bsim init --type` keeps identical output.
- Acceptance: `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/cli/command-matrix.spec.ts`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/contracts/{preset-instruction-truth,doc-structure,spec-trace,surface,tool-parity,module-surface}.spec.ts`, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`, `pnpm probe:surface-audit`.

## Decomposition

- source_issue: `2026-12-27-shape-agent-delivery`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 3 independent contract surfaces per design doc: `agent-projection-levers` (bsim levers + check --json), `agent-surface-budget` (surface-source ceilings + doc split + panelist quota), and `subagent-receipts-and-h1-guard` (protected receipts/journal/H1 guard).
- not_split_because: All 5 levers and `check --json` belong to the same deterministic CLI-side copy-elimination contract inside one change envelope (2 capabilities, 2 delta requirements).
- landing_order: `agent-projection-levers` -> `agent-surface-budget` -> `subagent-receipts-and-h1-guard`

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/` + `packages/bizsim-pack/src/lib/`
- seam: gate
- bounded question: Can `bsim` absorb the 5 deterministic copy-bound workflows and achieve `check --json` parity with `bizsim_check` without duplicating hint/enum/formula owners, adding a CLI binary or 33rd gate, or breaking `v7..v14` / session snapshots?
- adjacent contracts: `run/protocol` (single `state.json` writer, `withGuardedCaseLock`), `artifacts/grammar` (G1-G21 `document.ts` + G17-G20 `write.ts`), `agent/orchestration` (surface ceilings)
- evidence seam: `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `tests/cli/command-matrix.spec.ts`, `tests/cli/adversarial-matrix.e2e.ts`
- not in scope: `role-guard.ts`, `PROTECTED_WRITE_FILES`, `bsim journal`, `COMMUNICATION.md`/`OPERATIONS.md` split, `panelist` quota removal, `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/agent-projection-levers/`
- discovery entry: `packages/bizsim-pack/scripts/bsim/cli-main.ts`
- earliest capture layer: `tests/cli/check-json-hints.e2e.ts` + `tests/cli/projection-levers.e2e.ts`
