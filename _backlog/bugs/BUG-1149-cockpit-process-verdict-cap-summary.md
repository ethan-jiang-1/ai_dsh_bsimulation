---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: cockpit-projection-truth
---

# BUG-1149: Process reviewedStats seats/distribution are computed from the capped 12-verdict list and disagree with projection.panel

## 症状

13 份合法 verdict（10 support、3 oppose）时，`buildProcessDetail` 得 `verdicts.length = 12`、
`truncated: true`，reviewed summary 为 `{seats: 12, support: 10, oppose: 2}`；而
`buildProjection.reliability.panel` 是 `{seats: 13, support: 10, oppose: 3}`。process 句子
（“12 independent reviews…”）给出错误总数与错误分布。

```text
process verdicts: 12 truncated: true
reviewed summary: {"key":"reviewedStats","params":{"seats":12,"support":10,"conditional":0,"oppose":2}}
projection panel: {"seats":13,"distribution":{"support":10,"conditional":0,"oppose":3,"other":0},"state":"ok"}
```

## 根因

`packages/bizsim-pack/src/cockpit/process.ts` 的 `readVerdicts` 把文件名切到 `MAX_VERDICTS = 12`；
`summaryOf` 用 `context.verdicts.length` 与 `verdictDistribution(context.verdicts)` 在这份截断数组上算。
`truncated` flag 只在 checks block 里提示，summary 文本没说它是 partial。边界：≤12 份时两者一致。

owner: `packages/bizsim-pack/src/cockpit/process.ts`（`readVerdicts` / `summaryOf`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/05-process-verdict-cap.ts
```

## 本该红的检查

“bounds the verdict list” 测试只断言 `verdicts.length` 与 `truncated`，没断言 summary.params 与 projection 一致。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: cockpit-projection-truth
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 13 份 verdict 时 process 的 seats/distribution 与 projection 相同（或用全量数据算）。
- 保持绿色: ≤12 份 verdict 的 summary 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.ts`
- 来源：Round 8 cockpit-client hunter。
