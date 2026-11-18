---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: redirect-successor-integrity
---

# BUG-127: surface redirects a directory row to any existing directory

## 症状

`docs/surface-redirects.md` 的 `| dev/ | tools/dev/ |` 改成 `| dev/ | tools/ |`
后，`checkSurface` 仍 `ok:true`。`dev/` 是 directory row；`tools/` 是一个存在的
目录，`redirectTargetErrors` 只检查 `stat.isDirectory()` 就返回空。读者按表找到
的是 `tools/` 这个宽目录，不是 `dev/` 的当前产品 `tools/dev/`。

## 根因

[surface.mjs](../../checks/gates/surface.mjs) 的 `redirectTargetErrors`：
`if (dirRow && !stat.isDirectory()) ...; if (dirRow) return [];`——目录行的目标
只验“是目录”，不验 basename/rename map/declared successor。BUG-101 的修复
把“文件行到文件”和“目录行到目录”分开了，但目录行仍可指向任意目录。owner：
`checks/gates/surface.mjs`。boundary：`dev/` 仍必须不存在；`tools/dev/` 仍必须
存在；`RETIRED_PREFIXES` 双向一致不变；文件行的 basename/script 规则不变。
证伪：`dev/`→任意目录让 gate 红，这个观察就不成立。

## 复现

一次性副本；把 `| \`dev/\` | \`tools/dev/\` |` 改成 `| \`dev/\` | \`tools/\` |`；
`node --input-type=module -e "import {checkSurface} from './checks/gates/surface.mjs'; console.log(checkSurface(process.cwd()))"`。
Observed：`{ok:true}`；Expected：红，说明目标不是 `dev/` 的当前产品。
完整探针：`runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs` 的
`surface-directory-row-wrong-dir`。

## 本该红的检查

`surface` 的 redirect ledger。目录行的“当前产品”不应该只是“任意存在的目录”。

## 修复编组

- 编组: cluster
- 共同契约: a redirect row names the retired path's current product: a directory row lands on a declared surface group, and a renamed file row names a pnpm script whose static import closure runs the target.
- 同组: BUG-128-surface-redirect-script
- 不并组: BUG-120..126 是 gate 内容与 shipped 枚举（已归档）；本组是 redirect ledger 的目标语义，owner 是 surface gate。

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a directory redirect row names the directory's current product`
  同时保持 `dev/`→`tools/dev/`、`checks/audit/`→`probes/analyze/` 等目录行绿；
  文件行的 basename/script 负例仍红。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/surface.mjs`。同类位置：
[BUG-128](BUG-128-surface-redirect-script.md) 的文件行 successor 脚本也是
“存在即可”。
