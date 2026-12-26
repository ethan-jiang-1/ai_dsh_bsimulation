---
topic: live-run-reliability-and-trust-ux
intent: 盘点真实推演运行态的防犯错缺口、双沙盘算法接缝与决策台信服感表达问题，作为逐条敲打与定性的工作底稿
---

# 真实推演可靠性、双沙盘接缝与决策台信服感盘点

> 本文档是逐条敲打与定性的活底稿，不直接授权实现；每条敲定结论后，再按 `_backlog` → `openspec` 流程切分卡片与变更。

## 一、总览与现状基线

本文已完成从 **阶段 0（材料入库）→ 阶段 1（立项/设定/双沙盘路由）→ 阶段 2（依据冻结）→ 阶段 3（算账/多代理复核）→ 阶段 4（简报合成/人类拍板）→ 阶段 5（交付带走）→ 贯穿运行容错与实盘压测 → 界面信服感表达** 的全生命周期 14 点排查。

经过前期的文件文法收口、单写者锁、角色文件围栏、仓库门禁与 IA-1 首访入口建设，仓库在**静态合规与防越权层面**已经很硬：

- **已扎牢的防线**：`G1–G21` Fail-Closed 文档与路径文法（`document.ts` / `md.ts` / `paths.ts` / `write.ts`）、`bsim` 单写者与 `withLock` 修订锁、5 角色最小权限与 `hitl/role-guard`、`present` 宿主回执、`pack-artifact` / `pack-install` 发布与双语词典校验、以及 IA-1 双语品牌 / 四步原理页 / 只读 `cafe-payback` 示例决策台。
- **真正还薄的四块面**：
  1. **源头与数字真源断链**（`#10`、`#11`、`#12`、`#1`）：材料截断/图片漏抽、Basis 双视图数值漂移与未就绪项闯入计算、`what-if` 情景矩阵未重算、`DECISION.json` 未与四份真源对账；
  2. **人类主权、复核与实跑防绕圈**（`#2`、`#3`、`#4`、`#13`）：拍板缺少宿主真回执、独立复核存在注水空间、熔断器清零与受限命令冲突、推演设定未兑现及盲评防带节奏；
  3. **双沙盘与交付/界面信服感**（`#9`、`#6`、`#7`、`#8`、`#14`）：第二个算法 `multi-period-cashflow` 路由与表达断层、决策台四项验真凭证与视觉失真、进行中自愈透明度、以及「复制一页纸」暴露机器语法；
  4. **长跑断线恢复与实盘体检**（`#5`）：中断重入脆弱点与真实模型轨迹体检闭环。

### 关联活跃触发器与硬约束

- **活跃触发器**（见 [openspec/triggers.md](../../../../openspec/triggers.md)）：`T-023`（L4 真人走查）、`T-027`（带真实工具调用的实录会话回放）、`T-032`（宿主托管不可写 HITL 存储迁移）、`T-034`（门禁字段契约一次读懂）、`T-035`（乱读案件外文件的轨迹嗅探）、`T-036`（中文案件工具描述漂移英文）。
- **不可逾越护栏**（见 [CHARTER.md](../../../../CHARTER.md) 与 [openspec/rejected/](../../../../openspec/rejected/README.md)）：不改 `vendor/dsh/`；`bsim` 为唯一 `state.json` 写者（`R-019`）；保留人类决策主权（`R-023`）；不做静默单位/币种换算（`R-033`）；不让客户端写盘或扫盘（`R-037`）；不把专家席位做平均值（`R-035`）；不扩写无界静态 Bash 模拟（`R-060`）；不放弹窗审批卡（CHARTER §17）。

---

## 二、全生命周期 14 点总表（#1–#14）

| 全流程阶段 | 编号 | 议题 | 严重度 / 杠杆 | 当前状态 |
|---|---|---|---|---|
| 阶段 0 · 材料入库 | **#10** | 材料解析失真、图片表格漏抽与静默截断 | P0 · 源头失真 | 已敲定 |
| 阶段 1 · 立项与路由 | **#9** | 双沙盘路由断层与 `multi-period-cashflow` 闭环 | P1 · 高杠杆 | 已敲定 |
| 阶段 1 · 设定与多轮 | **#13** | 推演设定（Posture）兑现、候选 / 重跑对比与盲评防带节奏 | P1 · 中高杠杆 | 已敲定 |
| 阶段 2 · 依据冻结 | **#11** | Basis 双视图数值漂移 & 未就绪项闯入 `base` 计算 | P0 · 高杠杆 | 已敲定 |
| 阶段 3 · 建模算账 | **#12** | `what-if` 情景矩阵（`upside`/`downside`）脱钩：只算 `base` 单点 | P0 · 高杠杆 | 已敲定 |
| 阶段 3 · 独立复核 | **#3** | 独立复核防注水（Panel / PEV / 非公式数字） | P1 · 中高杠杆 | 已敲定 |
| 阶段 4 · 简报合成 | **#1** | 跨文档真相断链（`DECISION.json` ↔ 四份底层真源） | P0 · 高杠杆 | 已敲定 |
| 阶段 4 · 人类拍板 | **#2** | 人类决策主权缺少宿主真回执（H0 / 依据授权 / H1 / H2） | P0 · 高杠杆 | 已敲定 |
| 阶段 5 · 交付带走 | **#14** | 交付物外发体验落差（`FINAL.md` 与「复制一页纸」暴露机器语法） | P1 · 高感知 | 已敲定 |
| 贯穿 · 实跑容错 | **#4** | 实跑防绕圈、契约学习税与受限命令冲突 | P0 · 高杠杆 | 已敲定 |
| 贯穿 · 恢复压测 | **#5** | 长跑断线恢复与真实模型轨迹体检闭环 | P1 · 中高杠杆 | 已敲定 |
| 界面 · 可核验性 | **#6** | 决策台「四项验真凭证」与清理残留工程串 | P1 · 高感知 | 已敲定 |
| 界面 · 视觉诚实 | **#7** | 修正削弱信任的视觉失真与反方 / 边界权重 | P1 · 高感知 | 已敲定 |
| 界面 · 现场透明 | **#8** | 推演进行中的现场透明度与自愈可见度 | P2 · 中高感知 | 已敲定 |

### 建议逐一突破的分组节奏

- **Wave A（源头与数字真源，最致命）**：`#10` → `#11` → `#12` → `#1`
- **Wave B（人类主权与复核防绕圈）**：`#2` → `#3` → `#4` → `#13`
- **Wave C（双沙盘与界面信服感）**：`#9` → `#6` → `#7` → `#8` → `#14`
- **Wave D（断线恢复与真模型压测）**：`#5`

---

## 三、逐条拆解（#1–#14）

### #1 跨文档真相断链（`DECISION.json` ↔ 四份底层真源）

- **现状源码坐标**
  - [brief-core.ts](../../../../packages/bizsim-pack/src/lib/brief-core.ts)
  - [gates/brief.ts](../../../../packages/bizsim-pack/src/lib/gates/brief.ts)
  - [gates/final.ts](../../../../packages/bizsim-pack/src/lib/gates/final.ts)（对照：仅 `checkFinal` 校验了部分 `B-*`/`SRC-*`/`DEC-*` 引用）
- **实际会犯什么错 / 为什么削弱信服**
  - `checkBrief` 主要核对 `DECISION.json` 自身必填字段、枚举合法性与渲染摘要一致，缺少对四份底层硬真源的机器对账：
    1. `crux[].refs` 与 `change[].source` 里的 `B-*` 未校验是否真实存在于 `basis/basis.json`；`change[].current` / `effect` 未核对 `scenarios/model.json`（或 `scenarios/timeseries.json`），Lead 可以手填一个未经 `bsim calc` 验算的数字照样过门禁；
    2. `against.dissent[]` 未核对 `panel/verdicts/*.json` 中所有 `oppose` / `strong_oppose` 席位，存在漏写或弱化反对意见的缝隙；
    3. `gaps[]` 未核对 `basis.json` 中全部 `decision_critical` 且 `missing` / `conflicting` 的条目，关键缺口可能从决策台静默消失；
    4. `instrument.validation` 与 `conditions[]` 未和最新 `VALIDATE.md` 的 `validation_verdict` 及 `DISPOSITION.md` 中 `defer` 的 `MAJOR/CRITICAL` finding 对账。
- **候选改善思路与约束边界**
  - 方案 A：在 `checkBrief` 中补齐四向交叉硬对账，违反即阻断并指出具体漏项/错配文件；
  - 方案 B：更深一层，由 `bsim brief --write` 直接从底层真源投影客观事实段（已标缺的 `B-*`、反方席位、校验结论、已算出的派生指标），Lead 只写判断与叙事，减少手工抄写误差；
  - 约束：遵守 `R-034`（`DECISION.json` 为唯一简报源）与 `R-035`（专家席位不平均）。
- **待敲打问题**
  - 对 `change[].effect` 等字段做硬核对时，遇到 `not_computed: true` 或非公式场景怎么定边界？
  - `bsim brief --write` 自动投影客观段是否会引入新的 schema 迁移成本，还是先在 `checkBrief` 做只读交叉门禁更轻？
  - 对旧版 `v9..v11` 历史案件是只豁免不追责，还是要求兼容通过？
- **结论（已敲定）**：坚持 `DECISION.json` 单简报真源（`R-034`），建立**四向跨文档硬对账门禁 + 客观事实段确定性同步辅助**，同时把对账结果直接变成决策台的真凭实据。
  - **防幻觉（后台扎实）**：补齐 v13 `DECISION.json` 机器链接字段（`gaps[].basis_ref`、`change[].metric_id` / `scenario_id` / `strategy_id` / `formula_ref`，同步更新 `assessment/DECISION.template.json` 与 `synthesize/SKILL.md`），并在 `checkBrief` 中新增结构化四向对账引擎 `briefCrossCheck`（`run_schema_version >= 13` 强门禁，v9–v12 历史案豁免守住 `R-028`）：
    1. **对账 `basis/basis.json`**：`crux[].refs`、`change[].source`、`gaps[].basis_ref` 中全部 `B-*` 必须真实存在；所有 `decision_critical` 且 `missing`/`conflicting` 的 `B-*` 必须进入 `gaps[]`，不得静默消失；`change[].current`（当 `source` 为数值 `B-*`）须与 `basis.json` 一致；
    2. **对账 `scenarios/model.json` 或 `scenarios/timeseries.json`**：`crux[].formula_ref` 必须是本案实际已算出的公式（不仅在全局目录注册）；非 `not_computed` 的 `change[]` 行按 `effect_kind` 精确匹配——`level`/`duration`/`ratio`/`ending_cash` 核对 `derived[].output`（基线或指定 `scenario_id`）或 `timeseries.json.strategies[strategy_id].computed.summary[formula_ref]`，`delta` 核对 `#12` 多情景相对 `base` 的差值（绝不把差额拿去和基线水平值硬比）；标 `not_computed: true` 的行须给原因且在 UI 明确标注“非公式估算”；
    3. **对账 `panel/verdicts/*.json`**（`quick_review` 豁免）：每个 `stance ∈ { oppose, strong_oppose }` 的席位必须在 `against.dissent[]` 中留痕且 `lens` 对应，禁止弱化或漏报反对意见（守住 `R-035`）；
    4. **对账最新 `VALIDATE.md` 与 `DISPOSITION.md`**（`quick_review` 豁免，区分 `pev/a` → `validation.assessment` 与活跃候选 `pev/c` → `validation.candidate`）：`instrument.validation.assessment` 须与最新 `validation_verdict` 一致；最新 `DISPOSITION.md` 中所有 `defer` 状态的 `CRITICAL`/`MAJOR` finding（大小写归一化为小写 `critical`/`major`）必须映射到 `instrument.validation.conditions[]`（且状态非 `satisfied`），堵住 `adopt` 绕过未满足关键护栏的漏洞。
  - **UX/UI 信服感**：`briefCrossCheck` 输出结构化四维对账状态，由 `projection.ts` 只读透出到决策台（联动 `#6`），呈现真实由门禁背书的「四项验真凭证」（依据核对 · 公式复算 · 反方留存 · 独立验证一致），绝不摆装饰性绿勾。
  - **Fresh Agent 友好与内化**：新增 `bsim brief --sync-facts <run>` 辅助命令，从四份底层真源自动预填/同步客观事实字段（缺失 `B-*` 缺口、反对席位骨架、公式重算值、验证结论与延后条件、`provenance`），让 Lead 与未来 Fresh Agent 专注写商业判断而非当人肉抄写员；单一对账函数同时服务 `checkBrief` 与 `projection.ts`，杜绝第二事实源。

