---
status: 已结
opened: 2026-12-22
type: Task
review: agent
reviewed: 2026-12-22
reviewer: subagent:83ba9193-f011-4657-824a-20230b1ee03e
review_note: AC1: checks/gates/openspec.ts + openspec/schemas/bizsim/templates/proposal.md + tests/checks/openspec/closeout.test.ts (tooling/docs non-guarded, CHARTER.md/checks/gates/ remain guarded); AC2: tools/openspec/archive-change.ts carriedCards enforces ownership + R-050 per-card prove-red mutation line; AC3: tools/openspec/closeout.ts + package.json#scripts.closeout + tests/checks/openspec/closeout.test.ts (--status/--sync-record/--review-packet/--apply + history.jsonl); AC4: tools/README.md + tests/checks/README.md + openspec/AGENTS.md + docs/engineering/dev-loop.md, dogfooded via pnpm closeout -- --review-packet and --apply, reviewer APPROVED.
---

# Issue: Closeout Wave 3: add tooling/docs seams, unified pnpm closeout orchestrator, and review-before-final-verify flow

## 问题与期望结果

当前收尾流程还有三个结构性摩擦：
1. `SEAMS` 缺少 `tooling` 与 `docs`，导致只改 `tools/backlog/` 或方法文档也被标成 `seam: gate` 并被强制拉入同步独立 subagent review（吃掉 ~40% 收尾等待）。
2. 机器可派生的事实（`影响面`、`归属文件`、`实际跑了什么`、`未执行的检查`）仍靠人工手抄进 Markdown；`archive-change.ts` 的 `carriedCards()` 也漏掉了 `_backlog/bugs/` 下的 carried bug 卡；缺少幂等可续跑的单入口 `pnpm closeout`。
3. Review 排在全量 `verify:closeout` 之后且没有自动生成的紧凑审阅包，reviewer 一提出 blocker 就得重跑整套验证。

期望结果：
1. 新增非受控 `tooling` 与 `docs` seam（严格保留 `CHARTER.md`、`checks/gates/**` 与产品 `gate|protocol|state` 的强制独立复核）。
2. 扩展 `tools/openspec/archive-change.ts` 支持同时关闭 `carried_issues` 中的 bug 卡（每卡保留独立 `prove-red` 注记，严守 R-050）。
3. 交付幂等单入口 `pnpm closeout <change-id>`（`--status`、`--sync-record`、`--review-packet`、`--apply`），自动派生机器事实、生成紧凑 blocker-only 审阅包、原子归档主卡与全部关联卡，并写入 `runtime/reports/closeout/history.jsonl` 遥测。
4. 在 `openspec/AGENTS.md` 与 `docs/engineering/dev-loop.md` 确立 `Checkpoint Commit → Review (--review-packet) → 唯一一次 scoped closeout → 原子 Archive` 闭环。

## 当前情况

- `checks/gates/openspec.ts` 的 `SEAMS` 仅为 `config | skill | protocol | state | gate | ui | distribution`；`tools/backlog/card.ts` 的 `GUARDED_REVIEW_SEAMS` 将 `gate|protocol|state` 全部强升独立 review。
- `tools/openspec/archive-change.ts` 的 `carriedCards()` 只扫 `_backlog/issues/`，不处理 `_backlog/bugs/`。
- 2026-12-22 一次 5 文件工具 change 因手抄字段、review 后置与冷启动等待，从实现完成到 commit 用了 `1h49m`（其中 review 等待 `44m`）。

## 未决问题

无（方案已在 2026-12-22 根治蓝图中拍板）。

## 下一步

Wave 2 归档后移至 `待落地`，通过 `pnpm openspec:new closeout-orchestrator-and-review-flow --issue 2026-12-22-closeout-orchestrator-and-review-flow --domain repo --no-spec` 落地，并 dogfood `pnpm closeout` 完成自身收尾归档。

## 方案与取舍

已排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：
- **R-050**：carried bug 卡归档必须保留每张卡自己的 `prove-red` RED→GREEN 注记，严禁用主卡通用说明批量覆盖。
- **R-049**：单个内聚的 closeout 编排与 review 闭环 change。
- **R-051**：拟建 closeout.ts 是 operate（act）单入口，不混入判定逻辑。
- **R-055**：遥测落在已登记的 `runtime/reports/` 槽位（`runtime/reports/closeout/history.jsonl`）。
- **R-058 / disclosure budget**：`openspec/AGENTS.md` 保持 `<= 60` 非空行。
- **R-001**：`vendor/dsh` 严格只读。

## 验收标准

- AC1: `SEAMS` 增加 `tooling` 与 `docs`（同步 `openspec/schemas/bizsim/schema.yaml` 与 `templates/proposal.md`）；测试证明：纯 `tools/` 的 `skip_specs` change 声明 `seam: tooling` 可合规 `skipped`，而任何触及 `checks/gates/` 或 `CHARTER.md` 的 change 仍强制要求 `subagent:<id>` 或 `human` 独立复核。
- AC2: `tools/openspec/archive-change.ts` 支持关闭 `proposal.md#Decomposition.carried_issues` 中的 `已落修` carried bug 卡，保留逐卡独立 `prove-red` 注记（绝不使用批量通用注记），有测试覆盖。
- AC3: 拟建 closeout.ts（`pnpm closeout`）完整实现 `--status`、`--sync-record`、`--review-packet`、`--apply`；从 git diff 与拟建 closeout-receipt.ts 自动派生 `影响面`/`归属文件`/`实际跑了什么`/`未执行的检查`，不覆盖人工判断字段；`--apply` 写入 `runtime/reports/closeout/history.jsonl`；拟建 closeout.test.ts 覆盖全部分支。
- AC4: `tools/README.md`、`tests/checks/README.md`、`openspec/AGENTS.md`（`<= 60` 非空行）、`docs/engineering/dev-loop.md` 同步更新；以 Wave 3 自身 dogfood `pnpm closeout --review-packet` 与 `pnpm closeout --apply` 完成独立 `subagent:<id>` 复核与归档。

## Change map

- change_count: 1
- changes: closeout-orchestrator-and-review-flow
- carried_by: none
- why_this_many: seam 精细化、单入口 `pnpm closeout`（含 carried bug 关闭与审阅包）和 review 前移流程共同构成同一收尾编排层。
- not_split_because: `--review-packet`、`--sync-record` 与 `--apply` 共享同一套 change 状态解析与收据接口，合一落地才能 dogfood 整条闭环。
- landing_order: 1/1

## 落地关联

- change: `closeout-orchestrator-and-review-flow` (archived 2026-12-22)
