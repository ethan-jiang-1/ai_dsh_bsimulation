# Proposal: desk-native-purification

## Why

在 UX v7 完成零阻力首屏入口之后，面向无 IDE / 斜杠指令 / 工程后台心智的商业决策者，当前 DSH 桌面组合（`packages/bizsim-pack/cordis.patch.yml`）仍默认暴露两类高频工程噪音：① `ui-chat` 未设 `performanceUsage: compact`，导致每次回复尾部默认吐出详细 Token / 耗时工程指标；② 18 项纯工程/开发者 Web UI 插件仍默认启用，包括会与 BizSim 推演条同槽叠罗汉并带危险暂停/清空按钮的 `ui-goal`、向 `+`/`/` 菜单泄露 7 个内部英文 skill slug 的 `ui-skill`、工程计划/任务/工作流/诊断面板（`ui-plan` / `ui-jobs` / `ui-cordis` / `ui-workflow-run`）、原始日志下载与开发反馈命令（`session-log-download` / `command-feedback` / `ui-message-feedback`）、8 项开发者设置页插件（`ui-settings-plugins` 等与 `ui-shortcuts`）以及直接暴露 `state.json`/`runs/` 原始文件的右栏文件树 `ui-sidebar-files`。

## 可观察断言

- 入口: 用户安装 `dsh-bizsim-pack` 并以 `dsh --profile bizsim` 组合基础 + Web 应用包启动页面
- 看到: `ui-chat` 同时默认 `transcriptView: compact` 与 `performanceUsage: compact`，18 项非商业纯 UI/开发者插件声明式禁用（含 `ui-goal`、`ui-skill`、`ui-sidebar-files` 等，合计 25 项隐藏 Chrome），同时 `permission`、`goal`/`goal-round-driver`、`shortcuts`、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`、`ui-user-questions`、`ui-subagent` 100% 保持启用且用户 profile patch 可覆写任意默认项或重新启用任意隐藏行
- 反例: 删除 `packages/bizsim-pack/cordis.patch.yml` 中的 `performanceUsage: compact` 或任意新增 `disabled: true` 行；`tests/contracts/transcript-detail-default.spec.mjs` 或 `tests/contracts/dsh-bundle-composition.spec.mjs` 立即红灯

## What Changes

- Set `performanceUsage: compact` alongside `transcriptView: compact` on `- id: ui-chat` (`@deepseek-ai/dsh-client-ui-chat`) in `packages/bizsim-pack/cordis.patch.yml` (keeping `collapseTiming` and `linkOpening` at upstream schema defaults and keeping user profile patches / Settings overrides authoritative).
- Declaratively disable 18 pure UI / developer chrome rows (`disabled: true`) in `packages/bizsim-pack/cordis.patch.yml` (bringing total hidden host chrome rows from 7 to 25):
  - Run / engineering chrome (5): `ui-goal`, `ui-plan`, `ui-jobs`, `ui-cordis`, `ui-workflow-run`
  - Internal skill / log-export / feedback chrome (4): `ui-skill`, `session-log-download`, `command-feedback`, `ui-message-feedback`
  - Developer Settings pages (8): `ui-settings-plugins`, `ui-settings-plugin-inventory`, `ui-settings-shell`, `ui-settings-agent-loop`, `ui-settings-subagent`, `ui-settings-web-search`, `ui-shortcuts`, `ui-settings-session-log`
  - Right-sidebar raw file tree (1): `ui-sidebar-files`
- Explicitly preserve required BizSim host/runtime/delivery rows (`permission`, `goal`, `goal-round-driver`, `shortcuts`, `ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`, `ui-user-questions`, `ui-subagent`, `ui-conversation`, `ui-sidebar`, `ui-sidebar-right`, `ui-workspace`).
- Update contract tests, profile-smoke assertions, assembled surface snapshot, and pack docs to pin the purified bundle composition.
- 明确不做：不修改 `vendor/dsh/`（守 `R-001`）；不禁用宿主 `permission`（保留 `pinInitialPermission` 持久化边界）、`goal`/`goal-round-driver`/`tool-goal`/`tool-skill`/`tool-todo` 或 `shortcuts` 运行时服务；本切片不改动 `packages/bizsim-pack/src/client/` 布局、CSS 或文案（留给 `2/3` 与 `3/3`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/deployment`: extend host-only Web UI chrome suppression in `cordis.patch.yml` from 7 to 25 declarative `disabled: true` rows (adding the 18 pure UI/developer/file-tree chrome rows) while preserving `permission`, `goal`/`goal-round-driver`, `shortcuts`, `ui-deliverables`, `ui-open-in-app`, `ui-sidebar-documentpreview`, `ui-user-questions`, `ui-subagent`, and user profile-patch re-enablement.
- `platform/host-boundary`: extend `ui-chat` composition defaults in `cordis.patch.yml` to declare both `transcriptView: compact` and `performanceUsage: compact` against upstream `@deepseek-ai/dsh-client-ui-chat` volatile `Config`, keeping the remaining keys at schema defaults and user overrides authoritative.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`
- Compatibility: backward-compatible; every default and `disabled: true` row lives in the bundle layer and is overridden by any user `<profile>/cordis.patch.yml` or DSH Settings preference (`R-059`). Zero agent tools or CLI paths are disabled.
- Acceptance: `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`, `pnpm openspec:check`, `pnpm test`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-06-ux-v8-zero-confusion-decision-desk`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: 平台 bundle 声明净化（`platform/deployment` + `platform/host-boundary`）、客户端三域正交结构与活态收敛（`cockpit/ui`）、商业语言/投影标签/卡片与复盘收口（`cockpit/ui` + `cockpit/projection`）分属清晰独立的能力域，拆分后严守 `R-049`（每变更 ≤ 2 能力域）并支持逐片独立验证与回滚。
- not_split_because: `ui-chat.performanceUsage: compact` 与 18 项纯 UI 插件声明式禁用同属 `cordis.patch.yml` 单一平台声明层净化，原子落地后立即为 `2/3` 的真实 66 插件客户端组装测试提供净化底座。
- landing_order: 1. desk-native-purification -> 2. desk-orthogonal-ia-and-live-run -> 3. desk-commercial-language-and-closures

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: config
- bounded question: How does `dsh-bizsim-pack` declaratively suppress the remaining 18 pure UI/developer chrome rows and default `ui-chat.performanceUsage` to `compact` without touching `vendor/dsh`, disabling any required BizSim agent/runtime service, or violating user profile-patch overrides?
- adjacent contracts: `cockpit/ui` (`2/3` `desk-orthogonal-ia-and-live-run` assumes `ui-goal`, `ui-skill`, `ui-sidebar-files`, and developer settings chrome are absent by default)
- evidence seam: real `applyEntryPatches` over `vendor/dsh` `base` + `web-app` bundles, real `@deepseek-ai/dsh-client-ui-chat` `Config` schema import, real 66-plugin `TestClient` (`dsh-whole-client.vitest.ts`), and clean-profile `profile-smoke.mjs`
- not in scope: client cockpit hub/slot layout refactors (`2/3`), bilingual commercial dictionary/projection copy rewrites (`3/3`), upstream DSH host changes (`R-001`)
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/cordis.patch.yml`
- discovery entry: `vendor/dsh/packages/bundle/web-app/cordis.patch.yml`
- earliest capture layer: `tests/contracts/dsh-bundle-composition.spec.mjs` + `tests/contracts/transcript-detail-default.spec.mjs`
