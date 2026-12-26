---
status: 已结
opened: 2026-12-26
type: Feature
review: user
reviewed: 2026-12-26
reviewer: human:bowhead
review_note: AC1: tests/lib/host/ask-receipts.spec.ts + tests/lib/host/dsh-agent-loop-host.spec.ts + tests/lib/run/human-ask-receipts-v14.e2e.ts (0600 dual-source logs/asks.jsonl, H0 buffer flush on real DSH AgentLoop, single-use call_id & post-prompt turn_seq with pending/spoof/seq guards, rerun per-iteration invalidation, v13 exempt); AC2: tests/lib/gates/review-tamper-audit-v14.spec.ts (shared tamper-audit, >=max(3,verdicts) panelists, Lead/non-panelist/single-seat write denial, per-file verdict attribution, unique human proof reconciliation); AC3: tests/lib/gates/review-tamper-audit-v14.spec.ts (v14 anchored PEV evidence, 3-state validator_provenance, readable-log publish enforcement with R-021 offline receipt-only intact, projection.has_deterministic_calc); AC4: pnpm verify --strict-warnings 32/32 PASS + full test:spec/test:e2e/test:client:whole/probe:eval --self-check PASS + test:checks 116/119 & 3 contended re-runs PASS + subagent audits 71d25a2c/546f072a/c5fa81a6 APPROVED + human Option 1 acceptance on 2026-12-26
---

# Issue: 人类拍板双源真回执与独立复核防注水 v14（#2/#3）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

当前人类主权与独立复核防线存在两处可被绕过的空隙：
1. **人类决策缺少宿主真回执（`#2`）**：`CHARTER.md §6` 明确注明 `H0/H1 recording is procedural, not fully gated`；`egress.ts` 仅拦截 Lead 自调 `research_approve`，其余 `bsim decide --owner human` 的 `--call-id` 可选且不做真伪校验——若 `ask_user_question` 超时 `pending` 或用户仅追问未拍板，流程仍可能被硬推过 H0、依据授权、H1 或 H2；
2. **独立复核存在注水空间（`#3`）**：`checkTrace` 只要求至少 1 个 `panelist` 子会话（可能 1 席代写 3 份 JSON）；`checkPev` 的 `Hook results.evidence` 只验非空字符串（“已检查通过”即过关），且无 `DSH_HOME` / 无会话时仅记 `note` 仍返回 `ok: true`，数据层缺少结构化验真态与非公式估算区分。

期望结果：以 `RUN_SCHEMA_VERSION = 14` 分层启用强校验（与 v13 清晰隔离，v7–v13 历史归档零破坏），建立“宿主被动回执 + DSH 会话日志双源验真”的人类拍板防线、共享篡改审计与可复核锚点式 PEV 门槛，同时严守 `R-021` 离线回执发布可移植性。

## 当前情况

- 既有回执参考实现为 [receipts.ts](../../packages/bizsim-pack/src/host/receipts.ts)（`logs/present.jsonl`）。
- 决策命令与出口守卫位于 [commands/ledger.ts](../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts) 与 [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts)。
- 复核与追踪门禁位于 [gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts)、[gates/trace.ts](../../packages/bizsim-pack/src/lib/gates/trace.ts) 与 [publish.ts](../../packages/bizsim-pack/src/lib/publish.ts)。
- 上游 DSH 真实提问事件折叠器位于 `vendor/dsh/packages/interaction/user-questions`（同步日志 `tool/result`、超时补答 `user/message` 且 `source.kind === 'user-question-reply'`）。
- 对应调研结论 `#2`、`#3` 已定稿并通过定性前对抗自审，本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 本卡 2 个变更均为 **`class: protected`**（涉及 `CHARTER.md §6`、`RUN_SCHEMA_VERSION = 14` 与人类主权/发布验真契约），请确认同意 `v13` / `v14` 双版本分层策略及后续人工 `Approval`。
- 请确认保留无会话纯 CLI 操作的显式 `--owner operator` 通道（绝不冒充 `--owner human`）。

## 下一步

用户审阅确认且 Batch 1（`v13`，[02-numeric-truth-spine-v13](2026-12-26-02-numeric-truth-spine-v13.md)）收口后，执行 `pnpm backlog:move 2026-12-26-03-human-receipts-and-review-audit-v14 --status 待落地`，按顺序开启 `human-ask-receipts-v14` → `independent-review-tamper-audit`（开工前须获人工 `Approval`）。

## 方案与取舍

