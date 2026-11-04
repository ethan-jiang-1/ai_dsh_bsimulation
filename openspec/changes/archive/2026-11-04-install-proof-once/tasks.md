# Tasks

## 1. Gate proof

- [x] 1.1 `checks/gates/index.mjs`: export `GATE_LIST`; `runAllGates` defaults
  to it — check: gate list still 17 and `verify` runs all.
- [x] 1.2 `tests/contracts/spec-trace.test.mjs`: accept `gate: <name>` and reject
  an unregistered gate; gate proof has a unit check — check: fixture test green.
- [x] 1.3 `docs/spec-trace.md`: two distribution install rows use
  `gate: pack-install` — check: every requirement still has one row.
- [x] 1.4 delete the install gate test — check: `pnpm test` no longer runs the
  real install; `pnpm verify` still does.

## 2. Docs and decision

- [x] 2.1 Remove "test re-runs install" from `tests/README.md`,
  `checks/README.md`, `dev/README.md`, `AGENTS.md`, and guide 67 — check:
  `git grep "install-gate\|install test"` is empty.
- [x] 2.2 D109: install proof is `pack-install`; spec-trace gate proof — check:
  `pnpm verify`.
- [x] 2.3 Full `pnpm test` 985/985 (36.6s) and `pnpm verify` 17 gates (22.8s) green.

## Delivery Record

- 外部行为: 无产品行为；install 只在 `pnpm verify` 的 `pack-install` 真实执行，
  `pnpm test` 不再重跑；spec-trace 支持注册 gate 的 proof。
- 影响面: `checks/gates/index.mjs`、`tests/contracts/spec-trace.test.mjs`、
  `docs/spec-trace.md`、删除一个 install 测试、5 处文档、D109；无产品/schema 变化。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: spec-trace fixture 4/4；`pnpm test` **985/985**（36.6s）；
  `pnpm verify` **17 gates**（22.8s）PASS；`pnpm openspec:check` PASS。
- 未执行的检查: CI 本体未跑；`test:coverage` 在最终 wave 统一跑。

## Deviation Register

- none: gate proof is a registered deterministic gate, not a human reason or a
  file-string match.
