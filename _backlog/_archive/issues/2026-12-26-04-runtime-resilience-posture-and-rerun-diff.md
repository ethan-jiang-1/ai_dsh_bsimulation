---
status: 已结
opened: 2026-12-26
type: Feature
review: agent
reviewed: 2026-12-26
reviewer: subagent:d5366881-b3cb-4959-a63a-cabaf80a010d
review_note: AC1: packages/bizsim-pack/src/host/retry-breaker.ts + gate-hints.ts + case-anchor.ts + tests/lib/host/host-reanchor-and-breaker.spec.ts; AC2: packages/bizsim-pack/src/lib/posture.ts + hitl/egress.ts + gates/panel.ts + tests/lib/run/posture.spec.ts; AC3: packages/bizsim-pack/src/lib/write.ts + iteration-diff.ts + scripts/bsim/commands/diff.ts + tests/lib/run/failure-rerun.e2e.ts + tests/lib/gates/sources.spec.ts; AC4: pnpm verify --strict-warnings (32/32) + pnpm probe:eval -- --self-check + zero vendor/dsh or preset.patch.yml edits.
---

# Issue: 实跑双轨熔断、门禁修复提示、推演设定兑现与重跑对比（#4/#13/#3）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

真实推演长跑中存在四类消耗轮次与削弱可信度的问题：
1. **熔断器自清零与命令撞墙（`#4`）**：`bizsim_check` 返回 `{ ok: false }` 时 `isError` 为 `false`，`retry-breaker.ts` 直接清空失败连击，单次 `edit` 也清零，死循环根本不熔断；`basis/SKILL.md` 教的 `DIGEST=$(...)` 撞死 `egress.ts` 的 `SHELL_CHAIN`；报错缺少修复坐标逼模型翻 `src/`（`T-034`）；250 B 锚点缺少 `lang` / `method` / `blocked` / `pending`（`T-036`）；
2. **推演设定未兑现（`#13`）**：`evidence: bp_only` 在 `web_fetch`、`bsim research` 与 `gates/sources.ts` 中缺少硬约束；
3. **盲评锚定与子代理语言漂移（`#3` / `#13`）**：`checkPanel` 未核验 `basis_refs` 存在性，也未检查 `panel/brief.md` 是否泄露推荐结论带节奏；子代理 Skill 缺少交付语言强化指令；
4. **重跑丢依据快照（`#13`）**：`rerun.ts` 的 `ARCHIVE_DIRS` 未归档 `basis/`，重跑改依据会丢失上轮 `B-*` 原值，无法确定性对比跨轮差异。

期望结果：用双轨熔断（不死锁、不清零）、零拼接命令、门禁常量派生修复提示、250 B 紧凑锚点、`bp_only` 三层硬拦截、盲评反锚定与原子 `basis/` 快照 Diff，彻底压住实跑空转与越界读源码。

## 当前情况

- 熔断器与锚点位于 [retry-breaker.ts](../../packages/bizsim-pack/src/host/retry-breaker.ts) 与 [case-anchor.ts](../../packages/bizsim-pack/src/host/case-anchor.ts)。
- 围栏与受限命令冲突位于 [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts) 与 [basis/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/basis/SKILL.md)。
- 设定、专家与重跑位于 [gates/frame.ts](../../packages/bizsim-pack/src/lib/gates/frame.ts)、[gates/panel.ts](../../packages/bizsim-pack/src/lib/gates/panel.ts)、[gates/sources.ts](../../packages/bizsim-pack/src/lib/gates/sources.ts)、[commands/rerun.ts](../../packages/bizsim-pack/scripts/bsim/commands/rerun.ts)、[panel-review/SKILL.md](../../packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md) 与 [pev-validate/SKILL.md](../../packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md)。
- 仓库天花板现状：5 份 `preset.patch.yml` 合计已达 `16,468 / 16,500 B`（仅剩 32 B）；`GATE_LIST` 已达 `32 / 32` 上限；`platform/host-runtime` 经 20-cap 重基线拆出，容量充裕。
- 对应调研结论 `#4`、`#13` 与 `#3` 中 `checkPanel` 部分已定稿，本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 请确认 `gateStreak` 阈值：**同错误集连败 3 次熔断；同门禁不同错误连败 3 次提示 / 5 次熔断**（熔断后阻断重复 check 与写工具，仅放行 `read` / `bizsim_state` / `ask_user_question` 迫使交还轮次或求助人类）。
- 请确认 `posture.output`（`brief` / `one_pager` / `board_memo`）只驱动交付与外发默认版式，不做硬字数砍头（避免诱发截断风险声明的无效重写）。

## 下一步

