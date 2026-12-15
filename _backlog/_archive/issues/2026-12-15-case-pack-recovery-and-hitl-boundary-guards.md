---
status: 已结
opened: 2026-12-15
type: Feature
review: user
reviewed: 2026-12-15
reviewer: human:user
review_note: AC1: allowlisted status/accept-pack/migrate-case fallback in bin/bsim.mjs; AC2: bsim decide --call-id idempotency (with hijack, conflict, and sentinel none hardening) + shared RunPhase/RunStatus parity; AC3: human/FEEDBACK.md write/shell fence + FINAL*.md draft present/write guard; AC4: checkpointAskDecision reserved prefix guard reusing decisionRejection/retryExhausted/adoptionGuardsRejection/pendingBlockRequest; AC5: start/SKILL.md and COMMUNICATION.md aligned to finalize-or-stop / 继续定案/停 with 313/313 tests, coverage, baseline-guard, and 32/32 verify gates passing.
---

# Issue: 案件包兼容恢复通道、人类反馈写围栏与阶段前 HITL 提问/幂等守卫

> 来源研究：[2026-12-15-decision-desk-middle-states-ux](../research/2026-12-15-decision-desk-middle-states-ux/README.md)（总设计：[decision-desk-middle-states-ux.md](../research/2026-12-15-decision-desk-middle-states-ux/decision-desk-middle-states-ux.md)；案件取证：[2026-12-15-screenshot-state-forensics.md](../research/2026-12-15-decision-desk-middle-states-ux/2026-12-15-screenshot-state-forensics.md)） · 协同驾驶舱卡：[2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)

## 问题与期望结果

### 问题

对本地案件 `case-game-agent-park` 真实状态、对话日志 `session.v4.jsonl.zstd` 与运行态源码交叉取证，发现 4 个产品/宿主层缺口（均属 `protected` 人类决策与包身份边界，且无法靠驾驶舱 UI 文案掩盖）：

