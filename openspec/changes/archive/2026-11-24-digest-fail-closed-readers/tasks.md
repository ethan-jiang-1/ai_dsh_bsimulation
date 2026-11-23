# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `bsim digest refuses corrupt state.json and non-object sources.json` in `tests/cli/adversarial-matrix.e2e.mjs` and observe RED
- [x] 1.2 Update `basisDigest` and `canonicalLedger` in `packages/bizsim-pack/src/lib/digest.mjs` to fail closed on corrupt/non-object inputs
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-237-digest-swallows-corrupt-state-and-sources`, re-cut `0.5.6`, and complete independent review

## 2. Sighting

- [x] 2.1 Real entry: `bsim digest <runDir>` against corrupt `state.json` and `null` `basis/sources.json`
- [x] 2.2 Falsifier: reverse patch in `BUG-237` causes the `adversarial-matrix.e2e.mjs` digest regression to fail

## Delivery Record

- 外部行为: `bsim digest` 在 `state.json` 损坏/越界/不可读或 `basis/sources.json` 非对象/损坏时显式报错非零退出；仅 `state.json` 真实缺失（`ENOENT`）时仍保留 `version = 1` 默认值
- 影响面: `packages/bizsim-pack/src/lib/digest.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/adversarial-matrix.e2e.mjs tests/lib/gates/sources.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/run/run.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-237-digest-swallows-corrupt-state-and-sources`
- 证据坐标: `tests/cli/adversarial-matrix.e2e.mjs` :: `bsim digest refuses corrupt state.json and non-object sources.json`
- 先红检查: `node --test --test-name-pattern="bsim digest refuses corrupt state.json and non-object sources.json" tests/cli/adversarial-matrix.e2e.mjs` -> FAIL (expected non-zero, actual exit 0)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-237` in `packages/bizsim-pack/src/lib/digest.mjs`
