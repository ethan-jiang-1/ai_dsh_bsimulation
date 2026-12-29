---
topic: 2026-12-29-simulation-engine-architecture
intent: 记录三路独立冷启动对抗审计（协议/门禁/CLI、财务数学/守恒律、DSH 槽位/构建/客户端/问数）发现的全部真实缺陷，并给出源码级验证后的加固方案，确认无逻辑与工程暗雷后再晋升为 Issue。
---

# 三路独立对抗审计与逻辑加固台账

> **审计方法**：在不共享草稿偏置的前提下，派出三路独立审计分别直读 `vendor/dsh`（`0.3.0-rc.4`）与 `packages/bizsim-pack` 源码及门禁，逐项轰炸原研究蓝图与 5 页原型，累计捕获 **24 项真实 P0/P1 级缺陷**与 **10 处漏盘硬编码（合计 20 处）**。以下所有缺陷均已完成架构级修补并同步回写其余 5 份研究文档与 `ux/` 原型。

---

## 1. DSH 槽位、构建链与客户端硬伤（原蓝图必崩/必红点，已全部加固）

| 编号 | 级别 | 原蓝图漏洞（实测源码证据） | 最终加固方案 |
|---|---|---|---|
| **A-01** | **P0 必崩** | `DecisionView`（`session`）与 `GuidePage`（`root`）重复声明 `children: { 'bizsim.studio.lab': { scope: 'session' } }`——DSH `ui-slots/src/client/index.ts:1353` 启动即抛 `already declared`，且 `scoped-slots.tsx:1463` 在无 `SessionProvider` 的 `GuidePage` 抛不可捕获的 `SlotAssemblyError` | 改用 DSH 官方 `SlotFactory` 模式（同 `ui-settings-general`）：在 `registration.tsx` 注册**唯一** root 作用域工厂 `'bizsim.studio.lab.host'`，由它唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`；5 套只读 Lab 入驻 `bizsim.studio.lab`，`DecisionView` 与 `GuidePage` 统一调 `props.renderFactorySlot('bizsim.studio.lab.host', { engineKey, labProps })` |
| **A-02** | **P0 必红** | 服务端 `src/cockpit/specimen.ts:146` 硬编码 `studio.model.derived.length === 0` 返回 HTTP 400（所有非 `what-if` 样例全拒），且 `cockpit/studio.ts:740` 只透传 `extra?.cashflow` 并丢失 3 个新引擎的 `conditional_refs` | 在 `src/shared/methods/registry.ts` 新增同构 `hasStudioModelData(studio)`（并由 L0 `src/client/contract/` 复用），同步替换 `specimen.ts:146` 与 `specimen-store.ts:38`；在 `MethodStudioModel` 泛化每引擎载荷与 `conditionalRefs` 透传 |
| **A-03** | **P0 必红** | 试图让 `tools/build/pack.ts` 在构建时直接内联 `ENGINE.md`——但 `vitest`、`tsx`、`node cli.mjs`、`tsc -b` 均直跑原始 `.ts` 不走 `pack.ts`，且 `pack.ts:74` 不哈希 `.md`，把 SOP 正文塞进 `shared/` 还会污染浏览器包 `lib/client.js` | 遵循 `extension-catalog.ts` 先例：保留 `ENGINE.md` 为人工单一事实源，新增确定性生成器 `method-manifests.ts --check`（拟置于 `tools/build/`，接入 `checks/gates/pack.ts` 与 `collectPackInputFiles`），产出两份受跟踪标准 `.ts`：**`manifests.generated.ts`**（拟置于 `src/shared/methods/`，仅轻量路由元数据，进浏览器）与 **`guides.generated.ts`**（拟置于 `src/lib/methods/`，仅 Node 侧完整 SOP 与最小 JSON 骨架） |
| **A-04** | **P0 必红** | `tool.call.toolview` 卡片设计了 `openView('decision')` 按钮——实测 `vendor/dsh/packages/client/ui-tool/src/client/contract/slots.ts:53-73` **不存在 `openView` prop**（且视图 ID 实为 `bizsim-decision`） | 卡片 CTA 改调真实公开 API：`openCockpitTab(ctx.sidebarRight, 'brief')` + `openDocument(sessionId, runPath, 'scenarios/SCENARIOS.md')`；绝不用假 DOM 点击（守 `R-042`） |
| **A-05** | **P0 必红** | `contract/specimen-store.ts`（L0）直接引 `decision/studio-labs.tsx`（L1）触发 `verify-client-domain-graph` 零债务红灯；且 `cockpit-client.spec.ts:306` 钉死 `GuidePage` 零 `<input>`、`specimen.spec.ts:91` 钉死 10 路由 | 把无 React 的 `hasStudioLabData` 放入 L0 `src/client/contract/`；`GuidePage` 通过 `renderFactorySlot` 零跨 L1 渲染 Lab；在 Phase 0 OpenSpec 变更中显式同步更新 `cockpit/workspace-ui/spec.md`、`cockpit-client.spec.ts`、`specimen.spec.ts`、`dsh-plugin-lifecycle.spec.ts` |
| **A-06** | **P0 双漏** | 在宿主 `src/index.ts` 调用 `ctx.skills.registerProvider` 会注册进 **GLOBAL 全局层**，且 `SkillProvider.list` 只收 `{ cwd, host, signal }` 无 `scope`，导致引擎 Skill **泄漏给全部 4 个子代理**（`R-014`）且完全逃逸 `tools/evidence/surface.ts` 的 `R-015` 字节统计 | **彻底放弃全局 `registerProvider`，正式定案强化版 S1**：在 Lead 专属 `presets/lead/skills/` 放置**唯一静态 Skill** `sim-engines`（`SKILL.md`，退役旧 `multi-period-cashflow/SKILL.md`，净增仅 **+21 B**，总计 ~1,874/2,200 B，`description` 严格以 `"Use "` 开头且无未引号冒号），由 `method-manifests.ts --check` 防漂移；搭配 **第 8 个只读进程内工具 `bizsim_methods`**（预建案与案中均仅对 Lead 可见，+17 B 在 64 B 余量内） |
| **A-07** | **P1 高危** | `settings.section` 虽在 `ui-settings.config.enabled: false` 下可用，但它是 `scope: 'root'` 无 `sessionId`，不能直接塞 `SettingsTab`；同时 `jscpd`（6 行/60 token）与 `R-042` 零 `#hex` / CJK 白名单 / 样例 `.md` 仓内路径扫描易踩坑 | `settings.section` 注册独立的 root 态引擎目录+工作区选择器；Phase 0 先抽 `method-kit.ts` 与 `chart-kit.tsx` 再建引擎 #3；前端 SVG 严格 `currentColor` / `var(--dsw-*)`；若拆 `dictionaries-zh-methods.ts` 同步更新 `cockpit-client.spec.ts:961` 白名单 |

