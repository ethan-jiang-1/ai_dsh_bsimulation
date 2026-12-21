---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-proof-friction
review_note: 独立 review subagent:reviewer-proof-friction 三轮 REQUEST CHANGES（closeout 未接 manifest、默认 patch 含回归测试、归档 base 与日期前缀 id 错误）→ 修复后 FINAL APPROVE；acceptance evidence itemized in 落地关联
---

# Issue: 修复证明的机械摩擦：按 change 的归属与按卡 reverse patch 工具

## 问题与期望结果

Round 1 的 E/F/G 三个 change 同批落地时，`影响面` 只能把三套文件并集写给每个 change（reviewer 已记为 non-blocking，归属变粗）；`prove-red` 还需手工按卡切 reverse diff，`.trim()` 会在末尾空白 context 上两次切坏 patch（BUG-840 修过）。两类纯工具成本。

期望：closeout 接受每个 change 自己的 changed-files manifest（或默认按 cluster 独立提交/归档），避免并集污染归属；给「按卡的 reverse patch 生成」一个标准工具，并在嵌入前做 `git apply --check`，不用手工挑 hunk。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.7 的候选（有余力再做）。

## 当前情况

- `tools/backlog/prove-red.ts` 读取卡片 `## 红绿证据` 里的 fenced diff 反向补丁再 `git apply`；没有生成 reverse patch 的标准工具，patch 由人工按卡切。
- `影响面` 与 git diff 的对账由 `checks/gates/openspec.ts` 检查；三 change 同批时只能写并集。
- BUG-840 曾因 `.trim()` 在末尾空白 context 上切坏 patch 而修补，说明手工切 hunk 是真实成本。

## 未决问题

1. 归属修正走哪条：closeout 接受 per-change manifest，还是规定 cluster 按 change 独立提交/归档？
2. reverse patch 工具放哪（`tools/backlog/` 下 `prove-red` 旁的生成器）？是否需要 `--check` 子命令。
3. 本卡优先级「有余力再做」——是否先只做 reverse patch 工具，归属 manifest 留给后续？

## 下一步

1. 给 `prove-red` 加一个「生成 reverse patch」的入口（或独立小工具），输出可直接嵌入 `## 红绿证据` 的 fenced diff，并先用 `git apply --check` 验证。
2. 评估 per-change changed-files manifest 的可行形状；若不引入新账本，至少让 cluster 归档按 change 独立提交。
3. 补正反例测试与文档。
4. 跑 `pnpm verify` / `pnpm test:checks`。

## 方案与取舍

已查 `openspec/rejected/repo.md`：R-052（proof 走公开 seam）、R-049（不按文件拆 change）、R-053（不放松 baseline）。不引入新的可信账本 / tree-hash 运行记录（研究 §5.1 已明确不做）；只做工具经济改进。

## 验收标准

- AC1: 存在按卡生成 reverse patch 的标准工具/入口，生成的补丁在嵌入前经过 `git apply --check`，不再手工挑 hunk。
- AC2: 三 change 同批时归属不再并集污染（per-change changed-files manifest 或按 change 独立提交/归档，二选一，并在 change 的 design 记录取舍）。
- AC3: 工具/归属规则有正反例测试；`pnpm verify`、`pnpm test:checks` PASS。
- AC4: 无 vendor 改动；不新增第二可信账本。

## Change map

- change_count: 1
- changes: 2026-12-21-proof-friction-reverse-patch
- why_this_many: 同一「修复证明机械摩擦」工具经济，一起改。
- not_split_because: 研究 §5.7 把两者列为同一候选；拆开是文件级切分。
- landing_order: 1/1

## 落地关联

- change: `2026-12-21-proof-friction-reverse-patch` (archived 2026-12-21)
- AC1: `tools/backlog/reverse-patch.ts` + `pnpm backlog:reverse-patch <card-id>`：base = change 的 open commit，end = 活跃 change 的 HEAD / 归档 change 的 archive commit，缺省 paths = `影响面` 减去 `tests/`，输出前跑 `git apply --check`；`tests/checks/backlog/reverse-patch.test.ts` 6 tests。
- AC2: `checks/gates/openspec.ts` 的 `changeFileManifest` + `tools/openspec/archive-change.ts` 的 closeout 接线：Delivery Record 可选 `归属文件` 只对 `影响面` 对账窄化（shipped-surface guard 仍看全量 diff）；`tests/checks/openspec/archive-change.test.ts` 16 tests。
- AC3: `tests/checks/backlog/reverse-patch.test.ts` + `tests/checks/openspec/archive-change.test.ts`；`pnpm test:checks` 105 files / 870 tests、`pnpm test:spec` 158 files / 1590 tests、`pnpm verify` 32 gates PASS。
- AC4: 无 vendor 改动；未新增第二可信账本（`归属文件` 是 Delivery Record 的字段，见 `openspec/schemas/bizsim/templates/tasks.md`）。
