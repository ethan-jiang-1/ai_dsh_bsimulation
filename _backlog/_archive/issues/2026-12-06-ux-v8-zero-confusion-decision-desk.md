---
status: 已结
opened: 2026-12-06
type: Feature
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: AC1: packages/bizsim-pack/cordis.patch.yml + tests/contracts/dsh-bundle-composition.spec.mjs + tests/contracts/transcript-detail-default.spec.mjs (desk-native-purification); AC2: packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs + registration.mjs + ambient.mjs + tests/contracts/cockpit-client.spec.mjs (desk-orthogonal-ia-and-live-run); AC3: packages/bizsim-pack/src/client/shell.mjs + surfaces/settings.mjs + surfaces/brief.mjs + tests/contracts/cockpit-surface.spec.mjs + tests/contracts/cockpit-settings-client.spec.mjs (desk-orthogonal-ia-and-live-run); AC4: packages/bizsim-pack/src/cockpit/projection.mjs + studio.mjs + dictionaries-zh.mjs + dictionaries-en.mjs + surfaces/decision-studio.mjs + surfaces/tool-views.mjs + tests/lib/cockpit/cockpit.e2e.mjs + tests/contracts/cockpit-studio.spec.mjs + tests/contracts/cockpit-expert-onboarding.spec.mjs + tests/contracts/cockpit-client.spec.mjs; AC5: packages/bizsim-pack/src/client/surfaces/case-card.mjs + cases.mjs + process.mjs + brief.mjs + tests/contracts/cockpit-cases-client.spec.mjs + tests/contracts/cockpit-documents.spec.mjs; AC6: packages/bizsim-pack/client/client.js + pnpm test:client:whole + pnpm test:page + pnpm openspec:check + pnpm verify:fast (dist and mutant baseline settled post-archive)
---

# Issue: UX v8 全旅程零困惑原生商业决策台：桌面二次净化、三域正交重构与商业语言收口

## 问题与期望结果

源于已定性研究 [2026-12-06-zero-confusion-decision-desk-ux-v8](../research/2026-12-06-zero-confusion-decision-desk-ux-v8/README.md)（交互式对照原型 [ux/index.html](../research/2026-12-06-zero-confusion-decision-desk-ux-v8/ux/index.html)），顺接已归档的 UX v7（`single-role-preset-surface` + `entry-ux-and-zero-workspace-friction`）。UX v7 已完成空白首屏去工作区化与零阻力入口，但在**推演全生命周期（启动 → 进行中 → H0/H1/H2 拍板 → 全景试算 → 交付 → 复盘）与全桌面（设置 / `+` 菜单 / 顶栏 / 右栏 / 案件库）**上，面向无 IDE / 斜杠命令 / 工程目录心智的商业决策者，仍存在 20 项源码实证的结构性困惑：

1. **DSH 工程 Chrome 与默认值泄露（平台层）**：`ui-chat` 未设 `performanceUsage: compact` 导致回复尾部默认吐出详细 Token / 耗时工程监控；`cordis.patch.yml` 未声明式禁用 18 项纯工程 UI 插件（`ui-goal` 顶部 `GoalBar` 暂停/清空按钮、`ui-skill` 泄露 7 个英文内部 skill slug 到 `+`/`/` 菜单、`ui-plan`/`ui-jobs`/`ui-cordis`/`ui-workflow-run`、`session-log-download`/`command-feedback`/`ui-message-feedback`、8 项开发者设置插件与右栏源码树 `ui-sidebar-files`）。
2. **三域信息架构混淆与推演进行态堆叠（交互与视觉层）**：右栏 `CockpitHub` 混放 `简报 | 过程 | 设置` 与幽灵 `decision` 分支；输入卡上方 `conversation.input.dock` 出现 `GoalBar + TodoPanel + CaseProgressDock` 三层叠罗汉；推演进行中左下角仍挂载仅对下一次推演生效的 `SettingsEntry`；交付收官时 `ui-deliverables` 与自绘 `DeliverableTurnCard` 双卡打架；推演早期右栏 `not_ready` 以冷冰冰「待就绪 + 缺失字段」报错感呈现；右栏 Guide 中 BizSim 卡片 `order: 40` 被压在 DSH 通用欢迎卡下方；设置弹窗残留 `打开配置文件` / `显示代码工作视图` 及输入栏残留 `ContextMeter` / `triggerEffort` 噪音。
3. **商业语言未彻底收口与闭环断点（文案与投影层）**：全界面存在 14 处工程词/半中半英/代码 ID 泄露（`BizSim Cockpit`、`FINAL`、`D-ID:`/`DEC:`、`run`、`（Criteria）`、`（不直接写 state）`、`H0`/`PEV-A`/`PEV-C`、What-If 裸英文变量名 `payback_months (F-02)`、`ExpertToolCard` 裸 JSON 路径 `panel/verdicts/cfo.json` 等）；`Cases` 卡片堆叠 9 项元数据；`Process` 与 `Brief` 重复渲染 `gaps` 与 `trigger`；右栏 HITL 缺少直返对话拍板引导；历史只读横幅与锁条双层堆叠且指向文案（“点击右上”）错位。

