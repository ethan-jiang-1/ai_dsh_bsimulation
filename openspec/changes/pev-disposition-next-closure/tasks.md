# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the red regression `tests/lib/gates/artifact-gates.spec.mjs :: pev gate still requires DISPOSITION.md ## Next when Disposition table is absent` and observe RED (no `## Next` error)
- [x] 1.2 Split `checkDispositionRows` out of `checkDispositions` and run the `## Next` rule unconditionally in `packages/bizsim-pack/src/lib/gates/pev.mjs`
- [x] 1.3 Re-run the PEV suites and record the new test count in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'pev')` on a `stress_test` lane with `validation_verdict: fail`, no findings, and a placeholder `DISPOSITION.md`
- [x] 2.2 Falsifier: move the `## Next` rule back below the early return; the named regression goes red

## Delivery Record

- 外部行为: PEV 门禁现在无条件要求 `pev/<lane>/iter-<n>/DISPOSITION.md` 有非空 `## Next`（非 pass 裁决还须命名 repair/escalate/block/human_review）；无处置表且无发现项时不再提前返回跳过该规则；有合法处置表时行校验与既有裁决不变。
- 影响面: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/pev-contract.e2e.mjs` (46/46), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`
- 先红检查: 新回归在修复前失败（缺少 `DISPOSITION.md has no ## Next`），修复后 46/46 通过
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-252` within the PEV next-step contract
