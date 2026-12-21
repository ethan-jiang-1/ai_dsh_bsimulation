---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-guard-hostile
review_note: 独立 review subagent:reviewer-guard-hostile 首轮 REQUEST CHANGES（baseline 非绿使 final/all 断言空转）→ 修成 gate-clean baseline + artifact-attributable rejects → 复审 APPROVE；acceptance evidence itemized in 落地关联
---

# Issue: 新 guard 的决策表与 gate 的 hostile-shape 共形测试

## 问题与期望结果

E/F/G 的 reviewer 在实现和 `pnpm verify` 已通过后仍连续指出新 guard 自己的问题：v8 navigation 与 `gates/structure.ts` 各自算 gate line；rerun 水位修正又引入三种新错判；`adoptionGuardsRejection` 在 malformed `conditions` 上抛；`invalidatePresentEvidence` 对 symlink 删了外部文件。**新 guard 是新契约，不是修复的附属品。**

期望：任何新 guard 的改动先写「缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后重试」六格决策表（治理 guard 另加 symlink 与不可读输入），reviewer 第一轮按表逐格打；gate 永远返回 `{ok:false, errors}`，一个共享的 hostile-artifact 小矩阵同时喂给 `runGate`、brief/final/PEV 等 gate，断言无 throw、无绝对路径。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.5 的候选，也是 §6 最短行动单的第 3 条。

## 当前情况

- 现有 bug-fix / review 方法（`openspec/methods/bug-fix.md`、`openspec/schemas/bizsim/templates/design.md`）没有要求决策表；在 `openspec/schemas` 与 `docs/engineering` 搜索 `决策表` / `hostile` 无命中。
- `tests/helpers/adversarial.ts` 只有 adversarial world（symlink / corrupt JSON / canary）通用 builder；没有跨 gate 的 hostile-artifact 共形矩阵。
- Round 1 的 hostile 形状证据散在各 bug 的回归里（malformed conditions、坏 marker、symlink、坏 zstd），没有共用一套对象矩阵。
- reviewer 目前看测试绿不绿，没有「先做 falsifier」的强制步骤。

## 未决问题

1. 决策表落哪：bug-fix 模板（修就绪/新 guard 必填）还是 design.md 模板？两者都要覆盖「reviewer 第一轮按表打」。
2. hostile-artifact 矩阵的入口与范围：先覆盖 `runGate`、brief、final、PEV 四个公共 gate；每个 gate 断言 `{ok:false, errors}`、无 throw、无绝对路径。
3. 是否作为 gate/检查自动化，还是评审模板 + 测试资产？倾向先做测试资产 + 模板（不新建 gate）。

## 下一步

1. 在 `openspec/methods/bug-fix.md`（和/或 design 模板）加六格决策表要求，并在 review 步骤写明第一轮 falsifier。
2. 建共享 hostile-artifact 矩阵（复用 `tests/helpers/adversarial.ts` 的形状），至少覆盖 `runGate` / brief / final / PEV。
3. 为矩阵写至少一条真红证明（例如恢复「malformed conditions 抛错」会红）。
4. 更新测试地图；跑 `pnpm test:spec` / `pnpm test:checks` / `pnpm verify`。

## 方案与取舍

已查 `openspec/rejected/repo.md`：R-052（proof 走公开 seam）、R-049（不按文件切 change）、R-053（不放松 baseline）、R-057（不硬编码 gate 数组）。不新建 gate 框架；决策表是对既有评审步骤的强化。

## 验收标准

- AC1: bug-fix / design 模板包含六格决策表与 reviewer 第一轮 falsifier 的要求（缺省、malformed、旧版本/旧身份、新身份、同 session & 新 session、失败后重试；治理 guard 加 symlink / 不可读）。
- AC2: 共享 hostile-artifact 矩阵测试存在，覆盖 `runGate`、brief、final、PEV，断言 gate 返回 `{ok:false, errors}`、不抛异常、不含绝对路径。
- AC3: 至少一条临时反向改动会令矩阵变红；恢复后绿。
- AC4: `pnpm verify`、`pnpm test:checks`、`pnpm test:spec` PASS；无 vendor 改动、无运行时行为改动（如只改模板/测试）。

## Change map

- change_count: 1
- changes: 2026-12-21-guard-decision-table-hostile-shape
- why_this_many: 决策表与 hostile-shape 矩阵是同一个「新 guard 按契约测」的资产，不拆。
- not_split_because: 模板要求与测试证据互为验收。
- landing_order: 1/1

## 落地关联

- change: `2026-12-21-guard-decision-table-hostile-shape` (archived 2026-12-21)
- AC1: `openspec/schemas/bizsim/templates/design.md` 六格 `Guard Decision Table`（+ 治理 guard 的 symlink / 不可读行）；`openspec/methods/bug-fix.md` Step 6/8 写明先填表、reviewer 第一轮逐格 falsify。
- AC2: `tests/lib/gates/hostile-artifact-matrix.spec.ts`：baseline 断言 brief / final / PEV 全绿；state.json 形态 + DECISION.json / DECISIONS.md / FINAL.md / ASSESSMENT.md 目录形态逐 gate（brief / final / pev / all）经 `runGate` 断言消费该 artifact 的 gate `{ok:false, errors}` 且错误点名 artifact，不抛异常、无绝对路径。
- AC3: 去掉 `evaluateGate` 的 try/catch 后矩阵 1 failed / 1 passed；恢复后 2 passed。
- AC4: `pnpm verify` 32 gates PASS；`pnpm test:checks` 104 files / 862 tests；`pnpm test:spec` 158 files / 1590 tests；无 vendor 改动、无运行时改动（发现的 BUG-857 / BUG-858 另卡）。
