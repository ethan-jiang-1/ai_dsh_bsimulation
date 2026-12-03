# Tasks: cockpit-ui-state-routing-and-bilingual-copy

## 1. RED Regressions & Implementation

- [x] 1.1 Add 5 RED regression tests across `tests/contracts/cockpit-client.spec.mjs` (`BUG-352`, `BUG-413`), `tests/contracts/cockpit-studio.spec.mjs` (`BUG-411`), and `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-372`, `BUG-414`), observing 5/5 genuine RED failures before production edits.
- [x] 1.2 Add missing `hitl.*`, `process.minor`/`process.major`, `studio.materiality.*`, and `settings.error` keys in both `dictionaries-zh.mjs` and `dictionaries-en.mjs` within the 400-line budget (`BUG-352`, `BUG-411`, `BUG-413`).
- [x] 1.3 Localize critical gap, materiality, and PEV severity renderings in `surfaces/decision-studio.mjs`, `surfaces/charts.mjs`, and `surfaces/process.mjs` (`BUG-411`), and remove raw `HTTP 500` error string rendering in `ProcessTab`, `SettingsTab`, and `Cases` (`BUG-413`).
- [x] 1.4 Route `surfaces/cases.mjs::CaseDetailPane` through `projectionState(view)` and `p.legacy` (`BUG-372`, `BUG-414`) and widen `cockpit-client.spec.mjs` panel guards.

## 2. Build, Sighting & Closeout

- [x] 2.1 Rebuild `packages/bizsim-pack/client/client.js` (`pnpm build:client`), refresh `checks/test/suite-census.json`, and verify 170/170 client contract tests, 126/126 `pnpm test:bilingual`, and `pnpm verify:fast` PASS.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 5 cards, verify 5/5 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `dictionaries-{zh,en}.mjs` 完整覆盖 `decisions.mjs::DECISION_OPTIONS` 的全部类型与选项键；Decision Studio 关键缺口、`BasisRefChip` 重要度与 Process PEV 严重度在中英文下均本地化显示；`ProcessTab`/`SettingsTab`/`Cases` 在 500 错误下仅显示本地化错误文案而不打印原始 `HTTP 500`；`CaseDetailPane` 通过 `projectionState(view)` 与 `p.legacy` 正确渲染 `brief.legacy`、`brief.error`、`RunSetState` 与 `brief.noCase`。
- 影响面: `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: client-ui-state-routing / bilingual-enum-completeness / raw-http-error-leak (F9b)
- 选层理由: 客户端契约与双语测试直接从 `decisions.mjs` 读取唯一协议枚举并在真实 React hooks 运行时渲染 `CaseDetailPane`/`ProcessTab`/`SettingsTab`/`Cases`/`decisionDocument`/`BasisRefChip`，同步通过 `client-modules.spec.mjs` 与 `pnpm test:bilingual` 守住 400 行模块预算与词典对称性。
- 台阶: 2
- 实际跑了什么: `pnpm build:client`; `node --test tests/contracts/cockpit-*.spec.mjs tests/contracts/client-*.spec.mjs` (170/170 pass); `pnpm test:bilingual` (126/126 pass); `pnpm test:census`; `pnpm verify:fast` (21/21 pass); `pnpm backlog:prove-red` on BUG-352/372/411/413/414 (5/5 RED -> GREEN)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`BUG-352`, `BUG-413`); `tests/contracts/cockpit-studio.spec.mjs` (`BUG-411`); `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-372`, `BUG-414`)
- 先红检查: 5/5 FAIL before implementation (`ZH missing hitl.research_approve`, `ProcessTab (zh) leaked HTTP status: process HTTP 500`, `Decision Studio zh must not render raw (critical)`, `legacy run in CaseDetailPane must render brief.legacy state`, `HTTP 500 must render brief.error`)
- 未执行的检查: Cluster C7 full `pnpm test:spec` (run right after C7b archives)

## Deviation Register

- none: landed as scoped with all client modules <= 400 lines (`dictionaries-zh.mjs`/`dictionaries-en.mjs` = 399, `surfaces/cases.mjs` = 380) and `vendor/dsh` untouched.
