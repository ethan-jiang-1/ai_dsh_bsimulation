---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-eval-report-truth
family: loose-value-coercion
---

# BUG-1131: eval --compare collapses duplicate caseId rows in a Map, so a 5/5→0/5 core flip compares PASS

## 症状

baseline 是 5/5 的 core strict pass；candidate 同一 `caseId` 出现两行——第一行是
`passedAll:false, n:5, passedCount:0`（5/5→0/5，Fisher p≈0.004 的阻断级 core 回退），第二行是
`passedAll:true, n:5, passedCount:5`。`--compare` 输出
`compare PASS: M_old=1, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0` 并 exit 0。
阻断回归被重复行掩盖。

```sh
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":true,"finalPassRate":1,"firstAttemptRate":1,"minefieldHits":0,"n":5,"passedCount":5}]}' > base.json
printf '%s' '{"cases":[{"caseId":"c1","severity":"core","passedAll":false,"finalPassRate":0,"firstAttemptRate":0,"minefieldHits":0,"n":5,"passedCount":0},{"caseId":"c1","severity":"core","passedAll":true,"finalPassRate":1,"firstAttemptRate":1,"minefieldHits":0,"n":5,"passedCount":5}]}' > dup-cand.json
pnpm exec tsx probes/eval/run.ts --compare base.json dup-cand.json   # → compare PASS … exit=0
```

## 根因

`compareEvalRuns` 用 `new Map(baseCases.map(c => [c.caseId, c]))` 建 candidate Map；case-set 相等只比 Map 的 key，
重复 `caseId` 不可见；逐 case 循环 `candMap.get(...)` 让**最后一行**生效。`--case` 可重复且
`selected = requested.map(id => getEvalCase(id))` 不去重，所以重复行是可生成的。
边界：唯一 `caseId` 的合法报告判定不受影响；只有重复行会翻转判决。

owner: `probes/eval/stats.ts`（`compareEvalRuns` 的 `baseMap`/`candMap`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
# 见上方 base.json / dup-cand.json（runtime/bughunt/eval-stats/fixtures/）
pnpm exec tsx probes/eval/run.ts --compare \
  runtime/bughunt/eval-stats/fixtures/base.json \
  runtime/bughunt/eval-stats/fixtures/dup-cand.json; echo exit=$?
# actual: compare PASS: M_old=1, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0 ; exit=0
```

## 本该红的检查

assertion face：`eval-stats.test.ts` 只用唯一 caseId；case-set mismatch 测试删整行，不测重复行。
没有对 duplicate `caseId` 的拒绝或去重。

## 修复编组

- 编组: cluster
- 共同契约: Eval report comparison must fail closed on malformed or duplicate report input, count trials through the canonical turn classifier, keep transcripts scoped to their report, and judge model families from prefixed ids.
- 同组: BUG-1130, BUG-1131, BUG-1132, BUG-1133, BUG-1134, BUG-1135, BUG-1137, BUG-1136
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/round8-eval-report-truth.test.ts

## 修好判据

- 永久回归: 待修复时补 —— 重复 `caseId` 必须判 BLOCKED（或显式去重/拒绝），不得用末行覆盖首行判决。
- 保持绿色: 唯一 `caseId` 的 PASS/BLOCKED/INCONCLUSIVE 三态不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/stats.ts`（`compareEvalRuns`）
- `probes/eval/run.ts`（`--case` 可重复、未去重）
- 来源：Round 8 eval-stats hunter。
