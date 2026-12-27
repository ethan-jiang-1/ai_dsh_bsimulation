# Proposal: write-fence-inline-interpreters-and-readonly-outputs

## Why

An adversarial audit (`BUG-1215`) verified two live bypasses of the monotonic `ctx.tools.guard()` write fence past `R-060`:
1. `READ_ONLY_COMMANDS` in `egress.ts` includes `base64`, `uniq`, `less`, and `more`, but `outputTargetsOf()` and `shell.ts#appendStatementTargets()` omit their output-target flags (`base64 -o`/`--output`, `uniq <in> <out>`, `less`/`more -o`/`-O`/`--log-file`), and `resolvedStatementMatch()` only checks `outputTargetsOf(view)` for `sed`/`perl`/`ruby`. As a result `base64 -D -o state.json`, `base64 -i /tmp/a -o human/ANSWERS.json`, and `base64 -D -o panel/verdicts/cfo.json` pass `ALLOW`.
2. `interpreterStatementWrites()` and `editorVerdict()` still rely on `SCRIPT_WRITE_PRIMITIVE` regex to classify inline interpreter scripts (`node -e`, `python3 -c`, `perl -e`, `ruby -e`), so dynamic string/method concatenation bypasses `ALLOW` — violating `R-060` and diverging from the `BUG-1213` class refusal for interpreter script files.

## 可观察断言

- 入口: `answersWriteDecision` / `evaluateHostToolGuard` (called by DSH `ctx.tools.guard()` for `bash` inside a bound case)
- 看到: Inline/heredoc/stdin/pipe/preload/discovery interpreter invocations (except governed `bsim` CLI and read-only Python modules without write flags or protected targets) and `base64`/`uniq`/`less`/`more` writes to protected or role-owned paths are denied before execution; read-only `base64`, `uniq`, `less`, `python3 -m json.tool`, and `node bin/bsim.mjs` stay allowed.
- 反例: Reverting `egress.ts` / `shell.ts` turns `A40`–`A47` and `inline interpreters and readonly output flags fail closed across platforms` red (`ALLOW` instead of `deny`).

## What Changes

- Unify `perl` and `ruby` under `INTERPRETER_HEADS` and delete `SCRIPT_WRITE_PRIMITIVE` from `egress.ts`, refusing inline/heredoc/stdin/pipe/preload/discovery interpreter calls as a class inside bound cases while keeping governed `bsim` CLI (only without disallowed flags) and read-only Python modules (only without explicit write flags or protected/unresolved targets).
- Export shared `dashOOutputTargets` (for `sort`/`base64`), `uniqOutputTargets`, and `lessOutputTargets` from `packages/bizsim-pack/src/lib/shell.ts`, wire them into `appendReadonlyOutputTargets()` and `egress.ts#outputTargetsOf()`, and hoist `outputTargetsOf(view)` in `resolvedStatementMatch()` to cover all command heads.
- Refuse piped stdin into `INTERPRETER_HEADS` in `shell.ts#pipelinesTouchPath()` except read-only `python`/`python3 -m json.tool` without explicit write flags.
- Update `packages/bizsim-pack/README.md` (`Agent write boundary`) and `openspec/specs/platform/host-runtime/spec.md` (`MODIFIED` requirement clause).
- Expand `tests/hitl/bash-differential.e2e.ts` (`A40`–`A47`, `B14`–`B15`, and cross-platform test) and flip the two inline-interpreter allow assertions in `tests/hitl/write-fence-matrix.spec.ts`.
- 明确不做：Does not alter `host/trace-log.ts` `detectRuntimeToolSmells`, does not add OS-level sandboxing (`R-060` reopen condition), does not change `vendor/dsh`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-runtime`: Clarify that monotonic `ctx.tools.guard()` refuses inline/heredoc/stdin/pipe/preload/discovery interpreter invocations as a class (alongside script files) and resolves `base64`/`uniq`/`less`/`more` output targets across all heads.

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/README.md`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/write-fence-matrix.spec.ts`
- Compatibility: Bound-case shell calls using `python3 -c` or `node -e` are now refused; zero occurrences exist in `presets/`, `scaffold/`, or `probes/eval/cases*`. Benign `python3 -m json.tool`, `uniq <file>`, `base64 <file>`, `less <file>`, and `node bin/bsim.mjs` remain allowed.
- Acceptance: `tests/hitl/` suite, `tests/lib/host/host-role-guards.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `pnpm backlog:prove-red BUG-1215-write-fence-inline-interpreters-and-readonly-outputs`, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `BUG-1215-write-fence-inline-interpreters-and-readonly-outputs`
- change_count: 1
- this_change: `write-fence-inline-interpreters-and-readonly-outputs`
- carried_issues: none
- why_this_many: Single contract family (`host-tool-guard-boundary`: monotonic static shell write fence refusing arbitrary interpreter execution and resolving `READ_ONLY_COMMANDS` output targets).
- not_split_because: Both defects share the same owner (`egress.ts` + `shell.ts`) and the same differential oracle (`tests/hitl/bash-differential.e2e.ts`).
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.ts` + `packages/bizsim-pack/src/lib/shell.ts`
- seam: protocol
- bounded question: Does removing `SCRIPT_WRITE_PRIMITIVE` regex gating and hoisting `outputTargetsOf` with `base64`/`uniq`/`less`/`more` close all verified bypasses without breaking governed CLI or benign reads?
- adjacent contracts: `role-guard.ts` (shares `shellCommandMatchesPath` / `outputTargetsOf`), `carrier-consistency.spec.ts` (model-facing denial reasons)
- evidence seam: `tests/hitl/bash-differential.e2e.ts` (real `/bin/bash -c` SHA-256 oracle + cross-platform unit assertions)
- not in scope: `vendor/dsh`, `trace-log.ts`, non-shell write tools
- triggered policies: openspec/policies/human-decision-boundaries.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.ts` + `packages/bizsim-pack/src/lib/shell.ts`
- discovery entry: `tests/hitl/bash-differential.e2e.ts`
- earliest capture layer: `tests/hitl/bash-differential.e2e.ts` + `tests/hitl/write-fence-matrix.spec.ts`
