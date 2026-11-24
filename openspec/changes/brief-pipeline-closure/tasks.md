# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions to `tests/lib/gates/brief.e2e.mjs` (`validateBrief and checkBrief reject non-object items in against.dissent and against.red_team`; `writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief`) and observe RED (2 failed / 31 passed)
- [x] 1.2 Fix `validateAgainst` in `packages/bizsim-pack/src/lib/brief-core.mjs`, `readRegion`/`renderChange` in `packages/bizsim-pack/src/lib/brief-render.mjs`, export `scanStructure` from `packages/bizsim-pack/src/lib/document.mjs`, catch `GrammarError` in `gates/brief.mjs` and `gates/final.mjs`, and skip non-object rows in `src/client/surfaces/brief.mjs`
- [x] 1.3 Rebuild `packages/bizsim-pack/src/client/client.js`, record the new test counts in `checks/test/suite-census.json`, and add the cockpit regression `the Brief and Decision documents skip non-object against rows instead of crashing`

## 2. Sighting

- [x] 2.1 Real entry: `bsim brief <run> --write` + `runGate(run, 'brief')` against a brief whose `against.dissent` is `[null]` and whose `change[0].variable` is `A | B`
- [x] 2.2 Falsifier: revert `validateAgainst`'s object check, `readRegion`'s structural marker rule, `renderChange`'s escape, or either gate's `try/catch`; the named regression goes red

## Delivery Record

- 外部行为: `bsim brief <run> --write` 现在只接受可渲染的 brief（`against.dissent[]`/`against.red_team[]` 非对象元素在校验期即被命名拒绝），写出的表格单元格把 `|` 转义、换行折叠，因此 `checkBrief`/`checkFinal` 能原样读回；正文行内代码里的 marker 不再被当作区域起点；畸形文档（未闭合围栏/注释）让 `brief`/`final` 门禁返回 `{ ok: false, errors }` 而不是抛出 `GrammarError`；Cockpit 的 Brief/Decision 视图遇到非对象 against 行会跳过而不是崩溃。
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/gates/brief.e2e.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/brief.e2e.mjs` (33/33), `node --test tests/lib/gates/artifact-gates.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/brief-readiness.spec.mjs tests/lib/cockpit/reachability.spec.mjs tests/lib/method/document.spec.mjs` (118/118), `node tools/build/client.mjs`, `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` (`validateBrief and checkBrief reject non-object items in against.dissent and against.red_team`, `writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief`); `tests/contracts/cockpit-documents.spec.mjs` (`the Brief and Decision documents skip non-object against rows instead of crashing`)
- 先红检查: 两个新回归在修复前失败（`against.dissent[0]` 未命名 / `readRegion` 命中行内代码 mention），修复后 33/33 通过
- 未执行的检查: `node checks/test/run.mjs --all`、`node checks/mutants/run.mjs`、`node checks/verify/verify.mjs`（本轮 Wave 5 收尾统一执行）

## Deviation Register

- none: scoped to `BUG-250` and `BUG-251` within the brief-pipeline closure contract
