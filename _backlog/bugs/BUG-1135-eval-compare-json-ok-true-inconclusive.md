---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-eval-report-truth
family: loose-value-coercion
---

# BUG-1135: eval --compare --json emits ok:true for an INCONCLUSIVE verdict (exit 3)

## 症状

3/3→2/3 的 core 回退（p=0.5）在文本模式打印 `INCONCLUSIVE` 并 exit 3，但 `--json` 输出顶层
`"ok": true`（`blockingRegression: false`），没有 `verdict` 字段。按 `ok` 判的程序化消费者会当成通过。
设计（`openspec/changes/archive/2026-12-23-probabilistic-track-evidence/design.md` 决策 3）写明
inconclusive 不是 pass。

## 根因

`EvalComparison.ok = !blockingRegression`（`probes/eval/stats.ts`），inconclusive 另放数组；
`main` 单独按 `inconclusiveFlips.length` 算 exit code 并原样打印 `cmp`（`probes/eval/run.ts`）。
`ok` 语义是「未阻断」而非「判决通过」，JSON 没有第二个 verdict 字段。
边界：文本模式、exit code 正确；只有 JSON 消费者读 `ok` 会误判。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":true,"finalPassRate":1,"firstAttemptRate":1,"minefieldHits":0,"n":3,"passedCount":3}]}' > base3.json
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":false,"finalPassRate":0.6667,"firstAttemptRate":0.6667,"minefieldHits":0,"n":3,"passedCount":2}]}' > noisy.json
pnpm exec tsx probes/eval/run.ts --compare --json base3.json noisy.json | head -3
# actual: exit=3; { "ok": true, "blockingRegression": false, ...
```

## 本该红的检查

assertion face：`eval-stats.test.ts` 反而断言 `noiseCmp.ok === true`；runner 测试只查 exit 3 与文本
`INCONCLUSIVE`，从不解析 `--json` 的 verdict。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— inconclusive 时 JSON 不得只有 `ok:true`（加 verdict 字段或 ok=false）。
- 保持绿色: 文本 INCONCLUSIVE 与 exit 3 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/stats.ts`（`EvalComparison.ok`）
- `probes/eval/run.ts`（`--json` 输出）
- 来源：Round 8 eval-stats hunter。
