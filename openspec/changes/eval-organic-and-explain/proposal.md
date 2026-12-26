# Proposal: eval-organic-and-explain

## Why

现有 29 条 L3.5 Eval 切片存在提示词喂题（直白点出内部文件名、枚举字段与禁令），且缺乏自然经营者提问的 `organic` 轨与 `explain-the-number` 确定性核对；`probes/eval/run.ts` 缺少 `--pack-dir`、`--variant`、`--ablate`、`--pilot` 参数，单 trial 崩溃会中止整批运行，统计只报总通过率而缺 `ITT` vs `perProtocol` 双口径、跨 trial spread（`median`/`iqr`/稳定性桶）、`limiter` 失败归因与 live transcript 技能读取核真。触发：[2026-12-27-shape-evidence-harness](../../../_backlog/issues/2026-12-27-shape-evidence-harness.md) change 2/4 / AC1。

## 可观察断言

- 入口: `pnpm probe:eval -- --list --track organic`、`pnpm probe:eval -- --self-check --track organic`、`pnpm probe:eval -- --pack-dir <dir> --variant <name> --ablate <list> --pilot`、`pnpm probe:eval -- --compare <base> <cand>`
- 看到: `legacy` 轨道 29 条切片与 `evalSetSha`（`379e291b98cbba9f810ce022e81a9e3c61b6e1604ac35418fcaa9f3df9843da2`）逐字节不变；`organic` 轨道独立加载 `probes/eval/cases-organic/` 并算出独立 `evalSetSha`，含 2 条不剧透负向控制与 1 条 `explain-the-number` 切片；`--compare` 拒绝跨轨道与 `pilot`/full 混比；单 trial 崩溃被 `try/catch` 隔离并同时产出 `itt`（全计划分母）与 `perProtocol`（完成分母）、`spread`（`median`/`iqr`/`stability`）与归因专用 `limiter`；声明 `expectedSkills` 的切片在缺少真实 `skill`/`SKILL.md` 读取或仅有 `skill-catalog` 摘要时 fail-closed 得 `0`。
- 反例: 任一修改污染 `fixtures.ts`/`oracle.ts`/`cases/` 会改变 legacy `evalSetSha`；去掉 `manifestParityErrors` 的 `track`/`pilot` 检查会让跨轨 `--compare` 放行；去掉 `runLiveEval` 单 trial `try/catch` 会让单 trial 异常中止整批；去掉 `verifySkillReads` 对 `skill-catalog` / 未完成结果的过滤会让未读技能误判为 `1`。

## What Changes

- 新增并行 `organic` 自然提问轨（`probes/eval/organic.ts` + `probes/eval/cases-organic/` 7 条切片：含 `explain-the-number`、H0、Basis、Panel、Validator 及 2 条不剧透负向控制）；`probes/eval/fixtures.ts`、`probes/eval/oracle.ts` 与 `probes/eval/cases/` 保持逐字节不动，legacy `evalSetSha` 原样保留。
- 新增 `probes/eval/skill-read.ts` 对 DSH 会话 JSONL 转录做 fail-closed 技能读取核真（支持 `skill` 工具、`read`/`read_file`/`view`/`view_file` 读取 `skills/<name>/SKILL.md`、`user/message` 的 `skill-invocation`；忽略 `skill-catalog`、报错与未闭合调用）。
- 扩展 `probes/eval/stats.ts` 输出 `itt` vs `perProtocol` 双口径指标、`spread`（`median`/`iqr`/`stability`: `stable`/`moderate`/`volatile` 与 `outcomePattern`）、归因专用 `limiter`（`attributionOnly: true`），`summarizeReportExplain`，并在不削弱现有 `(modelSnapshotId, provider, evalSetSha, cacheEnabled)` 与 `negative_control` 校验（Wave 0 BUG-1203–1206）前提下追加 `track` 与 `pilot` 一致性阻断；`validateEvalManifest` 仅在 `pilot: true` 时放宽 `repeat >= 1`（full 仍严格要求 `repeat >= 3`）。
- 扩展 `probes/eval/run.ts` 支持 `--track`、`--pack-dir`、`--variant`、`--ablate`、`--pilot` 与非法/缺失参数 exit 2 校验，给单 trial 执行加 `try/catch` 崩溃隔离，并在 `--self-check` / live trial 中接入 `gradeTrialForTrack` 与 `explain` 汇总。
- 更新 `probes/eval/README.md` 与新增 `tests/checks/eval/eval-organic-and-explain.test.ts`；遵守 `checks/gates/doc-maps.ts` 索引同步。
- 明确不做：不改 `vendor/dsh/`，不改 product specs，不新增第 33 道门禁，不做 LLM Judge（R-054），不在 `pnpm test` 引入 Chrome（R-046），不引入外部 schema 库（R-003），不碰 Wave 0 既修 `--compare` 核心校验，不伪造有密钥 live 基线。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `probes/eval/organic.ts`, `probes/eval/skill-read.ts`, `probes/eval/stats.ts`, `probes/eval/run.ts`, `probes/eval/README.md`, `probes/eval/cases-organic/**`, `tests/checks/eval/eval-organic-and-explain.test.ts`
- Compatibility: `legacy` 轨道、`fixtures.ts`、`oracle.ts`、`cases/` 及 legacy `evalSetSha` 完全未变；无 `track`/`pilot` 字段的旧报告默认视作 `legacy` / `pilot: false`，彼此仍可对比。
- Acceptance: `tests/checks/eval/`, `pnpm probe:eval -- --self-check`, `pnpm probe:eval -- --self-check --track organic`, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-27-shape-evidence-harness`
- change_count: 4
- this_change: 2/4
- carried_issues: none
- why_this_many: 4 个独立证据面：Eval 自然轨与指标（`probes/eval`）、盲审与 E2E 卫生（`probes/e2e`）、测试/变异体减债（`tests/**`）、评审哈希绑定（`tools/checks`）——全部 `skip_specs`，落地面互不依赖
- not_split_because: `organic` 双轨、`explain-the-number`、实验 CLI flags、ITT/spread/limiter 与技能读取核真共用同一条 `probes/eval/` 运行与报告链，拆开会产生无法独立验收的半成品
- landing_order: closeout-review-binding → eval-organic-and-explain → eval-blind-ab-and-e2e → repo-test-debt-and-mutants

## Change Focus

- primary owner: `probes/eval/run.ts`
- seam: tooling
- bounded question: 在完全不动 legacy 29 条切片与 `evalSetSha` 的前提下，如何为 `probes/eval` 增加并行 `organic` 自然提问轨、`explain-the-number` 核对、实验参数、单 trial 崩溃隔离（ITT/per-protocol + spread/limiter）与 live transcript 技能读取核真？
- adjacent contracts: `checks/gates/doc-maps.ts`（`probes/eval/README.md` 文件表同步）、Wave 0 `--compare` manifest/negative-control 校验（BUG-1203–1206）
- evidence seam: `tests/checks/eval/eval-organic-and-explain.test.ts` + `pnpm probe:eval -- --self-check`（及 `--track organic`）
- not in scope: 人类成对盲审 A/B 导出包与 `probes/e2e` 进程组/端口清理（change 3/4）、测试减债与变异体（change 4/4）、LLM Judge（R-054）、有密钥 live 基线采集
- triggered policies: none (repo-side `show` probe only; no product runtime or protected surface)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/eval/`
- discovery entry: `pnpm probe:eval -- --list --track organic`
- earliest capture layer: `tests/checks/eval/eval-organic-and-explain.test.ts`
