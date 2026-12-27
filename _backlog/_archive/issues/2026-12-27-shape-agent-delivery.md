---
status: 已结
opened: 2026-12-27
type: Feature
review: user
reviewed: 2026-12-27
reviewer: human:bowhead
review_note: AC1: packages/bizsim-pack/scripts/bsim/commands/check.ts + tests/cli/check-json-hints.e2e.ts + tests/cli/projection-levers.e2e.ts (agent-projection-levers); AC2: checks/gates/surface-source.ts + packages/bizsim-pack/scaffold/templates/run/reference/{COMMUNICATION,OPERATIONS}*.md + tests/checks/gates/surface-source.test.ts (agent-surface-budget); AC3: packages/bizsim-pack/src/lib/subagent-receipt.ts + packages/bizsim-pack/src/lib/gates/trace.ts + packages/bizsim-pack/scripts/bsim/commands/ledger.ts + packages/bizsim-pack/src/hitl/egress.ts + tests/lib/evidence/subagent-receipt.spec.ts + tests/lib/gates/review-tamper-audit-v14.spec.ts + tests/hitl/egress.spec.ts (subagent-receipts-and-h1-guard); AC4: _backlog/_archive/research/2026-12-26-shape-issue-consolidation-audit/2026-12-26-compat-recheck-ledger.md + human:bowhead protected approval 2026-12-27 + independent review subagent:75be89ea-0c21-491c-81a5-eea44d45a643 (subagent-receipts-and-h1-guard)
---

# Issue: Agent 交付面：bsim 杠杆与提示、surface 预算，子代理回执、journal 与 H1 护栏

> 2026-12-27 合并自 2 张 `推敲中` 旧卡（已归档，见 `## 吸收`）：
> [w3a](./2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split.md)、[w3b](./2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze.md)。
> 研究：[2026-12-26-shape-issue-consolidation-audit](../research/2026-12-26-shape-issue-consolidation-audit/README.md) · Design：[agent-delivery design](../research/2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-agent-delivery-design.md)。

## 问题与期望结果

agent-facing 的「杠杆」和「护栏」没有一套硬契约：

1. **仍有 5 项确定性抄写留给模型**：`SRC-1` / 盲点播种；`## Derived Metrics` & `## Scenario Matrix` 投影；`assessment`/`pev`/`candidate`/`final` digest 与轮次预填；`panel brief` / `panel tally --write`；`bsim init` 直读 `_run-settings.json` 及 `FINAL.md` 机械段同步。
2. **CLI 提示落后面**：`./bin/bsim check` 缺 `--json` 与 `deriveGateHints()` 对称输出；CLI/工具错误缺稳定错误码与候选修复坐标。
3. **常驻面与门禁**：`probes/analyze/surface-audit.ts` 的字节上限与 KV-Cache 前缀红线未并入既有 `surface-source` 门禁；`COMMUNICATION.md`（10.2 KB）/ `OPERATIONS.md`（11.3 KB）过长；4 个子代理预设缺 `instructionFileCandidates`；`panelist` 硬性 `(3)/(3)/(3)/(2)` 注水定额；H0 不能把 `Stop / 补充材料` 标 `(Recommended)`。
4. **子代理协议没有硬契约**：回执缺结构化 schema（`artifact_path`/`status`/`basis_refs`/`gaps`/`dropped`/`stop_reason`）；`work/<lens>.md`/`work/red-team.md` 当前 **0 门禁**；`panel/brief.md` 防锚定未延伸到派活 `prompt`。
5. **journal 与 H1 可被改写**：`appendJournal()` 未暴露为 `bsim journal`；`journal.md` 不在 `PROTECTED_WRITE_FILES`；`pev/*/EXECUTE.md`、空 finding `DISPOSITION.md` 待退役；H1（`reviewed`）后 `assessment/DECISIONS.md`/`DECISION.json` 关键判断与 `validate` 后 `PLAN.md` 判据未冻结（**受保护**：先 v7..v14 兼容 spike + owner 批准）。

期望：能机械做的交给 `bsim`；CLI 与 typed-tool 的 hint 同源；门禁/文档在预算内；子代理回执、`work/`、journal、H1 判据各有硬契约，且旧案不被误伤。

## 当前情况

- Wave 0.5 已修 `gate-hints.ts:243`（`PLAN.md`）与 5 处技能/脚手架矛盾（BUG-1210、BUG-1211）；`start/SKILL.md` 当前 6,109 B / 6,270 B。
- 本卡聚焦非受保护面 + 受保护协议面；`w3b` 的变更须 `class: protected` 人工批准与独立复核；`w3a` 的变更主要是 `contract`。
- 上一轮 05 研究 Owner 决议：`panelist` 去定额直接可行；`EXECUTE.md` 退役与 H1 冻结须先做 v7..v14 兼容性调研。