用户审阅确认且 `v14` 依赖（[03-human-receipts-and-review-audit-v14](2026-12-26-03-human-receipts-and-review-audit-v14.md)）就绪或同步规划后，执行 `pnpm backlog:move 2026-12-26-04-runtime-resilience-posture-and-rerun-diff --status 待落地`，按 `landing_order` 开启三片 `standard` 变更（注：v14 强校验仅在 `RUN_SCHEMA_VERSION >= 14` 启用）。

## 方案与取舍

- **`#4` 双轨熔断、修复提示、锚点与零拼接**：
  - `retry-breaker.ts` 保留 `toolStreak`，新增独立 `gateStreak`：观察器侧对 `OBSERVED_GATE_TOOLS`（`bizsim_check`）解除只读跳过，`bash` 执行 `bsim check` 非零退出专归 `gateStreak`（与 `toolStreak` 互斥）；普通 `edit`/`write`/`read` 不清零 `gateStreak`；熔断以 `BIZSIM_RETRY_CIRCUIT_BREAKER`（`kind: 'gate'`）同时拦停重复 check 与写工具，仅放行 `read`、`bizsim_state`、`ask_user_question`，由新 `turn/start` 或 `state.json` 推进复位；仅 `MODIFIED` `platform/host-runtime` 既有熔断需求；
  - `bizsim_check` 失败返回最多 5 条由既有门禁常量动态派生的 `hints[]`（`file`、`section_or_key`、`allowed_values`、`command`），零影子 Schema（直击 `T-034`）；
  - `case-anchor.ts` 严守 250 B 预算补 `lang=zh|en`（直击 `T-036`）及条件 `method=<non-default>`、`blocked=1` / `pending=<type>`；
  - `basis/SKILL.md` 直接复用 `bizsim_check` 返回的 `digest`（或单条 `./bin/bsim digest <run>`）彻底去除 `$()` / `;` 拼接；静态防回归落在 [carrier-consistency.spec.ts](../../tests/contracts/carrier-consistency.spec.ts)（绝不新增第 33 个 verify 门禁，守住 `R-060`）。
- **`#13` + `#3` `bp_only` 三层硬拦截与 `checkPanel` 防伪**：
  - `webEgressDecision`（`egress.ts`）读 `readPosture(runDir)`（`GOAL.md` 损坏 Fail-Closed）拒绝 `web_fetch`；`bsim research plan|approve` 硬拒 `bp_only`；v14+ `gates/sources.ts` 拒绝 `kind: 'url'` 外网来源；
  - v14+ `checkPanel` 校验每份 verdict `basis_refs` 存在于 `basis.json`，并检查 `panel/brief.md` 不含结论标签（`recommendation:` / `recommended:` / `verdict:` / `结论:`）或推荐结论枚举泄露（保留中性决策问题）；
  - `panel-review/SKILL.md` 与 `pev-validate/SKILL.md` 正文各补 1 句交付语言强化指令（严禁修改 `preset.patch.yml`）；本卡与 [03-human-receipts-and-review-audit-v14](2026-12-26-03-human-receipts-and-review-audit-v14.md) 同属 `v14` 发版车次（中间不切对外发行包），改动 `SKILL.md` 的变更按 `docs/engineering/evaluation.md` 在 Delivery Record 记录 `pnpm probe:eval -- --self-check` 结果。
- **`#13` `rerun` 原子快照与 `bsim diff`**：
  - `rerun.ts` 轮转时同步只读快照 `basis/{basis,sources}.json` 进 `history/iter-<n>/basis/`（纳入 `rotation.undo()` 原子回滚）；
  - 在 `packages/bizsim-pack/src/lib/` 下新增单一只读模块 `iteration-diff.ts`（优雅兼容缺少 `basis/` 的旧历史目录）并提供 `bsim diff <run> [--json]`（纳入 `carrier-consistency.spec.ts`）。
