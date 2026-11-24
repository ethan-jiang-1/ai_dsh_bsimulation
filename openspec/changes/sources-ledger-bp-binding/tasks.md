# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions to `tests/lib/gates/sources.spec.mjs` (`SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate`; `the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret`) and observe RED (2 failed / 14 passed)
- [x] 1.2 Extract `checkSourceFields` and add `checkBpBinding` in `packages/bizsim-pack/src/lib/gates/sources.mjs`, calling the shared predicate from both views and threading `state` into `checkLedger`
- [x] 1.3 Re-run the sources/artifact suites and record the new test counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(runDir, 'sources')` on a `quick_review` run whose `SRC-1` sha256 is drifted, whose kind is `url`, whose id is renumbered to `SRC-2`, and whose Markdown row claims `nonsense_kind`/`ready_maybe`/`secret`
- [x] 2.2 Falsifier: revert `checkBpBinding` or the Markdown `checkSourceFields` call; the named regression goes red

## Delivery Record

- 外部行为: `bsim check <run> --gate sources` 现在要求 `SRC-1` 存在且 `kind: bp`、`sha256 === state.bp_sha256`（漂移/改名/错 kind 均点名失败），并且对 `BASIS.md ## Sources` 与 `basis/sources.json` 用同一判据校验 `kind`/`readiness`/`sensitivity`/`sha256` 形状与 `secret` 拒绝；两视图一致且合法时继续 PASS。
- 影响面: `packages/bizsim-pack/src/lib/gates/sources.mjs`, `tests/lib/gates/sources.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`（后两项来自本 change 的 release re-cut `0c539646`）
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/sources.spec.mjs` (16/16), `node --test tests/lib/gates/sources.spec.mjs tests/lib/gates/artifact-gates.spec.mjs` (57/57), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/sources.spec.mjs`
- 先红检查: 两个新回归在修复前失败（`SRC-1 ... bp_sha256` 与 `## Sources` 枚举错误均未出现），修复后 16/16 通过
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）
- 审查修正: 独立审查（subagent `920339b5`，APPROVE）指出 `## Sources` 的 SRC-1 sha256 只做形状校验，两视图仍可在 BP 指纹上分歧；已在同一 change 内把 Markdown 的 SRC-1 行绑定到 `state.bp_sha256`，并追加“仅 Markdown 漂移”断言；`tests/hitl/egress.spec.mjs` 与 `tests/lib/gates/did-settlement.e2e.mjs` 实跑 22/22 通过

## Deviation Register

- none: scoped to `BUG-253` and `BUG-256` within the source-ledger binding contract