## 未决问题

- Design 已定（见 design）：5 个 levers 的 change 归属、`panelist` 去定额的兼容边界、`work/` 最小门禁、H1 冻结需要 spike 后才进入 change。
- 仍需 owner：`class: protected` 的批准；以及是否按 Change map 开始推。

## 下一步

按 `landing_order`：`agent-projection-levers` → `agent-surface-budget` → `subagent-receipts-and-h1-guard`；最后一个 change 在 spike 完成 + owner 批准前不开。

## 方案与取舍

- `GATE_LIST <= 32`：不新增第 33 道门禁，`surface-audit` 红线并入既有 `checks/gates/surface-source.ts`。
- 遵循 R-014（5 角色最小权限）、R-015（渐进披露与常驻字节预算）、R-018（结构化标题/标识符）、R-023（独立 validator / 人类 H1/H2 主权）、R-027（flag 声明在命令表）、R-028（v7..v14 不破坏）、R-047（不另建 decisions.tsv 账本）。
- 不修改 `vendor/dsh`。

## OpenSpec 落点

- capability: `agent/orchestration` + `run/gates`（agent-projection-levers、agent-surface-budget）；`run/protocol` + `run/gates` + `agent/orchestration`（subagent-receipts-and-h1-guard，protected 部分）
- 入口: `./bin/bsim check --json`、`bsim scaffold`、`bsim panel brief|tally`、`bsim init`、`bsim journal`、`ctx.tools.guard()`、`work/`/`history` 门禁
- 看到: CLI 与 typed tool 输出同源 `hints[]`；机械抄写交 `bsim` 投影；`surface-source` 自动拦超上限与 KV 前缀；`journal.md` 经 `bsim journal` 单口追加且受写保护；`work/` 有最小门禁；H1 后判据防篡改（旧案兼容）
- 反例: `bsim check --json` 与 `bizsim_check` hints 漂移；拆分文档断链/超预算；worker 绕过 `bsim journal` 写日志；空 `work/` 过门禁；旧案 v7..v12 被新门禁误拒
- 证据面: `tests/lib/run/`, `tests/contracts/`, `tests/checks/gates/surface-source.test.ts`, `tests/lib/gates/`, `tests/hitl/`, `checks/mutants/run.ts`, `pnpm surface:record`, `pnpm probe:eval -- --self-check`
- 明确不做: 不改 `vendor/dsh`；不另建审批/决策账本；现阶段不做 `EXECUTE.md` 退役或 H1 冻结的代码改动

## 验收标准

- AC1: `./bin/bsim check --json` 复用 `deriveGateHints()`，与 `bizsim_check` 契约一致；5 个 `bsim` 投影/scaffold 命令有端到端单测。
- AC2: `surface-audit` 红线并入 `surface-source`（零新增 gate）；`COMMUNICATION.md`/`OPERATIONS.md` 拆分；`panelist` 去定额后有正反用例。
- AC3: 子代理结构化回执 + `work/` 最小门禁有正反用例；`bsim journal` 与 `PROTECTED_WRITE_FILES` 上收。
- AC4: v7..v14 兼容与迁移影响清单已验证；`class: protected` 变更具备 owner 批准与独立 `subagent:<id>` / user 审查记录。

## Change map

- change_count: 3
- changes: agent-projection-levers, agent-surface-budget, subagent-receipts-and-h1-guard
- why_this_many: 3 个独立契约面：`agent-projection-levers`（agent/orchestration + run/gates：bsim levers + check --json）；`agent-surface-budget`（agent/orchestration + run/gates：surface 门禁 + 文档 + 配额）；`subagent-receipts-and-h1-guard`（run/protocol + run/gates + agent/orchestration：protected 面）
- not_split_because: 全是 agent 在同一个 loop 里看得见、改得到的交付面；保护面审批只在最后一个 change 上
- landing_order: agent-projection-levers → agent-surface-budget → subagent-receipts-and-h1-guard

## 吸收

- [2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split](./2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split.md) — bsim 杠杆、CLI hints、surface 门禁、文档拆分
- [2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze](./2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze.md) — 子代理回执/work 门禁、journal 写保护、H1 冻结/EXECUTE 退役

## 落地关联

- change: `agent-projection-levers` (archived 2026-12-27)
- change: `agent-surface-budget` (archived 2026-12-27)
- change: `subagent-receipts-and-h1-guard` (archived 2026-12-27)
