---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-cockpit-truth
family: loose-value-coercion
---

# BUG-1199: formatError returns undefined for a function/symbol, so ClientWarningRecord.message: string is violated

## 症状

`reportClientWarn('fn', () => {})` 后 `readClientWarnings()[0].message === undefined`（mirror record 也没
message），尽管 `ClientWarningRecord.message: string`。symbol 同样。

```text
[{"at":"2026-12-24T20:26:16.659Z","scope":"fn"},{"at":"…","scope":"sym"}]
typeof messages: [ 'undefined', 'undefined' ]
```

## 根因

`packages/bizsim-pack/src/client/contract/diagnostics.ts` 的 `formatError` 返回
`JSON.stringify(error)`；对 function/symbol 该值是 undefined，`reportClientWarn` 直接 push。
边界：Error/string/null/number/object 正常。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/gate-regressions/diagnostics-undefined.mts
```

## 本该红的检查

新 diagnostics 测试没有 function/symbol case。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: loose-value-coercion
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— function/symbol 的 message 必须是 string（如 String(error)）。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/diagnostics.ts`
- 来源：Round 8 gate-regressions hunter。
