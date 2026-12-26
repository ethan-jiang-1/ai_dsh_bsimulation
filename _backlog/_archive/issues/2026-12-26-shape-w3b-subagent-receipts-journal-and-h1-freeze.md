---
status: 已结
opened: 2026-12-26
type: Feature
review: skipped
reviewed: 2026-12-26
review_note: 2026-12-27 合并关闭：整张内容进 2026-12-27-shape-agent-delivery，未实施、无独立 change。 AC1: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md; AC2: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md; AC3: merged — see _backlog/issues/2026-12-27-shape-agent-delivery.md;
---

# Issue: Wave 3B: 子代理结构化回执与 work 门禁、bsim journal 写保护及 H1 冻结/EXECUTE.md 兼容性评估
> 2026-12-27 合并进 [`2026-12-27-shape-agent-delivery`](../../issues/2026-12-27-shape-agent-delivery.md)；本卡保留原文，仅作重定向。


## 问题与期望结果

源自已归档调研 [shape-data-and-evals-borrowing.md](../research/2026-12-26-shape-data-and-evals-borrowing/shape-data-and-evals-borrowing.md)（Track B 受保护协议部分，Owner Q2 拍板）：

1. 子代理派活与回执缺乏紧凑结构化 Schema（`artifact_path`/`status`/`basis_refs`/`gaps`/`dropped`/`stop_reason`），且 `work/<lens>.md` 与 `work/red-team.md` 当前 **0 门禁**，存在空写或只回聊天文本却假绿过关风险；`panel/brief.md` 防锚定未延伸到派活 `prompt`。
2. 已有 `appendJournal()` 尚未暴露为 `bsim journal`，`journal.md` 尚未纳入 `PROTECTED_WRITE_FILES`。
3. 需先完成 `v7..v14` 兼容性与迁移影响 spike，再决定：① `pev/*/EXECUTE.md` 与空 finding `DISPOSITION.md` 退役/可选化；② H1（`reviewed`）冻结 `assessment/DECISIONS.md` / `DECISION.json` 关键判断哈希（或强制 D-ID 只追加）及 `validator` 写 `VALIDATE.md` 后冻结 `PLAN.md` 验收判据哈希。

## 当前情况

- 涉及 `seam: protocol|gate` 与受保护协议面，**须走 `class: protected` 人工批准（`user`）并配合独立审查**；当前严格停在 `推敲中`。

## 未决问题

- **前置 spike**：扫描全部 `v7..v14` 样本、门禁与测试（如 `checkPev`、`checkAssessment`、`cockpit-process`、`trajectory-diagnose`、`presets.spec.ts`），列出退役 `EXECUTE.md` 与 H1 冻结哈希的精确影响清单与旧案兼容方案。
- `work/<lens>.md` 与 `work/red-team.md` 最小门禁规则边界（避免误伤 `quick_review` 或旧案 `v7..v12`）。
- 派活 `prompt` 防锚定检查是放在 `role-guard.ts` 还是 `probe:trajectory` 诊断层。

## 下一步

1. 完成 `v7..v14` 兼容性与迁移影响 spike 文档（可在 `docs/` 外临时草稿或本卡内记录证据）。
2. 提交 `class: protected` 边界方案请 Owner 批准后，再补 `## Change map` 并推至 `待落地`。

## 方案与取舍

- **Owner Q2 决议**：`EXECUTE.md` 退役与 H1 冻结须先完成 `v7..v14` 兼容调研再开 `class: protected` 变更。
- 遵循 [R-014](../../openspec/rejected/agent.md#r-014)（保持 5 角色最小权限）、[R-023](../../openspec/rejected/run.md#r-023)（独立 `validator` 与人类 H1/H2 主权）、[R-028](../../openspec/rejected/run.md#r-028)（不破坏/不静默迁移 `v7..v14` 旧案）与 [R-047](../../openspec/rejected/repo.md#r-047)（不另建 `decisions.tsv` 并行账本）。

## OpenSpec 落点

- capability: `openspec/specs/run/protocol`, `openspec/specs/run/gates`, `openspec/specs/agent/orchestration`（受保护面，待 spike 后定界）
- 入口: `bsim journal`, `checkWork`/`checkPev`/`checkAssessment`, `src/hitl/role-guard.ts`
- 看到: `journal.md` 经 `bsim journal` 单口追加且受写保护；`work/` 产物有最小非空/引用门禁；H1 与 `VALIDATE.md` 后关键判据防篡改（旧案兼容）
- 反例: worker 绕过 `bsim journal` 写日志、子代理交空 `work/` 通过门禁、或旧案 `v7..v12` 被新门禁误拒
- 证据面: `tests/lib/run/`, `tests/lib/gates/`, `tests/hitl/`, `checks/mutants/run.ts` + `review: user`
- 明确不做: 不修改 `vendor/dsh/`，不另建外部审批/决策账本

## Change map

- change_count: 0
- changes: none
- why_this_many: direct: 已被 2026-12-27-shape-agent-delivery 整张吸收（合并），不单独落 change
- not_split_because: none: 内容已整张被 2026-12-27-shape-agent-delivery 吸收，本卡只作旧重定向
- landing_order: none: 不单独落地——见 2026-12-27-shape-agent-delivery

## 验收标准

- AC1（草案）: `v7..v14` 兼容与迁移影响清单已验证，明确旧案可读/可校验策略。
- AC2（草案）: `bsim journal` 与 `PROTECTED_WRITE_FILES` 上收落地，且子代理回执与 `work/` 最小门禁有正反用例。
- AC3（草案）: 所有 `class: protected` 变更具备 Owner 批准与独立 `subagent:<id>` / `user` 审查记录。

## 落地关联

- change: none (direct: 已被 2026-12-27-shape-agent-delivery 整张吸收（合并），不单独落 change)
