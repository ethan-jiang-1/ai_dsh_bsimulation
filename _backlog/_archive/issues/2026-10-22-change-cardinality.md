# Issue: Backlog → OpenSpec change cardinality

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

The issue → OpenSpec bridge says a clarified issue becomes a change, but never
says **how many** changes. In practice an agent can over-split by file, layer,
task, or requirement, or under-split unrelated contracts into one unreviewable
change. The method also claimed a `skip_specs: true` proposal field that does
not exist in OpenSpec 1.14.3.

Expected: one issue maps to the **fewest** OpenSpec changes that preserve the
contract; OpenSpec capability boundaries decide; the reason is visible in the
issue and the change.

## 当前情况

- `_backlog/methods/issues-to-openspec.md` has capability selection and change
  authoring, but no cardinality decision.
- `openspec/config.yaml` has no cardinality rule.
- The issue and proposal templates have no change-map/decomposition fields.
- `pnpm verify` does not check that the governance bridge is present.

## 未决问题

- none: the default (1), zero-case (implementation/docs), and split boundaries
  are defined in the implemented method.

## 下一步

Implement the method, mirror it in the entry points, add the process gate, then
archive this issue with `backlog-change-cardinality`.

## 方案与取舍

Default one change. Split only at an independent capability/contract boundary,
an independently landable slice, or a review/approval boundary. Do not split by
file, layer, task, test, owner, or "one requirement per change". A doc-only or
implementation-only issue can use zero changes; if routed through OpenSpec, omit
the delta and archive with `openspec archive --skip-specs`.

## 验收标准

- The method has a concrete 0/1/N decision table, split criteria, and a
  `## Change map` template.
- `AGENTS.md`, `CONTEXT-MAP.md`, `docs/00-index.md`, `docs/guides/60-dev-loop.md`,
  `_backlog/README.md`, and `_backlog/issues/README.md` point to the rule.
- `openspec/config.yaml` states the rule; the proposal template has
  `## Decomposition`.
- `pnpm verify` fails if the method/template/config markers disappear.
- This issue itself has exactly one change and archives cleanly.

## Change map

- change_count: 1
- changes: backlog-change-cardinality
- why_this_many: one process contract owned by OpenSpec Governance; one landing
  (method + entry points + templates + gate + archive)
- not_split_because: no runtime behavior, no second capability, and the parts
  cannot land independently — the gate and templates must agree with the method
  in one reviewed change
- landing_order: 1/1

## 落地关联

- change: backlog-change-cardinality (2026-10-22, archived as `2026-10-22-backlog-change-cardinality`)
