---
status: 调查中
opened: 2026-12-22
severity: P2
source: contract
fix: none
family: none
---

# BUG-958: Readiness reports gaps for a template-shaped dissent using what_would_resolve

## 症状

一个真实 seeded 的 v12 `quick_review` complete brief，`gaps: []`，`crux` 无 not_verified，所有评估已 settlement。仅 dissent 使用产品模板自带的 `what_would_resolve: "committed cash"`（没有另写 `resolved_by`）。实际 `validateBrief` 无错、`writeBrief` 成功、`runGate(dir,'brief')` PASS，readiness 的 completeness 是 `complete`、evidence 是 `supported`、judgments 是 `settled`、missing 为 `[]`；但 readiness state 仍为 `ready_with_gaps`，Cockpit 的 `buildProjection.readiness` 同样如此。只读地增加别名 `resolved_by:"evidence"` 后，其余内容不动，readiness 立即变 `ready`；仅写 `resolved_by` 的同义正控也是 `ready`。

产品随附 Lead 技能与模板把两者当作同一字段名，渲染器也将两值合并展示（[OPERATIONS 的 dissent 字段说明](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md#L96-L103)、[模板](../../packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json#L47-L53)、[synthesize 指引](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md#L35-L40)）；[readiness 须共享派生](../../openspec/specs/artifacts/decision-brief/spec.md#L63-L67)，既有回归把 evidence/process/judgments 已 settled 的情况定义为 `ready`。本卡只报告合法模板字段导致 readiness 状态和 UI 标签错误，不否定 brief gate 仍通过。

## 根因

`brief-readiness.ts` 的 `hasGapPressure` 只判断 `dissent.some(item => !text(item.resolved_by))`。它没有使用渲染器相同的 fallback（`what_would_resolve` 或 `resolved_by`），也未以共享解析后的 resolved 状态判断。于是遵循模板用 `what_would_resolve` 的 dissent 一律被视作没有 resolution 的“owned gap”，即便 `gaps: []`、`missing: []`、evidence 为 supported；readiness 的其它分量都正确。此处是只读别名漏读，并非 `what_would_resolve` 内容本身需要被判解决；只要明确填了该字段，就与 `resolved_by` 的同一文档语境等价。

边界：真正没有填写任一无解决条件的 dissent 仍应保持 `ready_with_gaps`；`gaps`、not_verified、process/judgments 等其它压力原因不受影响；`ready_with_gaps` 仍在可推荐集合，不能把本卡夸大成 gate 阻断或发布失败。修法应共享同一个 alias 解析，不能只对固定字符串 `"committed cash"` 放行或删除 gap pressure 规则。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、frame/basis/scenarios/assessment、`sampleBrief` 构造 reviewed case，只改变 `against.dissent[0]` 是否填 alias，调用真实 `validateBrief`/`writeBrief`/brief readiness gate/projection：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-readiness.ts
```

[首轮结果](../../runtime/tmp/round4-hunt/report3/probe-readiness.log)、[详细研判](../../runtime/tmp/round4-hunt/report3/FINDING-2-readiness-alias.md) 与 [lead 重跑](../../runtime/tmp/round4-hunt/report3/lead-probe-readiness.log)：

```text
A1 what_would_resolve only   readiness=ready_with_gaps, projection=ready_with_gaps, gateOk=true
   evidence=supported, completeness=complete, judgments=settled, missing=[]
A2 add resolved_by=evidence  readiness=ready, gateOk=true
A3 resolved_by only          readiness=ready, gateOk=true
```

探针的 A1 与 A2 只有别名字段差异，A3 是反向正控；complete 的字段与空 missing/gaps 均已读自真实输出。没有声称浏览器点击或截图，client 状态来自真实导出的 `buildProjection`。同一探针还观测 H2 后未 re-render 的 stale gate 等，不混入本卡。

## 本该红的检查

**缺失检查面：输入别名覆盖／断言**。现有 readiness 测试全部用 `resolved_by:'evidence'` 达到 ready，未构造随附模板的 `what_would_resolve` 等价正控；因此只漏读一个字段仍可全绿。回归应在 seeded complete run 中对 alias-only、resolved_by-only 和二者皆有给相同 `ready`，无 resolution、真 gaps 和压力情况仍保持 `ready_with_gaps`。

## 修复编组

- 编组: solo
- 不并组: `BUG-955` 是 numeric ask.recommended 的显示丢标签；本卡是 dissent resolution 别名影响 readiness，不同字段及表现。

## 修好判据

- 永久回归：后续在 readiness 实际输入测试中，`what_would_resolve` only 与 `resolved_by` only 同样达到 `ready`（evidence supported/complete/settled），无 resolution 的 dissent 仍是 `ready_with_gaps`；真实 gaps、not_verified 压力等既有控制不变。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。以上是真实 gate、readiness 与 projection 的动态结果；lead 已重跑。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-readiness.ts` 的 `hasGapPressure`；对照 `packages/bizsim-pack/src/lib/brief-render.ts` 已兼容两个字段、随附模板和 OPERATIONS 文档，以及 `tests/lib/gates/brief.e2e.ts` readiness 用法。共享解析用于 brief/projection 两边的同一 readiness；尚无 fix change。
