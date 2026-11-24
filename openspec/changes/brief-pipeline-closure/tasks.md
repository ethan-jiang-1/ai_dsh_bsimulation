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
- 影响面: `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/gates/brief.e2e.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L2
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/brief.e2e.mjs` (35/35)，`node --test tests/contracts/cockpit-documents.spec.mjs` (13/13)，`node --test tests/cli/brief.e2e.mjs` (3/3)，`node --test tests/lib/gates/brief.e2e.mjs tests/lib/gates/artifact-gates.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/brief-readiness.spec.mjs tests/lib/cockpit/reachability.spec.mjs tests/lib/method/document.spec.mjs` (120/120)，`node tools/build/client.mjs`，`node checks/test/census.mjs`，完整 `node checks/verify/verify.mjs`（21 门禁，含 pack-artifact / pack-install）
- 证据坐标: `tests/lib/gates/brief.e2e.mjs` (`validateBrief and checkBrief reject non-object items in against.dissent and against.red_team`, `writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief`); `tests/contracts/cockpit-documents.spec.mjs` (`the Brief and Decision documents skip non-object against rows instead of crashing`)
- 先红检查: 两个新回归在修复前失败（`against.dissent[0]` 未命名 / `readRegion` 命中行内代码 mention），修复后通过；独立审查（subagent `8d77bf23`）发现的 `checkFinal` 未捕获 `regionDigest` 的 blocker 以 `the final gate returns an error row for a malformed region body instead of throwing` 先红后修复
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）

## Deviation Register

- review-round 1 (subagent `8d77bf23`, CHANGES-REQUIRED): `checkFinal` 把 `regionDigest(text)` 留在 `try` 之外，区域正文 G11 时仍抛 `GrammarError`；已在同一 change 内修复并补 `tests/lib/gates/brief.e2e.mjs :: the final gate returns an error row for a malformed region body instead of throwing`，同时修 BOM 偏移与 `FINAL:` 字符串耦合；未扩到 `checkFinal` 其余 `parseDocument` 调用（`final.mjs` 的 DECISIONS.md 读取），属另一契约
