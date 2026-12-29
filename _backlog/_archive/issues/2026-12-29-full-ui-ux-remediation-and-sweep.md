---
status: 已结
opened: 2026-12-29
type: Task
review: agent
reviewed: 2026-12-29
reviewer: agent
review_note: AC1: probes/e2e/ui-sweep.ts live(9/9)+matrix(7/7)+data-bsim-* anchors; AC2: packages/bizsim-pack/src/client/contract/surface.css Change 1 (5a9e30af9) + runtime/reports/ui-sweep/live-2026-12-29T13-45-49-010Z/report.json; AC3: tests/contracts/cockpit-client.spec.ts + tests/contracts/dsh-plugin-lifecycle.spec.ts (tool.call.toolview=10); AC4: runtime/reports/ui-sweep/matrix-2026-12-29T13-46-18-938Z/report.json (superseded+slug+blocked priority); AC5: packages/bizsim-pack/src/client/contract/surface.css + runtime/reports/ui-sweep/live-2026-12-29T13-45-49-010Z/report.json (contrastFailureCount=0); AC6: tests/lib/run/schema-corpus.spec.ts + tests/lib/cockpit/cockpit-process.spec.ts + runtime/reports/ui-sweep/matrix-2026-12-29T13-46-18-938Z/matrix-api.json; AC7: tests/contracts/cockpit-surface-parity.spec.ts + tests/contracts/cockpit-client-store.spec.ts + tests/contracts/cockpit-client-surfaces.spec.ts + pnpm test:page; AC8: tests/contracts/cockpit-studio.spec.ts + tests/contracts/cockpit-charts-whatif.spec.ts + runtime/reports/ui-sweep/matrix-2026-12-29T13-46-18-938Z/matrix-case-4.png; AC9: tests/contracts/cockpit-client-surfaces.spec.ts + runtime/reports/ui-sweep/live-2026-12-29T13-45-49-010Z/live-08-cases-preview-dark.png; AC10: runtime/reports/verify/2026-12-29T13-42-21-108Z.json (verify:fast 30/30) + restarted dev GUI 3132 PID 18795 + live/matrix ui-sweep + read_file inspection
---

# Issue: 全界面 UI/UX 缺陷闭环修复与 Playwright 走查探针建设

> 来源调研：[_backlog/research/2026-12-29-full-ui-ux-surface-scan/README.md](../research/2026-12-29-full-ui-ux-surface-scan/README.md)

## 问题与期望结果

2026-12-29 全界面 5 层体检（静态审计 + 实时端口 `3132` 只读扫描 + 8 态隔离沙箱矩阵 + DSH 原生 Playwright 冒烟 + 截图逐屏人工目检）发现 16 项表层 UI 缺陷（`UI-01..UI-16`）与 7 项深层 UX 结构性短板（`UX-01..UX-07`），同时缺少可复用的常驻 Playwright 视觉走查探针：

