# Proposal: session-log-non-object-rows

## Why

- `BUG-241`: `packages/bizsim-pack/src/lib/session-log.mjs` (`forEachSessionEvent`) catches syntax errors on `JSON.parse(line)` and increments `skipped`, but passes parsed non-object JSON values (`null`, primitives, arrays) directly to visitors. Consumers (`summarizeSessionLog`, `sessionTimeline`, `findSessionEvent`) crash with `TypeError: Cannot read properties of null (reading 'type')`.

## 可观察断言

- 入口: `forEachSessionEvent`、`summarizeSessionLog`、`sessionTimeline`、`findSessionEvent`、`readSessionHeader` (`packages/bizsim-pack/src/lib/session-log.mjs`)
- 看到: 当 JSONL 行包含 `null`、`123`、`"text"`、`[]` 等非对象 JSON 时，将其计入 `skipped` / `skippedLines` 并跳过，不抛出 `TypeError`；正常事件仍按序处理。
- 反例: 若移除非对象行守卫，`tests/lib/evidence/session-log.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/lib/session-log.mjs`: reject non-object parsed JSON rows (`!event || typeof event !== 'object' || Array.isArray(event)`) in `forEachSessionEvent` (counting them in `skipped`) and guard `firstSessionEvent` explicitly before dereferencing `event.type`.
- `tests/lib/evidence/session-log.spec.mjs`: add `skips non-object JSONL rows such as null, scalars, and arrays without crashing`.
- 明确不做：不改变合法对象 JSONL 行、`zstd` 多帧解压或空行跳过语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: require streaming session-log readers to skip non-object JSONL rows in `skipped` instead of crashing consumers.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `tests/lib/evidence/session-log.spec.mjs`
- Compatibility: valid `{ type: ... }` event logs behave identically.
- Acceptance: `node --test tests/lib/evidence/session-log.spec.mjs`, `pnpm backlog:prove-red BUG-241-session-log-crashes-on-non-object-jsonl-row`.

## Decomposition

- source_issue: `BUG-241-session-log-crashes-on-non-object-jsonl-row`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix in `session-log.mjs`.
- not_split_because: one card, one streaming parser module.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: protocol
- bounded question: Does `forEachSessionEvent` skip `null`, scalar, and array JSONL lines as `skipped` without passing them to visitors?
- adjacent contracts: `summarizeSessionLog`, `sessionTimeline`, `findSessionEvent`, `firstSessionEvent`.
- evidence seam: `tests/lib/evidence/session-log.spec.mjs`.
- not in scope: CLI JSON object readers (`BUG-236`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `tests/lib/evidence/session-log.spec.mjs`
- earliest capture layer: `tests/lib/evidence/session-log.spec.mjs` (`spec`)