---

## 2. 协议状态机、门禁与少数据落盘硬伤（已全部加固）

| 编号 | 级别 | 原蓝图漏洞（实测源码证据） | 最终加固方案 |
|---|---|---|---|
| **P-01** | **P0 必红** | `missing-data-elicitation.md` 把倒推项写成 `route_or_revisit: reverse_breakeven`——实测 `gates/basis.ts:123` 强制 `/^(human_now\|hard_stop)\b/i`，`gates/sources.ts:55` 同样拒绝 | 改写为合法前缀 **`human_now: verify against reverse_breakeven threshold`**（无需破坏现有门禁正交性），`## Coverage` 的 `route` 保持 `human_now` |
| **P-02** | **P0 必红** | 把 `status: missing, use_mode: blocked` 的 `B-*` 传入场景计算——`calc.ts:53,93` 的 `eligibleBasisForCalc` 直接拒绝 `missing`/`blocked` 导致 `bsim calc` 抛错 | **倒推保本不把 `missing` 项塞进数值输入**（与现有 `calc.breakeven_daily_units.v1` 同理）：引擎支持显式 `mode: "reverse_breakeven"` + 闭集倒推公式（如 `fc.breakeven_repeat_orders_per_buyer.v1`），仅用元数据指针 `solved_for_basis_ref: "B-xxx"` 校验其确为 `missing`；`DECISION.json#gaps[]` 记录 `critical: true`（`ready_with_gaps` 合法过 `checkBrief`），`change[].current` 用 `"unknown (missing in basis)"`（避开占位符拦截） |
| **P-03** | **P0 漏洞** | `bsim method set` 只查 `basis_digest === null`，但 `basisDigest()` 不哈希 `method` 且 `basis_digest` 要到 `advance --to simulated` 才写入——导致 Agent 可在人类点完 `basis_authorize approve` 后偷换引擎！ | `bsim method set` 新增硬拦截：**若 `checkAuthorize(runDir).ok === true`（已有匹配当前摘要的 `approve`）直接拒绝**！标准顺序写死为：人批卡 → **`bsim method set` 先改（不耗 `ask_receipt` `call_id`，调 `mutateStateWithAudit` 同步 `CURRENT.md` + `journal.md`）** → 再 `bsim decide --type basis_authorize --option approve --digest <64-hex> --note "method=<id>"`（消耗 1 张 `v14` `ask_receipt`）→ `advance --to simulated`；并暴露为 `bizsim_case({ action: 'method_set' })` |
| **P-04** | **P0 必崩** | `bsim rerun` 重置 `phase = basis` 后若跨迭代改引擎，`rerun.ts:44` 未备份 `state.json` 且 `IterationMetricChange.source`（`contracts.ts:535`）是封闭 `'model' \| 'timeseries'`，导致 `iteration-diff` 崩盘或丢指标 | 放宽 `IterationMetricChange.source` 为 `string`；`iteration-diff.ts` 遍历全部注册引擎提取各迭代存在的指标文件（并在 `rerun.ts:45` 一并快照 `state.json`）；确认 **`RUN_SCHEMA_VERSION` 可稳守 `14` 无需升版** |
| **P-05** | **P1 交互** | DSH `QuestionComposer.tsx:489` 单选点击会**立即跳下一题**，若把“填粗数/流水”做成单选按钮会误跳；且在 `phase === basis` 凭空插问询卡违背 `R-017` 与 `create_goal` 窗口 | 口袋账单 `<=3` 问落于 **Pre-Case Triage（`start` Step 2，紧跟 `create_goal` 之后、H0 之前）**，单选选项只放非输入项（`1. 先按行业保守档暂估（标黄牌）(Recommended)` / `2. 我真不知道 → 直接倒推保本红线`），粗数与流水引导直接填在 DSH 原生内置的 `InlineAnswerRow` 自由文本框；`basis` 阶段缺口合入唯一 `basis_authorize` 卡 |
| **P-06** | **P1 口径** | 行业保守暂估（答法 3）未指定合法 `SRC-*` 来源（`gates/sources.ts:141` 强校验）；`_run-settings.json` 把 `simulation_method` 放进 `SETTINGS_FIELDS` 或带 `"custom"` 会撞毁 `posture.ts:84` 与 `reachability.spec.ts` | 行业暂估登记独立 `SRC-N`（`kind: "model_inference"` 或 `"human_statement"`，`readiness: "reference_only"`，`sha256: "not_available"`），且按公式输入 DAG 精准透传 `conditional_refs`；`_run-settings.json` 保持 `v: 1`，`simulation_method` 像 `locale` 一样**独立于 `SETTINGS_FIELDS`/`POSTURE_FIELDS`**，**去掉无意义的 `"custom"`**（仅 `'auto'` + 注册引擎 ID），同时接入 `bsim init`（`lifecycle.ts:99`）与 `cockpit/new-case.ts:106` |
| **P-07** | **P1 截断** | `host/case-anchor.ts:90-118` 在长 slug 下超过 250 B 时会静默丢弃 `method=inventory-working-capital`；`gate-hints.ts:351` 未传入 `methodId` | 提升 `method=<id>` 在 `renderCaseAnchor` 里的保留优先级（不因长 slug 被裁）；为 `deriveGateHints` 增加可选 `{ methodId }` 并从 `typed-tools.ts:766` 与 `commands/check.ts:81` 透传 |

