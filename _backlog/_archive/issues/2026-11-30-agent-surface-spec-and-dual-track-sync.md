---
status: 已结
opened: 2026-11-30
type: Feature
review: agent
reviewed: 2026-11-30
reviewer: subagent:f05d6ca0-2e85-4db7-824e-85b2c8102bb2
review_note: AC1: merged 2 ADDED requirements into openspec/specs/agent/orchestration/spec.md (8->10, repo 138->140) via standard OpenSpec delta+archive; AC2: extended tests/contracts/carrier-consistency.spec.mjs (7->11) importing live COMMANDS/GATES across all 5 presets, 11 skills, 40 scaffold docs with negative falsifiers; AC3: updated docs/reference/spec-trace.md replacing remaining human: rows with L1+L2 deterministic proofs (0 human: rows repo-wide, 140/140 post-archive); AC4: verified npx openspec validate --all --strict, pnpm verify:fast, pnpm test:checks, and pnpm test:spec all green
---

# Issue: 补齐 DSH 模型可见面 agent/orchestration 契约与代码/提示词双轨同步验证

## 问题与期望结果

DSH 插件真正上线运行的智能体由“确定性软件面”与“模型可见面（5 个 `presets/` + 11 个 `skills/` + `scaffold/`）”共同构成。在 Issue 3 重基线把已有分散条款归入 `agent/orchestration`（8 条）之后，模型可见面仍存在两处缺口：

1. 已有关键智能体运行纪律（子代理单向 `send_message`、禁止 `bash sleep` 轮询、子角色无 shell、`validator` 隔离不读 `EXECUTE.md`、案件手册自包含与模板闭环）尚无正式主 Spec 契约；
2. `docs/reference/spec-trace.md` 中 4 条核心 Lead 运行契约仍挂着过期的 `human:` 静态备注，`tests/contracts/carrier-consistency.spec.mjs` 尚未全面覆盖全部 5 个 Preset、11 个 Skill 与 `bsim` 真实命令/门禁名的交叉校验。

期望结果：走全新配对好的 OpenSpec 标准 `delta + archive` 流程，补齐 `agent/orchestration` 缺失契约并焊牢“代码 + 提示词/技能”双轨防漂移验证，同时完成对 Phase 1 新防线与 Phase 2 新基线的第一次端到端实战检阅。

## 当前情况

- 依赖 Issue 3（[`2026-11-30-openspec-specs-controlled-rebaseline.md`](2026-11-30-openspec-specs-controlled-rebaseline.md)，已结）完成 `agent/orchestration` 建域后紧接推进。

## 未决问题

- 无未决问题。

## 下一步

1. Issue 3 归档后，将本卡转为 `待落地`，通过 `pnpm openspec:new agent-surface-spec-and-dual-track-sync --issue 2026-11-30-agent-surface-spec-and-dual-track-sync` 走标准 `proposal → specs → design → tasks → apply → archive` 闭环落地。

## 方案与取舍

- **L1 静态互校 + L2 无 key 回放 + L3.5 有 key 评测分级锚定**：凡能从代码导出验证的（工具面、CLI 子命令、门禁名、模板章节、字节预算）全部下沉到 L1 `carrier-consistency.spec.mjs`；多轮交互纪律锚定到 `snapshots/` 的 `dsh-llm-replay`（L2）；确需真实模型判断的显式声明 L3.5 `probe:eval` 协议（符合 `openspec/policies/agent-eval-and-harness.md`），不留无期限的口头 `human:` 备注。

## 验收标准

- **AC1**：通过标准 OpenSpec delta + archive 向 `agent/orchestration` 主规范补齐 2 条核心契约（子代理单向协作与写权限边界、案件手册与模板自包含及闭环校验），`agent/orchestration` 达到 10 条高密度契约。
- **AC2**：扩展 `tests/contracts/carrier-consistency.spec.mjs`（及 `presets.spec.mjs`），交叉校验 5 个 Preset 工具面、11 个 Skill 引用的 `bsim` 子命令/门禁名/产物路径与真实源码导出 100% 一致，并验证改坏任一 Skill 门禁名时测试必红（falsifier）。
- **AC3**：更新 `docs/reference/spec-trace.md` 中 `agent/orchestration` 的全部证明行，将原 4 条静态 `human:` 备注按 L1/L2/L3.5 分级对齐到确定性载体测试、`dsh-llm-replay` 快照回归或显式 L3.5 评测协议。
- **AC4**：全程按新 `config.yaml` + `schemas/bizsim/schema.yaml` + 新门禁走完 `openspec instructions` → `apply` → `pnpm openspec:archive`，`pnpm verify` 与 `pnpm test` 全绿；并随之将研究题 `2026-11-30-openspec-specs-truth-and-governance` 定性归档。

## Change map

- change_count: 1
- changes: `agent-surface-spec-and-dual-track-sync`
- why_this_many: 单一能力域 `agent/orchestration` 的 2 条新增契约及对应 L1/L2 双轨验证测试，完全落入健康变更包络内（1 域、2 需求）。
- not_split_because: 契约补齐与双轨同步测试共同证明同一模型可见面能力，拆开会造成无测试证明的空契约。
- landing_order: 1/1（Phase 2 第 2 步，收官实战验收）

## 落地关联

- change: `agent-surface-spec-and-dual-track-sync` (archived 2026-11-30)
