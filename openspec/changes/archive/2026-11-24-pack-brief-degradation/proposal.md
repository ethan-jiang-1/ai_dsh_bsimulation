# Proposal: pack-brief-degradation

## Why

- `BUG-275`: `renderDecisionPack` only asked `readBrief` (parse + object shape). A brief that violates `validateBrief` — a folded scalar, an empty owner, an unknown recommendation — rendered as a clean page, and a line break inside a scalar injected structure (a heading) into the delivered page.
- Shared contract: the delivery page never carries structure injected from a case scalar; a brief that cannot be rendered safely degrades instead of pretending to be clean.

## 可观察断言

- 入口: `bsim pack <runDir>` / `renderDecisionPack`
- 看到: brief 的任一字符串带换行时页面 `degraded: true`、`errors` 点名 `assessment/DECISION.json`，且注入的标题不出现在页面；其余（合法 brief、legacy、not-ready）分支行为不变。
- 反例: 回退注入守卫或标量折叠，`a brief the gate rejects renders as degraded, never as a clean page` 立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/pack.mjs`: 页面渲染前用 `validateBrief` 找 `single line` 类缺陷，命中即降级；`line()` 对每个值折叠换行并去掉行首块标记。
- `tests/lib/delivery/pack.e2e.mjs`: 一个永久回归（空 owner + 多行标量 + 注入标题）。
- 明确不做：不把 pack 变成第二个 brief 门禁（其它 validate 缺陷仍按原样渲染，页面字段不变）；不改 legacy/not-ready 分支与 `--json` 键。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: the decision page never renders case scalars as structure.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack.mjs`, `tests/lib/delivery/pack.e2e.mjs`
- Compatibility: a legal brief's page bytes are unchanged.
- Acceptance: the delivery/CLI suites, `backlog:prove-red BUG-275`, `verify:fast`.

## Decomposition

- source_issue: `BUG-275-pack-renders-invalid-brief`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one invariant: no scalar starts structure.
- not_split_because: one renderer, one guard.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack.mjs`
- seam: distribution
- bounded question: Can any case scalar inject structure into the delivered page?
- adjacent contracts: `validateBrief`, `readBrief`, `notReadyPage`.
- evidence seam: `tests/lib/delivery/pack.e2e.mjs`
- not in scope: full brief gating at pack time.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack.mjs`
- discovery entry: `tests/lib/delivery/pack.e2e.mjs`
- earliest capture layer: `tests/lib/delivery/pack.e2e.mjs` (`e2e`)
