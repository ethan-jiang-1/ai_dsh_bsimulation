---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: unreadable-collapsed-to-absent
---

# BUG-1150: readCase reports error null for corrupt research/plan.json that buildProjection reports in readErrors

## 症状

写入 `research/plan.json = '{bad'` 后，`readCases([ws])[0].runs[0].error` 是 `null`，而
`buildProjection(runDir).readErrors` 含 `research/plan.json: Expected property name or '}' …`。
cases 列表说 case 健康，打开才发现读失败——与 BUG-1110 同一 contract family。

```text
readCases row.error: null
projection readErrors: ["research/plan.json: Expected property name or '}' in JSON at position 1 (line 1 column 2)"]
```

## 根因

`packages/bizsim-pack/src/cockpit/cases.ts` 的 `checkCaseArtifactReadErrors` 只看
`basis/basis.json` 与 `panel/verdicts/*.json`；`briefMetaOf` 只看 briefStatus 的 read errors。
`research/plan.json` 只被 `projection-enrichment.collectResearchState` 读，cases route 看不到它。
边界：basis.json 与 panel verdicts 已覆盖。

owner: `packages/bizsim-pack/src/cockpit/cases.ts`（`checkCaseArtifactReadErrors`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/06-readcase-research-error.ts
```

## 本该红的检查

BUG-1110 的回归只覆盖它点名的两个 artifact；没有跨 owner 断言 readCase.error 与 projection 的 read set 对齐。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: unreadable-collapsed-to-absent
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 坏 research/plan.json 必须让 readCases 的 row.error 非 null。
- 保持绿色: 正常 research 与 basis/verdicts 的错误报告不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts`
- 来源：Round 8 cockpit-client hunter（BUG-1110 的 residual artifact）。
