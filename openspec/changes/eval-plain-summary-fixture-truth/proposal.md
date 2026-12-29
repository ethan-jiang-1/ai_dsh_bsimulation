# Proposal: eval-plain-summary-fixture-truth

## Why

In `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`, the user prompt says `"I just dropped our draft deck in the workspace"` while `initialFiles` only supplies `input/BP.md` (3 bullets / 5 lines). In Round-2 live transcripts this fixture mismatch pushed the agent to scan the workspace and spawn a subagent looking for a nonexistent draft deck (Disease-A eval fixture defect).

## 可观察断言

- 入口: `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json` via `pnpm probe:eval -- --track organic --self-check`
- 看到: The `prompt` field explicitly names `input/BP.md` and does not mention `draft deck`, `initialFiles` contains `input/BP.md`, and `legacy` 29 slices keep `PINNED_LEGACY_SHA` byte-identical.
- 反例: Reverting `prompt` to say `"draft deck in the workspace"` or touching `probes/eval/cases/` makes `tests/checks/eval/eval-organic-and-explain.test.ts` fail.

## What Changes

- Align line 10 (`prompt`) of `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json` with its actual `input/BP.md` fixture.
- Add a deterministic fixture-truth regression test in `tests/checks/eval/eval-organic-and-explain.test.ts` verifying the prompt matches `input/BP.md`, avoids `draft deck`, and leaves `legacy` (`29` cases) and `PINNED_LEGACY_SHA` unchanged.
- 明确不做：不修改 `probes/eval/cases/`（legacy 29 条）、不改变 `PINNED_LEGACY_SHA`、不修改 `gold`/`expectedWrites`/`requiredTools`、不宣称真模型提分（无 API Key 记 `BLOCKED`，守死 `R-054`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `_backlog/issues/2026-12-29-round4-lead-deep-typed-tools.md`
- Compatibility: Organic `evalSetSha` updates deterministically because `case.json` prompt changed; legacy `evalSetSha` (`PINNED_LEGACY_SHA`) and all 29 legacy slices remain byte-identical.
- Acceptance: Issue 3 AC1.

## Decomposition

- source_issue: `2026-12-29-round4-lead-deep-typed-tools`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Change 1 isolates the Disease-A eval fixture fix (`skip_specs: true`) before Change 2 lands the dual-capability deep typed host tools contract change.
- not_split_because: One-line prompt fix plus its single deterministic regression test form one atomic unit.
- landing_order: 1) `eval-plain-summary-fixture-truth` → 2) `lead-deep-typed-tools-zero-bash-loop`

## Change Focus

- primary owner: `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`
- seam: tooling
- bounded question: Does `organic-neg-control-plain-summary`'s prompt name the actual fixture file `input/BP.md` without altering legacy slices or spoon-feeding internal bans?
- adjacent contracts: `legacy` eval SHA pin (`PINNED_LEGACY_SHA`), organic negative-control anti-spoon-feeding regex in `eval-organic-and-explain.test.ts`
- evidence seam: `tests/checks/eval/eval-organic-and-explain.test.ts` and `pnpm probe:eval -- --self-check` / `--track organic --self-check`
- not in scope: live model eval (no API key, `BLOCKED` per `R-054`), `typed-tools.ts`, `presets/lead/`, `openspec/triggers.md`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`
- discovery entry: `pnpm probe:eval -- --track organic --self-check`
- earliest capture layer: `tests/checks/eval/eval-organic-and-explain.test.ts`