- **`#2` 人类拍板双源真回执（v14+）**：
  - 复刻 `receipts.ts` 建受保护 `logs/asks.jsonl`（权限 `0600`、纳入 `PROTECTED_WRITE_FILES`、忽略子代理与只读浏览会话）；监听真实 DSH 两条路径：① 同步答复（运行态 `ctx.on('tools/result')` / 日志 `event.type === 'tool/result'` 返回非 `pending` 且至少一题有非空 `selected` 或 `custom`）；② 超时后补答（`event.type === 'user/message'` 且 `source.kind === 'user-question-reply'`、`outcome === 'answered'`），严格过滤 `pending: true` 与全空跳过；
  - **消除 H0 竞态与 `rerun` 误伤**：建案前（H0）答复按 `sessionId` 暂存内存缓冲，在 `bizsim_enter_case` / `bsim session` 绑定案件时同步刷入 `logs/asks.jsonl`（会话日志兜底）；`rerun` 仅按 `iteration` 失效当轮检查点回执（`basis_authorize` / `review_route` / `candidate_selection` / `candidate_disposition` / `block_disposition`），绝不失效跨轮继承的 `frame_run` / `research_approve`；
  - 覆盖全部 6 类检查点：卡片点选或手填 `custom` 记 `proof=ask_receipt`，主对话框直接打字拍板须有提问后真实 `user/message` 轮次记 `proof=user_turn`；无会话纯 CLI 保留显式 `--owner operator`（迁移既有受影响的 CLI 测试用例）；
  - 在 `packages/bizsim-pack/src/lib/` 下新增单一读取模块 `ask-receipt.ts` 供 `bsim decide`、`checkTrace`、`projection.ts` 共用，兼容未来 `T-032` 替换底层存储；升 `RUN_SCHEMA_VERSION = 14` 并同步更新 [CHARTER.md](../../CHARTER.md)（按 `R-028` 纪律，本卡与 [04-runtime-resilience-posture-and-rerun-diff](../../issues/2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md) 同属 `v14` 发版车次，两者之间绝不切对外发行包；升版时同步迁移既有无会话 `--owner human` CLI 测试夹具）。
- **`#3` 独立复核防注水与会话验真（v14+）**：
  - 在 `packages/bizsim-pack/src/lib/` 下从 `gates/pev.ts` 抽取单一共享模块 `tamper-audit.ts`，统一审计 `VALIDATE.md` 与 `panel/verdicts/*.json` 的会话写目标归因（零重复 Shell 解析代码）；
  - `checkTrace`（`decision_review` / `stress_test`）要求已完成独立 `panelist` 子会话数 `>= panel/verdicts/*.json` 文件数（且 `>= 3`）、Lead 从未写过 verdict、单席未代写多份、人类拍板证明一致、且 `validator_provenance === 'session_verified'`；
  - `checkPev`（v14+）要求每条 `Hook results.evidence`（非占位、去空格长度 `>= 8`）至少含一个可复核锚点（案件 ID / 相对文件名 / `bsim` 门禁或算账引用 / 带数值实测记录），并在 `GateCheckResult` 显式输出 `validator_provenance: 'session_verified' | 'unverified_no_home' | 'unverified_no_session'`；同步升级既有 `tests/contracts/presets.spec.ts` 等测试夹具；
  - `bsim publish` **仅在会话日志可读时**强制要求 `session_verified`，无日志/未设 `DSH_HOME` 时严守 `R-021` 纯回执离线可移植发布；投影层对 `derived_not_applicable_reason` / `not_computed: true` 透出 `has_deterministic_calc`。
