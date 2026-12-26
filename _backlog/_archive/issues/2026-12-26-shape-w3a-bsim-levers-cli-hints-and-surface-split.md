---
status: 已结
opened: 2026-12-26
type: Feature
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-agent-delivery，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md; AC2: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md; AC3: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md;
---

# Issue: Wave 3A: bsim 投影脚本杠杆、CLI hints 对称、surface 红线合门禁与长文档拆分
> 2026-12-27 合并进 [`2026-12-27-shape-agent-delivery`](../../issues/2026-12-27-shape-agent-delivery.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track B 非受保护部分，Owner Q2 拍板）：

1. 仍有 5 项确定性抄写由模型手工完成：`SRC-1`/盲点播种、`## Derived Metrics` & `## Scenario Matrix` 投影、`assessment/pev/candidate/final` digest 与轮次预填、`panel brief` / `panel tally --write`、`bsim init` 直读 `_run-settings.json` 及 `FINAL.md` 机械段同步。
2. `./bin/bsim check` 缺少 `--json` 与 `deriveGateHints()` 对称输出（落后于 `bizsim_check`），核心 CLI/工具错误缺少稳定错误码与候选修复坐标。
3. `probes/analyze/surface-audit.ts` 的字节上限与 KV-Cache 前缀红线尚未并入既有 `surface-source` 门禁；`COMMUNICATION.md`（10.2 KB）与 `OPERATIONS.md`（11.3 KB）过长；4 个子代理预设未挂 `instructionFileCandidates`。
4. **Owner Q2 已确认可行**：取消 `panelist` 硬性 `(3)/(3)/(3)/(2)` 注水定额改为“最多 3 条影响决策的条目”，并放开 H0 将 `Stop / 补充材料` 标为 `(Recommended)` 的 Stop-the-Line 权限，补命名判断原则。

## 当前情况

- Wave 0.5 已修完 `gate-hints.ts:243`（`PLAN.md`）与 5 处技能/脚手架矛盾（`BUG-1210`、`BUG-1211`），`start/SKILL.md` 当前 `6,109 B / 6,270 B`。
- 本卡聚焦非受保护面；涉及 `role-guard.ts` / `PROTECTED_WRITE_FILES` / `EXECUTE.md` 退役与 H1 冻结的部分已独立切入 Wave 3B。

## 未决问题

- 5 项 `bsim` 投影/scaffold 脚本对既有 `snapshots/session/lead-bsim-init/` 与 `v7..v14` 模板契约测试的影响面。
- `COMMUNICATION.md` / `OPERATIONS.md` 拆分后 `presets.spec.ts` `reference/...` 路径存在性与按需加载预算验证。
- `panelist` 去定额后的 `panel` 门禁兼容校验（确保旧有 3 条以上样本与新有 1–3 条核心条目均合法）。

## 下一步

1. 先梳理 `bsim check --json` 与 `panel tally --write` 的 CLI 契约（检查 `scripts/bsim/args.ts` 声明式 flag 表）。
2. 完成 `surface-source` 门禁合入方案与 `COMMUNICATION`/`OPERATIONS` 拆分计划，确定 `## Change map` 后推至 `待落地`。

## 方案与取舍

- 遵循 `GATE_LIST <= 32` 冻结约束：**不新增第 33 道门禁**，`surface-audit` 红线直接并入既有 `checks/gates/surface-source.ts`。
- 遵循 [R-015](../../openspec/rejected/agent.md#r-015)（渐进披露与常驻字节预算，不另造 `CASE.md`）与 [R-018](../../openspec/rejected/agent.md#r-018)（结构化标题与标识符保持英文）。
- 遵循 [R-027](../../openspec/rejected/run.md#r-027)（flag 声明在命令表，不在 `run-local` 命令加 `--workspace`）。

## OpenSpec 落点

- capability: `openspec/specs/agent/orchestration`, `openspec/specs/run/gates`（待定界）
- 入口: `./bin/bsim check --json`, `bsim scaffold`, `bsim panel brief|tally`, `bsim init`, `checks/gates/surface-source.ts`
- 看到: CLI 与 typed tool 输出同源 `hints[]`；机械抄写交 `bsim` 投影；`surface-source` 自动拦截超上限与 KV 前缀风险；`panelist` 去注水定额
- 反例: `bsim check --json` 与 `bizsim_check` hints 漂移，或拆分文档断链 / 超常驻字节上限
- 证据面: `tests/lib/run/`, `tests/contracts/`, `tests/checks/gates/surface-source.test.ts`, `pnpm surface:record`, `pnpm probe:eval -- --self-check`
- 明确不做: 不修改 `vendor/dsh/`，不在此卡内做 `EXECUTE.md` 退役或 H1 冻结（见 Wave 3B）

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-agent-delivery 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-agent-delivery 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-agent-delivery

## 验收标准

- AC1（草案）: `./bin/bsim check --json` 复用 `deriveGateHints()`，与 `bizsim_check` 契约一致。
- AC2（草案）: 5 项 `bsim` 投影/scaffold 命令具备端到端单测，且 `surface-audit` 红线并入 `surface-source` 零新增 gate。
- AC3（草案）: `COMMUNICATION.md`/`OPERATIONS.md` 拆分与 `panelist` 去定额后全量契约测试、`surface-audit` 与 `probe:eval --self-check` 保持全绿。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-agent-delivery 整张吸收（合并），不单独落 change)
