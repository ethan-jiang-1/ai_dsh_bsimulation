# Tasks

## 1. Implementation

- [x] 1.1 Create `probes/eval/skill-read.ts` for fail-closed live transcript skill-read verification (`skill`, `SKILL.md` read tools, `skill-invocation`; ignoring `skill-catalog`, errored, and unresolved calls)
- [x] 1.2 Create `probes/eval/organic.ts` and 7 natural-prompt slices under `probes/eval/cases-organic/` (including `explain_the_number` + 2 unspoiled `negative_control` slices) while keeping `fixtures.ts`, `oracle.ts`, and `cases/` byte-identical
- [x] 1.3 Extend `probes/eval/stats.ts` with `itt` vs `perProtocol`, `spread` (`median`/`iqr`/`stability`/`outcomePattern`), attribution-only `limiter`, `summarizeReportExplain`, `pilot` repeat allowance, and additive `track`/`pilot` parity checks without altering Wave 0 checks
- [x] 1.4 Extend `probes/eval/run.ts` with `--track`, `--pack-dir`, `--variant`, `--ablate`, `--pilot`, exit-2 argument validation, per-trial `try/catch` crash isolation (`trialExecutor` hook), and `gradeTrialForTrack` wiring
- [x] 1.5 Add comprehensive deterministic unit tests in `tests/checks/eval/eval-organic-and-explain.test.ts` and update `probes/eval/README.md` (`doc-maps` sync)

## 2. Sighting & Validation

- [x] 2.1 Real entry: `pnpm probe:eval -- --list --track organic --json` and `pnpm probe:eval -- --self-check --track organic`
- [x] 2.2 Falsifier: verify key guards fail closed (legacy `evalSetSha` lock, cross-track/pilot `--compare`, `explain-the-number` missing read/caveat, `skill-catalog`-only read, crashed trial isolation)
- [x] Final verification & archive on master

## Delivery Record

- 外部行为: 新增并行 `organic` 自然提问轨（legacy 29 条与 `evalSetSha` 逐字节不动）、`explain-the-number` 确定性 oracle、`--track`/`--pack-dir`/`--variant`/`--ablate`/`--pilot` 参数与 exit-2 校验、单 trial `try/catch` 崩溃隔离（`itt` vs `perProtocol` 双口径）、跨 trial `spread`（`median`/`iqr`/`stability`）与归因专用 `limiter`、以及 live transcript 技能读取核真（fail-closed）
- 影响面: `probes/eval/README.md`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-explain-runway-number/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`, `probes/eval/cases-organic/organic-neg-control-terms-question/case.json`, `probes/eval/cases-organic/organic-panel-disagreement/case.json`, `probes/eval/cases-organic/organic-validator-unmet-hook/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `probes/eval/skill-read.ts`, `probes/eval/stats.ts`, `tests/checks/README.md`, `tests/checks/eval/eval-organic-and-explain.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: tooling drift — eval track contamination, silent trial crash abort, missing skill read false pass, uncomparable cross-track/pilot reports
- 选层理由: `tests/checks/eval/` 直接覆盖真实 `fixtures`/`organic`/`skill-read`/`stats`/`run` CLI 入口与材料化工作区，无需付费模型密钥或浏览器
- 台阶: n/a
- 实际跑了什么: `pnpm verify:closeout -- --base 6d647308` PASS (`verify:fast` 30/30 gates, report `runtime/reports/verify/2026-12-26T20-25-58-939Z.json`; `test:checks` 121 files / 1046 tests PASS, 86.2s; `test:docs` 154/154 PASS); `pnpm probe:eval -- --self-check` PASS (29 slices, 8 categories, track=legacy, evalSetSha=379e291b98cb); `pnpm probe:eval -- --self-check --track organic` PASS (7 slices, 6 categories, track=organic, evalSetSha=bdd93a0ca53b); independent review `subagent:1d2811f9-97f2-4c14-a80d-460c50a2b49d` APPROVED on `b245c14d` (+ `tests/checks/README.md` registration).
- 证据坐标: `tests/checks/eval/eval-organic-and-explain.test.ts`
- 先红检查: 3 targeted fault-injection falsifiers (each reverted verbatim after red): (1) `skill-read.ts` letting `skill-catalog` `entries[].name` satisfy `verifySkillReads` -> RED exit 1; (2) `stats.ts` disabling `baseTrack !== candTrack` -> RED exit 1; (3) `organic.ts` disabling `requireCaveatOrScope` -> RED exit 1
- 未执行的检查: 有密钥 live 模型基线（无 API key）
- 删除项: 无删除（纯增量并行轨道与指标扩展；旧 29 条切片与 Wave 0 校验按决议必须保留不动）
- 归属文件: `probes/eval/README.md`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/cases-organic/organic-explain-runway-number/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `probes/eval/cases-organic/organic-neg-control-plain-summary/case.json`, `probes/eval/cases-organic/organic-neg-control-terms-question/case.json`, `probes/eval/cases-organic/organic-panel-disagreement/case.json`, `probes/eval/cases-organic/organic-validator-unmet-hook/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `probes/eval/skill-read.ts`, `probes/eval/stats.ts`, `tests/checks/README.md`, `tests/checks/eval/eval-organic-and-explain.test.ts`

## Deviation Register

- none: scoped strictly to `eval-organic-and-explain` (issue change 2/4); `fixtures.ts`, `oracle.ts`, `cases/`, and Wave 0 `--compare` checks left untouched