1. **Wave 0 — 常驻视觉走查基础设施**：复用 `vendor/dsh/apps/web/package.json` 已有 `playwright` 与系统 Chrome，建设 `probes/e2e/ui-sweep.ts`（`pnpm probe:ui-sweep`，含 `--live`、`--matrix`、`--compare`、`gallery.html`、六合一断言与 `ariaSnapshot()`），并补充稳定 `data-bsim-*` 定位锚点。
2. **Wave 1 — P0 布局截断、工具卡片缺口、状态诚实与移动端适配**：`UI-01`（进度坞右侧角标裁切）、`UI-02`（`SurfaceHeader` `.bsim-tag` 挤压至 17px）、`UI-04`（补齐 `bizsim_case`/`bizsim_project`/`bizsim_transition` 类型化工具卡片及覆盖率契约测试）、`UI-05`（`Cases` `superseded` 独立徽标与重名 slug 消歧）、`UI-06`（`situation.ts` 终态屏蔽 `compatible_drift` 且 `blocked` 优先级高于 `pack_drift`）、`UI-14`（交付卡片 `<BizSimMark>` 挤压）、`UI-15`（390px 详情头内边距、首屏副标题断行、Quickstart 卡片标点统一）。
3. **Wave 2 — 高管语言净化、Specimen 示例与 Projection/Process 精确性**：`UI-03`（`CaseDocActions` 900px 窄屏裁切修复 + `FINAL.md` 洁净版阅读入口）、`UI-07`（`BlockerAlertList` 本地化映射并收拢 `bsim accept-pack` CLI 命令）、`UI-08`（`v15-future` 与 retired `legacy` 区分，`detail=studio` 返回有界 200 而非 400）、`UI-09`（离线示例隐藏空 `0→1` 差异卡与 `暂无活跃问题卡`，`panelSpecimenNote` 去重为 1 次，发布态徽标改为只读示例）、`UI-10`（敏感性去重 `(B-02)` 与 `CNY/month / monthly`、千分位格式与指标上下文）、`UI-11`（`process.ts` `scopeOf` 计入 `human`、席位规范名、去除 `iter-` 前缀、技术明细对齐）、`UI-12`（净化 `PEV-C`/`4 阶梯`/`FEEDBACK.md`/原始英文协议词与 `default-bsim-workspace` 裸目录名）。
4. **Wave 3 — 体验去重、入口可达性与 WCAG AA 对比度**：`UI-13` / `UX-04`（保持 `SettingsEntry` 契约不动，在 `CockpitHub` 顶栏增加次级设置入口图标；增大 `Decision Desk` 底部留白避开 `composerSeat`）、`UX-01`（`BriefPulse` 徽标收敛至 `<= 3` 个；`Cases` 预览去除重复标题头）、`UI-16` / `UX-07`（纯 `--dsw-*` + `color-mix()` 修复亮暗双主题 WCAG AA 对比度，零硬编码十六进制色）。

**明确不在范围内**：`HOST-01`（宿主 `agent/disposed` 异常）、`HOST-02`（DSH `composerSeat`，遵循 `R-038`）、`HOST-03`（宿主 `0.2` 预览弹窗文案），均受 `vendor/dsh/` 只读铁律约束。

## 当前情况

- 调研已定性并留档：[`full-ui-ux-surface-scan.md`](../research/2026-12-29-full-ui-ux-surface-scan/full-ui-ux-surface-scan.md) 与 [`2026-12-29-scan-evidence-ledger.md`](../research/2026-12-29-full-ui-ux-surface-scan/2026-12-29-scan-evidence-ledger.md)。
- `.gitignore` 已拦截 `*.png`/`*.jpg`/`*.jpeg`/`*.webp`（保留 `!docs/assets/*.png`）。
- 隔离 dev GUI 当前运行于端口 `3132`（`runtime/gui.state`），待两轮 Change 落地后重建并执行 `probe:ui-sweep` 复验。

## 未决问题

无阻塞性未决问题；全部设计约束已在调研文档与 `openspec/rejected/cockpit.md`（`R-037..R-046`）中确认。

## 下一步

1. 落地 Change 1 `cockpit-ui-ux-layout-states-and-toolviews`（`1/2`）：Wave 0 探针 + `cockpit/workspace-ui` + `cockpit/live-ui`，验证并归档（不关闭本卡）。
2. 落地 Change 2 `cockpit-executive-copy-specimen-and-projection`（`2/2`）：`cockpit/projection` + `cockpit/decision-ui`，验证并归档（同时 `--close` 本卡）。
3. 重启隔离 dev GUI，运行 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 做真像素复验，然后归档消费完毕的调研目录 `2026-12-29-full-ui-ux-surface-scan`。

## 方案与取舍

