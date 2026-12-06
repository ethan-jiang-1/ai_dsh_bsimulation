# Tasks: desk-native-purification

## 1. Bundle purification & compact usage defaults

- [ ] 1.1 Update contract tests `tests/contracts/dsh-bundle-composition.spec.mjs` and `tests/contracts/transcript-detail-default.spec.mjs` first (red before implementation) to assert `ui-chat.config` declares both `transcriptView: compact` and `performanceUsage: compact`, all 25 hidden host chrome rows (7 existing + 18 new) are `disabled: true` with zero unmatched warnings, required BizSim runtime/delivery rows (`permission`, `goal`, `goal-round-driver`, `shortcuts`, `ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`, `ui-user-questions`, `ui-subagent`) stay enabled, and user profile patches override both `performanceUsage` and newly disabled rows
- [ ] 1.2 Update `packages/bizsim-pack/cordis.patch.yml` with `performanceUsage: compact` under `ui-chat` and the 18 declarative `disabled: true` rows
- [ ] 1.3 Update `checks/release/profile-smoke.mjs` (verify `performanceUsage: compact` in standalone smoke and user override in shared smoke), re-record `snapshots/surface/assembled.json` via `pnpm surface:record`, and update `docs/distribution/pack-conformance.md` and `packages/bizsim-pack/README.md`

## 2. Sighting

- [ ] 2.1 Real entry: run `dsh --profile bizsim --dump-config` (via `profile-smoke.mjs`) and real filtered-roster `TestClient` (`pnpm test:client:whole`) proving zero activation warnings, zero broken `inject` deps, and exact composed defaults
- [ ] 2.2 Falsifier: temporarily remove `performanceUsage: compact` or one of the 18 disabled rows from `packages/bizsim-pack/cordis.patch.yml`; confirm `transcript-detail-default.spec.mjs` / `dsh-bundle-composition.spec.mjs` turns RED; restore and confirm GREEN

## Delivery Record

- 外部行为: （开卡提案阶段）`dsh --profile bizsim` 默认设置 `ui-chat.config.performanceUsage: compact` 并声明式禁用 18 项非商业纯 UI/开发者插件（合计 25 项隐藏 Chrome），同时完整保留 `permission`、`goal`/`goal-round-driver`、`shortcuts`、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`、`ui-user-questions`、`ui-subagent` 与用户 profile patch 覆写能力
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `checks/release/profile-smoke.mjs`, `snapshots/surface/assembled.json`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition / whole-client activation drift
- 选层理由: Real `applyEntryPatches` over `vendor/dsh` `base` + `web-app` bundles, real upstream `@deepseek-ai/dsh-client-ui-chat` `Config` import, real filtered-roster `TestClient` (`dsh-whole-client.vitest.ts`), and clean-profile `profile-smoke.mjs` directly observe every patch target and client `inject` dependency without launching a live model
- 台阶: 2
- 实际跑了什么: `pnpm openspec:check`（开卡形态校验；代码落地后补齐实测数据）
- 证据坐标: `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`
- 先红检查: 待写入红灯契约测试并采集改动前失败结果
- 未执行的检查: `pnpm test`, `pnpm test:client:whole`, `pnpm surface:record`, `pnpm verify --strict-warnings`（提案刚开立，尚未开始实施）

## Deviation Register

- none: scoped strictly to Change 1 (`desk-native-purification`, `1/3`) platform bundle composition defaults and declarative UI chrome disables