- **禁区与触发器核对**：守住 [R-014](../../openspec/rejected/agent.md#r-014) / [R-015](../../openspec/rejected/agent.md#r-015)（严禁改 `preset.patch.yml`）、[R-018](../../openspec/rejected/agent.md#r-018)、[R-023](../../openspec/rejected/run.md#r-023)（保留 H1 人类主权）、[R-028](../../openspec/rejected/run.md#r-028)、[R-029](../../openspec/rejected/run.md#r-029)、[R-049](../../openspec/rejected/repo.md#r-049)、[R-060](../../openspec/rejected/run.md#r-060)；直接回应活跃触发器 `T-034`、`T-036`。

## OpenSpec 落点

- capability: `openspec/specs/platform/host-runtime/spec.md`, `openspec/specs/agent/orchestration/spec.md`, `openspec/specs/artifacts/expert-panel/spec.md`, `openspec/specs/run/lifecycle/spec.md`, `openspec/specs/artifacts/basis/spec.md`
- 入口: `retry-breaker` 宿主钩子、`bizsim_check` 工具返回、`case-anchor`、`webEgressDecision`、`bsim research`、`bsim check --gate panel|sources`、`bsim rerun`、`bsim diff`、Lead 与子代理 `SKILL.md`
- 看到: 门禁连续失败不被普通 `edit` 清零且熔断后停止空转；`bizsim_check` 失败直接给出常量派生修复坐标；`bp_only` 在联网工具、研究命令与来源门禁三层拦截；`panel/brief.md` 泄露结论与虚构 `B-*` 被拒；`bsim rerun` 保留上轮 `basis/` 且 `bsim diff` 输出跨轮差异
- 反例: `edit → bizsim_check(ok:false)` 无限循环不触发熔断；`basis/SKILL.md` 含 `$(...)` 撞死 `SHELL_CHAIN`；`bp_only` 案件仍可调 `web_fetch`/`bsim research` 或写入 `kind: 'url'`；`rerun` 失败残留半成品 `history/iter-<n>/basis/`；`preset.patch.yml` 超 16,500 B 或新增第 33 个 verify 门禁
- 证据面: `tests/lib/host/host-reanchor-and-breaker.spec.ts`、`tests/lib/host/retry-breaker-edge-paths.spec.ts`、`tests/lib/host/host-typed-tools.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/lib/run/posture.spec.ts`、`tests/lib/run/failure-rerun.e2e.ts`、`tests/lib/run/round2-rerun-transaction.spec.ts`、`tests/lib/gates/sources.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不改任何 `preset.patch.yml`、不新增第 33 个顶层 verify 门禁、不触碰静态宿主/bundle 默认配置（`platform/host-boundary`）、不对 `posture.output` 做死板字数砍头

## 验收标准

- **AC1**：`retry-breaker.ts` 双轨 `gateStreak` 与 `toolStreak` 互斥、不被普通 `edit`/`write`/`read` 清零，按阈值触发熔断并仅放行 `read`/`bizsim_state`/`ask_user_question`；`bizsim_check` 返回上限 5 条由既有常量派生的 `hints[]`；`case-anchor.ts` 在 250 B 内加入 `lang=` 与条件 `method=`/`blocked=1`/`pending=`；`basis/SKILL.md` 零 `$()`/`;` 拼接且写入 `carrier-consistency.spec.ts`。
- **AC2**：`bp_only` 在 `webEgressDecision`（`GOAL.md` 损坏 Fail-Closed）与 `bsim research plan|approve` 拦截；v14+ `checkPanel` 校验 verdict `basis_refs` 全存在且拦截 `panel/brief.md` 结论标签与推荐枚举泄露。
- **AC3**：`rerun.ts` 原子快照 `basis/{basis,sources}.json` 并纳入 `rotation.undo()` 回滚；`bsim diff <run> [--json]` 输出跨轮输入/指标/立场/结论变化（兼容缺少 `basis/` 的旧历史目录）；v14+ `gates/sources.ts` 对 `bp_only` 拒绝 `kind: 'url'`；`panel-review` 与 `pev-validate` Skill 正文补交付语言强化指令。
- **AC4**：5 份 `preset.patch.yml` 零改动、`GATE_LIST` 保持 32、`platform/host-runtime` 需求数保持 `<= 25`、`pnpm verify` 与关联单测/契约测试全绿。

## Change map

- change_count: 3
- changes: gate-streak-breaker-and-hints, posture-bp-only-and-panel-guard, rerun-basis-snapshot-and-diff
- why_this_many: 按 `R-049`（`<= 2` cap / `<= 4` req）拆为 3 个 `standard` 变更：① `gate-streak-breaker-and-hints`（`platform/host-runtime` MOD + `agent/orchestration`）；② `posture-bp-only-and-panel-guard`（`platform/host-runtime` MOD + `artifacts/expert-panel`）；③ `rerun-basis-snapshot-and-diff`（`run/lifecycle` + `artifacts/basis`）。
- not_split_because: 共同补齐实跑态防绕圈、设定硬兑现与多轮可追溯闭环，且均不引入 `protected` 审批边界。
- landing_order: gate-streak-breaker-and-hints → posture-bp-only-and-panel-guard → rerun-basis-snapshot-and-diff

## 落地关联

- change: `gate-streak-breaker-and-hints` (archived 2026-12-26)
- change: `posture-bp-only-and-panel-guard` (archived 2026-12-26)
- change: `rerun-basis-snapshot-and-diff` (archived 2026-12-26)
