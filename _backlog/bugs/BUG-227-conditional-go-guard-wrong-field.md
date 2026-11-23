---
status: 修就绪
opened: 2026-11-23
severity: P1
fix: none
---

# BUG-227: conditional_go 关键守卫读取错位的顶层 brief.recommendation 而失效

## 症状

在真实的 `decision-brief/1` 产物里（`call.recommendation: "conditional_go"`），即使 `instrument.validation.conditions` 存在未满足的 `severity: "critical"` 守卫条件，`bsim decide <run> --type candidate_disposition --option adopt --owner human` 仍然退出 `0` 并写入采纳记录 `DEC-002`。

违反契约（`openspec/specs/run-gates/spec.md`）：
- `An unsatisfied critical guard SHALL block adoption.`
- `WHEN H2 requests adoption or controlled progression while a critical guard is unverified or unsatisfied THEN the gate fails and state.json remains unchanged`

## 根因

- **trigger**：对任何通过 `validateBrief` 校验的 `decision-brief/1`（`call.recommendation === 'conditional_go'`，且 `instrument.validation.conditions` 含 `severity === 'critical'`、`status !== 'satisfied'`）执行 `bsim decide --type candidate_disposition --option adopt`。
- **mechanism**：`packages/bizsim-pack/src/lib/brief-core.mjs` 的 `adoptionGuardsOpen(brief)` 读取顶层 `brief.recommendation !== 'conditional_go'`，而 `decision-brief/1` 全链路契约（`validateCall`、`brief-render.mjs`、`pack.mjs`、`client/surfaces/brief.mjs`、`tests/fixtures/brief/valid.json`）均将推荐结果存储在 `brief.call.recommendation`，顶层 `brief.recommendation` 恒为 `undefined`，导致 `adoptionGuardsOpen` 对所有合法 `conditional_go` Brief 恒返回 `[]`。
- **owner**：`packages/bizsim-pack/src/lib/brief-core.mjs`（`adoptionGuardsOpen`）；配套假夹具位于 `tests/lib/run/adoption-guard.e2e.mjs`（手写了顶层 `brief.recommendation = 'conditional_go'`）。
- **boundary**：`go`、`no_go`、`insufficient_evidence` 及所有 `critical` 条件均为 `satisfied` 的 `conditional_go` 必须继续允许 `adopt`；非 `adopt` 处置（`revise`、`alternative`、`reject`）不受守卫阻断。
- **falsifier**：将 `adoptionGuardsOpen` 改为读取 `brief?.call?.recommendation`，并用经 `validateBrief` 校验通过的 `conditional_go` Brief 触发 `bsim decide ... --option adopt`，命令立即返回退出码 `2` 并报 `critical guard unsatisfied`。

## 复现

在任意 `decision_review` `validated` 案例写入合法 `tests/fixtures/brief/valid.json` 改版（`call.recommendation = 'conditional_go'`，删除 `call.trigger`，`instrument.validation.conditions = [{ id: 'G-1', severity: 'critical', status: 'unsatisfied', text: 'funding proof received' }]`）：

```sh
# validateBrief(brief, { runType: 'decision_review' }).errors === []
bsim decide <runDir> --type candidate_disposition --option adopt --owner human
# 观察输出: exit 0, stdout: DEC-002
# 期望输出: exit 2, stderr: bsim: critical guard unsatisfied; adoption requires verified guard evidence (G-1)
```

## 本该红的检查

1. **入口与断言面（`tests/lib/run/adoption-guard.e2e.mjs`）**：原测试绕过 `validateBrief`，直接手改顶层 `brief.recommendation = 'conditional_go'`，测试了运行时不存在的假字段，且从未对被测 Brief 跑 `validateBrief` 确认其合法。
2. **可达性面（`tests/lib/cockpit/reachability.spec.mjs`）**：覆盖了 `validateBrief` ↔ `briefDocument` 渲染，但未把经 `validateBrief` 放行的 `conditional_go` Brief 串到 `decide --option adopt` 守卫。
3. **类型面（`checks/gates/static-shapes.mjs`）**：`brief-core.mjs` 虽然在 `STRICT_FILES` 中，但 `brief` 参数仍为无字段约束的 `any`，未对 `DecisionBrief` 定义 JSDoc 结构类型。

## 修复编组

- 编组: cluster
- 共同契约: H2 `candidate_disposition --option adopt` 必须依据合法有效的 `decision-brief/1` 校验 `critical` 守卫，不得因字段路径错位或损坏 `DECISION.json` 被静默放行。
- 同组: `BUG-227`, `BUG-228`

## 修好判据

- 永久回归: `tests/lib/run/adoption-guard.e2e.mjs` :: `an unsatisfied critical guard in brief.call.recommendation blocks adoption`
- boundary: 先对构造的 `conditional_go` Brief 断言 `validateBrief(...).errors` 为空，再验证未满足 `critical` guard 阻断 `adopt`、全部 `satisfied` 后放行 `adopt`，且 `go`/`no_go`/非 `adopt` 处置行为不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-227-conditional-go-guard-wrong-field`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 涉及路径：`packages/bizsim-pack/src/lib/brief-core.mjs`、`tests/lib/run/adoption-guard.e2e.mjs`
- 关联卡：`BUG-228`（同一契约家族：损坏 `DECISION.json` 时 `ledger.mjs` 吞错放行）
