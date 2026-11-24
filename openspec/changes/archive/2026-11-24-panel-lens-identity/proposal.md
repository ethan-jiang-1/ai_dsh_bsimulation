# Proposal: panel-lens-identity

## Why

- `BUG-263`: `checkPanel` counted `*.json` files in `panel/verdicts/` and required three, but a verdict's identity is its `lens`: three files with the same lens passed as a "three-seat panel", and the cockpit `seats` count repeated the same mistake.
- `BUG-264`: `checkVerdict` accepted any non-empty string as `verdict`, while the surfaces bucket on five values (`support|strong_support|conditional|oppose|strong_oppose`) with their own hard-coded lists. An unknown value passed the gate and silently fell into "other".
- Shared contract: a panel seat is its lens (unique, present), and a verdict is one of the five declared values; the gate owns both vocabularies and the surfaces read them.

## 可观察断言

- 入口: `bsim check <run> --gate panel` 与 Cockpit 的可靠性/分布条
- 看到: 三个同 lens（或缺 lens）的 verdict 文件被门禁拒绝并报 `panel needs >=3 distinct lenses; found cfo, cfo, cfo`；`verdict: mostly_yes` 报 `cfo.json: verdict "mostly_yes" is not support|…`；三个不同 lens + 五个合法取值的正常 panel 继续 PASS。
- 反例: 若回退 lens 唯一性或 `PANEL_VERDICTS` 校验，`tests/lib/gates/artifact-gates.spec.mjs` 的两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/panel.mjs`: `lens` 成为必需键，`PANEL_VERDICTS` 成为唯一词汇表并导出，`checkPanel` 按 distinct lens 计数，新增 `panelVerdictClass` 供两个消费方分桶。
- `packages/bizsim-pack/src/cockpit/projection.mjs` / `process.mjs`: 用 `panelVerdictClass` 取代各自硬编码的取值分支。
- `tests/lib/gates/artifact-gates.spec.mjs`, `tests/helpers/bundle/panel.mjs`: 每个 fixture 的 verdict 写入时带上文件名对应的 lens。
- 明确不做：不改 `confidence`/数组字段/kill_criteria 规则，不改 PANEL.md 的四人称一致性规则。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: a panel seat is a distinct lens and a verdict is one of five declared values.
- `cockpit`: the surface buckets a verdict through the gate's vocabulary.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/helpers/bundle/panel.mjs`
- Compatibility: three distinct lenses with legal values keep their verdict; only duplicate/missing lenses and unknown verdicts change.
- Acceptance: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs tests/lib/cockpit/reachability.spec.mjs`, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-263-panel-files-not-distinct-lenses`
- change_count: 1
- this_change: none
- carried_issues: `BUG-264-panel-verdict-vocabulary-unvalidated`
- why_this_many: one contract family: a panel seat's identity is its lens and its verdict is a declared value; 2 cards, one landing.
- not_split_because: both rules live in `checkVerdict`/`checkPanel` and share the vocabulary the surfaces consume.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- seam: gate
- bounded question: Does the panel gate count distinct lenses and reject an out-of-vocabulary verdict, while a three-lens panel with legal values keeps its verdict?
- adjacent contracts: `checkChairConsistency`, cockpit seat/distribution counts.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`
- not in scope: confidence/array rules, PANEL.md prose.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/panel.mjs`
- discovery entry: `tests/lib/gates/artifact-gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/artifact-gates.spec.mjs` (`spec`)