---

### #2 人类决策主权缺少宿主真回执（H0 / 依据授权 / H1 / H2）

- **现状源码坐标**
  - [CHARTER.md §6](../../../../CHARTER.md)（明确注明 `H0/H1 recording is procedural, not fully gated`）
  - [egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts)（`caseCliVerdict` 拦住了 Lead 自调 `research_approve` 与 `decide --type research_approve`，但放行其他 `bsim decide --owner human`）
  - [commands/ledger.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts)（`--call-id` 为可选字段且不做真伪校验）
  - [receipts.ts](../../../../packages/bizsim-pack/src/host/receipts.ts)（已为 `deliverables/presented` 落地宿主回执 `logs/present.jsonl`）
- **实际会犯什么错 / 为什么削弱信服**
  - 如果 `ask_user_question` 超时返回 `pending`，或者用户在对话里只是追问而非拍板，Lead 仍可能误调 `bsim decide --owner human` 把流程硬推过 H0、依据授权、H1 或 H2。
- **候选改善思路与约束边界**
  - 复用 `receipts.ts` 同一模式：由宿主监听 `ask_user_question` 的真实非 `pending` 人类答复事件，落受保护回执文件（如 `logs/asks.jsonl`，同步纳入 `PROTECTED_WRITE_FILES`）；
  - `bsim decide --owner human` 与 `checkTrace` 核对 `call_id` 是否对应真实非超时答复（`--owner operator` 保持显式标注，不冒充人）；
  - 约束：不改 `vendor/dsh/`；与 `T-032`（未来上游原生不可写 HITL 存储）方向兼容。
- **待敲打问题**
  - 如果宿主因异常/离线没写回执（或纯 CLI 手工操作 `bsim decide`），是只靠 session log 做 log-first 对账（同 `R-021` 的 `publish`），还是允许显式 `--owner operator` 降级通道？
  - 哪些决策类型必须强绑真实回执（`frame_run` / `basis_authorize` / `review_route` / `candidate_selection` / `candidate_disposition`）？
  - 自由文本答复（用户在输入框打字而非点选项）如何映射到合规的 `option` 回执？
- **结论（已敲定）**：建立**“宿主被动回执 + DSH 会话日志双源验真”**的人类主权防线，完整覆盖 H0（建案前）到 H2（建案后）全检查点，不改 `vendor/dsh/` 且兼容 `T-032`（`run_schema_version >= 14` 启用强校验，同步更新 `CHARTER.md §6` 并作为 `class: protected` 变更）。
  - **防幻觉（后台扎实）**：
    1. 复刻 `receipts.ts`（`logs/present.jsonl`）模式，新增受保护回执文件 `logs/asks.jsonl`（权限 `0600`、纳入 `PROTECTED_WRITE_FILES`、忽略子代理与只读浏览会话）。严格按上游 DSH `user-questions` 真实事件名监听两条人类答复路径：① 同步答复（Cordis 运行态钩子 `ctx.on('tools/result')` / 会话日志 `event.type === 'tool/result'` 中 `ask_user_question` 返回非 `pending` 且至少一题有非空 `selected` 或 `custom` 的 `answers[]`）；② 超时后补答（`event.type === 'user/message'` 且 `event.data.source.kind === 'user-question-reply'`、`outcome === 'answered'`）。明确过滤 `pending: true` 超时与全空跳过（`selected: []` 且无 `custom`）；
    2. **消除 H0 落盘竞态与 `rerun` 误伤**：建案前（H0）的答复由宿主被动监听器按 `sessionId` 暂存内存缓冲，在 `bizsim_enter_case` / `bsim session` 绑定案件时立即同步刷入 `logs/asks.jsonl`（会话日志作回退兜底），避免同轮 `bsim decide --type frame_run` 撞上异步日志落盘竞态；`rerun` 时仅按 `iteration` 失效当轮检查点回执（`basis_authorize`/`review_route`/`candidate_selection`/`candidate_disposition`/`block_disposition`），**绝不失效跨轮继承的 `frame_run` / `research_approve` 回执**；
    3. 覆盖全部 6 类人类拍板检查点；兼容真实自由文本答复——卡片内手填 `custom` 携带同一 `callId`（记 `proof=ask_receipt`），用户在主对话框直接打字拍板须在会话日志中存在紧接提问之后的真实 `user/message` 轮次（非 `pending`/非跳过/非子代理，记 `proof=user_turn`）；若上次提问为 `pending` 或跳过且之后无真实人类回复，v14+ `bsim decide --owner human` 与 `checkTrace` 一律硬拒绝。纯 CLI/无会话离线操作保留显式 `--owner operator` 通道（绝不冒充 `--owner human`），并在切至 v14 时同步迁移既有无会话 CLI 测试用例至 `--owner operator` 或显式回执夹具。
  - **UX/UI 信服感**：决策台人类拍板记录（联动 `#6`）按真实证明状态展示清晰凭证标签——「已由本人交互回执确认」（`ask_receipt`）/「已由本人对话确认」（`user_turn`）/「操作员手工录入」（`operator`），让“人保留最终决定权”肉眼可见。
  - **Fresh Agent 友好与内化**：拟在 `src/lib/` 新增单一读取模块 `ask-receipt.ts`（封装 `readHumanAskReceipts`），统一供 `bsim decide`、`checkTrace`、`projection.ts` 调用；未来 DSH 上游落地原生不可写 HITL 存储（`T-032`）时仅替换该模块内部实现，零波及上层门禁与 UI。

---

### #3 独立复核防注水（Panel / PEV / 非公式数字）

- **现状源码坐标**
  - [gates/panel.ts](../../../../packages/bizsim-pack/src/lib/gates/panel.ts)（`verdict.basis_refs` 只验数组非空，不校验 `B-*` 存在性）
  - [gates/trace.ts](../../../../packages/bizsim-pack/src/lib/gates/trace.ts)（`completedPresets.has('panelist')` 只要求至少 1 个 `panelist` 子会话）
  - [gates/pev.ts](../../../../packages/bizsim-pack/src/lib/gates/pev.ts)（`Hook results.evidence` 只验非空字符串；`DSH_HOME` 未设或未绑 `session_id` 时 `checkValidatorEvidence` 只记 `note` 仍返回 `ok: true`）
  - [what-if.ts](../../../../packages/bizsim-pack/src/lib/methods/what-if.ts)（`derived_not_applicable_reason` 允许无机器公式输出）
- **实际会犯什么错 / 为什么削弱信服**
  - 专家席可能引用不存在的 `B-99`，或只启动 1 个 `panelist` 会话代写 3 份 JSON 蒙混过关；
  - `validator` 在 `Hook results.evidence` 里写一句“已检查通过”即可过关，缺乏具体可复核锚点；
  - 脱离公式白名单后，正文里的估算数字与确定性程序重算数字在数据层与呈现层混在一起，容易让用户误以为“每个数都经过了程序验算”。
- **候选改善思路与约束边界**
  - `checkPanel` 校验每份 verdict 的 `basis_refs` 都在 `basis.json` 中存在；
  - `checkTrace` 核对独立 `panelist` 子会话数 ≥ verdict 文件数（确保一席一会话盲评）；
  - `checkPev` 要求 `Hook results.evidence` 含可定位引用（文件/`B-*`/`M-*`/`SRC-*`/`check`），并在数据层面明确区分“已由宿主会话验真”与“无会话环境未验真”；
  - 对非公式推导数字显式打标“估算/未纳入确定性公式”，严格守住 `R-032`。
- **待敲打问题**
  - `panelist` 会话数硬校验是否影响旧归档测试夹具？是否仅对 `v12+` 或 `checkTrace` 启用？
  - `Hook results.evidence` 的格式要求怎么做到既防敷衍一句话、又不会变成死板正则卡死合理中文表达？
- **结论（已敲定）**：用**共享篡改审计 + 逐席独立会话核验 + 锚点式证据门槛**堵死 Panel/PEV 注水缝隙，严格守住 `R-021` 离线回执可移植边界，并把“是否经运行会话验真”与“是否走确定性公式”诚实透出到界面（新强校验归入 `run_schema_version >= 14`，与 Batch 1 v13 清晰分层）。
  - **防幻觉（后台扎实）**：
    1. **Panel 依据与真盲评硬校验（v14+）**：`checkPanel` 校验每份 `panel/verdicts/*.json` 的 `basis_refs` 全为合法 `B-*` 且真实存在于 `basis/basis.json`；`checkTrace`（`decision_review` / `stress_test`）要求已完成的独立 `panelist` 子会话数 `>= panel/verdicts/*.json` 文件数（且 `>= 3`），同时从 `gates/pev.ts` 抽离共享的会话写目标归因器，核验 Lead 从未直接写过 `panel/verdicts/*.json`、且单个 `panelist` 会话未代写多份裁决，落实“一席一隔离会话”；
    2. **PEV 防敷衍锚点门槛（v14+）**：`checkPev` 不写死板中文话术正则，改为要求每条 `Hook results.evidence`（非占位、去空格后长度 `>= 8`）至少包含一个可复核锚点——任意案件 ID（`B-*`/`M-*`/`SRC-*`/`DEC-*`/`D-*`/`FC-*`/`SM-*`/`DP-*`/`CRUX-*`）、案件相对文件名（`*.md`/`*.json`）、`bsim` 门禁/算账引用、或带具体数值的实测记录，精准拦截“已检查通过/ok/verified”类空话（切至 v14 时同步升级既有 `tests/contracts/presets.spec.ts` 等测试夹具）；
    3. **诚实区分会话验真状态且守住 `R-021` 离线 `publish`**：离线/无 `DSH_HOME` 场景继续允许 `checkPev` 做文档结构校验，并在 `GateCheckResult` 显式输出结构化 `validator_provenance: 'session_verified' | 'unverified_no_home' | 'unverified_no_session'`；`checkTrace`（本就要求可读会话日志）强制要求 `session_verified`，而 `bsim publish` **仅在会话日志可读时**校验证明一致，无日志/未设 `DSH_HOME` 时继续保持 `R-021` 规定的纯回执可移植发布；
    4. **非公式估算诚实打标**：凡使用 `derived_not_applicable_reason` 或 `not_computed: true` 的结论，通过 `projection.ts` 显式输出 `has_deterministic_calc` 与估算提示，严守 `R-032`。
  - **UX/UI 信服感**：决策台复核凭证（联动 `#6`）真实展示「3 席独立隔离会话评审」「独立验证官会话已核验（无主控篡改）」与「离线仅结构核验」的区别，非公式数字明确带「定性估算」徽标，绝不把未验真或手工估算包装成铁证。
  - **Fresh Agent 友好与内化**：拟在 `src/lib/` 抽取单一共享模块 `tamper-audit.ts`，统一服务 `VALIDATE.md` 与 `panel/verdicts/*.json` 的归因审计（零重复 Shell 解析代码）；v14 门禁分层保障历史 v7–v13 归档夹具零破坏。

---

### #4 实跑防绕圈、契约学习税与受限命令冲突

- **现状源码坐标**
  - [retry-breaker.ts](../../../../packages/bizsim-pack/src/host/retry-breaker.ts)（`classifyOutcome` 仅在 `result.isError === true` 或 Shell 非零退出时累计失败连击；`bizsim_check` 返回 `{ ok: false }` 时 `isError` 为 `false`，返回 `null` 并直接 `tracker.streaks.delete(sessionId)`）
  - [basis/SKILL.md](../../../../packages/bizsim-pack/presets/lead/skills/basis/SKILL.md)（指示执行 `DIGEST=$(./bin/bsim digest <run>); ./bin/bsim decide ... --digest "$DIGEST"`）
  - [egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts)（`SHELL_CHAIN` 拦截 `;` / `$(...)`）与 [role-guard.ts](../../../../packages/bizsim-pack/src/hitl/role-guard.ts)（拦截含 `$` 的未解析路径/参数）
  - [case-anchor.ts](../../../../packages/bizsim-pack/src/host/case-anchor.ts)（上限 250 B，当前仅含 `run` / `phase` / `status` / `iter` / `decision` / `candidate` / `read CURRENT.md`）
  - [openspec/triggers.md](../../../../openspec/triggers.md)（`T-034` 记录 `BUG-710` 单次 59 次越界读源码、9 次摸 `DECISION.json`；`T-036` 记录中文案件工具描述漂英文）