---

## 3. 财务数学、会计守恒律与 `R-033` 单位校验硬伤（全部已数值验算修正）

| 编号 | 级别 | 原蓝图/原型数学漏洞（数值反例已证实） | 最终精确修正式 |
|---|---|---|---|
| **M-01** | **P0 算错** | **`pricing-channel-mix` 保本涨幅公式错误且循环**：原混合公式 `(CM_base/cm_new - Q_base)/Q_base` 会随用户猜的 `newLiftPct` 漂移，且暗中假设原价堂食老客也跟着暴涨 60%（导致低估真实所需涨幅 18–38 个百分点！）；而原型 `app.js` 的简化版又漏掉“原渠道涨抽佣但无分流”与多 SKU 组合 | **统一精确闭式解**：先算迁移后增客前缺口 $\text{Shortfall} = \text{CM}_{\text{base}} - \sum (Q_{\text{base}} + M_{\text{in}} - M_{\text{out}}) m_{\text{post}}$；再算增量组合边际贡献 $m_{\text{inc}} = \sum \alpha_{s,c} m_{\text{post}}(s,c)$；若 $\text{Shortfall} \le 0$ 判 `already_accretive`；若 $m_{\text{inc}} \le 0$ 判 `unachievable_negative_margin`（`null`）；否则精确解 $\text{Shortfall} / (m_{\text{inc}} \cdot \sum Q_{\text{base}})$。同时强制有向迁移边 `migrations[]`、防负销量守卫 `migrated_out <= base_units * (1 + min(0, volume_lift_ratio))`、支持美团**保底抽佣 `min_commission_per_order`** 与平台补贴区分，字段统一改 `*_ratio` 消灭 100 倍量级坑 |
| **M-02** | **P0 悖论** | **`funnel-cohort` 多渠道辛普森悖论**：两渠道 AOV 不同时，单一标量 `return_rate` 不可能同时满足 `net_roas == gross_roas*(1-r)` 与 `true_net_cac == gross_cac/(1-r)`，会导致门禁误报 FAIL | 守恒律分层：**单格 `(m, c)`** 校验精确单渠道恒等式；**组合汇总**按“和之比”显式区分订单退货率 `blended_order_return_rate`（对应 `true_net_cac`）与 GMV 退货率 `blended_gmv_return_rate`（对应 `first_order_net_roas`） |
| **M-03** | **P0 算错** | **`funnel-cohort` 复购退货基数错位 + 隐性 `1.6` 系数 + 误判 `>100%` 不可行**：`app.js:312` 混用毛/净复购单（高估 31%）、`Math.max(0, ...)` 隐瞒负毛利复购、隐藏 `1.6` 倍常数，且快消品 6 个月人均复购单数完全可 `>1.0`；另未处理不可二次销售的退货货损 | 拆清 `repeat_gross` → `repeat_net` / `repeat_ret`，增加 `return_cogs_recovery_rate ∈ [0,1]`，删除隐性 `1.6` 与负数截断；倒推指标正名为无上界的 **`fc.breakeven_repeat_orders_per_buyer.v1`**（每净客需复购净单数，彻底消除百分比歧义）；同时拆清**单位队列轴（参考队列 `m=1`，避免右截断偏差）**与**日历营销现金轴（`t=1..H`）**，统一 `payback_kind` 枚举并严格保证非 `recovered` 时 `cac_payback_month === null` |
| **M-04** | **P0 爆炸** | **`inventory-working-capital` 周粒度 AR 滞后爆炸 + 季节性 GMROI 误翻倍 + 负压款被截断 + 缺 FIFO 价值守恒**：周粒度下 `ar_days=14` 用稳态公式会算出 `AR = 2×累计营收` 与负回款；6 个月羽绒服季乘 2 虚夸 GMROI 翻倍；`Math.max(0, NWC)` 破坏账期占优（负 NWC）时的守恒律 | ① **精确滞后 AR**：令 $q=\lfloor \text{ar\_days}/D\rfloor, f=(\text{ar\_days}\bmod D)/D$，$\text{AR}(t)=\sum_{k=0}^{q-1}\text{Rev}(t-k)+f\cdot\text{Rev}(t-q)$（当 $\text{ar\_days}\le D$ 与 `multi-period-cashflow.ts` 逐比特一致，周粒度永不爆炸）；② 显式 `opening_lots[]` + **FIFO 价值守恒** $V_{t-1}+R^{\text{val}}_t-\text{COGS}^{\text{norm}}_t-\text{COGS}^{\text{clr}}_t\equiv V_t$；③ 逐期供应商资产负债递推（兼容期初 AP/Prepay、$L=0$、$K=0$ 与延期滑块）；④ 主指标改为 **周期 GMROI（Horizon GMROI）** 禁用季节品虚夸年化，保留带符号 `net_working_capital_tied(t)`，分母为 0 严返 `null`；⑤ MOQ 精确守卫 `qty === 0 \|\| (qty >= moq && (qty - moq) % multiple === 0)` |
| **M-05** | **P0 撞门** | **现有 `src/shared/what-if.ts:317-348` 单位校验器直接拦死新引擎**：`validCount` 缺 `click`/`return`/`buyer`/`份`；且 `parseUnitSpec("days")` 把天数当成 `period: 'day'`，导致 `ar_days` 在月/周模型里触发周期不匹配报错 | 在共享 `primitives.ts` 中将**期间速率**（`/month`、`/月`）与**时长标量**（`days`/`天`）彻底拆开，补全计数分母词表，统一 `roundHalfAway`、`ceilExact` 与 `resolvePayback`，所有机读工件严格使用 ISO 币种（`CNY`/`USD`/`EUR`，禁 `"¥"`） |
| **M-06** | **P0 漂移** | `ux/frontend.html` 硬编码 `-¥3.9万`/`49%` 与 `app.js` 算出的 `-¥3.6万`/`30.8%` 矛盾，文档 `+68%` 与 `app.js` `+78.6%` 矛盾 | 全部清理：`frontend.html` 回执卡改为**启动时直调 `evalFunnel` 实时渲染**（零手抄派生数），同步对齐所有文档与原型数值 |

