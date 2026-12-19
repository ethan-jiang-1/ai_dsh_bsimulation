# Proposal: 2026-12-20-cockpit-projection-truth

## Why

Round 1 动态审计发现 4 个「派生态说谎」的同一契约违背：`FullLifecycleDossier` 重算 view model 时丢掉外层 `syncStale`（过期仍可操作）；projection 把 G12 内容 gate 错算成 `unreadable` blocker（`readErrors` 为空却 `corrupt`）、漏报 FEEDBACK.md 目录读错误、漏计 `history/iter-*` 重跑；遗留 readiness / 目录 FINAL / `superseded` 状态与 gate 或 route 不一致；带 `?session=` 的 `/bizsim/projection` 丢失会话查询，返回不了 active retry breaker。共同规则是：**投影及其客户端派生视图必须如实呈现 case 的同一事实，不得把 gate error、stale、legacy、非法 FINAL 或 superseded 洗成健康/已发布状态。**

## 可观察断言

- 入口: `buildProjection()`、`deriveCaseViewModel()` / `deriveCaseSituation()`、`FullLifecycleDossier` SSR、`GET /bizsim/projection?session=…`。
- 看到: gate-only G12 错误保持为 gate error（不 corrupt），FEEDBACK.md 目录进入 `readErrors`，`history/iter-*` 计入 rerunCount，legacy 标为 legacy，目录 FINAL 不再 `publish.verified`，superseded 不再 stage published，stale 视图渲染 sync banner，session route 返回 active breaker。
- 反例: 恢复 `collectBlockers` 使用未分类 readErrors、恢复 `isFile` 判断、只数 `reruns`、`readiness` 的 `typeof` 判断、`verified=finalInfo.exists`、`published` 的 superseded 分支、或 `bindRoute` 删除 session / dossier 丢 syncStale，对应命名回归先红。

## What Changes

- `projection.ts`: `unreadable` blockers 只来自最终 `readErrors`（gate-only 行不算）、`selectLatestPevLane` 错误路径改相对；`collectProjectionEnrichment`：FEEDBACK.md 存在即尝试读（目录会记录 read error），lineage 统计 `history/iter-*` 与旧 `reruns/iter-*` 去重；`publish.verified` 要求 FINAL 非错误、`superseded` 不算 published。
- `brief-readiness.ts`: 缺失 `run_schema_version` 同样按 `stateSchemaVersion` 归为 legacy；因此 projection.legacy 与 checkBrief.legacy 一致。
- `client` view-model: `deriveCaseViewModel` 接受 `syncStale` 输入；`decision/dossier-sections` 接收并使用外层 `syncStale`；`brief.tsx` / `brief-not-ready` / `decision-studio` 沿调用链传递。
- `routes.ts`: `bindRoute` 解析 `session` 后保留查询参数，使 projection session breaker lookup 可用。
- 明确不做：不改 projection schema / UI 文案 / state schema；未包含 NUL 路由输入与 createCase 批次问题（它们的契约不同，见 `2026-12-20-cockpit-route-input-boundary`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/init.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- Compatibility: 仅纠正错误的派生标签/读数；合法 ready/closed/published 投影与 view model 保持。
- Acceptance: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 的 4 条 projection 回归与既有 cockpit 投影/view-model 套件。

## Decomposition

- source_issue: `BUG-832-full-lifecycle-dossier-drops-sync-stale`
- change_count: 1
- this_change: none
- carried_issues: `BUG-833-projection-enrichment-feedback-lineage-drift`, `BUG-834-lossy-projection-legacy-final-superseded`, `BUG-835-projection-drops-session-retry-breaker`
- why_this_many: One projection-truth rule: every derived read view must report the same state the case actually proves (stale, gate error, legacy, invalid FINAL, superseded, breaker).
- not_split_because: all four are wrong derivation of one read model across buildProjection → client view model → route response; splitting would duplicate the same truth boundary and test harness.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection.ts`
- seam: state
- bounded question: Does every derived read view expose the same truth as the case state and its gates, without laundering stale, legacy, invalid, superseded or active-breaker facts?
- adjacent contracts: `cockpit/projection`, `cockpit/ui`, `run/lifecycle`
- evidence seam: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- not in scope: route NUL input validation, createCase/batch refusals, session takeover rollback
- triggered policies: `openspec/rejected/cockpit.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.ts`
- discovery entry: `openspec/specs/cockpit/projection/spec.md`
- earliest capture layer: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
