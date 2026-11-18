---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: redirect-successor-integrity
---

# BUG-128: surface redirects a renamed file to any existing pnpm script

## 症状

把一条 file row 改成不同 basename，并在 target cell 里写
`retired; use \`pnpm test\``：

```md
| `checks/release/<market-index>.mjs` | `tools/release/export-dist.mjs` retired; use `pnpm test` |
```

`checkSurface` 仍 `ok:true`。`tools/release/export-dist.mjs` 不是旧
`market-index.mjs` 的产品；`pnpm test` 只是 `package.json` 里存在的一个脚本。
BUG-101 的修复只验证“script 名存在”，没有验证 script 真的运行 successor。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
basename 不同时要求 `retired|replaced` + 一个 `pnpm <script>`，然后只检查
`package.json.scripts[script]` 存在。任何已定义脚本（`test`、`verify`、`dev:gui`）
都能满足。owner：`checks/gates/surface.mjs`。boundary：不同 basename 仍必须
声明 retired/replaced；target 仍必须存在；同一 basename 的现有行不变。
证伪：`pnpm test` 作为 successor 让 gate 红，这个观察就不成立。

## 复现

一次性副本；把 `checks/release/<market-index>.mjs` 行替换成上面的两列表格行；
`checkSurface`。Observed：`{ok:true}`；Expected：红，说明 named script 不是该
retired entry 的当前命令。完整探针：`probe-fix-boundaries.mjs` 的
`surface-file-row-wrong-script`。

## 本该红的检查

`surface` 的 redirect ledger。BUG-101 的 contract 是“names the product”；一个
任意存在的 script 不是 product。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-127（a redirect row names the current product, not any existing path）
- 同组: BUG-127-surface-redirect-directory（primary）

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a renamed redirect row names the successor command, not any pnpm script`
  同时保持“无 note 红”“无 script 红”“script 不存在红”和正确 successor 绿。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/surface.mjs`。同类位置：
[BUG-127](BUG-127-surface-redirect-directory.md) 的目录行目标也是“存在即可”。
