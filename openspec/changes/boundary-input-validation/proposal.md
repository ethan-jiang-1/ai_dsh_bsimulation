# Proposal: boundary-input-validation

## Why

- `BUG-262`: the settings POST used the *normalizer* as its validator. `normalizeRunSettings` maps an unknown enum to `auto` and forces `v: 1`, so an unknown value was accepted, coerced, and written with `200`.
- `BUG-273`: `assertContainedPath` coerced its target with `String(...)`, so `42` or a `\0`-bearing string became a "path" and failed only at the fs layer.
- Shared contract: an input that crosses a trust boundary is validated before it is normalized or coerced, and the refusal names the field.

## 可观察断言

- 入口: `POST /bizsim/run-settings` 与 `assertContainedPath`
- 看到: 未知 `pace`/`evidence`/`output` 或 `v !== 1` 的 POST 以 400 `invalid-settings-value` 拒绝且不写文件；`assertContainedPath(root, 42)` 与非字符串/NUL 目标抛 `G17 target is not a path`；合法取值与合法路径行为不变。
- 反例: 回退严格校验或非字符串断言，两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/run-settings.mjs`: `validateRunSettingsInput` 拒绝未知枚举与未知 `v`，带 `code`/`field`。
- `packages/bizsim-pack/src/lib/paths.mjs`: `assertContainedPath` 入口断言 string 且无 NUL。
- `packages/bizsim-pack/src/cockpit/{cases,projection}.mjs`: `pendingHitl` 把不可读账本记进调用方的 errors，cases 行仍能具名降级。
- `tests/lib/run/run-settings.spec.mjs`, `tests/lib/run/paths.spec.mjs`: 每卡一个永久回归。
- 明确不做：不改 `GET` 的默认值/`settings-unreadable` 语义、不改 `custom` + 文本规则、不改 G17/G18 的既有文案。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: a settings POST is validated, not normalized.
- `run-protocol`: a path target is a string without NUL.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/run/run-settings.spec.mjs`, `tests/lib/run/paths.spec.mjs`
- Compatibility: legal values/paths unchanged; only out-of-contract input changes.
- Acceptance: the settings/paths/cockpit suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-262-run-settings-post-coerces-bad-values`
- change_count: 1
- this_change: none
- carried_issues: `BUG-273-path-helper-coerces-non-strings`
- why_this_many: one family: a boundary input is validated before it is coerced; 2 cards.
- not_split_because: both are "the helper normalizes instead of refusing", in two entry points fixed together.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`
- seam: protocol
- bounded question: Does every boundary input reject an out-of-contract value with a named field, while legal input is untouched?
- adjacent contracts: `normalizeRunSettings`, `writeRunSettings`, G17/G18.
- evidence seam: `tests/lib/run/run-settings.spec.mjs`, `tests/lib/run/paths.spec.mjs`
- not in scope: the GET semantics, the custom-text rule.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`
- discovery entry: `tests/lib/run/run-settings.spec.mjs`
- earliest capture layer: `tests/lib/run/run-settings.spec.mjs` (`spec`)