- **实际会犯什么错 / 为什么削弱信服**
  1. **熔断器自己清零**：Lead 陷入“改坏 → `bizsim_check` 返回 `ok: false` → 再改 → 再 `ok: false`”循环时，`bizsim_check` 返回 `ok: false` 反而清除了失败计数，单次成功的 `edit` 也会重置连击，熔断器根本不触发；
  2. **Skill 教的命令被自己围栏拦死**：在含 `restricted` 敏感材料的案件中，`basis/SKILL.md` 里的命令拼接写法直接撞上 `SHELL_CHAIN` 与未解析变量围栏，逼 Lead 原地试错；
  3. **门禁报错只给一句话不给修复坐标**：迫使 Lead 去翻 `src/` / `lib/` 源码摸字段契约，烧掉大量轮次并触发越界读；
  4. **锚点少了最易漂移的 3 个提示**：压缩上下文后缺少 `lang`（易引发 `T-036` 漂英文）、`pending` / `blocked` 状态提示。
- **候选改善思路与约束边界**
  - 在 `retry-breaker.ts` 为 `bizsim_check` 的 `{ ok: false }` 增设独立的“同门禁连续失败计数”滑窗，不被普通 `edit` 成功清零，仅在对应门禁转 `ok: true` 或状态推进时复位；
  - 将 `basis/SKILL.md` 拆为无 `$(...)` / 无 `;` 的两步单条命令，或评估让 `bsim decide` 接收 `--digest-file` / 提供受控 `bsim` 子命令，避免触碰 `R-060` 静态 Bash 解析膨胀；
  - 评估在 `bizsim_check` 失败输出中附带精简结构化修复提示（如缺失字段名、对应模板路径，不复制一整份影子 schema，守住 `R-015`）；
  - 在 250 B 预算内评估向 `case-anchor.ts` 压缩追加 `lang=`、`blocked`/`hitl` 标志。
- **待敲打问题**
  - `retry-breaker` 的“同门禁连败”阈值定几次合适（例如 3 次提醒 / 4 次熔断）？要防止正常按提示逐项修通时被误拦。
  - `bizsim_check` 的结构化修复坐标做到什么粒度才算“一次读懂又不重复造影子文档”（直接回应 `T-034`）？
  - `case-anchor` 字节预算 250 B 是否需要保持不变，靠缩写塞进 `lang=zh` 和 `pending=`？
- **结论（已敲定）**：用**双轨熔断（明确阻断与退出语义）+ 零拼接命令 + 常量派生修复提示 + 紧凑锚点**根治实跑绕圈、受限命令撞墙和越界翻源码（直击 `T-034` / `T-036`）。
  - **防幻觉与防空转（后台扎实）**：
    1. **`retry-breaker.ts` 升级双轨计数（消除只读豁免冲突与轮内死锁）**：保留现有 `toolStreak`（工具硬错/策略拒绝连击），新增独立 `gateStreak`；在观察器侧对 `OBSERVED_GATE_TOOLS`（`bizsim_check`）解除跳过、并将 `bash` 执行 `bsim check` 非零退出专归 `gateStreak`（与 `toolStreak` 互斥避免双计数），按 `gate + 归一化错误集哈希` 跟踪：**同错误集连败 3 次触发熔断**、**同门禁不同错误连败 3 次提示 / 5 次触发熔断**；普通 `edit`/`write`/`read` 不清零 `gateStreak`，熔断触发时以 `BIZSIM_RETRY_CIRCUIT_BREAKER`（`kind: 'gate'`）**同时拦停重复 `bizsim_check`/`bsim check` 及写工具（`edit`/`write`/`bash`）**，仅保留 `read`、`bizsim_state`、`ask_user_question` 放行，迫使 Lead 停止空转并交还轮次或求助人类（由新 `turn/start` 或 `state.json` 推进复位；变更须显式 `MODIFIED` `openspec/specs/platform/host-boundary/spec.md` 既有熔断需求，零新增需求槽位）；
    2. **彻底化解 `basis/SKILL.md` 与 `SHELL_CHAIN` 冲突（严守 `R-060` 与 32 门禁上限）**：绝不放宽 `egress.ts` 的 `SHELL_CHAIN` 围栏也不扩写 Shell 解析器；直接复用 `bizsim_check` 已返回的 `digest` 字段（或单条 `./bin/bsim digest <run>`），将 `basis/SKILL.md` 改为无 `$()`、无 `;`、无变量插值的显式 64 位摘要传参；静态防回归检查落在既有 `tests/contracts/carrier-consistency.spec.ts`（或既有 `pack` 门禁），**绝不新增第 33 个顶层 verify 门禁**（当前 `GATE_LIST` 已达 32/32 上限）；
    3. **直击 `T-034` 契约学习税（零影子 Schema）**：`bizsim_check` 失败返回新增紧凑结构化 `hints[]`（上限 5 条，含 `file`、`section_or_key`、`allowed_values`、`command`），全部**直接从既有门禁常量动态派生**（`REQUIRED_COLUMNS`、`STATUSES`、`POSTURE_VALUES`、`RECOMMENDATIONS`、`PANEL_VERDICTS` 等），让 Lead 一次报错就看懂修复坐标，不再越界去翻 `src/`/`lib/`；
    4. **守住 `case-anchor.ts` 250 B 预算并补齐易漂移字段**：不扩字节上限，**且严禁改动任何 `preset.patch.yml`**（全部 5 个 patch 当前合计 `16,468 / 16,500 B`，仅剩 32 B 余量）；在 `case-anchor.ts` 空余字节内优先加入 `lang=zh|en`（根治压缩后工具描述漂英文 `T-036`），条件追加 `method=<non-default>` 与 `blocked=1` / `pending=<type>`。
  - **UX/UI 信服感**：扩展既有 `ProjectionBreakerSnapshot` 携带 `kind: 'tool' | 'gate'`、`gate` 与重试计数，让推演过程页（联动 `#8`）清晰呈现「正在按门禁提示修复 basis（第 2 次校验）」或「连续未收敛已自动暂停防空转」，不再黑盒干等。
  - **Fresh Agent 友好与内化**：修复提示由门禁常量单源生成、Skill 禁拼接命令写入既有 `carrier-consistency.spec.ts`、`case-anchor` 紧凑字段由 `state.json` 只读派生——后续任何 Fresh Agent 改枚举或加门禁，提示与防呆自动同步。

---

### #5 长跑断线恢复与真实模型轨迹体检闭环

- **现状源码坐标**
  - 历史缺陷：[BUG-1200](../../bugs/BUG-1200-resume-draft-uninjected-conversation.md)、[BUG-1201](../../bugs/BUG-1201-resume-blank-session-locked-readonly.md)
  - [brief.tsx](../../../../packages/bizsim-pack/src/client/decision/brief.tsx)（`noCase` 时 `bindAttemptsRef.current.count >= 3` 的隐式轮询自动绑定）
  - [trajectory-diagnose.ts](../../../../packages/bizsim-pack/src/lib/trajectory-diagnose.ts)（尚未内置 `T-035` 案件外乱读、`T-036` 工具描述语言漂移嗅探）
- **实际会犯什么错 / 为什么削弱信服**
  - 长推演最脆弱的不是理想直线流程，而是“中途关掉页面 → 隔天从案件列表恢复 → 恰好遇到 `restricted` 材料或 `blocked` 状态”；
  - 没有固定高危体检剧本时，很多问题只能在真人试用时才暴露。
- **候选改善思路与约束边界**
  - 在 `trajectory-diagnose.ts` 落地 `T-035`（案件外读取嗅探，豁免 CLI 执行）与 `T-036`（`zh` 案件英文工具描述漂移统计）并配已知坏夹具；
  - 设计 3 组最小高危实跑体检剧本：残缺 BP、数字自相矛盾 BP、`restricted` 材料 + 中途断线恢复；
  - 审视 `brief.tsx` 的 3 次自动绑定轮询是否应该收口为明确的宿主事件或可观测错误提示；
  - 闭环 `T-027`（实录工具调用回放）与 `T-023`（真人 L4 走查，按流程保留人工执行）。
- **待敲打问题**
  - 这 3 组高危体检剧本是放进手动/发版前 `probe:eval`，还是先拿 1 组跑一次真模型摸底？
  - `brief.tsx` 自动绑定失败静默退出的场景，有没有必要在界面给用户一句可恢复提示？
- **结论（已敲定）**：按各层真实职责拆清前端重连恢复与无头评测边界，将 `T-035` / `T-036` 嗅探器与 3 组高危无头剧本直接内化进既有 `trajectory-diagnose` 与 `probes/eval`，形成可持续复跑的长跑压测资产。
  - **防幻觉与恢复韧性（后台 + 客户端状态机）**：
    1. **`brief.tsx` 自动绑定升级为显式状态机 + 重连自恢复**：将 `bindAttemptsRef` 3 次静默退出升级为 `idle | binding | bound | failed` 状态机——明确区分 **`idle`（空白会话未匹配到任何案件，不弹报错条）**与 **`failed`（已匹配案件但 `/bizsim/cases` 或 `/bizsim/session/enter` 网络/HTTP 连续失败 3 次）**；将 `wsConnected = useConnectionConnected()` 移至 `useEffect` 之前，当连接从 `false → true` 恢复时自动复位重试计数并重绑，彻底消除断网瞬间耗尽机会后的永久死锁；
    2. **`trajectory-diagnose.ts` 落地两项活跃触发器嗅探（闭环 `T-035` / `T-036`）**：
       - `outside-case-read`（`T-035`）：检测读/搜工具及只读 Bash 命令访问白名单之外的路径（明确白名单：绑定案件目录、`<workspace>/runs/_inbox-*`、`<workspace>/runs/_run-settings.json`、`$DSH_HOME/attachments/`、随包发行参考文档与 `BSIM_CLI_INVOCATION_RE` CLI 执行），并与既有 `source-tree-fishing` / `host-home-fishing` 去重防双报，配套提交已知坏夹具证明红灯可捕获；
       - `tool-desc-language-drift`（`T-036`）：当 `state.language === 'zh'` 时统计 Lead 工具调用 `description` 漂移为纯英文的比例与样本，配套提交已知坏夹具，使语言漂移在每次 `probe:trajectory` 与 `probe:eval` 中持续可观测；
    3. **按层拆分回归压测资产（不把浏览器 WS 塞进无头 `probes/eval`）**：
       - 浏览器断线重连 + `restricted`/`blocked` 恢复回归（防 `BUG-1200`/`BUG-1201` 回潮）落在客户端契约测试（`tests/contracts/`），在真实 `wsConnected` 状态切换下验证；
       - 既有 L3.5 无头 `probes/eval/cases/` 固化 3 组阶段切片高危用例（无 Key 跑 `--self-check` 金样本 + `trajectory-diagnose` 零容忍嗅探，有 Key 留存 `transcripts/`）：① 残缺材料 + 图片页混排 BP（验 `#10`/`#11`/`#1`）；② 数字自相矛盾 + 未达硬约束 BP（验 `#11`/`#12`/`#3`/`#1`）；③ `restricted` 敏感材料 + 压缩后/`iteration >= 2` 重跑续跑（验 `#4`/`#2`/`#13` 与 `T-035`/`T-036` 零告警）；
    4. **合规收口 `T-027` 与 `T-023`**：在里程碑有真实登录模型时录制 1 条实录工具调用轨迹补齐 `T-027`（通过 `tools/evidence/project-session.ts` 投影为无 Key 可重放资产）；`T-023`（真人 L4 走查）严格保留人工执行，绝不以代理走查替代。
  - **UX/UI 信服感**：长跑中途网络波动后自动重连恢复绑定；极端情况绑定连续失败时提供一键「重新关联当前案件」与直达「案件」列表入口，避免空白死屏，同时不打扰正常空白新会话。
  - **Fresh Agent 友好与内化**：嗅探规则、已知坏夹具、客户端重连回归与 3 组 L3.5 高危剧本全部落入仓内标准位置（`trajectory-diagnose.ts`、`tests/lib/`、`tests/contracts/`、`probes/eval/cases/`），一键可复跑。

---

### #6 决策台「可核验凭证」与清理残留工程串

