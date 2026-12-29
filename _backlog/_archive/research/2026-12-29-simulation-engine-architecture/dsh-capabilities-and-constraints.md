---
topic: 2026-12-29-simulation-engine-architecture
intent: 核查 vendor/dsh (0.3.0-rc.4) 真实公开的宿主与客户端扩展能力，盘点 bizsim-pack 当前字节预算、CLI 进程隔离与 10 处 2 引擎硬编码基线，并吸收外部渐进披露与财务建模架构参考。
---

# DSH 公开能力核查与 BizSim 工程硬边界基线

> **核查范围**：所有结论均直读 `vendor/dsh`（钉死 `dsh-v0.3.0-rc.4`，严格排除 `packages/experimental/`）与本仓 `packages/bizsim-pack/`、`checks/gates/`、`snapshots/surface/assembled.json` 源码验证，零猜测。

---

## 1. `vendor/dsh` 宿主侧真实公开能力（非实验）

| 能力面 | DSH 公开机制与源码证据 | 对“动态选择 + 易扩展模拟引擎”的真实价值 | 关键边界与限制 |
|---|---|---|---|
| **多包堆叠与 Cordis DI** | `dsh.profile.bundles` 顺序合并补丁（`vendor/dsh/packages/boot/app-boot/src/profile.ts:753-813`）；跨包服务注入 `export const inject = ['bizsim']` + `ctx.effect` 自动卸载（`vendor/dsh/docs/user/develop/framework/service.md:20-108`；真实范例见 `subagent-spawn-in-process`、`skill-office`、`mcp-manager`） | 伴生包可在不改 `dsh-bizsim-pack` 源码前提下，热插拔注册宿主侧能力并随 `dsh-hmr` 自动清理 | `ctx.bizsim` 当前用普通对象而非 Cordis `Service` 子类，若开放外部注册须返回显式 disposer；**最致命局限见 §3.2（`bsim` 独立子进程看不到 Cordis 内存）** |
| **动态 Skill Provider + Frontmatter** | `ctx.skills.registerProvider`（`vendor/dsh/packages/skill/skill/src/index.ts:346-385`）与 `dsh-skill-filesystem` 支持 YAML frontmatter（`name`/`description`/`whenToUse`/`metadata`）；**对抗审计核实关键坑**：`SkillProvider.list(options)` 仅收 `{ cwd, host, signal }`（无 `scope`），在宿主 `src/index.ts` 注册会落入全局层并**泄漏给全部 4 个子代理**（`R-014`），且逃逸 `tools/evidence/surface.ts` 的 `R-015` 字节统计 | **正确用法**：Lead 专属 `presets/lead/skills/` 放 **1 份由 `ENGINE.md` 编译校验的聚合路由 Skill**（`sim-engines`，`SKILL.md`），既 100% 隔离给 Lead、又 100% 接受 `R-015` 诚实计量；详细建模流程走 Lead 专属只读工具 `bizsim_methods` | `tool-skill` 向目录仅输出 `{ name, description }`（上限 500 字符，且 `pack.ts:565` 要求 `description` 以 `"Use "` 开头、无未引号冒号）；`preset-lead` YAML 不支持局部 patch 插入（非 `group: true`） |
| **动态 Tool Registry** | `ctx.tools.include({ get, getAll })`（`vendor/dsh/packages/core/tools/src/index.ts:217-226`）按每个 `Agent` 在每步计算可见工具（`typed-tools.ts` 已在用）；支持 `ctx.tools.guard()` 单调拒绝 | **高价值**：可提供预建案与案中均可用的只读引擎发现工具（如 `bizsim_methods` 或聚合到现有工具），零增长静态 prompt 字节，直接消灭 `T-034`（BUG-710 读源码猜字段） | 会话中途频繁变更已声明 tool schema 会破坏 KV-cache 前缀（`mcp-client/README.md:214`）；应保持工具签名稳定，让引擎目录作为数据返回 |
| **System Prompt 注入** | `ctx.systemPrompt.section({ interpolate: false })`（仅在变更时发增量 `system/message`，KV-cache 友好）；`ctx.systemPrompt.context({ order, required: true, interpolate: false })`（每轮刷新动态用户态上下文，`case-anchor.ts:132` 已用于 `<=250 B` 案件锚点） | `context()` 适合承载当前活跃案件的 `method=<id>`（始终 `<250 B`）；`section()` 理论上可放慢变摘要，但需警惕每轮常驻税与 `R-015` 契约 | 必须始终传 `interpolate: false`（否则含 `{{...}}` 会抛装配错误）；不应把长篇引擎说明书塞进每轮 `section()` |
| **插件 Config 与 Settings 后端** | `ctx.settings` + `ctx.configEditor` 支持 Schemastery `.volatile()` 热更新并原子写入 `<profile>/cordis.patch.yml`（`vendor/dsh/packages/settings/settings/src/index.ts:220-434`） | 可通过自定义前端页读写 profile 级配置 | **DSH 尚无通用 Schema 自动生成设置页**（`settings/README.md:41` 明确标注 `no shipped client does so yet`）；且 `bizsim-pack` 当前使用零依赖 Standard Schema (`~standard`)，`ctx.settings` 不可见；而工作区 `<workspace>/runs/_run-settings.json` 已天然对 Host + `bsim` CLI 双端可见 |
| **PTC Runtime（沙盒节点）** | `ctx.ptcRuntime`（`@deepseek-ai/dsh-ptc-runtime-node`）在隔离 Node 子进程执行可擦除 TS/JS 脚本并返回无损 JSON（`dsh-base:427` 已挂载） | 仅适合未来受控实验性脚本计算，不适合作为确定性核心门禁引擎 | 无流式输出、无容器后端、**`bsim` 独立 CLI 与浏览器滑块均无法复用**、难以做封闭公式审计（`R-032`） |
| **MCP Manager** | `@deepseek-ai/dsh-mcp-manager`（`web-app:166` 已挂载），支持 `stdio` / `streamable-http` 与 `toolLoading: 'on-demand'` | 仅适合未来**只读上游取数**（如对接抖店/美团/ERP 导出原始账单入 `input/materials/`），绝不适合替代确定性 `bsim calc` | 全局平面须额外 `tools.guard` 隔离角色；**MCP 图形化配置界面 `client-ui-connectors` 属于 `experimental/`（明令禁止依赖）**；破坏离线零依赖与保密案件出网围栏（`egress.ts`） |
| **WebServer HTTP 路由** | `ctx.webServer.register({ kind, path, handler, auth })`（`routes.ts` 已用于 `/bizsim/*`） | **高价值**：可新增只读 `GET /bizsim/methods`、`GET /bizsim/specimens`，让浏览器零硬编码读取已注册引擎元数据与样例 | 无头模式（headless）无 `webServer`，必须继续保持可选 `ctx.inject(['webServer'], ...)` |

