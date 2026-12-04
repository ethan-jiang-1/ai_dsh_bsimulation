# Proposal: fix-panel-gate-consistency

## Why

Two bugs in `packages/bizsim-pack/src/lib/gates/panel.mjs` violate `artifacts/expert-panel::The chair preserves dissent` by misclassifying valid unanimous panels:
1. `checkChairConsistency` deduplicates raw verdict strings (`support` vs `strong_support`, `oppose` vs `strong_oppose`) instead of polarity buckets via `panelVerdictClass`, falsely forcing split consensus and fabricated dissent (`BUG-463`).
2. `UNANIMOUS_AGREEMENT.oppose.contradict` / `strong_oppose.contradict` uses a fixed negative lookbehind `(?<!不|无|无人|没有|非)(?:支持|赞成|通过|同意)`, causing false rejections on valid Chinese unanimous-oppose phrases with quantifiers/modifiers between the negation and verb (e.g. `没有任何席位支持`, `无一支持`, `并不赞成`) (`BUG-464`).

## 可观察断言

- 入口: `checkPanel(runDir)` / `bsim check --gate panel`
- 看到: Panels combining `support` + `strong_support` (or `oppose` + `strong_oppose`) match unanimous consensus via `panelVerdictClass`, and unanimous `oppose` accepts negated Chinese support phrases (`没有任何席位支持该方案`, `无一支持`, `并不赞成`) while still rejecting unnegated contradictions (`全部反对，仅某席位支持`).
- 反例: reverting polarity bucketing or clause-level Chinese negation scope makes `tests/lib/gates/gates.spec.mjs` fail red.

## What Changes

- Group verdict values by `panelVerdictClass` inside `checkChairConsistency` in `packages/bizsim-pack/src/lib/gates/panel.mjs` when determining unanimous camp vs cross-camp split.
- Replace fixed-width lookbehind contradiction scanning on unanimous `oppose` / `strong_oppose` with clause-scoped negation check `hasUnnegatedChineseSupport`.
- Add two regression tests in `tests/lib/gates/gates.spec.mjs`.
- 明确不做：不改变跨阵营分歧（`support`+`conditional`、`support`+`oppose`）的强制 split 要求，不改变真实矛盾表述的拒绝逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- Compatibility: backward-compatible across all existing grammar corpus and bilingual panel tests.
- Acceptance: `tests/lib/gates/gates.spec.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/lib/gates/bilingual-gates.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-463-panel-gate-treats-support-and-strong-support-as-split`
- change_count: 1
- this_change: none
- carried_issues: `BUG-464-panel-gate-oppose-false-contradiction-on-negated-chinese`
- why_this_many: Both bugs are inside `checkChairConsistency` / `matchesUnanimousVerdict` in `packages/bizsim-pack/src/lib/gates/panel.mjs`.
- not_split_because: One gate function pair governing panel consensus/verdict agreement under `artifacts/expert-panel::The chair preserves dissent`.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- seam: gate
- bounded question: Does `checkPanel` align unanimous camp polarity (`panelVerdictClass`) and clause-scoped Chinese negation accurately without false splits or contradictions?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/process.mjs`
- evidence seam: `tests/lib/gates/gates.spec.mjs`
- not in scope: verdict schema validation, rubric gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/artifacts/expert-panel/spec.md`
- discovery entry: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- earliest capture layer: `tests/lib/gates/gates.spec.mjs`