- **注**：`checkPanel` 的 `basis_refs` 存在性与 `panel/brief.md` 反锚定检查归属 [04-runtime-resilience-posture-and-rerun-diff](../../issues/2026-12-26-04-runtime-resilience-posture-and-rerun-diff.md) 的 `posture-bp-only-and-panel-guard`（保持本卡 `<= 2` 变更且聚焦 `protected` 边界）。
- **禁区与触发器核对**：守住 [R-001](../../openspec/rejected/platform.md#r-001)（不改 `vendor/dsh/`）、[R-006](../../openspec/rejected/platform.md#r-006)（不向 DSH 日志写自定义事件）、[R-021](../../openspec/rejected/run.md#r-021)（不拷日志进案、保留离线回执 `publish`）、[R-023](../../openspec/rejected/run.md#r-023)（人类主权与独立 PEV）、[R-028](../../openspec/rejected/run.md#r-028)（v14 分层兼容 v7–v13）、[R-049](../../openspec/rejected/repo.md#r-049)（运行期宿主守卫与回执归口 `platform/host-runtime`，容量充裕）；对齐 `T-032`。

## OpenSpec 落点

- capability: `openspec/specs/platform/host-runtime/spec.md`, `openspec/specs/run/protocol/spec.md`, `openspec/specs/run/gates/spec.md`, `openspec/specs/run/evidence/spec.md`
- 入口: Host 提问回执监听器、`bsim decide --owner human|operator`、`bsim check --gate pev|trace`、`bsim publish`
- 看到: 6 类人类拍板记录携带真实证明（`ask_receipt` / `user_turn` / `operator`）；一席一隔离会话盲评与无主控代写可被 `checkTrace` 验真；`checkPev` 显式区分 `session_verified` 与离线结构核验并拦截敷衍空话
- 反例: `ask_user_question` 超时 `pending` 后 Lead 自调 `bsim decide --owner human` 仍过关；`rerun` 误失效 `frame_run` 回执；单 `panelist` 会话代写 3 份 verdict 过 `checkTrace`；`Hook results.evidence` 仅填「已检查通过」过 v14 `checkPev`；无 `DSH_HOME` 离线 `publish` 意外中断
- 证据面: `tests/lib/host/host-receipt.spec.ts`、`tests/lib/evidence/present-receipt.spec.ts`、`tests/lib/evidence/trace.spec.ts`、`tests/lib/gates/pev-contract.e2e.ts`、`tests/lib/delivery/publish.spec.ts`、`tests/lib/run/human-control.e2e.ts`、`tests/contracts/presets.spec.ts`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不向 DSH 会话日志写自定义事件、不触碰静态宿主/bundle 默认配置（`platform/host-boundary`）、不破坏 v7–v13 历史归档夹具与无日志离线 `publish`

## 验收标准

- **AC1**：`logs/asks.jsonl`（`0600`、`PROTECTED_WRITE_FILES`）捕获同步 `tools/result`（日志 `tool/result`）与 `user/message`（`user-question-reply`）双路径并过滤 `pending`/全空跳过；H0 建案前内存缓冲在绑定时同步刷盘；`rerun` 仅按轮失效当轮检查点不伤 `frame_run`/`research_approve`；v14+ `bsim decide --owner human` 校验 `ask_receipt`/`user_turn`，离线 CLI 走 `--owner operator`；升 `RUN_SCHEMA_VERSION = 14` 并更新 `CHARTER.md §6`。
- **AC2**：共享 `tamper-audit` 统一审计 `VALIDATE.md` 与 `panel/verdicts/*.json`；v14+ `checkTrace` 强制验证独立 `panelist` 会话数 `>= verdicts`（且 `>= 3`）、无 Lead 或单席代写、人类拍板证明一致且 `validator_provenance === 'session_verified'`。
- **AC3**：v14+ `checkPev` 要求每条 `Hook results.evidence`（去空格 `>= 8`）含可复核锚点，输出 `validator_provenance` 三态；`bsim publish` 仅在会话日志可读时强制要求 `session_verified`，无日志/无 `DSH_HOME` 时严守 `R-021` 离线回执发布；投影层输出 `has_deterministic_calc`。
- **AC4**：受 v14 影响的既有测试夹具合规迁移，`platform/host-runtime` 需求数保持 `<= 25`，两项 `protected` 变更获人工 `Approval` 与独立复审，`pnpm verify` 与相关测试全绿。

## Change map

- change_count: 3
- changes: human-ask-receipts-v14, independent-review-tamper-audit, v14-receipt-and-trace-hardening
- why_this_many: 按能力域与 `R-049` 上限拆为 3 个 `protected` 变更：① `human-ask-receipts-v14`（`platform/host-runtime` MOD + `run/protocol`，升 v14）；② `independent-review-tamper-audit`（`run/gates` + `run/evidence`）；③ `v14-receipt-and-trace-hardening`（封堵验收审查发现的 `user_turn` 开场消息绕过、`ask_receipt` `call_id` 跨决策复用与非 `panelist` 子会话代写 verdict 缺口，并补真 DSH `AgentLoop` 集成测试）。
- not_split_because: 均属于 v14 人类主权与独立复核防伪信任契约，`checkTrace` 直接消费拍板回执与共享篡改审计。
- landing_order: human-ask-receipts-v14 → independent-review-tamper-audit → v14-receipt-and-trace-hardening

## 落地关联

- change: `human-ask-receipts-v14` (archived 2026-12-26)
- change: `independent-review-tamper-audit` (archived 2026-12-26)
- change: `v14-receipt-and-trace-hardening` (archived 2026-12-26)