期望结果：在不修改 `vendor/dsh/` 且 100% 保留 BizSim 商业推演必需引擎（`tool-goal`/`goal`/`goal-round-driver`、`tool-skill`、`tool-todo`、`permission` 持久化底座、`shortcuts` 服务、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`、`ui-user-questions`、`ui-subagent`）的前提下，按 3 个高内聚 `contract` 切片交付 **UX v8 全旅程零困惑原生商业决策台**，使桌面工程噪音清零、三域正交（对话推进 / 右栏随行简报与过程 / 主画布全景决策台）、推演全程活态清晰、语言 100% 商业人话化且中英键集对称。

## 当前情况

- [packages/bizsim-pack/cordis.patch.yml](../../../packages/bizsim-pack/cordis.patch.yml) 仅配置了 `ui-chat.config.transcriptView: compact`（未设 `performanceUsage: compact`）与 7 项 `disabled: true` 插件，未覆盖上述 18 项纯 UI/开发者插件。
- [packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs](../../../packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs)、[registration.mjs](../../../packages/bizsim-pack/src/client/registration.mjs)、[surfaces/ambient.mjs](../../../packages/bizsim-pack/src/client/surfaces/ambient.mjs)、[surfaces/brief.mjs](../../../packages/bizsim-pack/src/client/surfaces/brief.mjs)、[surfaces/settings.mjs](../../../packages/bizsim-pack/src/client/surfaces/settings.mjs) 与 [shell.mjs](../../../packages/bizsim-pack/src/client/shell.mjs) 存在三 Tab + 幽灵 `decision` 分支、同槽叠罗汉、双交付卡、冷态 `not_ready`、`order: 40` Guide 卡片与残余工程 UI。
- [packages/bizsim-pack/src/client/dictionaries-zh.mjs](../../../packages/bizsim-pack/src/client/dictionaries-zh.mjs)、[dictionaries-en.mjs](../../../packages/bizsim-pack/src/client/dictionaries-en.mjs)、[surfaces/case-card.mjs](../../../packages/bizsim-pack/src/client/surfaces/case-card.mjs)、[surfaces/process.mjs](../../../packages/bizsim-pack/src/client/surfaces/process.mjs)、[surfaces/decision-studio.mjs](../../../packages/bizsim-pack/src/client/surfaces/decision-studio.mjs)、[surfaces/tool-views.mjs](../../../packages/bizsim-pack/src/client/surfaces/tool-views.mjs)、[surfaces/viewer-lock.mjs](../../../packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs) 及 [packages/bizsim-pack/src/cockpit/](../../../packages/bizsim-pack/src/cockpit/) 存在 14 处词表/标签工程泄露、9 要素案件卡堆叠、Process/Brief 重复区与只读双横幅。

## 未决问题

- none（研究报告 §4 的 8 条 Owner 拍板及 2 项边界终裁——禁 `ui-sidebar-files` 与保留宿主 `permission`——均已由 Owner 定论，5 项上游不可逾越边界已诚实声明并保留在研究文档，不纳入本卡范围）。

## 下一步

按 `## Change map` 顺序依次通过 `pnpm openspec:new` 开立、落地、验证并归档 3 个 `contract` 变更，全部完成后随第 3 个变更关闭并归档本卡，并归档对应研究线程与结算产物/变异基线：