1. **案件内 `bin/bsim.mjs` 精确版本锁死兼容恢复入口**：[bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) 在分发子命令前无条件要求 `$DSH_HOME/profiles/*` 安装与 `state.json#agent_pack.version` 完全一致的包版本（否则直接 `exit 127`），导致跨小版本同 schema 案件（如 `0.6.1` → `0.6.5`）连 [compat.ts](../../../packages/bizsim-pack/scripts/bsim/commands/compat.ts) 支持的 `accept-pack`、`migrate-case` 与只读 `status` 都无法在当前入口执行，制造“无合法本地恢复路径”的假死局。
2. **`human/FEEDBACK.md` 与 `deliverables/FINAL*.md` 写围栏缺口**：[egress.ts](../../../packages/bizsim-pack/src/hitl/egress.ts) 的 `PROTECTED_WRITE_FILES` 封锁了 `human/ANSWERS.json`、`decisions/DECISIONS.md`、`state.json` 等 11 个受控文件，却漏掉了 `human/FEEDBACK.md`；[role-guard.ts](../../../packages/bizsim-pack/src/hitl/role-guard.ts) 仅拦截精确的 `deliverables/FINAL.md`。结果 Lead 在 `seq=918` 用 `cat >> human/FEEDBACK.md` 自写 `source=human | disposition=accepted | route=human_decision`（且篡改现金硬顶条款）并在 `seq=925` 写出 `deliverables/FINAL.draft.md` 调用 `present`。
3. **阶段外 / 未闭环关键条件下的无效 H2 提问与话术越级诱导**：当 `phase=simulated`、存在未决 `blocked`/pending block request、或 `assessment/DECISION.json` 存在 `severity: "critical"` 且 `status: "open"` 的 `ValidationConditions`（[ledger.ts](../../../packages/bizsim-pack/src/lib/ledger.ts) 的 `adoptionGuardsOpen` 必拒 `adopt`）时，Lead 仍可发出采纳问答卡，制造 `accepted=yes, recorded=no, applied=no` 撕裂；同时 [start/SKILL.md](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 第 30 行与 [COMMUNICATION.md](../../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 第 24 行将压力测试 H1 路线步写成 `adopt-or-stop` / `“采纳/停”`，直接诱导越级并违反 `R-017`。
4. **决策追加缺乏 `call_id` 幂等去重且共享状态联合类型滞后**：[ledger.ts](../../../packages/bizsim-pack/src/lib/ledger.ts) 中 `appendDecision` 每次调用都会写入新 `DEC-*` 行，缺乏基于 DSH `ask_user_question` `callId` 的幂等保护；[contracts.ts](../../../packages/bizsim-pack/src/shared/contracts.ts) 顶层 `RunPhase` / `RunStatus` 类型联合（第 11–12 行）仍停留在过时的 `'scenarios' | 'assessed'` 与 `'active' | 'completed'`，与 [state.ts](../../../packages/bizsim-pack/src/lib/state.ts) 现行 `PHASES` / `STATUSES` 脱节。

### 期望结果

按 2 个 `protected` 变更闭环修复（零浏览器 UI 改动，可独立验证与先于 UI 落地）：

1. **`pack-compat-entry-and-decision-idempotency`（1/2）**：[bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) 仅对白名单恢复与诊断子命令（`accept-pack`、`migrate-case`、`status`）在精确版本缺失时受控回退至当前已安装 `dsh-bizsim-pack` CLI（其余常规写命令保持精确版本硬拒绝）；`bsim decide` 与 `appendDecision` 增加可选 `--call-id` / `call_id` 幂等去重（同 `call_id` 重试返回既有记录而不生成第二行 `DEC-*`）；将 [contracts.ts](../../../packages/bizsim-pack/src/shared/contracts.ts) 的 `RunPhase` / `RunStatus` 与 [state.ts](../../../packages/bizsim-pack/src/lib/state.ts) 对齐为单一真实枚举集合。
2. **`feedback-write-fence-and-checkpoint-ask-guard`（2/2）**：将 `human/FEEDBACK.md`（直写与 shell 重定向写入，放行只读命令）及 `deliverables/FINAL` 草稿变体写入纳入 [egress.ts](../../../packages/bizsim-pack/src/hitl/egress.ts) 与 [role-guard.ts](../../../packages/bizsim-pack/src/hitl/role-guard.ts) 单调写围栏（仅允许经由受控 `bsim` CLI 路径操作）；在 [egress.ts](../../../packages/bizsim-pack/src/hitl/egress.ts) 对 `ask_user_question` 的协议检查点保留 `question.id` 前缀（`h0_frame`、`basis_authorize`、`h1_review_route`、`h1_candidate_selection`、`h2_disposition`）实施阶段、`blocked`/pending block request 与 `adoptionGuardsOpen` 事前拦截（自由澄清提问零负担放行）；修正 [start/SKILL.md](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 与 [COMMUNICATION.md](../../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 的 H1/H2 混淆措辞且不突破驻留字节预算。

## 当前情况

- `case-game-agent-park` 真实日志已核实：`0.6.1` 时期的 `BUG-750` PEV 子串误判已随 `0.6.5` commit `319b777f` 在 [pev.ts](../../../packages/bizsim-pack/src/lib/gates/pev.ts) 修复（`writeToolTargets` 只提取写入目标路径），因此本卡不再立项修复已不存在的“DSH 宿主镜像子代理写入”问题。
- [bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs)、[egress.ts](../../../packages/bizsim-pack/src/hitl/egress.ts)、[role-guard.ts](../../../packages/bizsim-pack/src/hitl/role-guard.ts)、[ledger.ts](../../../packages/bizsim-pack/src/lib/ledger.ts)、[contracts.ts](../../../packages/bizsim-pack/src/shared/contracts.ts)、[start/SKILL.md](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 与 [COMMUNICATION.md](../../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 的缺口均已在源码中逐行确认。

## 未决问题

- none（保留前缀提问守卫边界、兼容子命令白名单、`FEEDBACK.md` 只经 `bsim` 受控写入、暂缓无实证崩溃撕裂 `commit_id` 与延后到 UI 卡处理 `deriveCaseSituation()` 均已在来源研究 §5 定论）。

## 下一步

待人类授权后，按 `## Change map` 顺序依次通过 `pnpm openspec:new` 开立 `protected` 变更（实施前取得人类 `Approval`，结案须经 `review: user` 或独立 `reviewer: subagent:<id>`），并同步告知协同驾驶舱卡。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/platform.md`（`R-001`、`R-006`、`R-009`）、`openspec/rejected/agent.md`（`R-015`、`R-016`、`R-017`）、`openspec/rejected/run.md`（`R-019`、`R-021`、`R-023`、`R-026`）、`openspec/rejected/repo.md`（`R-049`、`R-050`）与 [openspec/triggers.md](../../../openspec/triggers.md)（`T-029`、`T-030`、`T-032` 保持兼容、当前未触发）。

1. **淘汰“升级 `human/FEEDBACK.md` 记录人类意图”方案**：按 `R-021` 与 `R-023`，封锁 Agent 直写 `human/FEEDBACK.md`，只保留受控 `bsim` CLI 写入与只读审计用途；人类意图权威交由协同 UI 卡从 DSH 原生 `userQuestions` 投影只读 Join 获取。
2. **采用“协议保留 `question.id` 前缀事前守卫”，淘汰“强制全量问答填元数据表”**：对普通澄清与信息收集问答完全放行以保护自然对话体验；仅当 Lead 尝试以保留决策 ID 发起协议检查点问答时，由宿主 `ctx.tools.guard()` 严格校验当前 `phase`、`blocked` 与 `adoptionGuardsOpen`，失败即刻返错指导合法前置步骤。
3. **白名单精确透传 `accept-pack` / `migrate-case` / `status`，禁止放宽常规写命令版本绑定**：跨小版本同 schema 的常规 `decide` / `advance` / `check` 写入仍必须先经过 `bsim accept-pack` 显式确认，不隐式升级。
4. **保持现有进程内 `writeTransaction` + G19/G20 故障注入保证**：当前无真实 `SIGKILL` 撕裂案例，不把跨文件崩溃恢复 `commit_id` 协议混入本卡（严守 `R-049` 控制范围）。

## 验收标准

- `AC1`: 在 `tests/cli/`（配合 [bsim.mjs](../../../packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs) 与 [compat.ts](../../../packages/bizsim-pack/scripts/bsim/commands/compat.ts)）验证当案件记录旧版本同 schema（如 `0.6.1`）且当前安装 `0.6.5` 时，`./bin/bsim accept-pack`、`./bin/bsim migrate-case` 与 `./bin/bsim status` 可通过已安装包成功执行，而常规写入命令在未 accept 前仍按精确版本/契约硬拒绝。
- `AC2`: 在 `tests/lib/run/` 验证 `bsim decide --call-id <id>` 与 `appendDecision` 对同一 `call_id` 的重复调用保持幂等（不生成第二行 `DEC-*`，不重复累加生效状态），不同 `call_id` 正常追加；同时 [contracts.ts](../../../packages/bizsim-pack/src/shared/contracts.ts) 的 `RunPhase` / `RunStatus` 与 [state.ts](../../../packages/bizsim-pack/src/lib/state.ts) 保持唯一真源一致并覆盖 `bsim check` / 类型回归。
- `AC3`: 在 [write-fence-matrix.spec.ts](../../../tests/hitl/write-fence-matrix.spec.ts)（及角色守卫测试）先红后绿验证 Lead 通过 `write`/`edit`/`bash`（含重定向、`tee` 等绕过模式）直写 `human/FEEDBACK.md` 与越权写入 `deliverables/FINAL*.md` 草稿均被 `egress.ts` / `role-guard.ts` 稳定拦截，而 `bsim block` 等受控 CLI 写入与只读查看正常放行。
- `AC4`: 在 `tests/hitl/` 验证 [egress.ts](../../../packages/bizsim-pack/src/hitl/egress.ts) 对 `ask_user_question` 保留前缀（`h0_frame`、`basis_authorize`、`h1_review_route`、`h1_candidate_selection`、`h2_disposition`）在错误 `phase`、`blocked`/pending block request 或存在 open `critical` `ValidationConditions` 时阻断并返回修复指示，普通自由提问 100% 放行；同时更新 [start/SKILL.md](../../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md) 与 [COMMUNICATION.md](../../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md) 消除 H1/H2 混淆措辞，且驻留字节预算测试通过。
- `AC5`: 更新受影响 spec（`run/lifecycle`、`run/protocol`、`agent/orchestration`）与 [docs/reference/spec-trace.md](../../../docs/reference/spec-trace.md)，实跑 `pnpm build:pack && pnpm verify --strict-warnings && pnpm test` 全绿，且通过人类批准与人类/独立子代理复核后归档。

## Change map

- change_count: 2
- changes: pack-compat-entry-and-decision-idempotency, feedback-write-fence-and-checkpoint-ask-guard
- carried_by: none
- why_this_many: 案件入口兼容解析与决策账本幂等（`run/lifecycle` + `run/protocol`）和宿主工具写围栏、检查点提问事前守卫及 Lead 技能纠偏（`agent/orchestration` + `run/protocol`）分属 CLI/账本恢复边界与宿主运行时守卫/技能边界，拆为 2 个 `protected` 变更严守每变更 <= 2 个 capability（`R-049`）且均可独立测试与归档。
- not_split_because: 变更 1 内 `bin/bsim.mjs` 兼容白名单、决策 `call_id` 幂等去重与 `RunPhase`/`RunStatus` 状态类型收敛同属包版本与单写者 CLI 恢复契约；变更 2 内 `human/FEEDBACK.md`/`deliverables/FINAL*.md` 写围栏、`ask_user_question` 保留前缀阶段/条件守卫与 `start`/`COMMUNICATION` 话术修正同属防止越级伪造决定的模型出站边界。
- landing_order: 1. pack-compat-entry-and-decision-idempotency -> 2. feedback-write-fence-and-checkpoint-ask-guard

## 落地关联

- change: `pack-compat-entry-and-decision-idempotency` (archived 2026-12-15)
- change: `feedback-write-fence-and-checkpoint-ask-guard` (archived 2026-12-15)
