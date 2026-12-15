---
topic: decision-desk-middle-states-ux
intent: 实证底座 ②：对 BizSim 投影→客户端状态、Store 保鲜与监听、事务锁与幂等底盘、以及 vendor/dsh 原生会话/问答/租约骨架做源码级只读审计。
---

# 实证底座 ②：状态模型、Store 保鲜、事务底盘与 DSH 原生骨架审计

> 审计范围：`packages/bizsim-pack`（发布版本 `0.6.5`）、`vendor/dsh` 宿主原生机制与既有一致性测试；除研究文档外零代码修改。
> 总设计引用：[decision-desk-middle-states-ux.md](decision-desk-middle-states-ux.md)

---

## 1. 投影实际携带与客户端消费矩阵

| 维度 | 投影 / 源码来源 | 客户端消费现状 | 审计结论 |
|---|---|---|---|
| `run.phase` / `updated_at` | [contracts.ts](../../../../packages/bizsim-pack/src/shared/contracts.ts):255,259；[projection.ts](../../../../packages/bizsim-pack/src/cockpit/projection.ts):687-692 | `brief-not-ready.tsx` 用 `phase !== 'closed'` 冒充在跑；`updated_at` 只进指纹与就绪页头部 | 缺真实活性源；`contracts.ts:11-12` 联合类型滞后于 `state.ts` |
| `run.status` / `revision` | [state.ts](../../../../packages/bizsim-pack/src/lib/state.ts):51-58（未进 `RunProjection`） | 仅案件列表带出（[cases.ts](../../../../packages/bizsim-pack/src/cockpit/cases.ts):27,114,120）；`DecisionView` 不可见 | `human_review_needed` / `superseded` / `closed_unpublished` 决策台盲区 |
| `agent_pack` / `pack_accept` | `state.json` 持有，[projection.ts](../../../../packages/bizsim-pack/src/cockpit/projection.ts) 未投影 | 全客户端无读取 | 版本漂移在决策台完全隐形 |
| `readiness` & `missing[]` | `brief-readiness.ts` 构造 `MissingFieldItem{field,why,owner_file,next_action}` | `brief-not-ready.tsx` 只取 `field` 归类，折叠 `why`，丢弃 `owner_file` / `next_action`；`missing=[]` 仍补通用缺口 | 系统门禁错误被误翻译为用户缺输入（C4 / C6） |
| `process.refusals` | [projection.ts](../../../../packages/bizsim-pack/src/cockpit/projection.ts):612-640 | 仅 `stage-spine.ts:52-60` 用来算 `need='you'`，其余全客户端零渲染 | 待处理阻塞理由仅见于 CLI 输出（C3） |
| `brief` | 非 legacy 时 `projection.ts:656` 始终带出 | `not_ready` 时 `DecisionView` 整段跳过渲染；就绪时 `decision-studio.tsx` 与 `brief.tsx` 重复 80%，却漏掉 `ValidationConditions`、`crux.status`、`crux.falsifier`、`gaps.impact` | 既藏已有成果又漏关键条件 |
| `Store` 新鲜度 & 监听 | [store.ts](../../../../packages/bizsim-pack/src/client/contract/store.ts):122-133,211-247；[format.ts](../../../../packages/bizsim-pack/src/client/contract/format.ts):276-286；[enhancements.tsx](../../../../packages/bizsim-pack/src/client/contract/enhancements.tsx):139-150 | 轮询失败时保留 `data` 仍返 `ready`；`projectionFingerprint` 漏 `refusals`/`audit`；`watchWorkspaceFiles` 漏 `decisions/`、`human/`、`logs/`、`pev/` | 缓存失效掩盖风险 + `bsim block`/`check` 后刷新漏网 |

---

## 2. 现状九大矛盾点（C1–C9）

