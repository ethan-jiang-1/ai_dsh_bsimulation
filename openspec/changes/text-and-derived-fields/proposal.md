# Proposal: text-and-derived-fields

## Why

- `BUG-259`: `validateBrief` accepted any string, including one carrying `\n`; the renderer then wrote a bullet/table line break into the marked region, so the brief's own grammar (and the gate that reads it) broke.
- `BUG-270`: `compassErrors` compared seven derived fields but never the `## Question` section or the `posture` line, and `compassValue` returned the first match, so a repeated field line hid a divergence from every reader.
- Shared contract: a brief scalar is one line, and CURRENT.md is derived from the case — its question, posture, and every field appear exactly once and match.

## 可观察断言

- 入口: `bsim brief <run> --write` 与 `bsim check <run> --gate structure`
- 看到: brief 任一字符串字段含换行时 `validateBrief` 报 `<field>: must be a single line`；CURRENT.md 的字段行重复、`posture` 与 `postureSummary` 不符、或 `## Question` 与 `readQuestionSafe` 不符时 structure 门禁失败并点名；正常案例不变。
- 反例: 回退标量单行校验或 compass 的三条新规则，对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/brief-core.mjs`: `checkScalarLines` 递归拒绝带 CR/LF 的字符串字段并具名。
- `packages/bizsim-pack/src/lib/gates/structure.mjs`: `compassErrors` 增加重复字段、posture、Question 三条校验；`checkStructure` 的必需项区分"文件"与两个按契约是目录的路径。
- `tests/lib/gates/brief.e2e.mjs`, `tests/lib/run/state.e2e.mjs`: 每卡一个永久回归。
- 明确不做：不改 brief 的渲染字节、不改 compass 生成器、不改 `postureSummary`/`readQuestionSafe` 的语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `decision-brief`: a brief scalar is a single line.
- `run-gates`: CURRENT.md's derived fields, question, and posture are verified.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `tests/lib/gates/brief.e2e.mjs`, `tests/lib/run/state.e2e.mjs`
- Compatibility: single-line briefs and a freshly derived compass are unchanged.
- Acceptance: the brief/state/navigation suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-259-brief-scalar-newline-corrupts-render`
- change_count: 1
- this_change: none
- carried_issues: `BUG-270-compass-question-and-posture-unverified`
- why_this_many: one family: a derived/composed text field must be one line and must match the case; 2 cards.
- not_split_because: both are "a text value the writer composes from the case must be single-line and verified against its source".
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`
- seam: gate
- bounded question: Is every composed text field single-line and verified against its source?
- adjacent contracts: `renderBriefText`, `deriveCompass`, `postureSummary`, `readQuestionSafe`.
- evidence seam: `tests/lib/gates/brief.e2e.mjs`, `tests/lib/run/state.e2e.mjs`
- not in scope: rendering bytes, the compass writer.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`
- discovery entry: `tests/lib/run/state.e2e.mjs`
- earliest capture layer: `tests/lib/gates/brief.e2e.mjs` (`spec`)