---

## 4. 完整 20 处硬编码泄漏闭环清零清单（原 10 处 + 审计补齐 10 处）

Phase 0 落地前须按本清单一次性闭环，确保后续新增引擎 #3/#4/#5 及 #6 零改核心文件：

1. `presets/lead/skills/start/SKILL.md` · 2. `presets/lead/skills/simulate/SKILL.md` · 3. `src/lib/navigation.ts:139`
4. `src/lib/scenario-render.ts:335, 375, 424` · 5. `src/lib/brief-crosscheck.ts:137-297, 323, 635`
6. `src/lib/panel-render.ts:90-128` · 7. `src/lib/iteration-diff.ts:94-126` · 8. `src/lib/pack.ts:212-243`
9. `src/cockpit/studio.ts:220`（静默截断 bug）· 10. `src/lib/gate-hints.ts:250, 351`（缺 `methodId` 参数）
11. **`src/cockpit/specimen.ts:146`**（`derived.length === 0` 报 400）· 12. **`src/client/contract/specimen-store.ts:38`**
13. **`src/cockpit/studio.ts:575-626, 740-758` + `src/shared/contracts.ts:741`**（载荷与 `conditional_refs` 泛化）
14. **`src/shared/contracts.ts:535` + `scripts/bsim/commands/rerun.ts:44`**（跨引擎重跑 diff 与 `state.json` 快照）
15. **`src/shared/artifact-schemas.ts:40-41`** · 16. **`src/client/decision/studio-labs.tsx:218`**（迁移至 `bizsim.studio.lab` `SlotFactory`）
17. **`src/host/case-anchor.ts:90-118`**（防 250 B 裁掉长引擎 ID）· 18. **`checks/gates/workspace.ts:48`**
19. **`scripts/bsim/commands/lifecycle.ts:99` + `src/cockpit/new-case.ts:106`**（接入 `_run-settings.json#simulation_method`）
20. **`tools/build/pack.ts:62-74` + `checks/gates/surface-source.ts:144`**（纳管 `ENGINE.md` 新鲜度哈希与前缀校验）
