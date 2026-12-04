# Proposal: fix-hitl-answer-integrity

## Why

Two gaps weakened the headless H0 HITL contract in `packages/bizsim-pack/src/hitl/answers.mjs` and `packages/bizsim-pack/src/index.js`: (1) `tools/pre-execute` did not block Lead or agent write/edit/`str_replace_editor`/shell mutations targeting `human/ANSWERS.json`, letting the model forge `operatorSupplied: true` before calling `ask_user_question` (BUG-514); and (2) `readOperatorAnswerBatch` silently filtered out non-string items in `selected`, allowed duplicate labels, and threw uncaught `TypeError` when `question.options` contained non-object items (BUG-488).

## 可观察断言

- 入口: `packages/bizsim-pack/src/index.js` (`tools/pre-execute` 钩子) 与 `packages/bizsim-pack/src/hitl/answers.mjs` (`readOperatorAnswerBatch`)
- 看到: 任何写工具、`str_replace_editor`（非 `view`）或写命令篡改 `human/ANSWERS.json` 均被 `tools/pre-execute` 拒绝；`readOperatorAnswerBatch` 拒绝含非字符串或重复标签的 `selected` 数组与非对象 `question.options` 元素，安全返回 `null`。
- 反例: 若回退写保护或放宽 `selected`/`question.options` 校验，`tests/hitl/hitl.spec.mjs` 对应回归用例立即转红。

## What Changes

- Export `argPathOf` / `argCommandOf` from `packages/bizsim-pack/src/host/trace-log.mjs` and add `answersWriteDecision(runDir, toolName, args)` in `packages/bizsim-pack/src/hitl/egress.mjs` (preserving the pinned export surface of `answers.mjs`), wired before egress checks in `tools/pre-execute` (`packages/bizsim-pack/src/index.js`).
- Reject non-string elements and duplicate labels in `entry.selected`, and validate `isRecord(opt) && typeof opt.label === 'string'` on `question.options` in `readOperatorAnswerBatch` (`packages/bizsim-pack/src/hitl/answers.mjs`).
- 明确不做：不阻止外部操作员预置的 `human/ANSWERS.json` 正常履行 H0 无头确认；不阻止对 `human/ANSWERS.json` 的只读 `str_replace_editor(command='view')`；不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none: existing capability `run/protocol` already owns headless HITL authenticity and fail-closed answer batch validation.

### Modified Capabilities

- none: skip-specs bug-fix hardening HITL write protection & batch validation (`x-conforms-to: run/protocol::Headless HITL answers are run-scoped and fail closed`).

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/trace-log.mjs`
- Compatibility: backward-compatible for valid operator-supplied answer batches and legitimate agent edits elsewhere in the case.
- Acceptance: `tests/hitl/hitl.spec.mjs`, `tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` x2.

## Decomposition

- source_issue: `BUG-514-pre-execute-allows-lead-forge-human-answers-self-approving-h0`
- change_count: 1
- this_change: fix-hitl-answer-integrity
- carried_issues: `BUG-488-hitl-answers-strips-nonstring-allows-dups-crashes-null-option`
- why_this_many: Both enforce the `run/protocol` headless HITL answer integrity contract on `human/ANSWERS.json`.
- not_split_because: Both share `src/hitl/answers.mjs` and `tests/hitl/hitl.spec.mjs` to guarantee HITL answers are authentic and strictly valid.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/index.js`
- seam: gate
- bounded question: Does the host block agent writes to `human/ANSWERS.json` while `readOperatorAnswerBatch` fails closed on non-string, duplicate, or malformed-option batches?
- adjacent contracts: `WRITE_TOOLS`, `SHELL_TOOLS`, `argPathOf`, `argCommandOf` (`packages/bizsim-pack/src/host/trace-log.mjs`), `canonicalPath` (`packages/bizsim-pack/src/lib/paths.mjs`)
- evidence seam: `tests/hitl/hitl.spec.mjs`
- not in scope: restricted-run web/shell egress (`hitl/egress.mjs`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/protocol/spec.md`
- discovery entry: `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/index.js` (`tools/pre-execute`)
- earliest capture layer: `tests/hitl/hitl.spec.mjs`
