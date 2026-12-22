---
status: 修就绪
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-placeholder-field-semantics
family: placeholder-field-semantics
---

# BUG-962: Scenario gate accepts TBD as a driver formula

## 症状

真实 seeded quick_review 的 `scenarios/SCENARIOS.md` `## Driver Tree` 中，把一个本来合法的 driver 的 `formula` 单元格改成 `TBD`，实际 `runGate(runDir,'scenario')` 返回 `ok:true, errors:[]`。空公式 `""` 被 gate 正确拒绝为 `driver D1 has no formula`，具有真实公式的正控通过；把同一节点改成无 B-* 依据、未知 B-999 的负控也都会失败。因此缺口是公式单元格只判空，没有拒绝占位文本。

违反 [Scenario 合同：Every driver SHALL cite a `B-*` reference and formula，且缺失 drivers 或 placeholders 须让 scenario gate 失败](../../openspec/specs/artifacts/scenarios/spec.md#L9-L25)。`TBD` 不是该 driver 的公式，产品却把带占位公式的 matrix 标为 PASS；不是声称任何具体数值被错误计算或模型已运行。

## 根因

`lib/methods/what-if.ts` 的 `checkDriverTree` 只做 `if (!row[formulaCol])` 的 truthy 检查；`TBD`、`TODO` 或其它占位文本是非空字符串，因而通过。同模块其它 gate 已使用共享占位谓词针对普通字段；driver 的 formula 没有同样执行。该函数对 input_basis_refs 做 B-* 存在性和 knownBasis 检查，反而证明场景对象本身装载正确，问题不是 input basis 或表格 parser 失效。

边界：真实公式（如 `D2 x 10`）和带简要说明的公式仍应通过；完全缺失公式继续失败；input_basis_refs 的 B-001 有效和 B-999 未知对照保持。此处是公式字段的非空冒充有效，不是要求验证公式表达式可计算（公式语义由方法自身定义）。另探针还见 derived Markdown 的额外未知 basis refs 等，另行研判，不并入此卡。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、frame/Basis/Scenarios 合法 seeded fixtures，逐次只改 `Driver Tree` 一个单元格并调用真实 `runGate(dir,'scenario')`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/grammar-gates/scenario-pass2-probe.ts
```

`runtime/tmp/round4-hunt/grammar-gates/scenario-pass2-probe.log` 与 `runtime/tmp/round4-hunt/grammar-gates/lead-scenario-pass2.log`：

```text
baseline                                       ok=true
base trigger "TBD"                             ok=false "scenario base has no trigger"
driver formula ""                              ok=false "driver D1 has no formula"
driver formula "D2 x 10"                       ok=true
driver formula "D2 x 10 (see B-001)"           ok=true
driver formula "TBD"                           ok=true, errors=[]
driver D1 input_basis_refs "B-999"             ok=false "cites unknown basis id B-999"
```

见证与正负控都是实际 gate 输出，fixtures 仅在系统临时目录；未改 product/真实 case。没有运行 model LLM 或声称 scenarios 比真实模型更有效。

## 本该红的检查

**缺失检查面：断言**。现有 scenario tests 覆盖 driver 空 formula、缺 B-*、未知 basis，但只有空串和占位 trigger 的反例，没有把 TBD 等占位文本放入 formula 单元格。回归应要求 `TBD`、`TODO`、`待定` 等非具体公式失败（或先明确哪些公式允许），并保留真实公式、含说明的真实公式、空 formula、B-* 存在性对照。

## 修复编组

- 编组: cluster
- 共同契约: 必填语义字段必须验证实际值；占位文本或只有标签没有内容不得当作已填写。
- 同组: BUG-951, BUG-952, BUG-956, BUG-962
- 不并组: BUG-954 是 ingest 列截断；BUG-953/960/961 是引用解析与文件种类，BUG-957 是 Coverage 路由闭集。

## 修好判据

- 永久回归：后续用真实 scenario gate 在 `Driver Tree.formula` 填 `TBD` 等占位文本断言失败并点名 driver；空 formula 原诊断、真实公式、B-* 存在性对照和真实 baseline 保持绿。

## 红绿证据

调查中、未修；没有 red-green 或反向补丁。实跑 gate 结果和独立控制见上，lead 已重跑。

## 修复关联

- `packages/bizsim-pack/src/lib/methods/what-if.ts` 的 `checkDriverTree`（对照同门禁使用共享 placeholder 谓词的字段）、`openspec/specs/artifacts/scenarios/spec.md`。其它 Driver Tree 字段如 formula/trigger 的占位一致性应 sweep，尚无 fix change。
