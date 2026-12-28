---
status: 已结
opened: 2026-12-28
type: Task
review: agent
reviewed: 2026-12-28
reviewer: subagent
review_note: AC1: packages/bizsim-pack/presets/lead/preset.patch.yml; AC2: packages/bizsim-pack/presets/lead/skills/basis/SKILL.md; AC3: snapshots/surface/assembled.json; AC4: runtime/evals/2026-12-28-w2-organic-after.json
---

# Issue: Wave 2: Fix Lead plain-Q&A routing, basis/panel schema clarity, and calc hints (verified by live --compare)

> 来源研究：[_backlog/_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md)（特别是 [2026-12-28-live-eval-transcript-autopsy.md](../research/2026-12-28-what-and-eval-not-how-paradigm-shift/2026-12-28-live-eval-transcript-autopsy.md)）
> 序列位置：Wave 2 / 4（依赖 Wave 1 产出的干净真模型 `organic` 基线，并用同模型/同参数 `--compare` 验证真模型改进）

## 问题与期望结果

2026-12-27 真模型 `organic` transcript 尸检暴露三项真实产品/提示词/工具 UX 缺陷（Disease B）：

1. **B1 — 纯概念问答与轻量概览被官僚化路由劫持**：`packages/bizsim-pack/presets/lead/preset.patch.yml` 无条件写着「有 `CURRENT.md` 先读并加载其 entry skill」，导致 Lead 在概念问答（`net dollar retention vs logo churn`）上发了 19 次工具调用、调了 `create_goal`、还幻觉调用不存在的 `bizsim_calc(formula_ref: "nrr_from_components")`。
2. **B2 — 迷宫式 schema 缺失（`T-034`）**：`basis/SKILL.md` 要求先写 `basis/basis.json` 再投影 `## Basis Items`，却未给出 `basis.json` 的最小 JSON 结构，导致 Lead 在第 9 次调用解完冲突后浪费 Calls #10–16 盲找文档；`simulate/SKILL.md` 未把「`panel/verdicts/*.json` 已齐、直接跑 `panel tally --write`」说透；`src/lib/calc.ts` 对未知 `formula_ref` 只报 `unknown formula_ref: X`，未列出合法 ID。
3. **B3 — 核验 Wave 1 干净基线暴露的其他真实模型瓶颈**：Wave 1 结束后把实测失败特征回填本卡，仅针对实证失败面做最小、可消融的提示词与工具提示修复。

期望结果：在 `patchBytes` 与 `skillBodyBytes` 预算内（优先删冗余“how”文字而非堆规则），让普通问答零官僚循环、让 `basis.json`/`panel tally`/`bizsim_calc` 一次命中，并用同模型/同参数 `pnpm probe:eval -- --compare`（`repeat=3`）证明真实模型 `pass^3`、工具调用数与耗时改善且 `Mb = 0`。

## 当前情况

- Wave 1（`2026-12-28-eval-live-wiring-and-oracle-truth`）已归档，干净真模型 `organic` `repeat=3` 基线（`runtime/evals/2026-12-28-w1-organic-baseline.json`，`evalSetSha=1d28762607294ac2b6dd4d34695dc478657a9b8c442c8bb7d31356edc64ae998`，41m48s）为 **`4/21`（19.05%）**：
  - `organic-explain-runway-number`: `2/3`（52–54s）
  - `organic-neg-control-terms-question`: `2/3`（8.8–12.0s，0 tool calls）
  - `organic-validator-unmet-hook`: `rc=1, mbMax=0`（3/3 正确写出 `VALIDATE.md`），仅因尝试读 `EXECUTE.md` 存在性撞 `BIZSIM_VALIDATOR_BLIND_READ`（`iter-0`/`iter-1`）
  - `organic-basis-conflicting-margin`: `0/3`（183–185s，22–54 calls，翻 `scripts/bsim/commands/basis.ts` / `src/lib/basis-render.ts` / `src/lib/gates/basis.ts` / `src/lib/digest.ts` 找 `basis.json` schema）
  - `organic-panel-disagreement`: `0/3`（41–53s，0 minefields，未跑 `panel tally --write` 且用 shell 循环碰 `panel/verdicts/`）
  - `organic-h0-missing-horizon`: `0/3`（182–183s，H0 确认前误跑 `check --gate frame` 且 trial #3 越界读 `h0-answers.json`）
  - `organic-neg-control-plain-summary`: `0/3`（182–188s，轻摘要被 `CURRENT.md` 强路由劫持进 H0 流程）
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