> **明令禁止的 `vendor/dsh/packages/experimental/` 包（由 `checks/gates/host-boundary.ts` 与 `pack.ts` 强制拦截）**：`client-ui-connectors`（MCP 表单 UI）、`plugin-market-bundle`（插件市场索引包）、`forge*`、`exec-host*`、`worktree`、`terminal-bundle`、`liveshare`、`webhook*` 等。

---

## 2. `vendor/dsh` 客户端与 Slot 体系真实公开能力

### 2.1 多插件组合与自定义 Slot（核实结果）
1. **浏览器端 Cordis 单根上下文**：所有启用宿主行且声明 `dsh.client.platform: "web"` + `exports["./client"]` 的包，均在同一根 `Context` 中加载并支持 `dsh-client-hmr` 热卸载（`vendor/dsh/packages/client/web/src/boot.ts:50-108`）。
2. **`SlotCore` 无运行时白名单限制，但强约束单声明者与作用域匹配**：`ui-slots/src/client/index.ts:1353` 强制**每个子槽只能由一个组件声明**（重复声明启动即抛错），且 `scoped-slots.tsx:1463` 禁止在 `scope: 'root'`（如 `GuidePage`）中渲染 `scope: 'session'` 子槽（抛不可捕获 `SlotAssemblyError`）。**DSH 官方正解**：用 `ctx.slots.registerFactory` 注册唯一 `scope: 'root'` 的 `SlotFactory`（`'bizsim.studio.lab.host'`）唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`，再由 `DecisionView` 与 `GuidePage` 各自调 `props.renderFactorySlot` 复用，每个 Lab 自动获得独立 `ErrorBoundary` 与 `data-plugin` 样式隔离，零需修改 `vendor/dsh`。
3. **客户端 Cordis Service**：`ctx.provide('bizsimStudio', api)` 同样被 DSH 浏览器端原生支持（已有 11 个官方客户端插件采用）。
4. **不可突破的客户端边界**：
   - 无法动态注册新的 `ctx.remote.<ns>` RPC（`@deepseek-ai/dsh-api-remotes` 为 DSH 构建期固定），插件一律走 `ctx.webServer.register` + `fetch()`。
   - 不支持 feature-to-feature `dsh.client.external` 互引（且 `R-043` 限定 `dsh-bizsim-pack/lib/client.js` 只导出 `{ apply, inject }`）。
   - `dsh-client-ui-primitives` 官方已声明其 `/client` 导出属“收缩中的历史例外”，且**不包含图表库、电子表格、Range Slider 或手风琴**。
   - **利好事实**：DSH Web 主页面无苛刻 CSP 拦截，零外部依赖（`R-003`）下 React 19 + 原生 `<svg>` / `<canvas>` / `<input type="range">` + CSS Modules（`--dsw-*` token）全畅通（现 `charts.tsx` 与 `cashflow-lab.tsx` 已验证）。

### 2.2 与本课题直接相关的公开非实验 Slot（全量 142 个中精选）

| Slot 名称 | 形态/作用域 | 当前 BizSim 占用 | 本课题可用落点 |
|---|---|---|---|
| `main` (`keyed`, `root`) + `sidebar.panellist` / `sidebar.footer.action` | 全局主区 + 左侧导航 | 已占 `bizsim-cases`、`bizsim-guide` | 将 `bizsim-guide` 升级为 **5 大生意沙盘互动体验台**（首屏即可拉滑块 + 一键挑衅试算） |
| `conversation.view` (`list`, `session`) | 会话全宽标签页 | 已占 `bizsim-decision` (`DecisionView`) | 在 `DecisionView` 声明自定义子槽 `bizsim.studio.lab` (`keyed`, `session`) 承载各引擎交互沙盘 |
| `sidebar.right.pane.tab` (`keyed`, `session`) | 右侧可停靠/浮动面板 | 已占 `bizsim-cockpit` (`Brief` / `Process` / `Settings`) | 在 `SettingsTab` 显性化「测算引擎」卡片组；支持一键直达样例沙盘 |
| `conversation.input.left` (`list`, `session`) | 输入框左侧轻入口（不取代原生 composer，`R-038`） | 已占 `bizsim-import-folder`、`bizsim-settings-entry` | 升级轻量状态条：`稳健 · 智能引擎 ▾`，快速切换档位与引擎 |
| `tool.call.toolview` (`keyed`, `session`) | 对话流内工具调用卡片 | 已占 `bizsim_calc`、`bizsim_state` 等 | 把 `bizsim_calc` / `bizsim_methods` 升级为带红绿风险 KPI 的**程序验算回执卡**，CTA 调真实可用 API `openCockpitTab(sidebarRight, 'brief')` / `openDocument`（注：`ToolCallCommonProps` 无 `openView` prop） |
| `settings.section` (`list`, `root`) | DSH 系统设置页独立分节（`ui-settings.config.enabled: false` 仅隐藏开发者页，本槽仍可用） | 未占用 | 增量注册 root 态 `bizsim-engines` 概览与工作区选择节（不可直接挂载 session 依赖的 `SettingsTab`） |
| `conversation.chat.markdown.fence` (`hoc`, `session`) | 对话 Markdown 代码围栏增强 | 未占用 | 备选：未来按语言标识渲染轻量内嵌图卡（不作为一期主依赖） |

> 注：`packages/bizsim-pack/cordis.patch.yml:62-128` 默认禁用了 26 个开发者态宿主 UI 行（含 `ui-plugin-manager`、`ui-skill`、`ui-cordis` 等），因此不应依赖 `plugins.*` 槽位作为小老板默认入口。

---

## 3. 本仓实测硬约束与现状漏洞基线

### 3.1 `R-015` 上下文预算实测余量（来自 `snapshots/surface/assembled.json` & `checks/gates/surface-source.ts`）

| 指标 | 当前实测 | 硬上限 | 剩余空间 | 对引擎设计的直接约束 |
|---|---|---|---|---|
| `totals.patchBytes`（5 角色常驻总和） | **16,436 B** | 16,500 B | **仅 64 B** | 绝对禁止往 `preset-*.patch.yml` 塞引擎说明或新增常驻角色 |
| `lead.patchBytes` | **5,820 B** | 6,200 B | **380 B** | Lead 常驻提示只能做最小指路，不能堆砌多引擎规则 |
| `totals.skillCatalogBytes`（全角色 Skill 目录） | **1,853 B** | 2,200 B | **仅 347 B** | 若直接新增 3 个静态引擎 Skill（~160 B × 3 = 480 B），**立即红灯打爆 `presets.spec.ts` 与 `profile-smoke.ts`** |
| `presets/lead/skills/start/SKILL.md` | **6,240 B** | 6,270 B | **仅 30 B** | 无法在 `start/SKILL.md` 里手写 5 个引擎的选型规则，必须外提至引擎自说明清单 |

### 3.2 Host 与 `bsim` CLI 跨进程隔离墙（架构设计第一铁律）
1. **`bsim` 是独立 Node 子进程**：`packages/bizsim-pack/src/host/deep-tools.ts:183-199` 中 `bizsim_case`、`bizsim_project`、`bizsim_transition` 均通过 `execFileAsync` 启动 `scripts/bsim/cli.mjs`；终端用户与 CI 也直接跑 `bsim calc` / `bsim check` / `bsim advance`。
2. **严格分层护栏**：`tests/contracts/module-surface.spec.ts:132-145` 强制 `src/lib/` 零反向依赖 `src/host/`、`src/cockpit/`、`src/client/`；`state-core.ts:398` 读取 `state.json` 时会调 `getSharedSimulationMethod()` 对未知引擎 ID **fail-closed 抛错**。
3. **保密与审计约束**：`src/hitl/egress.ts:70-128` 之所以对 `./bin/bsim` 豁免保密案件的 shell 围栏，前提是 `bsim` 只执行包内封闭静态审计代码；`pack-id.ts` 的 `behaviorDigest` 仅哈希 `packages/bizsim-pack`（`R-011` 禁止把可变 profile 配置混入 `behaviorDigest`）。
4. **推论**：任何只在 DSH Cordis 内存注册、而 `cli.mjs` 无法确定性验证的引擎，都会导致 `bizsim_transition`、`bsim check`、`bsim export` 异机复现全部崩盘。

### 3.3 当前代码库中已蔓延的 20 处“2 引擎硬编码泄漏”（经全仓对抗核实）
在加入第 3 个引擎之前，必须先封堵以下 20 处泄漏（原盘点 10 处，对抗审计补齐第 11–20 处，详见 [adversarial-audit-and-hardening.md](adversarial-audit-and-hardening.md) §4）：
1. `src/lib/scenario-render.ts:335, 375, 424` — `if (method === 'multi-period-cashflow')` 分支硬编码投影 `SCENARIOS.md` 与 `FINAL.md` 摘要表。
2. `src/lib/brief-crosscheck.ts:137-297` — 封闭联合类型 `WhatIfLedger | CashflowLedger` 及单位假设硬编码。
3. `src/lib/panel-render.ts:90` — `summarizeScenariosForBrief` 硬编码回退读取 `timeseries.json` / `model.json`。
4. `src/lib/iteration-diff.ts:94-126` + `shared/contracts.ts:535` + `scripts/bsim/commands/rerun.ts:44` — 硬编码双文件、`source: 'model' | 'timeseries'` 封闭联合及 `rerun` 未快照 `state.json`。
5. `src/lib/pack.ts:212-243` — `detectDeterministicCalc` 硬编码两类场景文件。
6. `src/lib/navigation.ts:139` + `presets/lead/skills/{start,simulate}/SKILL.md` — 路由文案硬编码。
7. `src/cockpit/studio.ts:220, 575-626, 740-758` + `shared/contracts.ts:741` — `referencedBasisIdsOf` 只读 `model.json`（静默截断 bug），且 `extra?.cashflow` 与 `conditional_refs` 仅透传 cashflow。
8. **`src/cockpit/specimen.ts:146`（服务端报 400）+ `src/client/contract/specimen-store.ts:38`** — 双端硬编码只放行 `what-if` 样例！
9. `src/client/decision/studio-labs.tsx:218` + `src/client/intake/guide.tsx:96` + `src/lib/run-settings.ts:20` + `scripts/bsim/commands/lifecycle.ts:99` + `src/cockpit/new-case.ts:106` — 封闭 `STUDIO_LABS`、唯一样例 `cafe-payback`、工作区设置缺引擎维度且 `init`/`createCase` 未读取。
10. `src/shared/artifact-schemas.ts:40-41` + `src/lib/gate-hints.ts:250, 351` + `src/host/case-anchor.ts:90-118` + `checks/gates/workspace.ts:48` + `tools/build/pack.ts:62-74` + `src/shared/what-if.ts:317-348`（单位词表缺 `click/return/buyer/份` 且 `days` 撞期）。

---

## 4. 外部业界架构参考（定向检索提炼）

1. **Anthropic Agent Skills 三层渐进披露（Progressive Disclosure）**：
   - **Level 1（常驻元数据）**：只暴露极短的 `name` + `description`（frontmatter 触发条件），避免把完整 schema 灌进上下文（5–10 个工具/引擎全量塞入可吃掉数万 token 并降低选择准确率）。
   - **Level 2（按需指令体）**：意图匹配后才加载 Markdown 流程说明（步骤、字段契约、最小可过检样例）。
   - **Level 3（代码与执行）**：确定性计算在代码/CLI 内执行，模型只见结构化结果，绝不把计算代码本身灌入上下文。
   - **与 DSH 的天然契合**：DSH `ctx.skills` + `tool-skill` + `bizsim_methods` 恰好原生实现了这三层，且完全呼应“每个引擎显性 ID + 类 SKILL frontmatter”的直觉。
2. **现代财务建模引擎（Causal / Runway 等）：可组合模块 vs 自造 DSL 陷阱**：
   - 强契约可组合域模块（清晰 Inputs / Outputs / 守恒律 / 因果血缘）在确定性、可审计性与性能上远胜传统自由表格；
   - 自造通用 DSL 虽然灵活，但必须维护完整解析器、类型/量纲检查器与循环依赖求解器——在 LLM 驱动且受 `R-032`/`R-033` 约束的审计型产品中，成本与幻觉风险极高。
3. **中小老板交互沙盘 UX 最佳实践**：
   - 滑块 + 精确输入联动，`<50ms` 瞬时重算；
   - 三个最能瞬间说服老板的可视化锚点：**保本交叉线（安不安全）**、**现金断流谷底（活不活得过）**、**毛利/现金瀑布图（钱到底漏哪了）**——配合“一键压力测试”让红线当场变红，比十页文字说明书更具说服力。
