---
status: 修就绪
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
---

# BUG-960: Final gate misses rejected or unknown D-IDs in Evidence map evidence column

## 症状

在真实 seeded、其余内容合法的 quick_review v12 `FINAL.md` `## Evidence map` 中，表格列是合同规定的 `claim | basis | judgment | decision | evidence`。保持 judgment 为 `none`，仅在 evidence 列写已存在但 `rejected` 的 `D-002`，真实 `runGate(runDir,'final')` 返回 `ok:true, errors:[]`；写不存在的 `D-999` 也是如此。把相同 `D-002` 或 `D-999` 换到 judgment 列、或放进 `## Key judgments`，final gate 都会正确报 `cites D-002 with status rejected...`／`not a settled D-ID...`。在 claim 列写 `D-002` 也未被计入，说明最后只对固定 judgment 列检查 D-ID。

违反 [FINAL source map 合同：source map 和 Key judgments 中每个 `D-*` 必须存在且为 accepted/revised](../../openspec/specs/artifacts/decision-brief/spec.md#L36-L42)，及 [`checkDids` 对这一规则的实现边界](../../packages/bizsim-pack/src/lib/gates/final.ts#L71-L80)。本卡不要求任何一带 D- 字符的普通词都被当作引用；它只涉及显式出现在合同规定的证据单元格中的结算引用。

## 根因

`checkSourceMap` 先按表头定位各列，但随后仅从 `cells[c2]`（judgment 列）提取 `/D-\d+/g` 并调 `checkDids`。table-wide `referenceErrors` 只检查其它引用族（B-/SRC-/DEC-/文件），没有 D-* 的通用检查；所以 evidence、decision 或 claim 列里实际出现的 D-ID 不在该规则作用域，尽管合同说“source map 中每个”。claim 列包含 `D-002` 的实测也通过，暗示该缺口不限于 evidence 列。现有 judgment 列正负控说明状态 map 本身和 gate 都正常。

边界：合法 accepted/revised D-ID 出现在 source map 应继续通过；Key judgments 和 judgment 列的 rejected/unknown 继续失败；其它 B-/SRC-/DEC- 引用解析不放松。修复应三列明确按语义扫描所有 D-*，避免仅修 evidence 而漏 decision/claim；普通文本里如项目名“D-12 方案”若无 ID 引用约定则不应滥杀，可沿用已有 D-ID 识别边界。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。真实 initRun、frame/basis/scenarios/assessment、reviewed→finalize→candidate_disposition adopt，再写 FINAL；探针在 assessment 加一条合法格式但 `rejected` 的 D-002（assessment gate 本身通过），然后逐次只改 Evidence map 的单元格并调真实 final gate。文件在系统临时目录，lead 重跑亦通过：

```sh
node --import tsx runtime/tmp/round4-hunt/report3/probe-final-drefs.ts
```

`runtime/tmp/round4-hunt/report3/probe-final-drefs.log` 与 `runtime/tmp/round4-hunt/report3/lead-probe-final-drefs.log`：

```text
baseline / original row judgment=none                        finalOk=true
rejected D-002 in evidence column                            finalOk=true, errors=[]
unknown D-999 in evidence column                             finalOk=true, errors=[]
same rejected D-002 in judgment column                       finalOk=false (status rejected)
same unknown D-999 in judgment column                        finalOk=false (not a settled D-ID)
rejected D-002 in Key judgments                              finalOk=false
accepted D-001 in judgment column                            finalOk=true
rejected D-002 in claim cell                                 finalOk=true (additional same-scope observation)
```

探针包括恢复 baseline 的正控；输出中的 `writeBrief` 和 assessment gate 通过说明测试不是因基础输入非法而偶然放过。本卡没有声称 publish 或真实浏览器行为。

## 本该红的检查

**缺失检查面：断言覆盖**。`BUG-918` 已修了 Key judgments 和 judgment 列未结算 D-ID 的检查，但回归未把同一引用放到 source map 的 evidence/decision 列。应通过真实 final gate 参数化所有存在 D-* 语义的列，分别测 rejected、unknown、accepted 对照，而不是只测其中一个表头位置。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归：后续对真实 final gate 的 Evidence map 列参数化测试，rejected/unknown D-ID 在 judgment/evidence/decision 等有语义的列任一出现都应失败并点名 D-ID；accepted 引用、普通正文、B-/SRC-/DEC- 解析与 Key judgments 既有测试保持绿。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。上述是实际 gate 结果及同脚本正负控，lead 已重跑。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/final.ts` 的 `checkSourceMap`、`checkDids` 及 `referenceErrors`；对照决定简报合同和 `tests/lib/gates` 中 BUG-918 的已有 D-ID 结算回归。尚无 fix change。