1. `desk-native-purification`（`1/3`，`--domain platform`）
2. `desk-orthogonal-ia-and-live-run`（`2/3`，`--domain cockpit`）
3. `desk-commercial-language-and-closures`（`3/3`，`--domain cockpit`）

## 方案与取舍

已逐项核对 `openspec/rejected/`（`platform.md` / `cockpit.md`）与 [openspec/triggers.md](../../../openspec/triggers.md)：

- **严守 `R-001`**：`vendor/dsh/` 绝对只读；5 项上游硬边界（`permission` 菜单末尾行、Hero 内联 `WorkspaceChip`、空态原装输入框 placeholder、`模型 ▾` 二级菜单内思考力度项、设置页 5 条系统通用项）诚实保留，不 patch 宿主。
- **商业推演引擎与个人助理的本质边界**：仅禁用浏览器 UI 插件 `ui-goal` / `ui-skill` / `ui-shortcuts` / `ui-sidebar-files`，**严格保留** `tool-goal` / `goal` / `goal-round-driver`（多阶段推演推进引擎）、`tool-skill`（7 份内置方法论 skill）、`tool-todo`（过程追踪）、`permission`（`pinInitialPermission` 持久化边界）、`shortcuts`（`Cmd+Shift+J` 快捷键运行时）、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`、`ui-user-questions`、`ui-subagent`。不抄袭个人助理“快答/深想”按钮，保留商业方法论节奏并仅用 CSS 隐藏模型按钮外显 `.triggerEffort` 后缀。
- **严守 `R-037` 与 `R-038`**：Cockpit 保持严格只读（零写盘）；右栏 HITL 仅提供引导用户回到对话区拍板的温和导航线索，不越权写 `human/ANSWERS.json`；不替换 `conversation.composer` overlay，不自建影子 What-If 弹窗。
- **严守 `R-040` 与 `R-041`**：零 `createPortal`、零 `MutationObserver`、零 `ctx.locale` monkey-patch、零 `document.title` 接管；不整体替换 `sidebar.right.tab.guide`，仅将 BizSim additive guide card 从 `order: 40` 提权至 `order: 5` 并使用商业中文文案；可选服务仍经 `ctx.get(...)` 防御解析，不加进顶层 `inject`。
- **严守 `R-042` 与 `CHARTER.md` §10**：零伪造 DOM 点击、零硬编码 hex 颜色（100% `--dsw-*`）、零 `:nth-child` 脆弱选择器、零字典外 CJK 字面量；所有中英新增/修改词条在 `dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs` 保持 100% 键集对称；`Brief` 点击 `全景决策台` 走 DSH 原生视图切换能力。
- **严守 `R-049` 与 `R-059`**：按「平台声明净化（`platform/deployment` + `platform/host-boundary`）→ 客户端正交架构与活态（`cockpit/ui`）→ 商业词表与投影收口（`cockpit/ui` + `cockpit/projection`）」拆分为 3 个独立 `contract` 变更（每变更 ≤ 2 能力域）；`cordis.patch.yml` 的默认与禁用配置全部保持对用户 profile patch 可覆写（Polite Guest）。
- **`openspec/triggers.md`**：当前无触发项命中本卡范围。

## 验收标准

- AC1: `packages/bizsim-pack/cordis.patch.yml` 配置 `ui-chat.config.performanceUsage: compact`（保留 `transcriptView: compact`）并声明式禁用 18 项纯 UI/开发者插件（含 `ui-goal`、`ui-skill`、`ui-plan`、`ui-jobs`、`ui-cordis`、`ui-workflow-run`、`session-log-download`、`command-feedback`、`ui-message-feedback`、8 项开发者设置插件与 `ui-sidebar-files`），同时显式保留 `permission`、`tool-goal`、`tool-skill`、`tool-todo`、`shortcuts`、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`；同步更新 `tests/contracts/dsh-bundle-composition.spec.mjs`、`tests/contracts/transcript-detail-default.spec.mjs` 与相关组装/全量客户端测试，用户 profile patch 覆写契约保持绿灯。
- AC2: 右栏 `CockpitHub` 移除幽灵 `decision` 分支，推演进行态主分段收敛为纯净双 Tab（`简报 | 过程`），`新推演偏好` 仅作为显式次级入口可达而不与主视角平级混放；`Brief` 与 `CaseProgressDock` 通过 DSH 原生视图切换直达主画布 `决策台`（零伪造 DOM 点击，`R-042`）；右栏 additive guide 卡片提权至 `order: 5`（守 `R-041`）；顶栏 `SessionHeaderChip` 弹层精简为 3 项并优先显示商业问题摘要。
- AC3: 消除推演进行态三层叠罗汉与双交付卡打架：`CaseProgressDock` 收敛为商业问题单行阶段带并在挂载时通过语义 CSS 条件隐藏同槽 `TodoPanel`（不影响非 BizSim 会话）；推演进行中隐藏左下角错位 `SettingsEntry`（保留无 UI 语言同步与空白 Hero / `/pace` / 顶栏入口）；`DeliverableTurnCard` 不再与 `ui-deliverables` 重复渲染第二张 `FINAL.md` 预览卡；推演早期 `not_ready` 升级为「正在推进商业推演」活现场卡；以稳定语义锚点 CSS（零 `:nth-child`、零 hex）隐藏设置页 `打开配置文件`/`显示代码工作视图` 与输入栏 `ContextMeter`/模型外显力度标签。
- AC4: 完成全界面 14 处商业语言双语净化（覆盖 `tab.guide`、`view.decision`、`FINAL`、核心文档名+tooltip、去 `run`/`Criteria`/`不直接写 state`、`D-ID`/`DEC` 本地化、`H0`/`PEV-A`/`PEV-C` 人话化、`ExpertToolCard` 中文角色与产物名、What-If 友好 KPI 标签与商业问题主标题优先），`dictionaries-zh*.mjs` 与 `dictionaries-en*.mjs` 100% 键集对称，且经投影与客户端契约测试锁死无工程黑话回流。
- AC5: `Cases` 卡片收敛为 4 核心商业要素（商业问题标题、状态/建议标签、阶段+相对时间、单 `打开` 按钮；单工作区隐藏空间标签，健康态隐藏 `会话已挂接`）；`Process` 去除与 `Brief` 重复的 `gaps`/`trigger` 块聚焦可信度账本；右栏待拍板 HITL 增设只读「回到对话拍板 →」线索（守 `R-037`）；历史只读复盘收敛为温和单横幅（≤ 2 按钮）并修正“点击右上”等错位文案。
- AC6: 重建 `packages/bizsim-pack/client/client.js`，补齐契约/单测/实机 66 插件 `dsh-whole-client.vitest.ts` 与响应式 DOM 验收（`390×820` + `1280×800` 零溢出、明暗 `--dsw-*` 主题、键盘可达性），三个变更全部归档并完成构建与变异基线结算，`pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm test`、`pnpm test:client:whole`、`pnpm test:coverage`、`pnpm test:mutants` 全绿。