排查 `openspec/rejected/cockpit.md` 与 `openspec/triggers.md`：
- **命中 `R-037`**：所有 UI 视图保持只读投影与内存试算，绝不在浏览器写入案件文件或直扫 `runs/`。
- **命中 `R-038`**：绝不接管或遮蔽 DSH `conversation.composer` / `composerSeat`，改为增加 `Decision Desk` 底部留白。
- **命中 `R-042`**：零硬编码十六进制色（仅用 `--dsw-*` 与 `color-mix()`），中英双语词典键位对称，不增加非词典字面量中文。
- **命中 `R-046`**：Playwright 浏览器走查探针严格放在 `probes/e2e/ui-sweep.ts`，绝不进入 `pnpm test`。
- **契约保护**：`SettingsEntry` 在空白/已绑定会话保持隐藏（既有用例契约），通过 `CockpitHub` 顶栏次级图标恢复已绑定会话进入 `Settings` 的可达性；`FinalLink` 继续调用 `openDocument` 打开 `deliverables/FINAL.md`，洁净版 `?format=clean` 作为并列入口提供，避免破坏既有 `specimen` 与 `dsh-whole-client-assembly` 契约。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/workspace-ui`, `openspec/specs/cockpit/live-ui`, `openspec/specs/cockpit/decision-ui`, `openspec/specs/cockpit/projection`
- 入口: BizSim Web 驾驶舱（Landing / Guide / Specimen / Cases / Chat Dock / Brief / Process / Decision Desk / Settings）、`POST/GET /bizsim/projection`、`pnpm probe:ui-sweep`
- 看到: 零低级裁切/挤压/重影、全 6 个宿主工具渲染类型化卡片、终态无假漂移、高管语言净化与洁净简报直达、亮暗主题对比度达标、`v15-future` 与 `process` 统计准确、`probe:ui-sweep` 生成前后对比与六合一审计报告
- 反例: 任一 `.bsim-tag` 挤压 `< 24px`、终态仍报 `pack_drift`、`blocked` 被漂移覆盖、工具卡片未覆盖 `BIZSIM_DEEP_TOOL_NAMES`、CSS 出现十六进制色、字典缺键、`v15-future` `detail=studio` 返回 400 或 `scopeOf` 漏计 `human`
- 证据面: `tests/contracts/situation-engine.spec.ts`、`tests/contracts/cockpit-expert-onboarding.spec.ts`、`tests/contracts/cockpit-client-interactions.spec.ts`、`tests/contracts/cockpit-charts-whatif.spec.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/lib/run/schema-corpus.spec.ts`、`tests/lib/cockpit/cockpit-process.spec.ts`、`tests/lib/cockpit/specimen.spec.ts`、`pnpm test:client:whole`、`pnpm test:page`、`pnpm verify:closeout`、`pnpm probe:ui-sweep`
- 明确不做: 不修改 `vendor/dsh/`；不处理 `HOST-01`、`HOST-02`、`HOST-03`；不提交任何 `.png` 截图文件

## Change map

- change_count: 2
- changes: cockpit-ui-ux-layout-states-and-toolviews, cockpit-executive-copy-specimen-and-projection
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2` 且 `MAX_DELTA_REQUIREMENTS = 4`；本次修复跨越 `cockpit/workspace-ui`、`cockpit/live-ui`、`cockpit/decision-ui`、`cockpit/projection` 四个 capability，2 个 Change 是满足门禁约束的最小合法数量。
- landing_order: 1. cockpit-ui-ux-layout-states-and-toolviews（Wave 0 `probes/e2e/ui-sweep.ts` + `workspace-ui`/`live-ui` 布局、状态、对比度、工具卡片） → 2. cockpit-executive-copy-specimen-and-projection（`projection`/`decision-ui` 高管文案净化、Specimen/Studio 打磨、`v15-future`、`process`、洁净版 `FINAL`、设置入口与预览去重）

## 验收标准

