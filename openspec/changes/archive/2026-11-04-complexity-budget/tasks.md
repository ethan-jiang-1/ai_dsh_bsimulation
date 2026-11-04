# Tasks

## 1. Red fixture and gate

- [x] 1.1 `tests/checks/complexity.test.mjs`: a fixture with one function over
  the budget fails; a matching allowlist entry passes; stale/grown/under-max
  entries fail; a nested anonymous function keeps a stable key — check: red
  before the gate, green after.
- [x] 1.2 `checks/gates/complexity.mjs`: parse the product files with the
  TypeScript AST, count own-body decisions, compare to `max` and `allow` — check:
  the real tree first reported the 8 debts; unit tests pass.
- [x] 1.3 `checks/gates/product-files.mjs`: one product file walk shared by
  `complexity` and `static-shapes` — check: both gates use the same list; no
  client file appears.
- [x] 1.4 Register `complexity` in `checks/gates/index.mjs` — check:
  `pnpm verify` runs it.

## 2. Budget and first catch

- [x] 2.1 Run the gate with `allow: {}` and record the 8 real errors before
  writing the budget — check: the Delivery Record names them.
- [x] 2.2 Write `checks/quality/complexity-budget.json` with `max: 40` and the 8
  entries — check: `pnpm verify` green; a fixture over 40 still red.

## 3. Docs and record

- [x] 3.1 `checks/README.md` names the gate, the budget file, and the own-body
  rule — check: `pnpm verify` (`docs-links`, `terms`).
- [x] 3.2 One `docs/decisions.md` row for the budget and its limit — check:
  `pnpm verify`.
- [x] 3.3 Fill the Delivery Record with what actually ran; name unrun checks.

## Delivery Record

- 外部行为: 无产品行为变化；`pnpm verify` 增加 `complexity`，预算与欠债在
  `checks/quality/complexity-budget.json`。
- 影响面: `checks/gates/complexity.mjs`、`product-files.mjs`、
  `checks/quality/complexity-budget.json`、`checks/gates/index.mjs`、
  `static-shapes.mjs` 的重导出、`checks/README.md`、D104；8 个被 allowlist 的
  函数行为不变。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 空 allowlist 首跑在真实树上报 8 条（111/78/57/50/47/46/42/42）；
  `tests/checks/complexity.test.mjs` 7 条全过；`pnpm verify` 17 gates PASS
  （`complexity` 77ms）；`pnpm test` 963/963 pass。
- 未执行的检查: `pnpm test:coverage` 未跑（本 change 不改覆盖范围）；
  `pnpm export-dist` 未跑（无包内容/版本变化）。

## Deviation Register

- whole-subtree → own-body: the first probe folded nested callbacks into their
  parent (`appendDecision` 83). The gate counts each function's own body; the
  callback is the debt. Basis: fixing the parent would not fix the callback.
  Landing place: this change.
