---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: unreadable-collapsed-to-absent
---

# BUG-1147: Corrupt basis/sources.json is a gate error not a readError, so situation says fault none canAct true

## 症状

`basis/sources.json = '{bad'` 得到 `errors: ["basis/sources.json: unreadable or malformed"]` 但
`readErrors: []`，`deriveCaseSituation` → `fault: 'none', canAct: true`。同样损坏的 `basis/basis.json`
会进 `readErrors` 并给出 `fault: 'corrupt', canAct: false`。spec 说 `readErrors` 是 errors 中由
读不了的 artifact 造成的子集，`deriveCaseSituation` 用 readErrors 当 corrupt 信号。

```text
basis/sources.json | errors: ["basis/sources.json: unreadable or malformed"] | readErrors: [] | fault: none canAct: true
basis/basis.json | errors: [...] | readErrors: [...] | fault: corrupt canAct: false
```

## 根因

`cockpit/projection.ts` 的 `sourceIds` 对任何 `!res.ok`（含 `{bad`）返回 null；调用点随后
`noteContent(readErrors, 'basis/sources.json: unreadable or malformed')` 不带 error 对象。
`noteContent` 在 sink 有 gate 兄弟时把行路由到 `readErrors.gate`，于是被归为 content/gate 而非读失败；
应像 `basisStats` 那样 `noteArtifact` 带读错误。边界：sources.json 正常时分类不变。

owner: `packages/bizsim-pack/src/cockpit/projection.ts`（`sourceIds` 调用点的 `noteContent`/`noteArtifact`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/03-sources-readerror-class.ts
```

## 本该红的检查

readErrors 测试覆盖 FINAL.md / evidence docs 与 gate-only case；没有断言坏 `sources.json` 的类别。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: unreadable-collapsed-to-absent
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 坏 `basis/sources.json` 必须进 `readErrors`，situation fault corrupt。
- 保持绿色: 正常 sources 的分类与 gate 行为不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts`
- 来源：Round 8 cockpit-client hunter。
