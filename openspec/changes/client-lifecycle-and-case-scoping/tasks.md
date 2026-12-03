# Tasks: client-lifecycle-and-case-scoping

## 1. RED Regressions & Implementation

- [x] 1.1 Add 5 RED regression tests across `tests/contracts/cockpit-async-interleaving.spec.mjs` (`BUG-407`, `BUG-408`, `BUG-409`, `BUG-410`) and `tests/contracts/cockpit-expert-onboarding.spec.mjs` (`BUG-412`), observing 5/5 RED before production edits.
- [x] 1.2 Fix `surfaces/brief.mjs` auto-bind deps + bounded `bindRetry` (`BUG-407`) and align `tests/contracts/cockpit-first-screen.spec.mjs`.
- [x] 1.3 Fix `settings.mjs` active/generation guards in `subscribeSettings`, `notifySettings`, retry timers, and `syncSettingsLocale` (`BUG-408`).
- [x] 1.4 Fix `surfaces/actions.mjs` `onStoreReset` + per-sidebar cleanup tracking in `triggerAutoOpenWhenMounted` (`BUG-409`).
- [x] 1.5 Wire `async-guard.mjs` generations into `store.mjs::useCases` and `surfaces/quickstart.mjs::readHostDefaultPreset` (`BUG-410`), and scope `surfaces/doc-actions.mjs::cachedBriefText` strictly by normalized `runRoot` (`BUG-412`).

## 2. Build, Sighting & Closeout

- [x] 2.1 Rebuild `packages/bizsim-pack/client/client.js` (`pnpm build:client`), refresh `checks/test/suite-census.json`, verify 165/165 client contract tests + `pnpm verify:fast` PASS.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 5 cards, verify 5/5 `pnpm backlog:prove-red` RED->GREEN, and complete independent review.

## Delivery Record

- 外部行为: 未绑定会话打开 `Brief` 不再每 2 秒触发全工作区 `POST /bizsim/cases`（被拒绑定仍通过受控 `bindRetry` 重试）；`subscribeSettings` 退订或 `resetSettings()` 后不再唤醒旧监听器；`resetStore()` 立即清理挂起中的 `sidebarRight.mounted` 自动打开订阅与定时器；`useCases` 与 `QuickstartDock` 的在途异步响应在 reset 后静默丢弃；`CaseDocActions` 复制一页纸严格按规范化 `runRoot` 匹配本案缓存，无匹配时不写剪贴板并显示 `docActions.emptyFinal`。
- 影响面: `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`, `checks/test/suite-census.json`, `checks/gates/hygiene.mjs`, `checks/gates/index.mjs`, `tools/dev/README.md`, `tools/dev/acceptance-setup.mjs`, `tools/dev/runtime-clean.mjs`, `tools/evidence/surface.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: client-async-lifecycle / dispose-leak / cross-case-cache-leak (F9a)
- 选层理由: 客户端 hooks 与契约单测直接构造异步交错、退订、`resetStore()`/`resetSettings()`/`resetQuickstartState()` 与多案件 `store` 缓存状态，配合 `client-modules.spec.mjs` 守住 400 行模块预算与 `client.js` 同步构建。
- 台阶: 2
- 实际跑了什么: `pnpm build:client`; `node --test tests/contracts/cockpit-*.spec.mjs tests/contracts/client-*.spec.mjs` (165/165 pass); `pnpm test:census`; `pnpm verify:fast` (21/21 pass); `pnpm backlog:prove-red` on BUG-407/408/409/410/412 (5/5 RED -> GREEN)
- 证据坐标: `tests/contracts/cockpit-async-interleaving.spec.mjs` (`BUG-407`, `BUG-408`, `BUG-409`, `BUG-410`); `tests/contracts/cockpit-expert-onboarding.spec.mjs` (`BUG-412`); `tests/contracts/cockpit-first-screen.spec.mjs`
- 先红检查: 5/5 FAIL before implementation (`casesCount 4 !== 1`, `aCalls 2 !== 1`, `listeners.length 1 !== 0`, `passiveBySession['sess-ghost'] !== null`, `copied ['case-A\nno_go\nCONFIDENTIAL CASE A REASON'] !== []`)
- 未执行的检查: Cluster C7 full `pnpm test:spec` and `pnpm test:bilingual` (run after C7b completes)

## Deviation Register

- Interleaved branch commit `d4fe9a9d` (`2026-12-03-runtime-slot-governance`) landed between `0f674548` and C7a closeout, so `checks/gates/{hygiene,index}.mjs` and `tools/{dev/README.md,dev/acceptance-setup.mjs,dev/runtime-clean.mjs,evidence/surface.mjs}` appear in `0f674548..HEAD` and are listed in `影响面` for gate reconciliation while owned exclusively by `2026-12-03-runtime-slot-governance`. All C7a edits remain scoped to `packages/bizsim-pack/src/client/` and `tests/contracts/`, with all client source modules <= 400 lines and `vendor/dsh` untouched.
