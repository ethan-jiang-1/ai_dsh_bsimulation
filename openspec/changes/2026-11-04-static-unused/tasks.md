# Tasks

## 1. Flag and fixture

- [x] 1.1 `checks/gates/static-shapes.mjs`: add `--noUnusedLocals` and
  `--noUnusedParameters` to the existing tsc args — check: real product 0.
- [x] 1.2 `tests/checks/static-shapes.test.mjs`: add an unused-const negative
  fixture and keep the clean fixture — check: TS6133 red, clean green.

## 2. Docs and decision

- [x] 2.1 `checks/README.md` names the flags; D110 records the rule — check:
  `pnpm verify`.
- [x] 2.2 Full `pnpm test` 986/986 (30.2s) and `pnpm verify` 17 gates (19.9s) green.

## Delivery Record

- 外部行为: 无产品行为；`static-shapes` 多挡 TS6133/TS6196 未使用名。
- 影响面: `checks/gates/static-shapes.mjs`、其 fixture、`checks/README.md`、
  D110；无产品/schema 变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: static-shapes 6/6；`pnpm test` **986/986**（30.2s）；
  `pnpm verify` **17 gates**（19.9s）PASS；`pnpm openspec:check` PASS。
- 未执行的检查: `test:coverage` 在最终 wave 统一跑；CI 未跑。

## Deviation Register

- none: flags ride the existing tsc run; no new gate or dependency.
