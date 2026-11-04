---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: baseline is a path list + new-file floor + total branch floor; no per-file metrics/advisory; fixtures cover known-low, new-low, missing record, stale path, total floor; coverage 96.84/85.64/97.76 PASS.
---

# Issue: 覆盖率 baseline 瘦身：路径列表 + 两个 floor，删 advisory

## 问题与期望结果

`checks/quality/coverage-baseline.json` 有 83 个文件的 line/branch/function
指标、1pp tolerance，以及一套“老文件下降只 warning”的 advisory。最终
coverage 运行打印 5 条 advisory，从不阻断；同一提交多次运行中
`gates/trace.mjs` 摆动 12pp、`structure` 6pp。一个不会红的比较不是门禁，是噪声。

期望：baseline 只保留：

- 已知产品文件路径列表（哪些文件是“老文件”，可以低于新文件 floor）；
- `newFileFloor`（行/函数 90、分支 85）；
- `branchFloor`（总分支 85.5）。

gate 只做三件硬事：新文件低于 floor 红、已知文件没有 lcov 记录红、
总分支低于 floor 红。删除 per-file 指标、tolerance、advisory。

## 当前情况

- `coverage-baseline.json` 426 行 / 83 entries；
- `coverage-gate.mjs` 128 行，含 `metrics`、`tolerance`、`warnings`；
- `coverage.mjs` CLI 打印 advisory；
- 最终三次 coverage 分别为 85.71/85.77/85.69，total floor 85.5 有 0.19–0.27pp
  余量；
- 已有 `tests/checks/coverage-gate.test.mjs` 覆盖 gate 逻辑。

## 未决问题

- 删 per-file 后老文件下降怎么办？——总分支 floor + 全局 floor 兜底；per-file
  精确比较在测试稳定前不可执行，不能再假装它是门禁。
- 路径列表怎么维护？——`coverage:gate --update` 用 `productFiles(root)` 重写；
  新文件加入时是显式 diff。
- 删除的旧文件怎么办？——baseline 中的路径不在当前 `productFiles` 时红；更新
  baseline 即可清掉。
- 是否保留 `--update`？——保留，只写路径列表和 floors，不写指标。

## 下一步

1. 改 `coverageProblems`：`known` 变成 Set；已知文件有记录就放过（无 per-file
   floor），无记录红；未知文件按 floor；总分支 floor；删 warnings。
2. `baselineFrom` 接收 `productFiles` 路径；CLI `--update` 写
   `{branchFloor,newFileFloor,files:[...]}`。
3. 重写 `coverage-gate.test.mjs`：已知低覆盖通过、新文件低覆盖红、已知无记录红、
   stale 路径红、总分支红、update 写路径。
4. 重生成 `coverage-baseline.json`；更新 checks/tests README + D108
   （D105 的 per-file advisory 被取代）。

## 方案与取舍

- **路径列表 + 两个 floor（选中）**：可执行、不 flaky、保留新文件保护。
- **保留 advisory**：不会阻断，只是噪声；删除。
- **只留 total floor**：新文件可以 0% 隐藏；不选。
- **修测试隔离后再做硬 per-file**：正确但另立研究；当前测试不稳定，先减法。

## Change map

- change_count: 1
- changes: `2026-11-04-coverage-baseline-slim`
- carried_by: none
- why_this_many: gate + baseline + tests 是同一验收面；无产品行为 delta，
  走 `skip_specs`。
- not_split_because: 只改 gate 不改 baseline/tests 会留下 83 条死数据；反之亦然。
- landing_order: none

## 验收标准

- `coverage-baseline.json` 只剩 `branchFloor`、`newFileFloor`、`files` 路径数组；
- gate 无 warnings/tolerance/metrics；新文件/无记录/stale/总分四条硬规则；
- `pnpm test:coverage` 仍 PASS，总分支 ≥85.5；
- 单元 fixtures 覆盖四条规则；文档/D108 说清“per-file 精确比较暂不可执行”；
- 无产品代码/schema 变化。

## 落地关联

- change: `2026-11-04-coverage-baseline-slim` (archived 2026-11-04)
