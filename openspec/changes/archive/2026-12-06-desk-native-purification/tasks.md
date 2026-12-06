# Tasks: desk-native-purification

## 1. Bundle purification & compact usage defaults

- [x] 1.1 Update contract tests `tests/contracts/dsh-bundle-composition.spec.mjs` and `tests/contracts/transcript-detail-default.spec.mjs` first (red before implementation) to assert `ui-chat.config` declares both `transcriptView: compact` and `performanceUsage: compact`, all 25 hidden host chrome rows (7 existing + 18 new) are `disabled: true` with zero unmatched warnings, required BizSim runtime/delivery rows (`permission`, `goal`, `goal-round-driver`, `shortcuts`, `ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`, `ui-user-questions`, `ui-subagent`) stay enabled, and user profile patches override both `performanceUsage` and newly disabled rows
- [x] 1.2 Update `packages/bizsim-pack/cordis.patch.yml` with `performanceUsage: compact` under `ui-chat` and the 18 declarative `disabled: true` rows
- [x] 1.3 Update `checks/release/profile-smoke.mjs` (verify `performanceUsage: compact` in standalone smoke), `tests/contracts/dsh-whole-client.vitest.ts` (assert all disabled/kept client packages on the purified 46-plugin roster), `docs/distribution/pack-conformance.md`, and `packages/bizsim-pack/README.md` (verified `pnpm surface:record` confirmed `snapshots/surface/assembled.json` unchanged at 197 rows)

## 2. Sighting

- [x] 2.1 Real entry: `node checks/release/profile-smoke.mjs --record-surface` installed the real tarball into clean/shared/standalone profiles, booted DSH Web, and passed all 3 smokes; `pnpm test:client:whole` mounted the real 46-plugin filtered DSH roster in `TestClient` with 6/6 PASS and zero broken `inject` dependencies
- [x] 2.2 Falsifier: prior to editing `packages/bizsim-pack/cordis.patch.yml`, `node --test tests/contracts/dsh-bundle-composition.spec.mjs tests/contracts/transcript-detail-default.spec.mjs` failed 4/7 (`ui-goal` undefined, `performanceUsage` undefined); after applying the patch all 7/7 passed

## Delivery Record

- 外部行为: `dsh --profile bizsim` 默认设置 `ui-chat.config.performanceUsage: compact`（与 `transcriptView: compact` 同层）并声明式禁用 18 项非商业纯 UI/开发者插件（合计 25 项隐藏 Chrome，含 `ui-goal`、`ui-skill`、`ui-sidebar-files` 与 8 项开发者设置页），同时 100% 保留 `permission`、`goal`/`goal-round-driver`、`shortcuts`、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`、`ui-user-questions`、`ui-subagent` 且对用户 profile patch 可覆写
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition / whole-client activation drift
- 选层理由: Real `applyEntryPatches` over `vendor/dsh` `base` + `web-app` bundles, real upstream `@deepseek-ai/dsh-client-ui-chat` `Config` import, real filtered-roster `TestClient` (`dsh-whole-client.vitest.ts`), and clean-profile `profile-smoke.mjs` directly observe every patch target and client `inject` dependency without launching a live model
- 台阶: 2
- 实际跑了什么: `node --test tests/contracts/dsh-bundle-composition.spec.mjs tests/contracts/transcript-detail-default.spec.mjs` (7/7 PASS); `pnpm test:client:whole` (6/6 PASS on real 46-plugin roster); `pnpm surface:record` (profile/shared/standalone smoke PASS, 197 rows); `pnpm test:spec` (118 files, 1240/1240 PASS); `pnpm verify:fast` (21/21 PASS); `pnpm openspec:check` (PASS)
- 证据坐标: `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`
- 先红检查: `node --test tests/contracts/dsh-bundle-composition.spec.mjs tests/contracts/transcript-detail-default.spec.mjs` 改动前实测红灯（4 fail / 3 pass：`ui-goal` 未禁用、`performanceUsage` 未设 `compact`），改完 `cordis.patch.yml` 后 7/7 全绿
- 未执行的检查: none（全量 `pnpm test`、`pnpm test:coverage`、`pnpm verify --strict-warnings` 与 `export-dist` / `test:mutants` 结算随本切片归档及后续切片收口执行）

## Deviation Register

- none: scoped strictly to Change 1 (`desk-native-purification`, `1/3`) platform bundle composition defaults and declarative UI chrome disables
