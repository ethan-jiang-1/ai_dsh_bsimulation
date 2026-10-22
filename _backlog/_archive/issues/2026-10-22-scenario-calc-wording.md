# Issue: the scenario spec names a module that does not exist

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`openspec/specs/scenario-model/spec.md` requires numeric outputs to come from
`src/lib/calc` or an explicit formula, but no `src/lib/calc` module exists. The
“or an explicit formula” clause keeps the requirement satisfiable, but the named
path sends a fresh agent looking for a module that was never built.

Expected: the requirement says “a deterministic calculator (when one exists) or
an explicit formula”, so it states the current capability without naming a
phantom path.

## 当前情况

- `openspec/specs/scenario-model/spec.md:23` names `src/lib/calc`.
- `docs/design/30-simulation-method.md` already says “`src/lib/calc`, planned”.
- No `src/lib/calc` file exists; the scenario gate checks formula and `B-*`
  refs, not arithmetic.

## 未决问题

- Should the calculator be built instead? (Not now: this is a contract text
  correction; a calculator would be its own capability change.)
- Does removing the path weaken the “no invented numbers” rule? (No: the
  requirement still demands a deterministic source or an explicit formula.)

## 下一步

One `scenario-model` change: modify the “Derived metrics are computed, not
narrated” requirement to drop the phantom path, keep the `derived_metric`
schema and the scenario gate. No code change.

## 方案与取舍

- Correct the authority text rather than adding an empty module to match it.
- Keep the scenario gate as is; it already enforces formula + `B-*` presence.

## 验收标准

- The scenario spec no longer names `src/lib/calc`.
- The requirement still requires `derived_metric` rows with `formula_ref` and
  `input_basis_refs`.
- `openspec validate --strict`, `pnpm verify`, `pnpm test` green.

## Change map

- change_count: 1
- changes: scenario-calc-wording
- why_this_many: one capability, one requirement, one landing.
- not_split_because: no second capability; no code.
- landing_order: 1/1

## 落地关联

- change: scenario-calc-wording
  (archived as `2026-10-22-scenario-calc-wording`)
- evidence: `tests/contracts/authority.test.mjs` phantom-path test red then
  green; `pnpm test` 62/62; `pnpm verify` 9/9; `openspec validate --strict`
- audit: `_backlog/research/2026-10-22-repo-hygiene-audit.md` finding D4