- **C1 假推进**：`isLive = !readonly && Boolean(run.phase && run.phase !== 'closed')`（`brief-not-ready.tsx:116`），5 天休眠且阻塞的案仍写「正在推进」。
- **C2 标题与正文打架**：有 HITL 时正文切「等你确认」，主标题仍可能停留推进态。
- **C3 阻塞不进卡片**：`process.refusals` 进了 `stage-spine`，却从未进未就绪卡正文。
- **C4 门禁校验当业务缺口**：`crux[0].formula_ref` 被 `missingCategoryKey` 折叠成“缺关键假设”；`missingBrief` 误写“待完成模拟与评估后自动产出”。
- **C5 跨面三种结论**：顶栏「未就绪」+ ongoing 圆点、对话进度带「等你处理」、决策台「正在推进」，同一时刻三套说法。
- **C6 空缺口仍报缺口**：`missing=[]` 时硬补 `brief.missingOther`。
- **C7 缺时间坐标**：未就绪卡完全无更新时间或 `observed_at` 标尺。
- **C8 只读模式改变数据结论**：同一份陈旧数据，活跃会话说“正在推进”，只读查看器说“还没准备好”。
- **C9 列表维度决策台取不到**：`cases.ts` 已知 `status`/`sessionLivenessOf`，但 `DecisionView` 无权共享。

---

## 3. 运行态持久化、锁与幂等底盘审计

1. **已有强基础**：
   - `.bsim.lock` 文件锁（`pid:nonce`，死 PID 回收与二次校验，[state.ts](../../../../packages/bizsim-pack/src/lib/state.ts):407-622）与 `revision` + `expect` 乐观锁（`state.ts:688-707`、[lifecycle.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts):224-286）；
   - `writeTransaction` 多文件进程内 `temp + rename + rollback`（[write.ts](../../../../packages/bizsim-pack/src/lib/write.ts):100-202）及 [transaction-matrix.spec.ts](../../../../tests/lib/run/transaction-matrix.spec.ts) 全矩阵故障注入验证；
   - `appendDecision` 同事务写 `DECISIONS.md`、`state.active_decision`、`CURRENT.md`（[ledger.ts](../../../../packages/bizsim-pack/src/lib/ledger.ts):387-431）；
   - PEV-C 3 次重试上限（[decisions.ts](../../../../packages/bizsim-pack/src/lib/decisions.ts):51-83）与 `bsim rerun` 迭代归档（[rerun.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts):23-77）。
2. **待补缺口**：
   - `appendDecision` 缺乏按 `call_id` 去重的幂等参数，重复请求可生成连续两行 `DEC-*`；
   - `bsim.mjs` 第 77–96 行在读取子命令前硬拦同版本包，阻塞 `accept-pack` / `migrate-case` / `status`；
   - `writeTransaction` 为进程内回滚而非跨进程 `SIGKILL` 原子标记（鉴于无真实撕裂观测样本，经权衡降为后续可选增强，不在本阶段阻塞 UX v9）。

---

## 4. `vendor/dsh` 原生宿主骨架源码核查（UX v9 关键架构依据）

