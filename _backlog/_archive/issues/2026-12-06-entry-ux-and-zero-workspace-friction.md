---
status: 已结
opened: 2026-12-06
type: Feature
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: AC1: packages/bizsim-pack/cordis.patch.yml + tests/contracts/code-view-default.spec.mjs; AC2: packages/bizsim-pack/src/host/default-workspace.mjs + tests/lib/host/host-default-workspace.spec.mjs; AC3: packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs + tests/contracts/cockpit-intake-concierge.spec.mjs; AC4: packages/bizsim-pack/src/client/enhancements.mjs + packages/bizsim-pack/src/client/surfaces/settings.mjs + packages/bizsim-pack/src/client/surfaces/intake-actions.mjs + tests/contracts/cockpit-settings-client.spec.mjs; AC5: packages/bizsim-pack/src/client/surfaces/quickstart.mjs + packages/bizsim-pack/src/client/surfaces/cases.mjs + tests/contracts/cockpit-cases-client.spec.mjs; AC6: packages/bizsim-pack/client/client.js + probes/e2e/dom-replay.mjs + tests/contracts/dsh-whole-client.vitest.ts + pnpm verify --strict-warnings + pnpm test:coverage PASS
---

# Issue: 入口极致 UX 与去工作区摩擦：首屏去 IDE 化、托管空间命名与零断链引导

## 问题与期望结果

源于已定性研究 [2026-12-06-entry-ux-and-zero-workspace-friction](../research/2026-12-06-entry-ux-and-zero-workspace-friction/README.md)，并与 Issue 1（[2026-12-06-single-role-zero-choice-preset](2026-12-06-single-role-zero-choice-preset.md)）串联推进：即便默认直进 `BizSim Lead` 后，面向没有「工作区 / 预设 / 权限 / 斜杠指令」概念的普通商业用户，当前入口仍存在 6 大结构性摩擦：

1. 首屏与侧栏暴露技术目录名 `default-bsim-workspace`；
2. 开发者 Chrome 噪音（`@deepseek-ai/dsh-ui-permission`「工作区写入」与代码工作视图 Diff 卡片）制造理解与安全恐慌；
3. 空白首屏与工具栏左下角重复堆叠 2 个「资料文件夹」按钮及常驻 `[推演设置 · 自动] [▾]` 拆分按钮（5 控件拥挤，外加 45 字说明书墙外框）；
4. 零历史案件时点击 `QuickstartDock`「看一份成品简报」直接跳进空 `Cases` 造成入口断链；
5. `Cases` 空态文案仍使用「还没有案件工作区 / 选择项目目录」等工程术语劝退商业用户；
6. 老 DSH 用户落在通用 `default-workspace` 时出现「系统默认目录 / `default-bsim-workspace`」黑话引导条。

期望结果：在不改 `vendor/dsh/` 与严守既有护栏的前提下，完成默认托管空间人类命名（`BizSim`）、平台层去 IDE 化（隐藏 `ui-permission`、关闭 `ui-settings` 代码工作视图并保留 `FINAL.md` 交付卡与 `ui-open-in-app`）、老 DSH 用户去黑话一键切换、**UX v7 方案 A（幕僚三路微卡 + `conversation.hero.options` 右对齐入口 + `inputActions.setDraft + submit()` 一键示例直跑）**（见交互式原型 [ux/index.html](../research/2026-12-06-entry-ux-and-zero-workspace-friction/ux/index.html)）、空白首屏收敛（左下角 `5 -> 1` 控件与零案件隐藏简报断链）与 `Cases` 空态去工作区化，并对照研究 §5 的 `S1–S10` 全入口状态矩阵（含 `390×820`、`1280×800`、明暗 `--dsw-*` 变量、键盘可达性）完成契约与 DOM 验收。

## 当前情况

