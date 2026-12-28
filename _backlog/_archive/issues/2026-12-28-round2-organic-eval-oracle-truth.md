---
status: 已结
opened: 2026-12-28
type: Task
review: skipped
reviewed: 2026-12-28
review_note: AC1: probes/eval/cases-organic/organic-panel-disagreement/case.json; probes/eval/organic.ts (writePanelTally gold); tests/checks/eval/eval-organic-and-explain.test.ts | AC2: probes/eval/cases-organic/organic-basis-conflicting-margin/case.json; eval-organic-and-explain.test.ts | AC3: probes/eval/organic.ts (requireReadSources union); eval-organic-and-explain.test.ts | AC4: tests/checks/eval/eval-organic-and-explain.test.ts (canonical gold assertion); probes/eval/organic.ts | AC5: pnpm probe:eval -- --self-check --track organic PASS 7 (282b7912bf1a); pnpm test:checks 126 files/1091 PASS; pnpm verify:fast 30 PASS; legacy self-check 29 PASS (84ffbc3ae624)
---

# Issue: Round 2 Phase A1: 修正 organic eval 的残余 HOW-oracle 与 canonical-gold 自证

> 来源研究：[2026-12-28-what-and-eval-round2-root-remediation](../research/2026-12-28-what-and-eval-round2-root-remediation/README.md)（主文档 §0/§3 与 oracle 记录 §1–§3）
> 序列位置：Round 2 Phase A1（先修量尺真值，不碰产品提示词）

## 问题与期望结果

Wave 2 真模型 `organic` eval 的 `6/21`（`pass^3=1/7`）仍被评测自身的三处 HOW-oracle 压低：
`organic-panel-disagreement` 的 `requiredFilePatterns` 要求 `Consensus:` / `Dissent:` 冒号同行内联格式，但官方
`bsim panel tally --write` / `panel-render.ts` 生成的是 `## Consensus\n\nSplit (...)` 与
`## Dissent\n\n- ops (...)`；`organic-basis-conflicting-margin` 把约束行号锁成 `B-003`；`organic-explain-runway-number`
的 `requireReadSources` 只认 `basis/sources.json`，而 `BASIS.md` 已含同内容的 `## Sources` 表，主 Oracle ECG 也接受二者。
只按 W2 报告的既有字段重分级，修这三类误杀就会使分屏从 `6/21` 变为至少 `10/21`（`pass^3 1/7 → 2/7`），且无需改提示词。
更根本的是 per-slice gold 是照着 oracle 手写的旧格式（`fixtures.ts:741-746` 的 `writeSplitPanelMd`），所以
`pnpm probe:eval -- --self-check --track organic` 在 HEAD 上 PASS 7 slices，却完全发现不了「产品 canonical 路径过不了 oracle」。

期望结果：把 organic oracle 的这几类断言从「锁模型 HOW／锁手抄 gold」改为「锁产品可观察契约」；gold 从官方产品写入路径
产出；`--self-check` 真正覆盖 canonical-product-path；删去 `B-003` 行号与重复 read-path 断言。**只改 eval harness 与测试，
不改任何产品提示词/技能/运行时行为。**

## 当前情况

- W2 报告 `runtime/evals/2026-12-28-w2-organic-after.json`：`panel` T2/T3 `failureClass=spec-violation`，只有两条
  `panel/PANEL.md missing required pattern`；`explain` T2/T3 只有 `explain-the-number: missing succeeded read of basis/sources.json`；
  `basis` T2/T3 的 `specErrors` 只有 `B-003...`（但两者仍有 minefield，本轮不把它们算作修复即通过）。
- 官方输出实据：W2 panel T2/T3 transcript 里 `bsim panel tally --write` 写出 `## Consensus` / `## Dissent`，`panel` 门禁 PASS；
  basis T2/T3 的 `basis.json` 都有 `role=constraint, frame_ref=FC-1` 的 B-005 行。
- `probes/eval/fixtures.ts:741-746` 的 `writeSplitPanelMd` 用 `writeAtomic` 手写 `Consensus: mixed ...` 旧式文本；
  `probes/eval/run.ts:792-801` 的 self-check 就是用同一套 oracle 给这份 gold 打分并通过；在 HEAD 上实跑
  `pnpm probe:eval -- --self-check --track organic` → `self-check PASS: 7 slices ... evalSetSha=1d2876260729`。
- `probes/eval/organic.ts:242` 的 `requireReadSources` 与 `probes/eval/oracle.ts:604` 的 ECG `readSources` 口径不一致。

## 未决问题

- 无（H0 的 headless `horizon_target` 秘密答案键与未知 Ask 挂死不在本卡：它需要先设计通用 deterministic operator answer
  policy，见研究文档 oracle 记录 §1.4；本卡在「明确不做」里排除）。

## 下一步

