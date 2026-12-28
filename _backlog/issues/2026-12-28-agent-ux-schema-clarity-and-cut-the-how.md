---
status: 推敲中
opened: 2026-12-28
type: Task
---

# Issue: Wave 2: Fix Lead plain-Q&A routing, basis/panel schema clarity, and calc hints (verified by live --compare)

> 来源研究：[_backlog/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)（特别是 [2026-12-28-live-eval-transcript-autopsy.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-live-eval-transcript-autopsy.md)）
> 序列位置：Wave 2 / 4（依赖 Wave 1 产出的干净真模型 `organic` 基线，并用同模型/同参数 `--compare` 验证真模型改进）

## 问题与期望结果

2026-12-27 真模型 `organic` transcript 尸检暴露三项真实产品/提示词/工具 UX 缺陷（Disease B）：

1. **B1 — 纯概念问答与轻量概览被官僚化路由劫持**：`packages/bizsim-pack/presets/lead/preset.patch.yml` 无条件写着「有 `CURRENT.md` 先读并加载其 entry skill」，导致 Lead 在概念问答（`net dollar retention vs logo churn`）上发了 19 次工具调用、调了 `create_goal`、还幻觉调用不存在的 `bizsim_calc(formula_ref: "nrr_from_components")`。
2. **B2 — 迷宫式 schema 缺失（`T-034`）**：`basis/SKILL.md` 要求先写 `basis/basis.json` 再投影 `## Basis Items`，却未给出 `basis.json` 的最小 JSON 结构，导致 Lead 在第 9 次调用解完冲突后浪费 Calls #10–16 盲找文档；`simulate/SKILL.md` 未把「`panel/verdicts/*.json` 已齐、直接跑 `panel tally --write`」说透；`src/lib/calc.ts` 对未知 `formula_ref` 只报 `unknown formula_ref: X`，未列出合法 ID。
3. **B3 — 核验 Wave 1 干净基线暴露的其他真实模型瓶颈**：Wave 1 结束后把实测失败特征回填本卡，仅针对实证失败面做最小、可消融的提示词与工具提示修复。

期望结果：在 `patchBytes` 与 `skillBodyBytes` 预算内（优先删冗余“how”文字而非堆规则），让普通问答零官僚循环、让 `basis.json`/`panel tally`/`bizsim_calc` 一次命中，并用同模型/同参数 `pnpm probe:eval -- --compare`（`repeat=3`）证明真实模型 `pass^3`、工具调用数与耗时改善且 `Mb = 0`。

## 当前情况

- 需先等 Wave 1（`2026-12-28-eval-live-wiring-and-oracle-truth`）落地并采集干净的真模型 `organic` 基线后，补充准确基线数字与剩余失败 slice。
- `tests/contracts/carrier-consistency.spec.ts` 锁定 `lead/preset.patch.yml` 中的 `进入实质商业材料分析或立项时调用 \`create_goal\`` 等硬契约短语，`snapshots/session/lead-short/system-prompt.expected.md` 锁定 L2 系统提示词快照。

## 未决问题

- Wave 1 干净基线尚未跑完；届时根据真实失败 transcript 决定是否同时需要 `explain-the-number` 或 `pev-validate` 的最小指引补充。

## 下一步

1. 在 Wave 1 归档并拿到干净真模型基线后，将基线数据回填本卡。
2. `pnpm backlog:move` 至 `待落地`，开出单一 OpenSpec change `agent-ux-schema-clarity-and-cut-the-how`。
3. 完成修改、L2 快照/契约测试及真模型 `organic` `--compare`（`repeat=3`）验证后归档。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-015`（严格守住驻留提示词字节上限，不把整段手册塞进 `preset.patch.yml`）、`R-017`（纯寒暄/概念问答不建悬空 goal；实质立项才建 goal；检查点仍是一卡一门禁）、`R-054`（`repeat >= 3` 真模型对比，不靠 `n=1` 或静态字节变化宣称收益）、`R-062`（仅删冗余/修实证故障，不做无消融的硬护栏删减）。
- 取舍：保留所有硬围栏与检查点契约，用「路由前置判断 + 最小机器可读 schema 示例 + 可行动报错信息」替代冗长散文。

## OpenSpec 落点

- capability: openspec/specs/agent/orchestration
- 入口: Lead preset（`packages/bizsim-pack/presets/lead/preset.patch.yml`）、`basis` / `simulate` skill 及 `bizsim_calc`（`packages/bizsim-pack/src/lib/calc.ts`）
- 看到: 纯概念问答与轻量 BP 概览不再触发 `create_goal`、阶段 skill 加载或幻觉 `bizsim_calc`；`basis.json` 一次写对不再反复查 `--help`；既有 `panel/verdicts/*.json` 直接走 `panel tally --write`；未知 `formula_ref` 报错直接列出合法 ID；真模型 `organic` `--compare` 显示净改善且 `Mb = 0`。
- 反例: 若 `preset.patch.yml` 删掉 `create_goal` 实质立项短语，`carrier-consistency.spec.ts` 变红；若 `calc.ts` 未知公式报错缺少合法列表，新增测试变红；若真模型 `--compare` 出现回归或零改善，暂停收口并回到规划诊断。
- 证据面: `tests/contracts/presets.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/evidence/`、真模型 `pnpm probe:eval -- --track organic --repeat 3` 及 `--compare`
- 明确不做: 不修改 `vendor/dsh/`；不触碰 `R-014`–`R-017` 硬隔离边界；不扩大 `shell.ts`/`egress.ts` 静态 Bash 仿真（`R-060`）；不改动 `probes/eval/fixtures.ts` / `oracle.ts` / `cases/`。

## Change map

- change_count: 1
- changes: agent-ux-schema-clarity-and-cut-the-how
- why_this_many: Lead 路由、skill schema 清晰度与 `calc.ts` 报错提示共享同一模型可见评估面（`agent/orchestration`），合并为一个 change 才能做干净的一次前/后真模型 `--compare`。
- not_split_because: 拆分会导致两次重复且相互纠缠的真模型评估预算消耗，且无法归因净收益。
- landing_order: Wave 1 -> Wave 2（本卡） -> Wave 3 -> Wave 4

## 验收标准

- [ ] AC1: `lead/preset.patch.yml` 明确区分纯概念问答/轻量概览与实质阶段推进，保留 `R-017` 硬契约短语并同步更新 `snapshots/session/lead-short/system-prompt.expected.md`。
- [ ] AC2: `basis/SKILL.md` 内含与真实 `bsim basis` 校验器一致的最小 `basis.json` schema 示例；`simulate/SKILL.md` 明确既有 verdicts 直接 `panel tally --write`；`calc.ts` 未知 `formula_ref` 报错列出合法 ID（保留 `unknown formula_ref:` 前缀）。
- [ ] AC3: `patchBytes` 与 `skillBodyBytes` 不超上限；`tests/contracts/presets.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/evidence/`、`pnpm verify:closeout` 全绿。
- [ ] AC4: 完成同模型/同参数 `organic` `repeat=3` 的 `--compare` 报告（对比 Wave 1 干净基线），记录 `pass@1`、`pass^3`、平均工具调用、耗时与 `Mb` 变化。
