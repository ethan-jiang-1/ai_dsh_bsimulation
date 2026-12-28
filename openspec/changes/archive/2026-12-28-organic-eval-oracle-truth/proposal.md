# Proposal: organic-eval-oracle-truth

## Why

Wave 2 的 organic eval 仍被三处评测自身的 HOW-oracle 压低：`organic-panel-disagreement` 的手写冒号正则拒绝官方 `bsim panel tally --write` 的分节输出；`organic-basis-conflicting-margin` 锁死 `B-003` 行号而非语义；`organic-explain-runway-number` 的 `requireReadSources` 只认 `basis/sources.json`，而 `BASIS.md` 已含同事实的 `## Sources` 表。仅按 W2 报告字段静态复算，修正这些误杀可把 6/21 提到至少 10/21（pass^3 1/7 → 2/7），无需改提示词。更根本的是 per-slice gold 照着旧 oracle 手写（`probes/eval/fixtures.ts:741-746`），故 `--self-check --track organic` 即使对产品 canonical 路径失明也 PASS——自证闭环不是校准。

## 可观察断言

- 入口: `pnpm probe:eval -- --self-check --track organic` 与 `pnpm probe:eval -- --track organic`
- 看到: `bsim panel tally --write` 生成的 `## Consensus` / `## Dissent` 文档通过 panel oracle；basis 约束不依赖 `B-003` 行号而按 `role=constraint`+`frame_ref=FC-1` 判；读取含 `## Sources` 的 `BASIS.md` 即可满足 source grounding；gold 由官方 writer 生成且 self-check PASS。
- 反例: 还原任一处修改，`tests/checks/eval/eval-organic-and-explain.test.ts` 新增的 canonical-gold / 语义 / read-source-union 断言移红；或 W2 T2/T3 的三处旧正则断言回归。

## What Changes

- 将 `organic-panel-disagreement` 的 `requiredFilePatterns` 匹配官方 `## Consensus` / `## Dissent` 分节输出；`writeSplitPanelMd` gold 改调产品 `writePanelTally` 而非手写 inline 文本。
- 将 `organic-basis-conflicting-margin` 的约束断言改为不锁 B-* 编号的语义正则；保留 gold/行为判据。
- 将 `explain` 的 `requireReadSources` 与 ECG `readSources` 对齐（`BASIS.md` 或 `sources.json` 任一成功读取）；仍 fail closed 当两者皆无。
- 增加永久测试：canonical gold、重复读取口径一致、B 行重排不被误杀；保持 legacy 29 slice 及 `PINNED_LEGACY_SHA` 字节不动。
- 内化长期规则为永久文档：`docs/engineering/evaluation.md` 增 “Oracle authoring rules (WHAT, not HOW)”，`probes/eval/README.md` 指明 self-check 的边界与 canonical gold 要求。
- 明确不做：不改产品 `packages/bizsim-pack/{src,scripts,presets,scaffold}` 的行为或提示词；不跑真模型 live eval；不修 H0 headless 答案键（另卡）；不新增第 33 个 gate。

## Capabilities

### New Capabilities

- none: `skip_specs: true`（只改 `probes/eval` 评测断言/gold 与 `tests/checks/eval`）

### Modified Capabilities

- none: `skip_specs: true`

## Impact

- Owner files: `probes/eval/cases-organic/organic-panel-disagreement/case.json`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`
- Compatibility: `legacy` 29 slices 与 `PINNED_LEGACY_SHA` 不变；organic `evalSetSha` 因 case 更新而变化（预期）
- Acceptance: `pnpm probe:eval -- --self-check --track organic`；定向 eval checks；`pnpm verify:fast`

## Decomposition

- source_issue: `2026-12-28-round2-organic-eval-oracle-truth`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 三处 HOW-oracle 共享同一套 organic oracle/gold 校准测试与同一次 self-check 语义修复。
- not_split_because: 拆开会在半修复状态继续 `--self-check` 盲绿；它们同属「oracle 复刻产品格式而非验契约」。
- landing_order: Phase A1（本 change）→ H0 answer oracle / 产品反馈面另卡

## Change Focus

- primary owner: `probes/eval`（organic case / oracle / gold fixture）
- seam: tooling
- bounded question: 能否让 organic oracle 只验产品可观察契约、并由产品 canonical writer 的 gold 自证，同时保持 legacy 字节不变？
- adjacent contracts: `PINNED_LEGACY_SHA`；`probes/eval/README.md`；`tests/checks/eval/`
- evidence seam: `tests/checks/eval/eval-organic-and-explain.test.ts`、`pnpm probe:eval -- --self-check --track organic`
- not in scope: 产品提示词/运行时、H0 headless answer、live 真模型 eval、新的 gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval` organic case/oracle calibrations
- discovery entry: `tests/checks/eval/eval-organic-and-explain.test.ts`
- earliest capture layer: L0 / checks