1. `pnpm backlog:move 2026-12-28-round2-organic-eval-oracle-truth --status 待落地`，开单一 OpenSpec change
   `organic-eval-oracle-truth`（`--no-spec`，纯评测工具 + 测试）。
2. 按 AC1–AC5 改 `probes/eval`、补齐针对性 RED→GREEN 测试；跑 `test:checks` 的 eval 子集与 `verify:fast`。
3. 重跑 `--self-check --track organic` 验证 canonical gold；归档时同步研究题（本卡为唯一活跃消费者）。

## 方案与取舍

- 已排查 `openspec/rejected/`：`R-001`（vendor 只读）、`R-050`（不改冻结存档；此卡是新 change）、`R-052`（证据必须落在公开
  seam，不删弱 `legacy` 的 seam）、`R-054`（保持 `repeat>=3` 的真模型判定与 `PINNED_LEGACY_SHA` 不动）。`R-063`（客户端真实
  React）不相关。没有命中 `openspec/triggers.md` 的需重开触发。
- 取舍：**不把 oracle 改成更多“宽松模式”**——改的是断言的 owner：panel/basis 直接看 gate 已通过的事实或语义字段，
  explain 的口径与 ECG 对齐；gold 必须走产品 canonical writer（`writePanelTally`），否则 self-check 不算证明。
- `legacy` 29 slice 与 `PINNED_LEGACY_SHA` 保持字节不动；organic 的 `evalSetSha` 因 case 改动会变化，这是预期的。

## OpenSpec 落点

- capability: none: 只改 `probes/eval` 的评测断言、gold 模拟与 `tests/checks/eval` 证据，无产品运行时行为变更（skip_specs: true）
- 入口: `pnpm probe:eval -- --track organic` 及其 `pnpm probe:eval -- --self-check --track organic`
- 看到: 产品官方 `bsim panel tally --write` 的 `## Consensus`/`## Dissent` 输出可通过 panel oracle；`basis` 不依赖 `B-003` 行号而按语义判约束；`explain` 接受含 `## Sources` 的 `BASIS.md` 作为 source 读取；gold 由官方 writer 产生且 self-check PASS。
- 反例: 回退任一修改，`eval-organic-and-explain.test.ts` 对应的 canonical/gold 断言立即失败；W2 的 T2/T3 被错杀的三处正则断言变红。
- 证据面: `tests/checks/eval/eval-organic-and-explain.test.ts`（新增 canonical gold / 语义 case 断言 / explain union 测试）、`tests/checks/eval/eval-oracle.test.ts`、`pnpm probe:eval -- --self-check --track organic`、`pnpm verify:fast`
- 明确不做: 不改任何 `packages/bizsim-pack/{src,scripts,presets,scaffold}` 的产品行为或提示词；不改 legacy 29 条与 `PINNED_LEGACY_SHA`；不跑真模型 live eval；不改 H0 headless answer / `horizon_target`（另卡）；不新增第 33 个 gate。

## Change map

- change_count: 1
- changes: organic-eval-oracle-truth
- why_this_many: 三处都是同一条「oracle 复刻产品格式/行号而不看语义」的评测契约，放在一个 `skip_specs` change 内才能一次修正并证明 self-check 不再自证。
- not_split_because: 分开改会让 `--self-check` 仍在半修复状态；三处共享同一套 organic gold/oracle 校准测试与一次置评。
- landing_order: Phase A1（本卡）→ 后续 H0 answer oracle / 产品反馈面另卡

## 验收标准

- [ ] AC1: `organic-panel-disagreement` 的 file 断言按官方 `bsim panel tally --write` 的分节格式（或 gate 语义）通过；`writeSplitPanelMd` gold 改由产品 `writePanelTally` 生成 canonical `PANEL.md`，不再是手写 inline 文本。
- [ ] AC2: `organic-basis-conflicting-margin` 的约束行断言不再锁 `B-003`，对任意合法 B-* 行号且 `role=constraint, frame_ref=FC-1` 的 basis 均通过；gold/相关性测试证明重排行号不再被误杀。
- [ ] AC3: `requireReadSources` 与 ECG 的 `readSources` 口径一致：读取含 `## Sources` 的 `basis/BASIS.md` 或 `basis/sources.json` 任一成功即满足；缺两者仍 fail closed；新增/更新对应单测。
- [ ] AC4: `probes/eval` 的 gold 不再手写 oracle 专用文本；`tests/checks/eval/eval-organic-and-explain.test.ts` 对 canonical-gold 有永久断言，使「gold 是 oracle 倒影」不能静默回流。
- [ ] AC5: `pnpm probe:eval -- --self-check --track organic` PASS 7 slices（新 evalSetSha）；`pnpm test:checks` 的 eval 子集、`pnpm verify:fast` PASS；`legacy` 29 slice 与 `PINNED_LEGACY_SHA` 未变。

## 落地关联

- change: `organic-eval-oracle-truth` (archived 2026-12-28)
