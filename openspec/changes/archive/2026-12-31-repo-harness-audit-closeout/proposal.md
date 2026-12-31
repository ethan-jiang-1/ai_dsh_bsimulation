# Proposal: repo-harness-audit-closeout

## Why

A read-only audit on 2026-12-31 found two connected trust-boundary holes. The Lead's default `tool-bash` surface treats `python3 -m` modules as read-only: `pydoc` imports a workspace `.py` and runs top-level code, while a local `json.py`, `PYTHONPATH`, or `sitecustomize.py` can run before `json.tool`; `xargs` and `env -S` wrappers reach the same module loader. T-037 remains active because the same shell parser is still the default Lead path: `host-grammar-parsegap` has recurred for four rounds. A small README count drift (26 vs 28 hidden rows) is included because it is a verified single-owner fact.

The audit also flagged `RunState` `closed + draft_by_agent` as an illegal pair. Re-reading the round-9 design shows that state is a documented legacy repair contract: `bsim advance --to closed` normalizes it, and navigation no longer calls it deliverable. This change withdraws that finding and preserves the repair path; it rejects no legacy state.

## 可观察断言

- 入口: a bound BizSim Lead's `bash` tool call, `bsim` state writes, and the shipped pack README.
- 看到: direct and named-common-carrier Python `-m` module invocations fail before execution with `BIZSIM_SHELL_INTERPRETER_DENIED`; the one change closes the verified audit gaps with red→green tests.
- 反例: restoring `READ_ONLY_PYTHON_MODULES` or adding `pydoc` back to an allowlist makes the host-guard suite red; the README count is checked against the enumerated rows; a fresh live shell path to T-037 would contradict the migration claim.

## What Changes

- Refuse Python `-m` module loading as code loading; remove the module-name allowlist and return a coded, actionable denial. Cover `pydoc`, local module shadowing, `-I -S`, `PYTHONPATH` startup hooks, `xargs`, and `env -S`. This is not a proof for arbitrary shell carrier syntax; T-037 remains the structural removal of the Lead shell surface.
- Execute T-037 only when its active trigger is actually satisfied: run the credentialed repeat ≥3 live organic + legacy comparison, then remove Lead `tool-bash` and retire the Bash simulator; record `BLOCKED` if credentials or parity are absent.
- Correct the single-source README hidden-row count from 28 to 26.
- 明确不做：no vendor/dsh edits, no third-party runtime dependencies, no prose-only rule, no second state writer, no broad shell-grammar sampling, no new independent gate.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: Python `-m` is a denied code-loading class, not a read-only module exception.

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, host tests, `packages/bizsim-pack/README.md`.
- Compatibility: Python `-m json.tool` callers fail closed and must use the read tool or a typed tool; the documented legacy `closed + draft_by_agent` repair path stays accepted; supported schema range stays v11..v14.
- Acceptance: targeted host suites, typecheck, `pnpm verify`, `pnpm test`, `pnpm test:mutants`, pack-install; T-037 additionally needs the live evaluator's pinned model/pack/eval-SHA evidence.

## Decomposition

- source_issue: `2026-12-31-repo-harness-audit-closeout`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: these findings all repair one trust boundary around the default Lead path, from the Python module allowlist through the shell tool surface that carries it; splitting the security patch from the T-037 retirement would leave an intermediate bypass
- not_split_because: the class refusal and the retirement trigger must be reviewed together so the next narrow patch cannot just restore one allowlist
- landing_order: repo-harness-audit-closeout

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts`
- seam: protocol
- bounded question: can a bound Lead execute code outside the declared shell boundary without a red gate?
- adjacent contracts: `platform/host-runtime` default-deny shell boundary; T-037's live-eval gate.
- evidence seam: `tests/hitl/egress.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `probes/eval` self-check/live report.
- not in scope: unrelated UI, unrelated prompt slimming, vendor changes, broad test deletion unrelated to the retired shell path.
- triggered policies: `R-019`, `R-023`, `R-054`, `R-060`; active `T-037` and upstream `T-032`.

## Approval

- none: not a protected surface; the state finding was withdrawn and this change keeps the legacy repair contract

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts` for the code-loading denial.
- discovery entry: `README.md`, `docs/engineering/evaluation.md`, `packages/bizsim-pack/README.md`.
- earliest capture layer: host guard unit tests + state E2E type/validator test; T-037 stays at the existing live-eval trigger.