- [packages/bizsim-pack/cordis.patch.yml](../../../packages/bizsim-pack/cordis.patch.yml) 未禁用 `@deepseek-ai/dsh-ui-permission`，也未将 `@deepseek-ai/dsh-ui-settings` 设为 `enabled: false`（`showCodeDiff` 默认开启）。
- [packages/bizsim-pack/src/host/default-workspace.mjs](../../../packages/bizsim-pack/src/host/default-workspace.mjs) 创建默认托管工作区后未调用 `workspace.setTitle('BizSim')`，导致 UI 直接显示叶目录名 `default-bsim-workspace`。
- [packages/bizsim-pack/src/client/surfaces/settings.mjs](../../../packages/bizsim-pack/src/client/surfaces/settings.mjs#L240-L243) 目前把 `useRunSettings(workspace, locale)`（`syncSettingsLocale`）绑定在 `SettingsEntry` 渲染上；直接隐藏空白态 `SettingsEntry` 会影响 H0 语言同步。
- `QuickstartDock`（`surfaces/quickstart.mjs`）、`ImportFolderEntry`（`surfaces/intake-actions.mjs`）、`Cases`（`surfaces/cases.mjs`）及 `dictionaries-zh.mjs` / `dictionaries-en.mjs` 存在双文件夹入口重复、45 字框体说明、零案件「看一份成品简报」空态跳转与工程化文案。
- Tier 3 宿主底座诉求（`conversation.hero.placeholder` 定制、`ui-workspace` `stores.ts` 硬编码 `groupBy: 'workspace'` 的扁平单空间模式、`inputActions.pickFiles()`、原生单角色折叠）受 `R-001` 限制留在上游 DSH 诉求清单，不纳入本卡改动范围。

## 未决问题

- none（4 项产品取舍已在 Research 2 §8 中由 Owner 拍板定论；按串联顺序待 Issue 1 归档后执行两步 `contract` 变更）。

## 下一步

待 Issue 1（[2026-12-06-single-role-zero-choice-preset](2026-12-06-single-role-zero-choice-preset.md)）归档后，按 `Change map` 顺序依次通过 `pnpm openspec:new` 开立并落地：
1. `entry-de-ide-and-managed-workspace`（`1/2`，`--domain platform`）
2. `entry-concierge-polish`（`2/2`，`--domain cockpit`）

## 方案与取舍

已排查 `openspec/rejected/`（`platform.md` / `cockpit.md`）与 [openspec/triggers.md](../../../openspec/triggers.md)：

- **严守 `R-001`**：`vendor/dsh/` 绝对只读；Tier 3 的 4 项能力不触碰宿主源码，留作上游演进诉求。
- **严守 `R-009`**：老 DSH 用户首次打开恰好落在通用 `default-workspace` 时，采用去黑话轻量一键引导条（「当前为通用空间 · 点击进入 BizSim 专属空间」），绝不篡改全局 `~/.dsh` 默认工作区设置。
- **严守 `R-038` 与 `R-039`**：不接管 `conversation.composer` overlay，也不在客户端伪造静态影子简报弹窗——零案件时直接隐藏「看一份成品简报」按钮（`cases.length > 0` 时展示「查看已有案件简报」）；`Cases` 空态主按钮直启新推演，不增加独立创建表单。
- **严守 `R-040`**：禁用 CSS / `MutationObserver` / `createPortal` 强删 Hero `WorkspaceChip`；改为通过公开 API `workspace.setTitle('BizSim')`（调用前检测同名工作区，守卫 `workspace-controller` 唯一标题约束）赋予友好名称，同时保留磁盘目录 `default-bsim-workspace`。
- **严守 `R-042` 与 `CHARTER.md` §10**：所有文案同步写入 `dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs` 并保持键集对称，全量采用 `--dsw-*` 明暗语义 CSS 变量，零硬编码十六进制颜色与字典外 CJK 字面量。
- **严守 `R-049`**：按「平台/宿主空间（`platform/host-boundary` + `platform/deployment`）」与「客户端入口 UI（`cockpit/ui`）」能力域边界拆分为 2 个独立 `contract` OpenSpec 变更（每变更 <= 2 能力域），各自独立验证、可独立回滚。
- **显式保留 `@deepseek-ai/dsh-ui-open-in-app`**：配合 `ui-settings: { enabled: false }` 隐藏开发者代码 Diff 同时 100% 保留 `FINAL.md` 交付卡及商业用户一键用 Finder / Excel / Word 打开产物的原生能力。
- **100% 真实 DSH 槽位忠诚度（已对照 `vendor/dsh` 骨架核验）**：空白 Hero 仅在 `conversation.input.dock` + `conversation.hero.options` 落位（`InputBar.tsx#L520-L525` 确认 `conversation.composer.dock` 在空白 Hero 不渲染，故不在输入卡下方设计任何控件）；`HeroShell.module.css#L152-L172` 中 `WorkspaceChip` 保持原生无边框透明形态；「1 分钟看完整示例」通过 `contract/input.ts#L255-L277` 公开的 `inputActions.setDraft + submit()` 实现真正一键直跑，并在 `composerBlock` 未配模型拦截下安全退让。
- **`openspec/triggers.md`**：当前无触发项命中本卡范围。

## 验收标准

- AC1: `packages/bizsim-pack/cordis.patch.yml` 声明 `@deepseek-ai/dsh-ui-permission`（`disabled: true`）与 `@deepseek-ai/dsh-ui-settings`（`enabled: false`，隐藏代码 Diff 同时保留 `FINAL.md` 交付卡），且显式保留 `@deepseek-ai/dsh-ui-open-in-app`；同步镜像 `peerDependencies` 并更新 `tests/contracts/dsh-bundle-composition.spec.mjs` 断言。
- AC2: `packages/bizsim-pack/src/host/default-workspace.mjs` 在创建/初始化默认托管空间时调用 `workspace.setTitle('BizSim')`（带重名工作区检查以避免 `workspace-controller` 唯一标题冲突），磁盘目录名保持 `default-bsim-workspace` 及自定义 `directoryName` 契约不变，并由 `tests/lib/host/host-default-workspace.spec.mjs` 覆盖。
- AC3: 老 DSH 用户落在通用 `default-workspace` 时呈现去黑话一键切换引导条（不出现 `default-bsim-workspace` 或系统目录工程词，不改写全局 `~/.dsh` 默认工作区，守 `R-009`），点击一键进入 `BizSim` 空间。
- AC4: 将 `syncSettingsLocale` 从 `packages/bizsim-pack/src/client/surfaces/settings.mjs` 抽离为无 UI 副作用挂载（`tests/contracts/cockpit-settings-client.spec.mjs` 验证未挂载 `SettingsEntry` 时切语言仍写入 `runs/_run-settings.json`）；空白首屏隐藏左下角 `SettingsEntry` 拆分按钮并消重「导入资料文件夹」按钮（同一时刻仅一处可见）。
- AC5: 在 `conversation.input.dock` 与 `conversation.hero.options` 官方槽位落地 **UX v7 方案 A（幕僚三路微卡）**：移除 45 字框体说明，整合为 3 路商业微卡（提交计划书/资料包、只有想法 3 问起草、1 分钟一键直跑示例 via `inputActions.setDraft + submit()` 并在 `composerBlock` 下安全退让），`cases.length === 0` 时隐藏「看一份成品简报」消除零案件断链（有案时在 `conversation.hero.options` / 引导区提供直达入口）；重塑 `Cases` 空态（「还没有商业推演案件」/「开启第一次商业推演」，将「选择本地项目目录」收进次级折叠），`dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs` 键集对称。
- AC6: 对照 Research 2 §5 的 `S1–S10` 全入口交互矩阵（含 `390×820` 与 `1280×800` 响应式、明暗 `--dsw-*` 变量、键盘可达性）补齐契约/DOM 验收，重建 `packages/bizsim-pack/client/client.js`，`pnpm verify --strict-warnings`、`pnpm test`、`pnpm test:client:whole`、`pnpm openspec:check` 全绿。

## Change map
- change_count: 2
- changes: entry-de-ide-and-managed-workspace, entry-concierge-polish
- why_this_many: 平台组合与托管空间宿主行为（`platform/host-boundary` + `platform/deployment`）与首屏客户端体验打磨（`cockpit/ui`）分属独立能力域边界，拆分后遵守 `R-049`（每变更 <= 2 能力域）且可独立验证与回滚。
- not_split_because: 变更 1 内去 IDE 组合与托管空间命名为同一层平台/宿主基线；变更 2 内无 UI 语言同步、空白首屏收敛与空态重塑同属 `cockpit/ui` 单一首屏体验闭环，不按文件细拆。
- landing_order: 1. entry-de-ide-and-managed-workspace → 2. entry-concierge-polish

## 落地关联

- change: `entry-de-ide-and-managed-workspace` (archived 2026-12-06)
- change: `entry-concierge-polish` (archived 2026-12-06)
