# Proposal: eval-oracle-ecg-and-typed-tools-skill-sync

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

1. Empirical inspection of `probes/eval/oracle.ts` (`checkExecutionConsistency` & `selfCheckOracle`) revealed 3 live oracle bugs and a hardcoded ghost formula regex: valid `bizsim_calc` calls trigger False Red under `requireCalcExecution` / formula claim checks; failed `read` (`isError: true`) and failed `bash bsim calc` (`isError: false` with `[exit code: 2]`) still count as valid observations/executions (False Green); explain-only `bizsim_calc({ explain_ref })` passes calc checks; and `SHELL_CALC_RE` hardcodes 6 non-existent formula IDs instead of deriving real `calc.*.v*` and `cf.*.v*` formulas from `SHARED_FORMULAS` / `CASHFLOW_METRIC_LABELS`.
2. Shipped Lead carriers (`presets/lead/preset.patch.yml`, Lead inner-loop skills, and `scaffold/AGENTS.md`) and `probes/eval/cases/` reference `./bin/bsim` CLI exclusively with zero mention of the registered `bizsim_state`, `bizsim_calc`, and `bizsim_check` typed tools, while `snapshots/session/lead-bsim-init/workspace.expected/` also retains stale `0.6.3` pack stamps from `Release 0.6.4` (`e41bfc0a`).

## 可观察断言

- 入口: Shipped `Lead` preset & skills (`basis`, `simulate`, `multi-period-cashflow`, `synthesize`, `deliver`), `scaffold/AGENTS.md`, `snapshots/session/lead-bsim-init/`, and `pnpm probe:eval -- --self-check`.
- 看到: Lead carriers cleanly guide inner-loop `bizsim_state`/`bizsim_calc`/`bizsim_check` usage within resident byte ceilings (`lead <= 6200 B`, `totals <= 16500 B`, `skillCatalog <= 2200 B`), `carrier-consistency.spec.ts` checks typed tool names against `BIZSIM_TYPED_TOOL_NAMES` (excluding workers), `oracle.ts` rejects failed calls/explain-only calls and accepts real `bizsim_calc` calls and SSOT formulas, and all 21 eval slices + snapshots pass.
- 反例: reverting `oracle.ts` ECG filtering or referencing an unregistered `bizsim_foo` tool in a Lead skill (or any `bizsim_*` in a worker skill) fails `tests/checks/eval/oracle-ecg.test.ts` and `tests/contracts/carrier-consistency.spec.ts` immediately.

## What Changes

- Fix `probes/eval/oracle.ts` ECG verification (`!call.result?.isError`, non-explain `bizsim_calc`, SSOT-derived `SHARED_FORMULAS` + `CASHFLOW_METRIC_LABELS` matching `calc.*.v*` & `cf.*.v*`, and expanded `selfCheckOracle()` probes), adding RED->GREEN `tests/checks/eval/oracle-ecg.test.ts`.
- Align `packages/bizsim-pack/presets/lead/preset.patch.yml` (`<= 200 B` delta), Lead skills (`basis`, `simulate`, `multi-period-cashflow`, `synthesize`, `deliver`), and `packages/bizsim-pack/scaffold/AGENTS.md` with `bizsim_state` / `bizsim_calc` / `bizsim_check` for inner-loop read/calc/check alongside `./bin/bsim` CLI for state/phase mutations.
- Extend `tests/contracts/carrier-consistency.spec.ts` to check `BIZSIM_TYPED_TOOL_NAMES` alignment and ban `bizsim_*` mentions in worker skills.
- Add 2 `bizsim_*` eval cases in `probes/eval/cases/` (updating `eval-runner.test.ts` `19 -> 21`), and refresh `snapshots/surface/assembled.json`, `snapshots/session/lead-short/`, and `snapshots/session/lead-bsim-init/workspace.expected/`.
- 明确不做：do not change `CALC_TOOL_PARAMETERS` (`additionalProperties: true`), do not break `explain_ref` returning `explanation: null` in `typed-tools.ts`, do not relax resident preset byte ceilings (`R-015`), and do not touch `vendor/dsh/` (`R-001`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: Align shipped Lead carriers (`preset.patch.yml`, Lead inner-loop skills, and `scaffold/AGENTS.md`) with `bizsim_state`, `bizsim_calc`, and `bizsim_check` typed tools within existing byte ceilings and extend carrier-consistency checks.

## Impact

- Owner files: `docs/engineering/evaluation.md`, `probes/README.md`, `probes/eval/README.md`, `probes/eval/oracle.ts`, `probes/eval/run.ts`, `probes/eval/cases/typed-tools-bizsim-calc-runway/case.json`, `probes/eval/cases/typed-tools-bizsim-check-basis/case.json`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/{basis,simulate,multi-period-cashflow,synthesize,deliver}/SKILL.md`, `packages/bizsim-pack/scaffold/AGENTS.md`, `docs/reference/extension-catalog.generated.md`, `tests/contracts/carrier-consistency.spec.ts`, `tests/checks/eval/oracle-ecg.test.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/README.md`, `snapshots/surface/assembled.json`, `snapshots/session/lead-short/*`, `snapshots/session/lead-bsim-init/workspace.expected/*`.
- Compatibility: `typed-tools.ts` runtime API and `explain_ref` contract stay intact; all existing CLI commands and `--gate` checks remain documented and enforced.
- Acceptance: `tests/checks/eval/oracle-ecg.test.ts` (RED -> GREEN), `carrier-consistency.spec.ts`, `pnpm probe:surface-audit` (`lead <= 6200 B`, `totals <= 16500 B`, `skillCatalog <= 2200 B`), `pnpm build:pack && pnpm verify --strict-warnings && pnpm test:spec && pnpm test:e2e && pnpm test:checks && pnpm test:evidence && pnpm probe:eval -- --self-check` all exit 0.

## Decomposition

- source_issue: `2026-12-14-eval-oracle-ecg-and-typed-tools-skill-sync`
- change_count: 1
- this_change: `eval-oracle-ecg-and-typed-tools-skill-sync`
- carried_issues: none
- why_this_many: One cohesive contract change on `agent/orchestration` aligning shipped Lead carriers with `bizsim_*` typed tools while fixing the eval oracle and refreshing committed snapshots.
- not_split_because: The oracle ECG fix, Lead carrier updates, typed-tool contract checks, snapshot refreshes, and 2 new `bizsim_*` eval cases prove one cohesive typed-tool adoption loop.
- landing_order: 2/4

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: skill
- bounded question: How do shipped Lead carriers guide `bizsim_state`/`bizsim_calc`/`bizsim_check` inner-loop use within `R-015` byte budgets while the repo eval oracle verifies real typed-tool calls without False Reds or False Greens?
- adjacent contracts: `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `probes/eval/oracle.ts`
- evidence seam: Keyless Vitest oracle & carrier specs (`tests/checks/eval/`, `tests/contracts/`), `pnpm probe:eval -- --self-check`, and `tests/evidence/` snapshot replay
- not in scope: modifying `typed-tools.ts` schemas or `explain_ref` semantics, Phase 3 dynamic re-anchor/retry breaker, and Phase 4 mutant expansion
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- discovery entry: `packages/bizsim-pack/scaffold/AGENTS.md`
- earliest capture layer: `tests/checks/eval/oracle-ecg.test.ts` & `tests/contracts/carrier-consistency.spec.ts`