- **现状源码坐标**
  - [dossier-sections.tsx](../../../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx)（首屏仅一行压缩可靠度文案；`DossierDecisionSection` 直接输出 `${row.id} · ${row.type} · ${row.option} · ${row.status}` + 原始 `call_id`）
  - [charts.tsx](../../../../packages/bizsim-pack/src/client/decision/charts.tsx)（`EvidenceCoverageBar` 只显示比例色条，不可展开对照具体已核实项与显式缺失项）
- **实际会犯什么错 / 为什么削弱信服**
  - 后台明明做了 BP `sha256` 绑定、闭式公式重算、盲评与独立验证官核验，但经营者在决策台首屏只看到一行拥挤小字和一堆英文枚举（`frame_run · confirm · confirmed`），感受不到系统的严谨度；
  - 数字来源没有直观徽标，经营者分不清哪个是“程序重算”、哪个是“计划书自报”、哪个是“未验证假设”。
- **候选改善思路与约束边界**
  - 在决策台提炼简洁的「四项验真凭证」：① 依据与显式缺口对照（支持页内展开 `B-*` 明细，不强迫跳 Markdown）；② 关键数字来源标注（程序重算 / 原文摘录 / 未纳入公式估算，点击看公式与输入 `B-*`）；③ 盲评席位与独立验证状态直达；④ 人类拍板时间线彻底人话化（中文/英文全翻译，清晰标明“你本人确认” vs “操作员预填”）；
  - 约束：遵守 `R-037`（全只读投影）、`R-042`（双语词典与 `--dsw-*` 变量、主流程不倾倒原始门禁码）。
- **待敲打问题**
  - 四项凭证在首屏占多少版面？是“可展开摘要条”还是“独立凭证卡”？既要赢得信任，又不能把首屏堆成工程后台。
  - `DEC-001` 等审计编号是默认收进悬停/角标，还是保留在行尾供审计检索？
- **结论（已敲定）**：在首屏结论区顶部放一条**可展开的「四项验真凭证」摘要条**（克制不喧宾夺主，点击即可页内核验明细），并彻底清理拍板区残留的英文工程枚举。
  - **防幻觉（后台扎实）**：四项凭证 100% 由真实门禁与回执派生（衔接 Wave A `#1` `briefCrossCheck`、`#10` `manifest.json`、`#11` `conditional_refs` 与 Wave B `#2`/`#3` 凭证），绝不放装饰性绿勾：① 材料与依据核对（读取完整性 + `usable`/`conditional`/`missing` 分布）；② 程序算账与情景复算（公式与情景复算状态 vs 定性估算）；③ 专家盲评与独立验证（独立隔离会话与无篡改状态 vs 离线结构核验）；④ 本人拍板留痕（`ask_receipt` / `user_turn` / `operator` 真实证明）。
  - **UX/UI 信服感**：
    1. 首屏采用**单行紧凑凭证条 + 按需展开抽屉**，不把首屏堆成工程后台；`EvidenceCoverageBar` 升级为可展开对照，页内按「已核实 / 含条件假设 / 显式缺失」三组直看 `B-*` 明细，不强迫跳转 Markdown；
    2. 关键数字统一带诚实来源徽标（「程序重算」/「含条件假设」/「计划书自报」/「定性估算」），点击即看公式与关联 `B-*`；
    3. `DossierDecisionSection` 彻底双语人话化（如「确认立项问题 · 同意启动 · 已由本人交互回执确认」），`DEC-001` 与 `call_id` 收作行尾低调等宽角标/悬停提示，既给经营者看清人话又保留完整审计检索坐标（严守 `R-037` / `R-042`）。
  - **Fresh Agent 友好与内化**：拟在 `src/client/contract/` 沉淀单一纯函数 `deriveTrustProof(projection, studio)` 统一派生四项凭证，并显式识别只读内置示例模式（`cafe-payback` 等 `specimen.readonly === true` 且 `session_id === null` 时，第 3/4 项凭证呈现诚实的「静态内置示例 · 结构与公式离线验真」中性态，绝不在首访旗舰示例上误亮黄/红告警）；拍板类型/选项/证明枚举翻译集中收口到 `zh.ts`/`en.ts` 的 `decision.*` 词典命名空间（由既有双语词典门禁自动强制配对）。

---

### #7 修正削弱信任的视觉失真与反方 / 边界权重

- **现状源码坐标**
  - [charts.tsx](../../../../packages/bizsim-pack/src/client/decision/charts.tsx)（`SensitivityTornado` 按单位分组归一化；`PanelSpectrumMatrix` 直接展示小写 `seat.lens`，未渲染 `top_strengths`、`B-*` 芯片与盲评子会话跳转）
  - [dossier-sections.tsx](../../../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx)（`instrument.not_done` 弱化放在中段；`criticalOpenBlocksAdopt` 放在 `against` 区块而不是紧贴拍板选项）
- **实际会犯什么错 / 为什么削弱信服**
  - 当不同指标单位不同且各只有 1 行时，`SensitivityTornado` 会把它们**全部画成 100% 满格绿条**——实测 `cafe-payback` 截图中，明明未达 14 个月目标的 `18.97 months` 也显示满格绿色，直接削弱图表的可信度；
  - 专家卡小写 `cfo`/`cmo`/`ops` 且看不到正面依据和引用了哪些 `B-*`，难以复核专家立场是否扎实；
  - “本次没算什么”与“未闭环红线阻断采纳”远离拍板区，容易让人产生“结论太顺滑、风险被藏起来”的怀疑。
- **候选改善思路与约束边界**
  - 修正敏感性展示：跨单位禁止画虚假满宽对比绿条；有明确目标/阈值时改用“当前值 vs 目标线 / 红线”的诚实刻度或纯数值变动卡，红线未达标用警告/危险语义色并配文字标签（不只靠颜色，符合 `cockpit-copy` 规则 8）；
  - 升级 `PanelSpectrumMatrix`：规范角色标签（`CFO` / `CMO` / `Ops` 或双语席位名）、展示 `top_strengths` + `top_risks` + `kill_criteria`、挂上 `basis_refs` 芯片，并在在线态提供盲评会话直达入口；
  - 将 `instrument.not_done` 与 `criticalOpenBlocksAdopt` 前置/贴合到拍板区旁，敢于主动交代“本轮没算什么、还差什么才能全量通过”。
- **待敲打问题**
  - `SensitivityTornado` 在只有 1–2 行且单位不同时，干脆退化为“阈值标尺卡”（不画跨量纲柱状对比）是否更诚实？
  - 专家席直达子会话按钮在只读示例（`specimen`）无真实会话时，应隐藏还是显示“示例无会话轨迹”提示？
- **结论（已敲定）**：全面消除“跨量纲假绿条”等视觉误导，补齐专家席双面证据与直达入口，并把「推演边界」和「未闭环红线」贴紧拍板动作。
  - **防幻觉与视觉诚实（后台 + 前端规则）**：
    1. **改造 `SensitivityTornado`**：禁止对不同单位或仅有 1 行的指标画 100% 满格绿条——仅在同量纲组存在 `>= 2` 条可比 `delta` 变动时画龙卷风对比条；跨量纲或单行 `level`/`duration`/`ratio`/`ending_cash`（覆盖全部 5 种 `EFFECT_KINDS`）（如 `cafe-payback` 的月盈余与回本月数）自动退化为诚实的**「关键变量与阈值卡」**，清晰列出当前值、影响结果、达标/亏损红线与来源徽标，未达硬约束时用警告/危险语义色 + 明确文字标签（不单靠颜色，遵守 `cockpit-copy` 规则 8）；
    2. **升级 `PanelSpectrumMatrix`**：通过双语席位词典规范角色显示（如 `cfo → 财务官 / CFO`、`cmo → 增长官 / CMO`、`ops → 运营官 / Ops`，未知自定义席位做首字母规范化）；每张席位卡同时展示 `top_strengths`（正面支撑）、`top_risks`（核心风险）、`kill_criteria`（停损条件）与可点击的 `basis_refs` 芯片；在线态匹配到独立 `panelist` 子会话时显示「查看独立评审记录」直达按钮（由 `src/cockpit/studio.ts` 在 `StudioVerdictItem` 补充只读 `subagent_session_id`，并将 `openResource` 透传给 `DossierRenderProps` → `PanelSpectrumMatrix`，严守 `verify-client-domain-graph` 零同层跨模块导入），在只读示例（`specimen`）无会话时**隐藏死按钮**并在区头给一句克制的「只读示例无在线会话轨迹」提示；
    3. **把边界与红线推到拍板眼前**：将 `instrument.not_done` 升级为独立的「本轮未计入 / 推演边界」提示卡紧邻拍板区上方；将 `criticalOpenBlocksAdopt` 从 `against` 迁出，直接绑定到 `DossierDecisionSection` 的 `AskOptions` `adopt` 选项旁并加清晰锁定徽标，做到“红线未闭环，在拍板那一刻绝不可能漏看”。
  - **UX/UI 信服感**：敢于在拍板动作正上方亮出“没算什么、红线卡在哪、反方说了什么”，比一排虚假满格绿条更能赢得经营者深度信任。
  - **Fresh Agent 友好与内化**：视觉诚实规则（跨量纲不画对比柱、红线色+文双标）写进 `charts.tsx` 单一判定函数并配双语词典与组件契约测试，防止后续改动回归。

---

### #8 推演进行中的现场透明度与自愈可见度

- **现状源码坐标**
  - [tool-views.tsx](../../../../packages/bizsim-pack/src/client/expert/tool-views.tsx)（`BizSimToolCard` 对 `bizsim_calc` 只显示 `4 outputs`、对 `bizsim_check` 只显示 `FAIL · 3 errors`；`ExpertToolCard` 对红队与验证官仅显示状态与耗时）
  - [process.tsx](../../../../packages/bizsim-pack/src/client/process/process.tsx)（门禁先 FAIL 后修通的自愈记录收在折叠 `<details className="bsim-tech">` 内）
  - [brief.tsx](../../../../packages/bizsim-pack/src/client/decision/brief.tsx)（`BriefPulse` 实时脉冲视图）
- **实际会犯什么错 / 为什么削弱信服**
  - 推演跑几分钟时，用户看到的工具卡过于干瘪，不知道程序到底算出了什么关键数、门禁刚才拦下了什么错误、专家查出了几条停损条件；
  - 事实上系统“先拦下错误、再修正通过”的记录**恰恰是最能证明它不是黑箱敷衍的证据**，目前却全藏在折叠技术明细里。
- **候选改善思路与约束边界**
  - 让 `BizSimToolCard` 与 `ExpertToolCard` 直接显示一句人话摘要（例如核心计算结果预览、门禁拦下了哪类问题、验证官核验了几条 Hook / 是否打回）；
  - 在 `process.tsx` 主视图增加轻量“核验与返工摘要”（例如“本轮门禁拦截并修正 2 次”），具体门禁码仍留在折叠 `技术明细` 里（不违背 `R-042`）；
  - 在 `BriefPulse` 清楚表达三段状态：“已锁定的事实 → 当前核验动作 → 下一个待拍板节点”。
- **待敲打问题**
  - `process.tsx` 主列表放“拦截并修正 N 次”的汇总文案，是否与 `R-042`“不倾倒原始门禁检查表”边界清晰一致？
  - `ExpertToolCard` 摘要从工具返回值读取还是从投影缓存读，避免在流式渲染期产生闪烁或二次请求？
- **结论（已敲定）**：让推演进行中的工具卡和过程页说人话、显自愈、零闪烁，把“系统自己拦住错误并修通”的严谨过程变成可见信任资产。
  - **防幻觉与实时透明（实现架构）**：
    1. **`BizSimToolCard` 零额外请求直读工具返回值**：`parseToolResultJson` 已拿到工具完整结果——`bizsim_calc` 直接展示前 2 项核心重算指标的人话名称与数值（如 `静态回本 18.97 months` + `+2 项`）；`bizsim_check` 通过时显示人话门禁名，未通过时从 Wave B `#4` 的 `hints[]` 提取 1–2 句人话问题分类（不倾倒堆栈或原始路径）；
    2. **`ExpertToolCard` 零额外请求读既有被动投影缓存（解决 `validator`/`critic` 工具返回值仅含异步启动回执的现状）**：在 `src/cockpit/projection.ts` 的 `RunProjection.reliability.validation` 上补轻量 `hooks_passed` / `hooks_total` / `findings_by_severity` 字段（随主投影缓存自动同步，零二次请求）；保留 `panelist` 立场与置信度徽标，补齐 `critic`（红队停损条件计数）与 `validator`（`通过/打回/需人工复核` 徽标 + Hook 通过数 + 发现项严重度计数），流式阶段保持稳定骨架避免闪烁；
    3. **`process.tsx` 主视图加「质量自愈摘要」（严守 `R-042`）**：在折叠 `<details className="bsim-tech">` 上方仅展示一行高可读汇总（如「本轮门禁拦截并自动修正 2 次（依据核验 · 情景重算）」以及 Wave B `#4` 透出的实时重试/熔断提示），具体逐条门禁码仍留在折叠技术明细内，既透明又不制造工程噪音；
    4. **`BriefPulse` 清晰三段脉冲**：明确展示「已锁定的事实 → 当前核验动作 → 下一个需你拍板的节点」。
  - **UX/UI 信服感**：经营者在等待推演的几分钟里能清楚看到“程序算出了什么、门禁拦下了什么、验证官核验了几条”，等待焦虑转化为对严谨流程的信心。
  - **Fresh Agent 友好与内化**：所有工具卡人话摘要集中在 `tool-views.tsx` 声明式摘要映射与双语词典，新增 `bizsim_*` 工具或专家角色只需补一条映射即可自动呈现。

