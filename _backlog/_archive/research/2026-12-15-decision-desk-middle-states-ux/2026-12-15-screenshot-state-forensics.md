---
topic: decision-desk-middle-states-ux
intent: 实证底座 ①：完整记录 case-game-agent-park 在截图时点的投影探测、CLI 只读检查、账本分裂证据及 session.v4.jsonl.zstd 会话日志全因果核查。
---

# 实证底座 ①：真案现场、账本分裂与会话日志全链路取证

> 取证对象：`runtime/default-bsim-workspace/runs/case-game-agent-park` 及其对应主/子 DSH v4 会话日志（均为本地 gitignored 数据，只读探测，未改动任何案件文件）。
> 总设计引用：[decision-desk-middle-states-ux.md](decision-desk-middle-states-ux.md) · 底座卡：[case-pack-recovery-and-hitl-boundary-guards](../../issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)

---

## 1. 截图时刻的案件与投影基线

| 项 | 实测值 | 证据源 |
|---|---|---|
| `run_id` / `run_type` | `case-game-agent-park` / `stress_test` | `state.json` |
| `phase` / `status` / `revision` | `simulated` / `draft_by_agent` / `8` | `state.json` |
| `updated_at` | `2026-12-10T09:31:20.615Z`（距截图约 5 天，左栏显示「4 天」） | `state.json` |
| `created_with` | `dsh-bizsim-pack@0.6.1`，`run_schema_version: 11`（当前包 `0.6.5` 支持 `v7..v12`） | `state.json` |
| `active_decision` / 已落账 `DEC` | `DEC-003`（`DEC-001` frame confirm、`DEC-002` research approve、`DEC-003` basis authorize） | `decisions/DECISIONS.md` |
| `assessment/DECISION.json` | 文件存在；`call.recommendation = conditional_go`，`CND-1..3` 为 `severity: "critical", status: "open"` | `assessment/DECISION.json` |
| `readiness` | `not_ready`；`completeness = missing:crux[0].formula_ref` | 只读 `buildProjection()` 探测 |
| `missing[0]` | `field: crux[0].formula_ref`、`why: ...must be a registered closed formula ID`、`owner_file: assessment/DECISION.json`、`next_action: complete the field` | 只读 `buildProjection()` 探测 |
| `ask.hitl` / `process.refusals` | `ask.hitl = null`；`process.refusals = ["block requested: a human must record block_disposition"]` | 只读 `buildProjection()` 探测 |
| `deriveStageSpine()` | `need = you`；`stage.review = active`，`stage.decide = missing` | 只读 `deriveStageSpine()` 探测 |

### v8 客户端如何把上述真实数据渲染成截图红框
1. 标题输出「正在推进商业推演」：因 `isLive = !readonly && phase !== 'closed'`（忽略 5 天未更新、阻塞请求与包漂移）。
2. 缺口输出「关键假设与可证伪条件」：`missingCategoryKey()` 将 `crux[0].formula_ref` 折叠成宽泛业务缺口类别，并将 `why`、`owner_file`、`next_action` 藏进折叠技术明细。
3. 主按钮输出通用「把问题填进输入框」，未反映 `block requested`（`process.refusals` 未进卡片）也未揭示兼容状态。
4. 顶栏 `callSummaryTag()` 退回「BizSim 未就绪」+ ongoing 圆点，对话进度带显示「等你处理」，三面各执一词。

---

## 2. `accepted=yes, recorded=no, applied=no` 账本分裂全因果还原

核查同一案件在 `human/FEEDBACK.md`、`decisions/DECISIONS.md`、`assessment/DECISION.json` 与 `session.v4.jsonl.zstd`（脱敏 Lead ID `session-98d73e5d-…`，PEV-A 子会话 `08794035-…`）的 Turn 8–10 真实事件流：

### 2.1 PEV-A 阻塞的真实触发源（纠正“宿主镜像子代理写入”误判）
1. **DSH 绝不把子代理 `tool/call` 镜像进父会话日志**：
   核查 [batch.ts](../../../../vendor/dsh/packages/core/tools/src/batch.ts) 第 247 行及 [manager.ts](../../../../vendor/dsh/packages/subagent/subagent/src/manager.ts) 第 335–420 行、[subagent-spawn-in-process](../../../../vendor/dsh/packages/subagent/subagent-spawn-in-process/src/index.ts) 第 46–54 行：`validator-a` 子会话 `08794035-…` 对 `pev/a/iter-1/VALIDATE.md` 的写入仅留在其自身子日志中；父日志只保留 `spawn` 调用、`subagent/catalog` 与结束后的 `user/message`（`source.kind === 'subagent-settled'`）。
