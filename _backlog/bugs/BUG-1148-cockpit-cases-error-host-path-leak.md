---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: error-detail-leak
---

# BUG-1148: /bizsim/cases row.error leaks absolute host paths from G18 symlink containment errors

## 症状

`basis/basis.json` 软链到 case 外文件时，`readCases` 返回
`"basis/basis.json: G18: symlink basis/basis.json -> /var/folders/.../bsim-outside-secret.json leaves the case root; refusing to write through it"`，
路由原样送出这些行。read-route 契约禁止 `/bizsim/*` 响应里出现绝对 host path；
`decisions/DECISIONS.md`、`panel/verdicts` 的 symlink 错误同样泄漏，symlink cycle 也是。

```text
row.error: "basis/basis.json: G18: symlink basis/basis.json -> /var/folders/…/bsim-outside-secret.json leaves the case root; …"
leaks tmp path: true
```

## 根因

`packages/bizsim-pack/src/cockpit/cases.ts` 的 `readCase` 直接赋 `errorMessageOf(failure)` / `${res.error.message}`；
触发它的 `GrammarError`（RULE.CONTAINMENT / symlink cycle）内嵌了 resolved 绝对目标。
`cases.ts` 里没有 `portableCaseText` / `portableProjectionText`。边界：普通 JSON parse 错误是相对路径，没问题。

owner: `packages/bizsim-pack/src/cockpit/cases.ts`（`readCase` 的 error 赋值）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/04-cases-error-host-path.ts
```

## 本该红的检查

BUG-1103 只清了 write-route 响应；`/bizsim/cases` read route 没有 portability 断言
（projection/process/studio route 都调了 `portableProjectionText`）。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: error-detail-leak
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— symlink 错误的 row.error 不得含绝对 host 路径。
- 保持绿色: 普通 parse 错误的文案与可读性不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/cases.ts`
- 来源：Round 8 cockpit-client hunter（BUG-1103 的 residual owner）。
