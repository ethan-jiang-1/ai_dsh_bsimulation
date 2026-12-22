---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-959-stale-brief-projection-omits-gate-errors → RED then GREEN（反向补丁见下）。
---

# BUG-959: Projection stays ready with no errors after H2 invalidates a rendered brief

## 症状

一个真实 seeded v12 `quick_review` 在 H2 写入新的 `review_route finalize`／`candidate_disposition adopt` 后没有重新运行 `bsim brief --write`。真实 `bsim check --gate brief` 失败并列出三条：missing confirmed ledger decisions `DEC-001, DEC-002`，以及 `ASSESSMENT.md` 的 brief digest/body 与 authored brief 不匹配；`bsim pack --json` 同样 `degraded:true` 报这三条。但同一 case 的 `bsim brief --json` 仍给 `readiness.state:"ready_with_gaps", errors:[]`，真实 `buildProjection(runDir)` 也返回 `readiness:"ready_with_gaps"`, `errors:[]`, `readErrors:[]`, `brief` 存在。H2 之前的同一 session 正控 gate 通过、projection errors 也是空。所有文件都可读，错误是 gate/content complaint，不是 read failure。

违反 [Projection 的 errors 须是读失败与 content/gate complaints 的并集，只有读失败才放 readErrors](../../openspec/specs/cockpit/projection/spec.md#L202-L214)。readiness 又应由 gate 与 cockpit 共用同一派生规则（[brief readiness](../../openspec/specs/artifacts/decision-brief/spec.md#L63-L67)）。正确 gate 已经发现的过期绑定被 projection 完全隐藏，且 client 用 `ready_with_gaps` 允许展示 recommendation，导致用户看到看似可用的旧建议并没有关于 content gate 的错。

## 根因

`buildProjection` 的 content/gate errors 仅从 `briefStatus` 的 readiness validation 结果取值。`briefStatus` 检查 authored JSON 的结构／readiness，并不执行 `gates/brief` 对 ASSESSMENT 身份与渲染 region 的绑定检查（digest/body、confirmed decision provenance）。因此 H2 后这些只存在于完整 brief gate 的失败没有进入 projection 的 `errors`，readiness 继续落在 `ready_with_gaps`。值本身和磁盘都能读，所以 `readErrors` 为空是正确，但 `errors` 也空违反并集要求。

边界：无 H2 的有效的 brief 仍应 ready 且 errors 空；损坏/不可读文件仍归 readErrors；已有 gap readiness 语义与 modern result 其它字段不改。修复应让 projection 的 content errors 使用与 gate 相同的绑定校验或可靠共享结果，不把 readiness 一味降 not_ready 或复制所有无关 gate。可对照 `bsim pack` 已识别同样 stale brief，而 `brief --json` 同样漏报；本卡不将同机制重复计成多个 bug。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。在隔离临时 `quick_review` 用真实 init/frame/basis/scenarios/assessment，写合法 brief 后走真实 ledger 加 H2 确认，不重渲染；对同一 run 调真实 CLI `bsim check --gate brief`、`bsim pack --json`、`bsim brief --json` 及 exported `buildProjection`：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-readiness.ts
```

该探针还打印 A 组别名对照（另案 BUG-958）；只取 B 段的 stale-after-H2 观测。`runtime/tmp/round4-hunt/report3/lead-probe-readiness.log` 与 `runtime/tmp/round4-hunt/report3/cli-stale-projection.log`：

```text
bsim check --gate brief -> FAIL 3 items: missing DEC-001/DEC-002; digest mismatch; body mismatch
bsim pack --json        -> degraded:true; same three errors
bsim brief --json       -> readiness:ready_with_gaps; errors:[]
buildProjection(...)    -> readiness:ready_with_gaps; errors:[]; readErrors:[]; brief present
```

未驱动真实浏览器；client effect 是对真实 `buildProjection` 输出按现有 readiness 门控读取，固定引 `view-model.ts` 的 `canShowRecommendation`。H2 后未重渲染是产品支持的可观察中间态；不把它当不可达的坏文件。

## 本该红的检查

**缺失检查面：跨读取面一致性断言**。现有 projection readErrors 测试覆盖只读失败／一个内容 gate 失败，brief gate 测试了 H2 后旧 digest/provenance，但未断言该 H2 中间态的 projection `errors` 与真实 brief gate 的失败一致。回归应对同一 seeded run 比较 CLI/gate 与 projection，要求 stale digest 和缺少新决策被作为 content errors 报出且 `readErrors:[]`；正常 readable brief 与真正读失败的正负控保持。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `projection reports brief gate errors when the rendered brief is stale`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/round4-field-semantics.spec.ts` :: `projection reports brief gate errors when the rendered brief is stale` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-959-stale-brief-projection-omits-gate-errors` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection.ts a/packages/bizsim-pack/src/cockpit/projection.ts
index 0a4ecde7..2bb86257 100644
--- b/packages/bizsim-pack/src/cockpit/projection.ts
+++ a/packages/bizsim-pack/src/cockpit/projection.ts
@@ -17,7 +17,6 @@ import { readState, type RunState } from '../lib/state.ts'
 import { readQuestionSafe } from '../lib/navigation.ts'
 import { phaseGates } from '../lib/check.ts'
 import { briefStatus, type ReadinessMissingItem, type ReadinessSummary } from '../lib/brief-readiness.ts'
-import { checkBrief } from '../lib/gates/brief.ts'
 import type { DecisionBrief } from '../lib/brief-core.ts'
 import { parseDocument, registerRows, tableRows } from '../lib/document.ts'
 import { validationVerdict } from '../lib/md.ts'
@@ -700,11 +699,6 @@ export function buildProjection(runDir: string): RunProjection {
   // reported through `readiness.missing` and stay out of this list.
   const statusReadErrors = status.readErrors ?? []
   const gateErrors = status.errors.filter(error => !/^brief: missing /.test(error) && !statusReadErrors.includes(error))
-  if (status.brief) {
-    for (const error of checkBrief(runDir).errors) {
-      if (!statusReadErrors.includes(error) && !/^brief: missing /.test(error)) pushUniqueError(gateErrors, error)
-    }
-  }
   // Read failures are collected apart from the gate/readiness errors: the page
   // must be able to say "a file could not be read" only when that is true.
   const readErrors: ArtifactSink = [...statusReadErrors]
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts` 的 `buildProjection` content/gate errors 汇聚；`packages/bizsim-pack/src/lib/brief-readiness.ts` 的 `briefStatus` 与 `packages/bizsim-pack/src/lib/gates/brief.ts` 的完整绑定检查；`packages/bizsim-pack/scripts/bsim/commands/brief.ts` 同用 briefStatus，需要在修复同时 sweep。fix change: `2026-12-22-round4-contract-truth-remediation`。
