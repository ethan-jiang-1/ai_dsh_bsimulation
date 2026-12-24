---
status: 调查中
opened: 2026-12-25
severity: P1
source: contract
fix: none
family: none
---

# BUG-1130: eval --compare treats two unreadable reports as an empty run and exits 0 PASS

## 症状

`probes/eval/run.ts --compare <base> <cand>` 对两份根本没有可读 `cases` 的输入输出
`compare PASS: M_old=0, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0` 并 exit 0：

```sh
printf '%s' '{"schema":1}' > nocases.json
printf '%s' '{"cases":"not-an-array"}' > cases-string.json
pnpm exec tsx probes/eval/run.ts --compare nocases.json cases-string.json
# compare PASS: M_old=0, conditionalNfr=0, coreFlips=0, inconclusive=0, metamorphDiv=0
# exit=0
```

期望：读不出 eval report 形状的输入是输入错误（非 0 退出 / 判 BLOCKED），不得输出 PASS 判决。
`--compare` 契约是 0=pass、1=blocked、3=inconclusive。

## 根因

`asRunInput` 对非对象返回 `{}`；`listOf` 对非数组 `cases` 返回 `[]`；`asRunCase` 丢弃所有没有字符串 `caseId` 的行。
两侧都可读为空时 `compareEvalRuns` 得到两个空 Map、`mOld=[]`、无 errors，于是 `ok:true, conditionalNfr:0` 并 PASS。
边界：一份有效 baseline 对坏 candidate 会被 case-set mismatch 拦住；两侧都无可读 case 才 fail-open。

owner: `probes/eval/run.ts` (`asRunInput` / `listOf` / `asRunCase`) + `probes/eval/stats.ts` (`compareEvalRuns`)。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
printf '%s' '{"schema":1}' > runtime/bughunt/eval-stats/fixtures/nocases.json
printf '%s' '{"cases":"not-an-array"}' > runtime/bughunt/eval-stats/fixtures/cases-string.json
pnpm exec tsx probes/eval/run.ts --compare \
  runtime/bughunt/eval-stats/fixtures/nocases.json \
  runtime/bughunt/eval-stats/fixtures/cases-string.json; echo exit=$?
# actual: compare PASS ... ; exit=0
```

## 本该红的检查

assertion face：`tests/checks/eval/eval-runner.test.ts` 只喂合法 JSON report；`eval-stats.test.ts` 始终传带字符串 `caseId` 的数组。
没有 malformed / 缺 `cases` 的负向测试，也没有对 report `schema` 或 `cases` 数组形状的校验。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 两份 malformed report 的 `--compare` 必须非 0 退出（BLOCKED/输入错误），不得 PASS。
- 保持绿色: 合法 report 的 PASS/BLOCKED/INCONCLUSIVE 三态不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `probes/eval/run.ts`（`asRunInput` / `listOf` / `asRunCase`）
- `probes/eval/stats.ts`（`compareEvalRuns`）
- 来源：Round 8 eval-stats hunter。