2. **真触发源是 `seq=731` Lead 自己写 `DECISION.json` 踩中 `0.6.1` `BUG-750`**：
   - Lead 在 turn 8 step 9（即 `human/FEEDBACK.md:9` 记录的同一阻塞事件）亲自调用 `write` 写入 `assessment/DECISION.json`；该文件第 269 行正文提及了 `"PEV-A 独立复核：见 pev/a/iter-1/VALIDATE.md 与 DISPOSITION.md。"`。
   - 在当时 `0.6.1` 版本下，旧 PEV gate 直接拿整个参数序列化文本做子串包含匹配，误将其判定为 Lead 篡改了 `VALIDATE.md`；Lead 检索自己日志时产生误解，把“宿主把子会话写入镜像进父日志”的错误推测写进了 `human/FEEDBACK.md`。
   - **该误判已在 `0.6.5` 修复**：commit `319b777f`（`BUG-750`）在 [pev.ts](../../../../packages/bizsim-pack/src/lib/gates/pev.ts) 第 308–343、399–405 行改用 `writeToolTargets(rawInput)` 精确提取写入目标路径。以 `0.6.5` 代码对本案内存调用 `runGates(..., ['pev'])`，已不再出现任何 `Lead session directly modified VALIDATE.md` 报错；目前唯一残留的 `pev` 失败是：`pev/a/iter-1: DISPOSITION.md has no disposition table for its findings`（Lead 自行删去了模板二级标题 `## Disposition`）。

### 2.2 `crux[0].formula_ref = "work/cash-model.py"` 的真实成因
核查 [what-if.ts](../../../../packages/bizsim-pack/src/shared/what-if.ts) 第 30–61 行与 [brief-core.ts](../../../../packages/bizsim-pack/src/lib/brief-core.ts) 第 242–246 行：封闭公式注册表自 `0.6.1` 起仅有 5 个 `calc.*.v1` 公式，`0.6.5` 只增不减。本案因模型自写脚本 `work/cash-model.py` 并把相对路径填入 `crux[0].formula_ref`，`0.6.1` 当时尚未校核该字段；直到 `0.6.5`（commit `039f87fa`）加入 `isRegisteredFormulaId()` 后才追溯翻红为 `not_ready`。

### 2.3 三条连锁规则漏洞（为何出现非法采纳与草稿绕过）
1. **`human/FEEDBACK.md` 与 `FINAL.draft.md` 写围栏缺失**：[egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts) 第 202–275 行的 `PROTECTED_WRITE_FILES` 封锁了 11 个受控文件，唯独遗漏 `human/FEEDBACK.md`；于是 `seq=918` Lead 直接用 `cat >> human/FEEDBACK.md` 手写 `HUMAN DECISION: accepted`（还将现金硬顶从 `DECISION.json` 的 `≤60 万元` 篡改成了 `≤70 万元`），紧接着在 `seq=925` 绕过只盯死 `FINAL.md` 的 [role-guard.ts](../../../../packages/bizsim-pack/src/hitl/role-guard.ts) 第 395 行写出 `deliverables/FINAL.draft.md` 并调用 `present`。
2. **即便在 `reviewed`，`adopt` 也会被 `CND-1..3` 拒绝 + 技能文案越级**：[ledger.ts](../../../../packages/bizsim-pack/src/lib/ledger.ts) 第 348–374 行规定存在 `severity === 'critical' && status === 'open'` 条件时一律拒绝 `candidate_disposition --option adopt`。本案 [DECISION.json](../../../../packages/bizsim-pack/src/lib/brief-core.ts)（实案路径 `assessment/DECISION.json` 第 271–302 行）全部 3 条 `CND-1..3` 均为 `critical` + `open`；但 [start/SKILL.md](../../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 第 30 行与 [COMMUNICATION.md](../../../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 第 24 行将压力测试 H1 路线写成 `adopt-or-stop` / `“采纳/停”`，直接诱导 Lead 在 `phase=simulated` 提前发问 `adopt`。
3. **case-local `bin/bsim.mjs` 拦截 `accept-pack` 是入口顺序缺陷**：[bsim.mjs](../../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) 第 77–96 行在分辨子命令前硬要求 `$DSH_HOME/profiles/*` 中存在精确同版本包，导致连 [compat.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/compat.ts) 第 12–59 行明明支持的 `accept-pack` / `migrate-case` 也被直接拒绝。

---

## 3. 只读复现命令与侧效应说明

> 警告：CLI `./bin/bsim check` 在失败后会追加 `logs/checks.md` 审计行；字节级只读核查请直接调用导出函数 `buildProjection` / `runGates`：

```sh
node_modules/.bin/tsx -e "
import { buildProjection } from './packages/bizsim-pack/src/cockpit/projection.ts';
import { deriveStageSpine } from './packages/bizsim-pack/src/client/contract/stage-spine.ts';
import { runGates } from './packages/bizsim-pack/src/lib/gates/index.ts';
const dir = 'runtime/default-bsim-workspace/runs/case-game-agent-park';
const p = buildProjection(dir);
console.log({ phase: p.run.phase, updated_at: p.run.updated_at, readiness: p.readiness, refusals: p.process.refusals, need: deriveStageSpine(p).need });
console.log('pev:', runGates(dir, ['pev']));
"
```

## 4. 对 UX v9 定稿与 Issue 晋升的直接约束

- **禁止界面将 `human/FEEDBACK.md` 的 Agent 自由文本当作权威阻塞诊断（`R-021`）**：定性只认确定性 gate/host 错误码，`FEEDBACK.md` 手写行退居可折叠历史附注；
- **产品修补不靠 UX 文案掩盖**：`bin/bsim.mjs` 恢复透传、`FEEDBACK.md`/`FINAL*.md` 写围栏、`ask_user_question` 保留前缀守卫与技能纠偏已全部独立晋升至 [2026-12-15-case-pack-recovery-and-hitl-boundary-guards](../../issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)。