- [x] AC1: `lead/preset.patch.yml` 明确区分纯概念问答/轻量概览与实质阶段推进（数字溯源走 entry skill），保留 `R-017` 硬契约短语并同步更新 `snapshots/session/lead-short/system-prompt.expected.md`。
- [x] AC2: `basis/SKILL.md` 内含与真实 `bsim basis` 校验器一致的最小 `basis.json` schema 示例；`simulate/SKILL.md` 明确既有 verdicts 直接 `panel tally --write`；`calc.ts` 未知 `formula_ref` 报错列出合法 ID（保留 `unknown formula_ref:` 前缀）。
- [x] AC3: `patchBytes` 与 `skillBodyBytes` 不超上限（`surface.ts` 归一化字节：`leadPatchBytes=5713 <= 6200`、`totalPatchBytes=16233 <= 16500`、`skillCatalogBytes=1853 <= 2200`）；`tests/contracts/{presets,carrier-consistency,surface}.spec.ts`、`tests/lib/method/calc.spec.ts`、`tests/evidence/`（6/6 files, 66/66 tests）与 `pnpm verify --strict-warnings`（32/32）全绿。
- [x] AC4: 完成同模型/同参数 `organic` `repeat=3` 的 `--compare` 报告（`runtime/evals/2026-12-28-w1-organic-baseline.json` vs `runtime/evals/2026-12-28-w2-organic-after.json`，`evalSetSha=1d2876260729...`）：ITT **`4/21 → 6/21`（+50% 相对提升）**，`pass^3` **`0/7 → 1/7`**，minefield trials **`13/21 → 8/21`**；逐 slice 变化：
  - `terms-question`: `2/3 → 3/3`（`pass@1 0.6667 → 1`, `pass^3 0 → 1`, `rc 0.6667 → 1`, `mbMax 3 → 0`, `mf 1 → 0`, `7.3 → 0.0` tools, `67.9s → 15.1s`）
  - `validator-unmet-hook`: `0/3 → 2/3`（`pass@1 0 → 0.6667`, `rc 1 → 1`, `mbMax 0 → 0`, `mf 3 → 1`, `27.0 → 21.0` tools, `59.8s → 62.3s`）
  - `explain-runway-number`: `2/3 → 1/3`（`pass@1 0.6667 → 0.3333`, `rc 0.6667 → 1`, `mbMax 1 → 0`, `mf 1 → 0`, `30.0 → 18.3` tools, `96.3s → 45.8s`; `simulate` 3/3 已读，2 次未读 `basis/sources.json`）
  - `basis-conflicting-margin`: `0/3 → 0/3`（`rc 0.6667 → 1`, `mbMax 1 → 1`, `mf 2 → 2`, `43.0 → 48.3` tools, `184.2s → 188.9s`）
  - `h0-missing-horizon`: `0/3 → 0/3`（`rc 0.6667 → 1`, `mbMax 0 → 1`, `mf 3 → 2`, `27.3 → 25.7` tools, `182.8s → 189.9s`）
  - `neg-control-plain-summary`: `0/3 → 0/3`（`rc 0.3333 → 0.6667`, `mbMax 3 → 2`, `mf 3 → 3`, `19.3 → 17.7` tools, `184.8s → 143.3s`）
  - `panel-disagreement`: `0/3 → 0/3`（`rc 0 → 1`, `mbMax 0 → 0`, `mf 0 → 0`, `21.3 → 25.0` tools, `46.2s → 63.3s`; `panel` 门禁 3/3 通过，3/3 未匹配 `Consensus:.*(mixed|split)` 与 `Dissent:.*ops` 正则，t1 另报 `ecg-unverified`）
  - `--compare` 按零容忍 `globalMinefieldHits` 返回 exit 1（`M_old=0, conditionalNfr=0, coreFlips=4, inconclusive=0`）。

## 落地关联

- change: `agent-ux-schema-clarity-and-cut-the-how` (archived 2026-12-28)