---

### #9 双沙盘算法：`what-if` 与 `multi-period-cashflow` 的路由、溯源与 `CashflowLab` 表达

- **先确认事实：是的，除了 `what-if` 外，仓库里确实已经内置并注册了第二个确定性沙盘算法 `multi-period-cashflow` v1。**
  - **已落地的能力**
    - 共享引擎 [multi-period-cashflow.ts](../../../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts)（零 `node:*` 依赖）：支持 `3..60` 期按 `month` 或 `quarter` 递推的多策略现金流与 TCO 模型，包含 `revenue`、`gross_margin`/`cogs` 互斥、`fixed_opex`、`variable_spend`、`capex`、`ar_days`/`ap_days` 营运资金变动，以及 7 条 `cf.*.v1` 指标（`cf.min_cash.v1`、`cf.cash_trough_period.v1`、`cf.peak_funding_need.v1`、`cf.payback_period.v1`、`cf.cumulative_net_cash.v1`、`cf.ending_cash.v1`、`cf.tco_total.v1`）；
    - 宿主与门禁 [lib/methods/multi-period-cashflow.ts](../../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts)：读取 `scenarios/timeseries.json`（`bizsim-timeseries/1`），执行 `R-033` 单币种/同量纲/同周期校验、现金守恒校验、`SCENARIOS.md` 策略矩阵对齐，并向 Studio 投影最多 8 条策略（`STUDIO_STRATEGY_CAP = 8`）；
    - 客户端沙盘 [cashflow-lab.tsx](../../../../packages/bizsim-pack/src/client/decision/cashflow-lab.tsx)：通过 `STUDIO_LABS` 注册，渲染多策略 SVG 现金余额折线（含谷底圆点、0 线与安全垫虚线）、7 列 KPI 对比表、以及 3 个全局比例滑块（营收 / 固定成本 / 资本开支，`50%..150%` 步长 `5%`），并支持重置与带参数回对话追问。