## Change map
- change_count: 3
- changes: desk-native-purification, desk-orthogonal-ia-and-live-run, desk-commercial-language-and-closures
- why_this_many: 平台 bundle 声明净化（`platform/deployment` + `platform/host-boundary`）、客户端三域正交结构与活态收敛（`cockpit/ui`）、以及商业语言/投影标签/卡片与复盘收口（`cockpit/ui` + `cockpit/projection`）分属清晰独立的能力域与验证边界，拆为 3 个 `contract` 变更严守 `R-049`（每变更 ≤ 2 能力域）且每切片均可独立验证、独立归档与安全回滚。
- not_split_because: 切片 1 内 `ui-chat` 紧凑用量与 18 项纯 UI 插件声明式禁用同属 `cordis.patch.yml` 单一平台层桌面净化；切片 2 内右栏双 Tab、同槽叠罗汉消解、单交付卡、活态 `not_ready`、Guide 提权与语义 CSS 降噪同属推演进行态空间布局重构闭环；切片 3 内投影问题/KPI 标签补齐、14 处商业词表净化、案件卡 4 要素降噪、过程去重与 HITL/只读闭环同属表达层商业化收口闭环。
- landing_order: 1. desk-native-purification -> 2. desk-orthogonal-ia-and-live-run -> 3. desk-commercial-language-and-closures

## 落地关联

- change: `desk-native-purification` (archived 2026-12-06)
- change: `desk-orthogonal-ia-and-live-run` (archived 2026-12-06)
- change: `desk-commercial-language-and-closures` (archived 2026-12-06)