| DSH 原生模块 | 源码依据 | 实证机制 | 对 UX v9 的直接约束 |
|---|---|---|---|
| **视图与底部 `composerSeat` 共存** | [ConversationContent.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx):165-210、[ConversationSession.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationSession.tsx):222-267 | 切换 `conversation.view`（`对话` ↔ `决策台`）只替换 `<Views />`；`composerSeat`（`QuestionComposer` + `GoalBar` + `InputBar`）始终锚定在视口底部 | 决策台不重画静态选项卡也不赶人回 `对话`；直接原地作答 `QuestionComposer`，折叠时调用 `userQuestionPanels.reveal()`，草稿直接预填 `InputBar` |
| **空白历史查看器隐藏顶栏与 `<Views />`** | [ConversationHeader.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationHeader.tsx):15-26、[DefaultConversationViews.tsx](../../../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/DefaultConversationViews.tsx):32 | 当 `session.blank === true && conversationPhase === 'blank'` 时，Header 设置 `hideChrome=true`（隐藏 Tab 与 Chip），`<Views />` 直接返回 `null` | 历史空白案无法挂出主画布 `DecisionView`！因此右栏 `Brief` **必须按 `!session.blank` 自适应**（活会话瘦成脉冲；空白查看器与 `Cases` 预览保留完整只读案卷） |
| **`userQuestions` 投影与超时续接** | [projection.ts](../../../../vendor/dsh/packages/interaction/user-questions/src/projection.ts):235-331、[timed-wait.ts](../../../../vendor/dsh/packages/interaction/user-questions/src/timed-wait.ts):33-69、[ui-user-questions/index.ts](../../../../vendor/dsh/packages/client/ui-user-questions/src/client/index.ts):382-393 | Lead 已启用 `mode: 'timed'`（600s → `continued`）；所有待答与已答（含跨天补答、标签页关闭、崩溃恢复）均带唯一 `callId` + `question.id` + `selected` 自动折叠进 `userQuestions: { active, settled }`，防重提且 Agent 不可篡改 | **直接用 `DSH userQuestions` 取代自建 `FEEDBACK` 意图账本**，零写盘完成四阶梯状态推导 |
| **WebSocket 活性推送与内核 `flock`** | [controller.ts](../../../../vendor/dsh/packages/api/session-controller/src/state/controller.ts):134-162、[records.ts](../../../../vendor/dsh/packages/client/ui-conversation/src/client/contract/records.ts):116-149、[lease.ts](../../../../vendor/dsh/packages/session/session-persistence-jsonl/src/lease.ts):39-135 | 客户端实时推送 `useSessionStatus.running`、`agentAvailable`、`ModelRetryNode`、`TurnErrorNode` 与 `conversationContinuation`；服务端以 OS `flock(2)` 锁 `session.lock`，进程被杀毫秒级放锁 | **零自建 `<run>/lease` 心跳文件（守 `R-019`）**，全面消费 DSH 原生活性与重试状态 + [retry-breaker.ts](../../../../packages/bizsim-pack/src/host/retry-breaker.ts) |

---

## 5. 只读投影探测复现（仓库相对路径 · 零修改案件）

```sh
node_modules/.bin/tsx -e "
import { buildProjection } from './packages/bizsim-pack/src/cockpit/projection.ts';
import { deriveStageSpine } from './packages/bizsim-pack/src/client/contract/stage-spine.ts';
import { deriveCaseViewModel } from './packages/bizsim-pack/src/client/contract/view-model.ts';
const p = buildProjection('runtime/default-bsim-workspace/runs/case-game-agent-park');
const s = deriveStageSpine(p);
const vm = deriveCaseViewModel({ projection: p, inputActions: { setDraft: () => {} } });
console.log(JSON.stringify({ phase: p.run.phase, updated_at: p.run.updated_at, readiness: p.readiness, refusals: p.process.refusals, spineNeed: s.need, vmStatus: vm.status, canShowReco: vm.canShowRecommendation }, null, 2));
"
```

## 6. 既有合约护栏与受约束 `R-NNN`

- 既有测试护栏：[`tests/contracts/cockpit-state-honesty.spec.ts`](../../../../tests/contracts/cockpit-state-honesty.spec.ts)、[`tests/contracts/cockpit-documents.spec.ts`](../../../../tests/contracts/cockpit-documents.spec.ts)、[`tests/contracts/cockpit-client-surfaces.spec.ts`](../../../../tests/contracts/cockpit-client-surfaces.spec.ts)、[`tests/contracts/cockpit-surface.spec.ts`](../../../../tests/contracts/cockpit-surface.spec.ts)、[`tests/contracts/cockpit-view-model.spec.ts`](../../../../tests/contracts/cockpit-view-model.spec.ts)、[`tests/contracts/stage-spine.spec.ts`](../../../../tests/contracts/stage-spine.spec.ts)、[`tests/contracts/cockpit-surface-parity.spec.ts`](../../../../tests/contracts/cockpit-surface-parity.spec.ts)。
- 必须严守的拒绝路线（[openspec/rejected/cockpit.md](../../../../openspec/rejected/cockpit.md) & [run.md](../../../../openspec/rejected/run.md)）：`R-019`（禁按轮写案文件）、`R-021`（禁采信日志/Agent 散文当状态权威）、`R-037`（禁客户端写案/扫 `runs/`）、`R-038`（禁覆盖 `conversation.composer`）、`R-041`（可选服务只用 `ctx.get`）、`R-042`（禁假点击/裸 hex/字典外 CJK）。
