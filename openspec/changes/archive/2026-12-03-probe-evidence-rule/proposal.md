# Proposal: probe-evidence-rule

## Why

The `prevention-odds` audit found that 11/24 R1 bugs had a passing named check/probe that was blind (`BUG-354`, `BUG-336`), ACs masked blind spots behind `"X or Y"` branches, and `未执行的检查` omitted unrun required suites. Codifying three reviewable rules in our bug-fix method, testing policy, and OpenSpec tasks template stops blind probes and ambiguous closeouts without adding a standing gate.

## 可观察断言

- 入口: `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, 与 `openspec/schemas/bizsim/templates/tasks.md`
- 看到: 三份文档/模板明确写明：① 被引用为证据的探针必须自带 committed known-bad fixture（fix 内新建的探针不得作为该 fix 的唯一端到端证明）；② AC 不得用 `"X or Y"` 把盲区隐藏在分支之间（要求 `"X and Y"`）；③ `未执行的检查` 仅当全部要求套件真实跑过时才可写 `none`，否则必须逐项点名未跑套件。
- 反例: 若检查 `openspec/methods/bug-fix.md`、`docs/engineering/testing.md` 或 `openspec/schemas/bizsim/templates/tasks.md` 找不到上述条款，`pnpm openspec:check` / review checklist 即可拦截。

## What Changes

- `openspec/methods/bug-fix.md`: add Step 8 review guards for probe known-bad fixtures (no self-proving fix-born probes) and AC `"X and Y"` non-masking.
- `docs/engineering/testing.md`: document the probe evidence independence rule (`known-bad` committed fixture) and strict `未执行的检查` reporting rule.
- `openspec/schemas/bizsim/templates/tasks.md`: clarify `未执行的检查:` placeholder guidance (`none` only when all required suites actually ran; otherwise list every unrun required suite explicitly).
- 明确不做：不修改 `packages/bizsim-pack/src/`，不新增门禁文件，不改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`
- Compatibility: process/review rule clarification only
- Acceptance: `pnpm openspec:check`, `pnpm verify:fast`, `tests/contracts/doc-contract.spec.mjs`, `tests/checks/gates/openspec-flow.test.mjs`

## Decomposition

- source_issue: `2026-12-02-defect-family-loop`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 三件独立可验收——规则（docs/方法）、剩余种子（测试资产）、账本（tooling/流程）；F2a/F6 已在 R2 归档。
- not_split_because: 三条证据纪律规则同属本次方法论与模板收口，一起落地可立刻被后续两件（`family-oracle-pilot` 与 `defect-family-ledger`）引用。
- landing_order: probe-evidence-rule -> family-oracle-pilot -> defect-family-ledger

## Change Focus

- primary owner: `openspec/methods/bug-fix.md`
- seam: protocol
- bounded question: 如何在不新增 gate 文件的前提下防止“自证探针”“`or` 掩盖盲区”与“虚假 `未执行: none`”？
- adjacent contracts: `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`
- evidence seam: `pnpm openspec:check` + `pnpm verify:fast` + `tests/contracts/doc-contract.spec.mjs`
- not in scope: `packages/bizsim-pack/src/`, `vendor/dsh`
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/methods/bug-fix.md`
- discovery entry: `openspec/methods/bug-fix.md#step-8--review-and-close`
- earliest capture layer: `pnpm verify:fast` (`docs-links`, `process`, `openspec`)