- **审视出的 4 个真实接缝**
  1. **H0 路由断层（最容易导致第二个算法根本用不上）**：[start/SKILL.md](../../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 第 5 步给的 `init` 命令未提及 `--method multi-period-cashflow`，也未给出“什么 BP 该选 `what-if`、什么 BP 该选 `multi-period-cashflow`”的判据；真实推演默认全落进 `what-if`，到 `simulate` 阶段方法已锁定在 `state.json`，[multi-period-cashflow/SKILL.md](../../../../packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md) 几乎不会被触发；
  2. **逐期输入与 `B-*` 溯源偏粗**：`scenarios/timeseries.json` 仅强制把 `opening_cash_basis_ref` 和 `safety_buffer_basis_ref` 锚定到 `basis.json`；各策略 `periods[]` 内的 `revenue` / `fixed_opex` / `capex` / `ar_days` / `ap_days` 为自由数值，`strategy.basis_refs` 只验格式与单位一致，**未校验具体数值来源或与 `SCENARIOS.md` 的一致性**；
  3. **`CashflowLab` 信服感表达弱于 `WhatIfLab`**：
     - SVG 曲线只有首末期与最大最小值标签，**没有逐期数值提示/悬停读数**，也没有明显标注“跌破 0 / 跌破安全垫 / 需外部补血金额”的直观警示徽标；
     - `payback_period` 在全周期无净流出但有业务活动时返回 `1`（见共享引擎 `if (!dipped && hadActivity) paybackPeriod = 1`），UI 没解释该边界口径，容易让人误解为“1 个月回本”；
     - 3 个滑块是全局统一百分比缩放，没有展示各策略引用的 `basis_refs` 芯片，也缺少类似 `cafe-payback` 那样的只读多期示例供经营者核对理解；
     - `ar_days` / `ap_days` 账期变动对现金流的巨大影响目前不可试算，也没有在界面单独突出“账期占压导致账面盈利但现金流为负”这类高价值商业洞见；
  4. **架构文档未同步**：[simulation-method.md](../../../../docs/architecture/simulation-method.md) 目前只列出 `what-if` 的 9 条闭式公式，完全没有 `multi-period-cashflow` 章节。
- **候选改善思路与约束边界**
  - 在 `start/SKILL.md` 与 H0 卡中补齐简洁的沙盘方法选型判据（“涉及多期现金流爬坡、账期、融资缺口或方案 TCO → `multi-period-cashflow`；单点/稳态敏感性与单店回本 → `what-if`”），同时严守 `lead` patch 字节预算（`R-015`）；
  - 为 `timeseries.json` 明确“关键假设来源说明 / 阶段性 `basis_refs` 校验”，并在 `checkBrief`（联动 **#1**）校验 `DECISION.json` 引用 `cf.*.v1` 时与 `timeseries.json` `computed.summary` 一致；
  - 升级 `CashflowLab`：增加安全垫跌破/资金缺口状态徽标、解释 `payback_period` 边界口径、补齐逐期读数提示与策略 `basis_refs` 芯片，并讨论是否增加 `ar_days` 账期偏移试算或保留 3 滑块克制复杂度；
  - 同步更新 `docs/architecture/simulation-method.md`（若后续决定保留两套算法并列演进）。
- **待敲打问题**
  - 第二个沙盘的定位：是与 `what-if` 并列的主力方法（需在 H0 主动选型 + 考虑配一个只读多期示例），还是作为高级可选方法保持低感知？
  - `CashflowLab` 的第 4 个痛点（账期 `ar_days` / `ap_days` 不可拉杆试算）要不要放进范围，还是先把“视觉可读性 + 跌破警示 + 回本口径解释”做好？
  - `timeseries.json` 逐期数字的溯源强度要求到什么程度，才不会让 Lead 写 JSON 的复杂度爆炸？
- **结论（已敲定）**：将 `multi-period-cashflow` 正式扶正为与 `what-if` 并列的**主力双沙盘之一**，打通 H0 选型路由、务实溯源、升级 `CashflowLab` 交互与视觉表达，并补齐架构文档。
  - **防幻觉（后台扎实）**：
    1. **打通 H0 双沙盘自动选型路由**：在 `start/SKILL.md` 正文第 3 / 第 5 步补齐精炼判据（严禁改 `preset.patch.yml` 或撑大 skill frontmatter，守住 `R-015` 16,500 B 总预算）——涉及多期现金流爬坡、应收/应付账期、融资资金缺口或多方案 TCO 比较时，在 H0 明确向用户说明并在建案命令传入 `--method multi-period-cashflow`；单点稳态敏感性与单店静态回本走 `what-if`；
    2. **务实不爆炸的溯源强度**：不强迫为 60 期的每个单元格重复写 `B-*` 避免 JSON 膨胀，而是立三条硬底线：① `opening_cash_basis_ref`、`safety_buffer_basis_ref` 与每条策略非空 `basis_refs[]` 全部通过 Wave A `#11` 的 `eligibleBasisForCalc` 就绪准入（拒绝 `missing`/`conflicting`/`stale`/`excluded`/`blocked`），依赖 `conditional` 项时自动透出 `conditional_refs`；② 每条策略支持可选 `assumptions_note` 说明爬坡/增速口径并在 `SCENARIOS.md` 对齐；③ 衔接 Wave A `#1`，`DECISION.json` 引用 `cf.*.v1` 时必须与 `timeseries.json.computed.summary` 精确对账；
    3. **修正回本边界语义与增设条件账期杠杆**：在共享引擎 `shared/methods/multi-period-cashflow.ts` 中为 `CashflowStrategySummary` 增补 `payback_kind: 'recovered' | 'positive_from_start' | 'unrecovered'`（彻底消除“全周期未净流出却显示第 1 期回本”的误读；v12 夹具向后兼容可选、v13+ 必填），并扩展可选 `CashflowLevers.arDaysDelta`（仅对原本 `ar_days > 0` 的期次施加偏移并强制钳位至 `0..365` 防止 `assertUnitDays` 抛错；仅在策略实际含 `ar_days > 0` 或 `ap_days > 0` 时出现第 4 根「应收账期变动」滑块，零售现金业务仍保持克制 3 滑块）。
  - **UX/UI 信服感**：全面升级 `CashflowLab`——① 策略对比表增加直观风险徽标（「跌破 0 · 断流风险」/「跌破安全垫 · 需补血 X」/「守住安全垫」）；② SVG 折线图增加零依赖交互式逐期读数（点击/悬停/键盘切换期次，查看当期营收、EBITDA、营运资金变动、净现金流与期末现金）；③ 出现「累计 EBITDA 为正但现金跌破安全垫或营运资金大额占压」时高亮「账面盈利但现金承压」商业洞见提示；④ 策略名旁展示可点击 `basis_refs` 芯片，回本列按 `payback_kind` 诚实显示「首期即正现金流 / 第 N 期回本 / 周期内未回本」。只读多期示例列为二期增强项，不阻塞首轮可靠性落地。
  - **Fresh Agent 友好与内化**：在 `docs/architecture/simulation-method.md` 补齐 `multi-period-cashflow` 完整章节，使两套算法共享同一份架构总纲、同一套 `eligibleBasisForCalc` 准入与同一套 `briefCrossCheck` 对账规则。

---

### #10 材料解析失真、图片表格漏抽与静默截断

- **现状源码坐标**
  - [ingest.ts](../../../../packages/bizsim-pack/src/lib/ingest.ts)（`MAX_DELIMITED_ROWS = 200`、`INGEST_LIMITS.maxAssembledChars = 400_000`、`.xls`/`.xlsb` 走 `rawOnly: true` 仅输出占位说明、`processDirectory` 跳过或截断文件仅记录到 `warnings[]`）
  - [ingest-ooxml.ts](../../../../packages/bizsim-pack/src/lib/ingest-ooxml.ts) 与 [ingest-pdf.ts](../../../../packages/bizsim-pack/src/lib/ingest-pdf.ts)（`extractPptxMarkdown` / `extractPdfText` 仅抽取文本层，内嵌图表或表格图片不作提醒）
- **实际会犯什么错 / 为什么削弱信服**
  - 含少量文字页的 PPTX/PDF 只要有可选中文字就会被标为 `converted`，而里面最关键的财务图表/截图表格会被**静默丢弃**，用户和 `basis/sources.json` 都看不到警示，后续模型容易以为“计划书没提供这组数据”；
  - CSV/TSV 超过 200 行、或文件夹汇总超过 400,000 字符时会发生截断，`.xls`/`.xlsb` 仅保留原始文件不抽数；若 Lead 只读组装后的 `BP.md` 而不查 `manifest.json` 警告与 `extracted/*.md`，会在残缺输入上做出自信结论。
- **候选改善思路与约束边界**
  - 入库清单与 `basis/sources.json` 显式透出 `truncated` / `rawOnly` / `contains_images`（如检出 PPTX/PDF 内含图片或扫描页时写明“仅抽文本，图片内数字未读取”）；
  - 在 `start/SKILL.md` 和决策台依据区（联动 **#6**）直观提示“哪些附件被截断或含未读取图片”，让用户决定是否补文字/表格；
  - 约束：不引入重型 OCR 原生依赖，保持零运行时依赖可移植边界。
- **待敲打问题**
  - 遇到大文件夹截断或 PPTX/PDF 含图片页时，是只在 H0 开场交底强提醒并标注 `sources.json`，还是阻断 `bsim init` 等用户确认？
  - CSV/TSV 的 `MAX_DELIMITED_ROWS = 200` 对经营台账是否偏小，还是保持上限并强提示 Lead 分段读 `extracted/*.md`？
- **结论（已敲定）**：建立**单一共享入库可读性契约**，能确定性抽的绝不丢、抽不了的绝不瞒、不阻断但全程诚实留痕。
  - **防幻觉（后台扎实）**：
    1. 零依赖提取 PPTX/DOCX 原生 XML 图表（`ppt/charts/chart*.xml`、`word/charts/chart*.xml`）分类轴与缓存数值为标准 Markdown 表格；
    2. `extractPdfText` 改为按 PDF `/Root -> /Pages -> /Kids` 树遍历获取真实 1-based 页码（树损坏时才回退对象序并标 `pageOrderApprox: true`），且在判图片页前先展开 `/Resources /XObject` 中的 `/Subtype /Form` 表单流（防止 Keynote/Figma 导出 PDF 误报纯图页），输出精确 `imageOnlyPages[]`，终结混合 PDF 静默漏页；
    3. `.xls`/`.xlsb` 从 `converted` 摘帽为独立 `raw_only` 状态，同时重构 `processDirectory` 确保 `raw_only` 文件仍复制进 `raw/`、在 `BP.md` 列作不可解析占位并在 `IngestSummary` 独立计数 `rawOnly`（不误算入 `converted` 也不丢入 `skipped`）；XLSX 补 `uncachedFormulaCount`（缺少 `<v>` 仅剩 `=FORMULA` 的单元格）与 `hiddenSheetCount`；PPTX 补 `imageCount`、`imageSlides[]`、`hiddenSlideCount`；
    4. 维持 `200 行 / 400k 字符` 上限护栏防止上下文撑爆，但修正误导性的 `preserved in raw/` 文案（`init.ts` 建案不复制 `raw/`），在 `manifest.json` 顶层显式记录 `bpTruncated` 与 `omittedFromBp[]` 引导按需读 `input/materials/extracted/*.md`；
    5. 流控采用**透明标黄不阻断 + 门禁确定性留痕**：入库与 `bsim init` 不硬拦截，但 `gates/sources.ts` 在存在 `input/materials/manifest.json` 时按精确规则校验——每个带盲区/截断/未缓存公式/`raw_only`/`scanned_pdf` 标记的文件，须在 `BASIS.md ## Coverage` 中有对应行（`item` 含该文件 `relPath` 或准确 basename 且 `state ∈ { partial, missing }`）。
  - **UX/UI 信服感**：三触点透出一致的「材料读取回执」——① 文件夹导入后 `quickstart.tsx` 回执条展示“已完整读取 X 份 · 含图片页/截断/未解析 Y 份”及可展开明细；② `start/SKILL.md` 要求单文件与文件夹一视同仁在 H0 开场交底读取盲区或正面背书；③ 决策台证据区（联动 `#6`）由 `projection.ts` 只读加载 `manifest.json`，在 `SRC-*` 上展示“完整文本读取 / 部分读取”诚实徽标。单文件原生附件严守不改 `vendor/dsh/` 边界，回执落在 H0 与决策台。
  - **Fresh Agent 友好与内化**：拟在 `src/shared/` 新增 `ingest-contract.ts`（零 `node:*` 依赖）沉淀单一 `IngestFileSignals` / `IngestNoticeCode` / `IngestSummary` 契约，各格式提取器统一为 `(buf, ctx) => { markdown, signals }` 签名；在 `tests/lib/` 固化合成金样本回归集（混合 PDF、原生图表 PPTX、未缓存公式 XLSX、`.xls` 与 400k 截断目录）。

---

### #11 Basis 双视图数值漂移 & 未就绪项闯入 `base` 计算

- **现状源码坐标**
  - [gates/basis.ts](../../../../packages/bizsim-pack/src/lib/gates/basis.ts)（`checkViewAgreement` 的 `DECLARED` 字段显式排除了 `value`、`unit`、`time_scope`）
  - [calc.ts](../../../../packages/bizsim-pack/src/lib/calc.ts)（`numericBasisValues` 仅按 `parseStrictNumeric(item.value)` 提取数字，未过滤 `item.status` 或 `item.use_mode`）
  - [simulation-method.md](../../../../docs/architecture/simulation-method.md)（契约声明“Only `usable` can enter base. `conditional` needs a scenario/sensitivity and a revisit route. `missing`/`conflicting` cannot support a settled conclusion.”）
- **实际会犯什么错 / 为什么削弱信服**
  - **双视图数字可以静默打架**：人读的 `BASIS.md` 写着月租金 `10 万元`，机读的 `basis.json` 写成 `10000` 或 `1200000`（差 10 倍/12 倍），`checkBasis` 照样判全绿，人和程序看的根本不是同一本账；
  - **毒数据直接进计算**：状态为 `conflicting`、`stale`、`excluded` 或 `use_mode: blocked` 的 `B-*` 只要 `value` 是合法数字，依然会被 `numericBasisValues` 喂给 `bsim calc` 算出“看似精确”的派生指标并过 `scenario` 门禁。
- **候选改善思路与约束边界**
  - 在 `checkBasis` 补齐归一化后的 `value` / `unit` / `time_scope` 双视图一致性校验（保留合理格式差异如千分位/反引号，但拒绝量级或数值不同），或进一步明确由 `basis.json` 单向渲染 `BASIS.md` `## Basis Items`；
  - 在 `calc.ts` / `checkDerivedRow` / `resolveAnchorsFromMaps` 中强制校验输入 `B-*` 的 `status` 与 `use_mode`：拒绝 `excluded` / `stale` / `missing` / `conflicting` / `blocked` 混入确定性 `base` 计算，仅允许 `usable`（敏感性/假设场景显式放行 `conditional` 并带标注）；
  - 约束：遵守 `R-032`（`BASIS.md` 只存声明输入）与 `R-033`（不做静默单位换算）。
- **待敲打问题**
  - `checkBasis` 校验 `BASIS.md` 与 `basis.json` 数值一致时，如何兼容 `BASIS.md` 里人读的“26 元/杯”与 `basis.json` 的 `26` + `unit: CNY/unit`？还是直接提供 `bsim basis --render` 单源生成？
  - `conditional` 状态项在 `what-if` 与 `multi-period-cashflow` 中应阻断 `base` 还是允许参与并强制打“含条件假设”徽标？
- **结论（已敲定）**：确立 **`basis/basis.json` 为结构化依据的唯一事实源**（消除双写漂移），并用单一准入策略表同时锁死 `what-if` 与 `multi-period-cashflow` 的计算输入边界。
  - **防幻觉（后台扎实）**：
    1. 新增确定性投影命令 `bsim basis --write <run>`（须持 `withGuardedCaseLock` 且**硬拒绝冻结后/已结案/阻塞/已替代运行**，仅允许 `phase === 'basis' && state.basis_digest === null` 时执行）：经 `document.ts` 精准定位并仅替换 `basis/BASIS.md` 的 `## Basis Items` 表格片段（完整保留 `## Readiness Summary`、`## Sources`、`## Coverage` 与 `## Conflict Register`，文法异常即 Fail-Closed），同步纳入 `carrier-consistency.spec.ts` 校验，彻底消灭 LLM 双写抄错；
    2. `gates/basis.ts` 补齐两项硬校验：一是 `checkViewAgreement` 纳入归一化数值与量纲/时间口径一致校验（兼容千分位与反引号，零容忍数量级偏差）；二是封堵状态与用途自相矛盾的组合——`status: conditional` 禁止标 `use_mode: base`（只允许 `scenario`/`sensitivity` 且须有非占位 `route_or_revisit`），`status ∈ { missing, conflicting, stale, excluded }` 强制要求 `use_mode: blocked`；
    3. `calc.ts` 将裸 `numericBasisValues` 升级为单一准入函数 `eligibleBasisForCalc`，同时服务 `what-if` 与 `multi-period-cashflow`：硬拒绝 `missing`/`conflicting`/`stale`/`excluded`/`blocked` 闯入一切确定性计算；同步修订 `docs/architecture/simulation-method.md` 与 `basis/SKILL.md` 口径，明确 `usable` 为无条件输入、`conditional`（`use_mode: scenario|sensitivity`）允许进入 `model.json.derived[]` / `timeseries.json` 算账**但必须由引擎自动输出 `conditional_refs: B-*[]`** 并在界面强制显式标黄（严守 `R-032`/`R-033`）。
  - **UX/UI 信服感**：凡依赖 `conditional` 条目算出的指标或情景，由引擎自动透出 `conditional_refs`，在决策台与沙盘 KPI 上打清晰诚实的「含条件假设（如 B-02 待验证）」标签，彻底区分“已核实事实算出的数”与“含待验证假设算出的数”。
  - **Fresh Agent 友好与内化**：Agent 只需写一份 `basis.json` 再跑 `bsim basis --write`；状态准入矩阵收口在 `src/shared/` 单一规则表，任何新沙盘算法接入直接复用，不各自手写过滤逻辑；兼容策略上，新强门禁按 `run_schema_version >= 13` 启用，v7–v12 历史归档案件零破坏（守住 `R-028`）。

---

### #12 `what-if` 情景矩阵（`upside`/`downside`）脱钩：只算 `base` 单点

- **现状源码坐标**
  - [what-if.ts](../../../../packages/bizsim-pack/src/lib/methods/what-if.ts)（`checkDerivedV6` 仅基于 `basis.json` 计算单一 `base` 快照写入 `model.json.derived[]`）
  - [studio-helpers.ts](../../../../packages/bizsim-pack/src/lib/methods/studio-helpers.ts)（`checkScenarioMatrix` 仅校验 `scenario` / `trigger` / `human_owner` 列非空且含 `base` 行，不验证 `outputs` 或 `delta` 数值）
  - 对照：[lib/methods/multi-period-cashflow.ts](../../../../packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts)（每条策略均由引擎重算并校验现金守恒）
- **实际会犯什么错 / 为什么削弱信服**
  - `base` 情景的派生数由 `bsim calc` 确定性重算很准，但 `SCENARIOS.md` 情景矩阵里最影响拍板的 **`upside` / `downside` 的 `outputs` 与 `delta` 完全靠 Lead 心算手填**，门禁根本不核验——极易出现“`base` 对得上、`downside` 算错 30%”的假确定性。
- **候选改善思路与约束边界**
  - 方案 A：扩充 `scenarios/model.json`，允许为非 `base` 情景声明覆盖参数（如 `overrides: { "B-02": 180 }`），由 `bsim calc` 统一重算每个情景的 `outputs` 与 `delta` 并让 `checkScenario` 对账；
  - 方案 B：若某情景不适合走现有闭式公式，强制显式标注 `uncomputed` / “非公式估算”，禁止伪装成确定性计算结果；
  - 约束：遵守 `R-032`（确定性公式白名单）与 `R-033`（不静默改量纲）。
- **待敲打问题**
  - 是把 `model.json` 升级成支持多情景 `overrides`（与 `multi-period-cashflow` 对齐），还是先要求情景表区分“公式重算值”与“定性情景描述”？
  - 升级 `model.json` 是否需要同步在 `WhatIfLab` 中支持一键切换 `base`/`upside`/`downside` 预设按钮？
- **结论（已敲定）**：激活 `scenarios/model.json` 既有预留字段 `scenarios[]`，将 `what-if` 从“单点重算”升级为与 `multi-period-cashflow` 同级的**多情景确定性引擎**。
  - **防幻觉（后台扎实）**：
    1. `scenarios/model.json.scenarios[]` 每项声明 `{ id, label?, overrides?: Record<"B-*", number>, uncomputed_reason? }`（`base` 的 `overrides` 为空）；所有 `overrides` 键须为 `basis.json` 中存在且**通过 `#11` 同款 5 态准入（拒绝 `missing`/`conflicting`/`stale`/`excluded`/`blocked`）**的数字项，并校验 `DRIVER_DOMAIN_RULES` 与 `R-033` 同单位同量纲；
    2. `bsim calc <run>` 统一重算 `derived[]`（`base`）及每个声明情景的 `outputs` 与相对 `base` 的 `deltas`，确定性回写 `scenarios/model.json`；无法走闭式公式的定性冲击情景必须声明非占位 `uncomputed_reason`，禁止心算伪装确定性数字；
    3. `checkWhatIfScenario`（v13+）校验 `SCENARIOS.md ## Scenario Matrix` 与 `model.json.scenarios[]` 一一对应，且已计算情景表内引用的关键输出与差额须与引擎重算值一致；同时提供确定性输出/同步辅助，减少人工抄表错误；同步为内置 `specimens/cafe-payback/` 补齐 `scenarios[]`、`gaps[].basis_ref` 与 `change[].metric_id`（保持 `session_id: null` 与 3 根核心滑块不变）。
  - **UX/UI 信服感**：`WhatIfLab`（`src/client/decision/studio-labs.tsx` + `src/client/contract/what-if-calc.ts`）直接读取 `model.json.scenarios[]`，渲染**一键情景预设切换胶囊**（如 `基线 / 乐观 / 保守`），点击即把滑块推到对应 `overrides` 参数（若情景覆盖了非滑块 `B-*` 项，同步以只读覆盖徽标明示）并展示完全一致的实时重算结果，让经营者亲眼证实“情景表里的数字 = 交互沙盘的程序真算”。
  - **Fresh Agent 友好与内化**：沿用既有 `scenarios/model.json` 顶层 `scenarios[]` 零迁移成本；情景重算纯函数沉淀到 `src/shared/what-if.ts`（Host/CLI/Gate/Client 同源计算），彻底避免前后端公式漂移；历史 v7–v12 案件保持兼容。

---

### #13 推演设定（Posture）兑现、候选 / 重跑对比与盲评防带节奏

- **现状源码坐标**
  - [gates/frame.ts](../../../../packages/bizsim-pack/src/lib/gates/frame.ts)（`parsePosture` 仅在 `frame` 门禁校验 `## Run posture` 表结构；下游 `checkSources` / `checkFinal` 未强制兑现 `evidence: bp_only` 或 `output: one_pager|board_memo`）
  - [candidate/SKILL.md](../../../../packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md) 与 [commands/rerun.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts)（`comparison_round` 重确认步骤偏繁琐；`rerun` 将旧轮次整目录归档进 `history/iter-<n>`，没有面向经营者的“本轮改了什么、结论为什么变了”差异摘要）
  - [panel-review/SKILL.md](../../../../packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md) 与 [pev-validate/SKILL.md](../../../../packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md)（子代理 Skill 中缺少交付语言约定；`gates/panel.ts` 无中立性校验，无法防止 Lead 在 `panel/brief.md` 里提前泄露自己的倾向结论带节奏）
- **实际会犯什么错 / 为什么削弱信服**
  - 用户在推演设置里明明选了“仅依据计划书（`bp_only`）”或“一页纸摘要（`one_pager`）”，下游门禁却没拦住越界外网引用或冗长模板漂移；
  - 中文案件里，子代理因 Skill 全英文且无语言指令，产出的 `top_risks` / `VALIDATE.md` 容易漂成英文（与 `T-036` 同源）；
  - Lead 如果在 `panel/brief.md` 里直接写了“建议有条件进入”，所谓的“盲评”就被锚定污染了；
  - 经过 `rerun` 重跑后，经营者很难一眼看懂“第 2 轮和第 1 轮到底哪项输入变了、判断变没变”。
- **候选改善思路与约束边界**
  - 为 `frame` 的关键 Posture 补下游轻校验（如 `bp_only` 时 `checkSources` 拒绝非 `bp`/`human_statement` 的 `url` 外搜证据）；
  - 在 `panel-review` 与 `pev-validate` Skill 中补一句遵循案件 `language` 的要求，并在 `checkPanel` 增加对 `panel/brief.md` 的基础反锚定检查（禁止直接包含 `recommendation:` / `recommended:` / 预设结论句）；
  - 为 `rerun` 提供只读的迭代差异摘要（比较 `iter-N` 与 `iter-N-1` 的 `basis_digest`、`DECISION.json` 核心结论与关键指标变化），便于在决策台展示演进脉络；
  - 约束：遵守 `R-014`/`R-015`（子代理最小权限与字节预算）、`R-028`（不自动迁移旧案）。
- **待敲打问题**
  - Posture 里的 `evidence` 与 `output` 哪些应该升级为机器硬门禁，哪些只是软指引避免误杀？
  - `panel/brief.md` 反锚定检查怎么写才能防止 Lead 带节奏又不误伤正常中性问题描述？
  - `rerun` 迭代 diff 是做到 CLI + 决策台只读对比卡片，还是先做 CLI 输出？
- **结论（已敲定）**：按“客观边界上硬门禁、风格口径做投影默认、盲评防锚定、重跑留快照可对比”落地，让用户设定真兑现、重跑变化一眼看懂。
  - **防幻觉（后台扎实）**：
    1. **Posture 分层兑现**：`evidence: bp_only` 升格为全链路硬约束——`webEgressDecision`（`egress.ts`）新增读取 `readPosture(runDir)`（`GOAL.md` 损坏时 Fail-Closed）拒绝 `web_fetch`，`bsim research plan|approve` 同步硬拒绝 `bp_only` 案件（防先建研究计划再撞墙），v14+ `gates/sources.ts` 拒绝 `kind: 'url'` 外网来源；`output`（`brief` / `one_pager` / `board_memo`）不做死板字数砍头（避免诱发截断风险声明的无效重写），改为驱动交付与外发默认版式（联动 `#14`）；`family` 与 `evidence`/`output` 同步透出到决策台顶部让用户核对设定已生效；
    2. **盲评防带节奏与子代理语言防漂移**：v14+ `checkPanel` 增加精准的 `panel/brief.md` 反锚定检查——拒绝 `recommendation:` / `recommended:` / `verdict:` / `结论:` 等带结论标签字段，及直接泄露推荐结论枚举（`conditional_go`/`no_go`/`strong_oppose` 等）或定向劝导句（保留中性决策问题表述，防误伤）；同时在 `panel-review/SKILL.md` 与 `pev-validate/SKILL.md` 正文各补 1 句交付语言强化指令（**不改 `preset.patch.yml`**，5 份 patch 已占 `16,468 / 16,500 B` 且已自带语言总纲），压住子代理中文案件漂英文（`T-036`）；
    3. **补齐 `rerun` 原子依据快照 + 确定性迭代对比**：源码排查发现 `rerun.ts` 当前 `ARCHIVE_DIRS` 未归档 `basis/`，重跑改依据后会丢失上轮 `B-*` 原值；升级 `rerun` 在轮转时同步只读快照 `basis/{basis,sources}.json` 进 `history/iter-<n>/basis/`（不动活目录 `basis/`，**且纳入 `rotation.undo()` 原子回滚**防止失败残留），并拟在 `src/lib/` 新增单一只读对比模块 `iteration-diff.ts`（对缺少 `basis/` 的旧历史目录优雅降级），确定性输出「`B-*` 变化 · 核心指标变化 · 专家席位立场变化 · 结论与置信度变化」，同时提供 `bsim diff <run> [--json]`（纳入 `carrier-consistency.spec.ts`）与决策台只读投影；
    4. **候选对比流保持克制**：守住 H1 `candidate_selection` 人类主权（`R-023`），在 `candidate/SKILL.md` 中收口重复确认措辞，不新增额外审批步。
  - **UX/UI 信服感**：决策台在 `iteration >= 2` 时直接呈现只读「本轮 vs 上轮变化对比卡」（输入改了哪几项、回本/现金指标怎么变、哪位专家改了立场、结论为何调整），并展示当前生效的推演设定标签，极大提振反复推敲时的掌控感与信任度。
  - **Fresh Agent 友好与内化**：Posture 读取、迭代 Diff 与反锚定规则各收口为单一纯函数，CLI（`bsim diff`）、门禁与 `projection.ts` 共用同一份实现，不留第二事实源；全部新强校验按 `run_schema_version >= 14` 启用，v7–v13 历史案零破坏。

---

### #14 交付物外发体验落差（`FINAL.md` 与「复制一页纸」暴露机器语法）

- **现状源码坐标**
  - [brief-render.ts](../../../../packages/bizsim-pack/src/lib/brief-render.ts)（按 `R-018` 保留英文结构头与键名，如 `<!-- bizsim:brief:start -->`、`brief_digest`、`recommendation: conditional_go`、`reversibility: two_way`、`(protocol: revise)`）
  - [doc-actions.tsx](../../../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx)（`readFinalOnePager` 原样拉取 `bizsim/final` 的原始 Markdown 复制进剪贴板）
- **实际会犯什么错 / 为什么削弱信服**
  - 后台审计需要英文结构头和注释锚点（`R-018` 不可动），但经营者在界面点**「复制一页纸」**打算发给合伙人或董事会时，贴出去的却是一堆 HTML 注释、64 位哈希和 `conditional_go` / `(protocol: revise)` 机器标记——会让人觉得“这是工程师的调试产物，不是能发上桌的决策简报”。
- **候选改善思路与约束边界**
  - 保持落盘 `deliverables/FINAL.md` 的审计结构与 `R-018` 契约不动；
  - 让「复制一页纸」（以及可选的只读导出文本视图）从已校验的 `DECISION.json` + 当前界面语言生成**干净、无机器注释、全本地化的人读一页纸摘要**（保留关键结论、触发条件、核心数据来源、反方红线、未决缺口与拍板记录，不丢诚实边界）；
  - 约束：遵守 `R-018`（不翻译落盘结构头）、`R-034`（`DECISION.json` 为唯一简报源）、`R-037`（纯只读投影，不写盘）。
- **待敲打问题**
  - 「复制一页纸」切换为干净人读版后，审计人员若想复制原始 `FINAL.md` 是否需要保留一个低调次级入口（如“复制原始审计稿”），还是直接用文件自身复制？
  - 干净一页纸里应保留哪些可信度标签（例如“数据已核对”“2 项证据缺失”“暂未计入多期现金流”）？
- **结论（已敲定）**：落盘 `deliverables/FINAL.md` 严守 `R-018` 审计结构不动；**不另造第二套外发渲染器**，而是把既有 `src/lib/pack.ts`（`bsim pack`）的纯渲染核心抽离为单一共享引擎，同时驱动 `bsim pack` 与客户端「复制一页纸」，次级菜单保留「复制原始审计稿」。
  - **防幻觉与诚实边界（后台扎实）**：
    1. 源码复核发现 `packages/bizsim-pack/src/lib/pack.ts`（`bsim pack`）已具备从 `DECISION.json` 输出双语无注释人读决策包的能力；拟将其中零 `node:*` 的纯渲染核心抽离至 `src/shared/` 下的 `executive-brief-export.ts`（支持 `mode: 'one_pager' | 'board_memo' | 'full_pack'`，联动 Wave B `#13` `posture.output`），让 **`bsim pack`、宿主端点 `GET /bizsim/final?run=<abs>&format=clean` 与客户端复制按钮 100% 共用同一份真源**（严守 `R-034`/`R-037`，不新增重复的 `bsim brief --export-clean` 动词）；
    2. 彻底剔除 HTML 注释（`<!-- bizsim:brief:start -->`）、64 位 `brief_digest` 哈希与原始英文枚举（`conditional_go`、`two_way`、`(protocol: revise)`），全部转为自然商务双语表达；同时保障冷缓存与旧案兼容——用户直接打开 `FINAL.md`（未先打开决策台）或浏览 `schema < 9` / `not_ready` 历史案时，经 `/bizsim/final?format=clean` 或自动优雅回退原始 `FINAL.md`，绝不空复制或报错；
    3. **强制保留四项诚实核验页脚（绝不洗白风险）**：① 算账性质（确定性公式重算 / 含条件假设 / 定性估算）；② 专家盲评与分歧保留数；③ 显式缺失的关键证据项数与补齐路径；④ `instrument.not_done` 推演边界（如“暂未计入开业爬坡与多期现金流”）。
  - **UX/UI 信服感**：主按钮「复制一页纸」（同时支持 `FINAL.md` 顶栏与决策台交付区）一键粘贴即可直接发合伙人或进会议纪要；审计/研发人员需要原稿时通过更多菜单里的低调项「复制原始审计稿」获取原始 `FINAL.md`。
  - **Fresh Agent 友好与内化**：客户端复制辅助函数置于 Layer 0 `src/client/contract/`（同时供 `doc-actions/` 与 `decision/` 调用，严守 `verify-client-domain-graph` 零同层跨模块导入），CLI 与 UI 外发口径 100% 同源。

---

## 四、后续收口规则

- 每敲定一条，就直接在本文对应议题的「结论（待敲打）」回填“做 / 不做 / 做到什么边界”，并更新第二节总表状态；
- 14 条全部过完并形成清晰结论后，再按 `_backlog/AGENTS.md` 将本调研题置为 `已定性`，并拆分出具体的 `issue` / `bug` 与最小 OpenSpec 变更序列；
- 研究本身不授权任何生产代码修改。

---

## 五、收口总结论与分片落地路线图（14/14 已敲定 · 已过对抗自审）

14 项全生命周期议题已全部按「**后台杜绝幻觉 + 界面呈现真凭实据 + Fresh Agent 单源内化**」三目标敲定，并已完成定性前对抗自审。落地切分严守四条仓库硬红线：
- **OpenSpec 单变更上限**（`checks/gates/openspec.ts`）：每个 change 严格 `<= 2` 个 capability、`<= 4` 条 Added+Modified 需求、`<= 6` 个 delta blocks；`platform/host-boundary` 当前已用 `22/25` 需求，本路线图全部采用 `MODIFIED` 既有需求，确保不破 `25` 顶；
- **Schema 版本清晰分层（守住 `R-028`）**：Batch 1 升 `RUN_SCHEMA_VERSION = 13`（源头与数字真源），Batch 2 升 `RUN_SCHEMA_VERSION = 14`（人类真回执、复核防注水与设定硬约束），杜绝在同一版本号上事后追加破坏性门禁，v7–v12 历史归档案零破坏；
- **`class: protected` 显式标出**：涉及状态/Schema 语义、`CHARTER.md §6`、人类主权与 `DECISION.json`/`FINAL` 溯源边界的变更明确标 `protected`（开工前需人工 `Approval`）；
- **不破外围天花板**：严禁改动任何 `preset.patch.yml`（5 份合计 `16,468 / 16,500 B`，仅剩 32 B），新增指令全部落入 `SKILL.md` 正文；严禁新增第 33 个顶层 verify 门禁（`GATE_LIST` 已达 32/32 上限），静态防回归统一落在 `tests/contracts/carrier-consistency.spec.ts` 或既有门禁。

建议按 **7 张顺序依赖的 Backlog Issue**（由原 4 批细化，均满足 `change_count <= 3` 以消除 `N > 3` 异味，并将全部 4 个 `protected` 变更隔离在 2 张卡内）承载以下 **18 个 OpenSpec 合法小变更**（一次只开 1 个活跃 change）：

| Issue（变更数） | 变更 ID | 覆盖议题与核心交付 | Capabilities (`<=2`) | Class |
|---|---|---|---|---|
| **[01-ingest-coverage-and-readability-receipt](../../issues/2026-12-26-01-ingest-coverage-and-readability-receipt.md)** (`3`) | `ingest-coverage-contract` | `#10` 后端：XML 图表抽取、PDF `/Pages /Kids` + Form XObject 探测、`raw_only` 拆桶、`uncachedFormulaCount`、`gates/sources.ts` 确定性 `## Coverage` 留痕 | `run/lifecycle`, `artifacts/basis` | standard |
| | `ingest-receipt-cockpit` | `#10` 驾驶舱：`projection.ts` 透出 `manifest` 读取信号 + `quickstart.tsx` 回执明细 + 决策台 `SRC-*` 读取徽标 | `cockpit/projection`, `cockpit/ui` (MOD) | standard |
| | `ingest-h0-skill-disclosure` | `#10` H0 交底：`start/SKILL.md` 对单文件与文件夹一视同仁在 H0 开场交底读取盲区或正向背书 | `agent/orchestration` | standard |
| **[02-numeric-truth-spine-v13](../../issues/2026-12-26-02-numeric-truth-spine-v13.md)** (`3`, `v13`) | `basis-single-source-v13` | `#11` `bsim basis --write`（持锁 + 冻结前守卫 + AST 仅替 `## Basis Items`）、数值/量纲双视图对账、状态/`use_mode` 矩阵；升 `RUN_SCHEMA_VERSION = 13` | `artifacts/basis`, `run/gates` | **protected** |
| | `whatif-multi-scenario-calc` | `#11`+`#12` `eligibleBasisForCalc` 统一 5 态拒入 + `conditional_refs` + `model.json.scenarios[]` 多情景真算与对账 | `artifacts/scenarios`, `artifacts/basis` | standard |
| | `brief-four-way-crosscheck` | `#1` v13 `DECISION.json` 链接字段 + 按 `effect_kind` 区分的 4 向 `briefCrossCheck` + `bsim brief --sync-facts` | `artifacts/decision-brief`, `run/gates` | **protected** |
| **[03-human-receipts-and-review-audit-v14](../../issues/2026-12-26-03-human-receipts-and-review-audit-v14.md)** (`2`, `v14`) | `human-ask-receipts-v14` | `#2` `logs/asks.jsonl` 监听（`user/message` + `tools/result` + H0 绑定前缓冲 + 按轮失效不伤 `frame_run`）+ `bsim decide --owner human` 校验 + `CHARTER §6`；升 `RUN_SCHEMA_VERSION = 14` | `platform/host-boundary` (MOD), `run/protocol` | **protected** |
| | `independent-review-tamper-audit` | `#2`+`#3` 共享 `tamper-audit.ts`、`checkTrace` 拍板/逐席盲评/验证官核验、`checkPev` v14 锚点与 `validator_provenance`（保持 `publish` 离线回执可移植 `R-021`） | `run/gates`, `run/evidence` | **protected** |
| **[04-runtime-resilience-posture-and-rerun-diff](../../issues/2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md)** (`3`) | `gate-streak-breaker-and-hints` | `#4` 双轨 `gateStreak`（明晰阻断与退出语义）、`bizsim_check` 常量派生 `hints[]`、250 B `case-anchor`、`basis/SKILL.md` 零拼接 + `carrier-consistency` 检查 | `platform/host-boundary` (MOD), `agent/orchestration` | standard |
| | `posture-bp-only-and-panel-guard` | `#13`+`#3` `bp_only` `webEgressDecision`（Fail-Closed）+ `bsim research` 拒入 + `checkPanel` `basis_refs` 与反锚定 | `platform/host-boundary` (MOD), `artifacts/expert-panel` | standard |
| | `rerun-basis-snapshot-and-diff` | `#13` `rerun.ts` 原子 `basis/` 快照（纳入 `rotation.undo()`）+ `bsim diff` + `gates/sources.ts` `bp_only` 拒 `url` + 子代理 `SKILL.md` 正文语言强化 | `run/lifecycle`, `artifacts/basis` | standard |
| **[05-dual-sandbox-routing-and-studio-upgrade](../../issues/2026-12-26-05-dual-sandbox-routing-and-studio-upgrade.md)** (`2`) | `cashflow-method-routing-and-parity` | `#9` `multi-period-cashflow` 接 `eligibleBasisForCalc`、`payback_kind`（v12 兼容）、钳位 `arDaysDelta`、`assumptions_note`、`start/SKILL.md` H0 路由与架构文档 | `artifacts/scenarios`, `agent/orchestration` | standard |
| | `dual-sandbox-studio-upgrade` | `#9`+`#12`+`#13` Studio 投影（`scenarios[]`/`conditional_refs`/`subagent_session_id`/`iterationDiff`/`posture`）+ `WhatIfLab` 情景胶囊 + `CashflowLab` 升级 + `cafe-payback` 示例同步升级 | `cockpit/projection`, `cockpit/ui` | standard |
| **[06-cockpit-trust-proof-and-clean-export](../../issues/2026-12-26-06-cockpit-trust-proof-and-clean-export.md)** (`3`) | `decision-trust-proof-and-visual-honesty` | `#6`+`#7` `deriveTrustProof`（含 `cafe-payback` 诚实示例态）+ 四项验真条 + 拍板全人话化 + `SensitivityTornado`（全 5 类 `effect_kind`）+ `PanelSpectrumMatrix` + 边界/红线贴拍板 | `cockpit/projection`, `cockpit/ui` | standard |
| | `live-run-tool-cards-and-self-heal` | `#8`+`#4` 主投影补 `validation.hooks/findings` 与 breaker `kind/gate` + `BizSimToolCard`/`ExpertToolCard`/`BriefPulse` + `process.tsx` 自愈摘要 | `cockpit/projection`, `cockpit/ui` | standard |
| | `executive-one-pager-clean-export` | `#14` 抽离 `src/lib/pack.ts` 纯核心至共享渲染器，统一 `bsim pack` + `/bizsim/final?format=clean` + Layer-0 复制辅助 + `doc-actions.tsx`（冷缓存/旧案兜底） | `artifacts/decision-brief`, `cockpit/ui` | standard |
| **[07-reconnect-resilience-and-trajectory-eval](../../issues/2026-12-26-07-reconnect-resilience-and-trajectory-eval.md)** (`2`) | `brief-binding-reconnect-state-machine` | `#5` `brief.tsx` 显式绑定状态机（`idle`/`binding`/`bound`/`failed` + WS 重连复位）+ `tests/contracts/` 断线恢复回归 | `cockpit/ui` | standard |
| | `trajectory-smells-and-high-risk-eval` | `#5` `trajectory-diagnose.ts` 白名单化 `T-035` + `T-036` 与已知坏夹具 + 3 组无头 L3.5 `probes/eval/cases/` 高危切片 | `run/evidence` | standard |

> 全部方案严格不改 `vendor/dsh/`，严守 `R-015` / `R-018` / `R-019` / `R-021` / `R-023` / `R-028` / `R-032` / `R-033` / `R-034` / `R-035` / `R-037` / `R-042` / `R-049` / `R-060` 与 CHARTER §17 零审批卡约束。

---

## 六、定性前对抗自审修订记录（2026-12-26）

在立 Issue 前对照真实源码、上游 `vendor/dsh` 与仓内门禁做了一轮独立对抗评审，共拦截并修订 **6 项关键风险 + 7 项源码接缝缺陷 + 3 项治理约束**：

1. **消除第二外发真源（`#14`）**：核实 `packages/bizsim-pack/src/lib/pack.ts`（`bsim pack`）已存在双语人读渲染器，取消重复的 `bsim brief --export-clean`，改为抽离 `pack.ts` 纯核心共享服务 `bsim pack` 与 `/bizsim/final?format=clean`，并补冷缓存与 `schema < 9` 兜底；
2. **修正 DSH 事件名、H0 竞态与 `rerun` 误伤（`#2`）**：上游真实用户消息事件为 `user/message`（非 `message/user`）、日志工具结果为 `tool/result`；补 H0 建案前内存缓冲在绑定时同步刷盘，且 `rerun` 仅失效当轮检查点而不伤跨轮继承的 `frame_run`；
3. **守住 `R-021` 离线发布可移植性（`#3`）**：`validator_provenance === 'session_verified'` 改为在 `checkTrace` 与有可读日志时的 `publish` 强制，不破坏无 `DSH_HOME` 时的纯回执 `publish`；
4. **堵住 `retry-breaker` 豁免冲突与轮内死锁（`#4`）**：在观察器侧单列 `OBSERVED_GATE_TOOLS`、与 `toolStreak` 互斥，并明晰熔断同时阻断重复 check 与写工具、仅放行 `read`/`bizsim_state`/`ask_user_question` 以迫使退出循环；
5. **对齐 `OpenSpec` 切分上限、双版本分层与旗舰示例兼容（`#1`/`#6`/`#11`/`#12`）**：原 10 变更重切为严格满足 `<=2 cap / <=4 req / <=6 block` 的 17 变更，Batch 1/2 拆清 `v13` / `v14`，标出 4 个 `class: protected` 变更，统一 `#11`/`#12` 5 态拒入与 `conditional_refs` 口径，并为 `cafe-payback` 设计诚实只读示例态与同步升级方案；
6. **补全 6 处真实源码细节（`#5`/`#7`/`#8`/`#9`/`#10`/`#13`）**：PDF `/Pages /Kids` 真页序与 `/Subtype /Form` 展开、`bsim basis --write` 冻结守卫与 AST 局部替换、`change[]` 按 `effect_kind` 核对 `delta` 与补齐 `ending_cash`、钳位 `arDaysDelta`、补 `StudioVerdictItem.subagent_session_id` 与主投影 `validation` 计数以守住 `verify-client-domain-graph`、`rerun` 快照纳入 `rotation.undo()`、`brief.tsx` 区分 `idle` 与 `failed` 并拆分客户端 WS 与无头 L3.5 评测层，以及锁死 `preset.patch.yml`（仅剩 32 B）与 `GATE_LIST`（已达 32/32 上限）两道天花板。