- AC1: `probes/e2e/ui-sweep.ts` 与 `pnpm probe:ui-sweep`（`--live` / `--matrix` / `--compare`）通过 `vendor/dsh/apps/web/package.json` 的 Playwright 与系统 Chrome 运行，输出 `gallery.html`、六合一审计 JSON 与 `ariaSnapshot()`，且不进入 `pnpm test`（`R-046`），核心界面具备稳定 `data-bsim-*` 锚点。
- AC2: P0 布局与挤压修复——`CaseProgressDock` 角标不裁切（`UI-01`）、`SurfaceHeader` `.bsim-tag` 不挤压（`UI-02`）、`DeliverableTurnCard` `<BizSimMark>` 不挤压（`UI-14`）、390px 详情头内边距与首屏副标题断行及 Quickstart 标点统一（`UI-15`）。
- AC3: 类型化工具卡片 100% 覆盖宿主 6 个工具（`bizsim_calc`、`bizsim_state`、`bizsim_check`、`bizsim_case`、`bizsim_project`、`bizsim_transition`），且由契约测试锁定与 `BIZSIM_DEEP_TOOL_NAMES` 的一致（`UI-04`）。
- AC4: 状态诚实与 `Cases` 消歧——`situation.ts` 在终态（`closed`/`published`/`superseded`）屏蔽 `compatible_drift` 且 `blocked` 优先于 `compatible_drift`（`UI-06`）；`Cases` 显示独立 `superseded` 徽标并仅为重名标题显示 slug 消歧（`UI-05`）；首屏隐藏 `default-bsim-workspace` 裸目录名（`UI-12`）。
- AC5: 亮暗双主题 WCAG AA 对比度修复——全部使用 `--dsw-*` + `color-mix()`，零硬编码十六进制色（`UI-16`、`UX-07`）；实时 `BriefPulse` 徽标收敛至 `<= 3` 个（`UX-01`）。
- AC6: Projection 与 Process 准确度——`v15-future`（`schema > SUPPORTED_SCHEMA_MAX`）区分于 retired `legacy`（`schema_compat: 'future'`、`legacy: false`）且 `detail=studio` 返回有界 200（`UI-08`）；`process.ts` `scopeOf` 与 `process.tsx` 计入 `human`、使用席位规范名、去掉 `iter-` 前缀并对齐技术明细（`UI-11`）。
- AC7: 高管语言净化与洁净版 `FINAL`——`BlockerAlertList` 按 `kind`/`code` 本地化且在存在 GUI 按钮时收起 `bsim accept-pack` 终端命令（`UI-07`）；净化 `PEV-C`/`4 阶梯`/`FEEDBACK.md`/原始英文协议词（`UI-12`）；`CaseDocActions` 修复 900px 窄屏裁切并提供 `?format=clean` 洁净版阅读入口，`DossierDeliverySection` 并列提供洁净版链接且保留 `FinalLink` `openDocument` 契约（`UI-03`、`UX-02`）。
- AC8: 离线 Specimen 与 Decision Studio 打磨——`IterationDiffCard` 本地化指标名与席位名并在离线示例隐藏空 `0→1` 差异卡；`PanelSpectrumMatrix` 仅底部显示一次 `studio.panelSpecimenNote`；离线示例隐藏 `暂无活跃问题卡` 并显示 `预置只读示例`（`UI-09`、`UX-03`）；`SensitivityTornado` 去重 `(B-02)` 与 `CNY/month / monthly`、格式化千分位并补指标名，`WhatIfLab` 格式化千分位（`UI-10`）。
- AC9: 去重与导航可达性——`Cases` 预览移除重复 `决策台 · <question>` 顶栏（`UX-01`）；`CockpitHub` 顶栏新增次级设置入口图标同时保留 `SettingsEntry` 隐藏契约（`UI-13`、`UX-04`）；`Decision Desk` 增大底部留白避开 `composerSeat`（`UX-04`）。
- AC10: 端到端实测闭环——重建 `client` + `pack`、重启隔离 dev GUI 后实跑 `pnpm probe:ui-sweep -- --live` 与 `--matrix` 并人工目检复验截图无 P0/P1 回归，完成双轴审查与 `pnpm research:archive 2026-12-29-full-ui-ux-surface-scan`。

## 落地关联

- change: `cockpit-ui-ux-layout-states-and-toolviews` (archived 2026-12-29)
- change: `cockpit-executive-copy-specimen-and-projection` (archived 2026-12-29)
