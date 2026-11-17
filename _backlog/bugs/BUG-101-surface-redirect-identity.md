---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: redirect-identity
---

# BUG-101: surface redirects are existence-only and can point at the wrong product

## 症状

[checks/gates/surface.mjs](../../checks/gates/surface.mjs) 的 `redirectErrors` 只检查两件事：
旧路径不存在、新路径存在。在一次性副本里把
`| \`dev/\` | \`tools/dev/\` |` 改成 `| \`dev/\` | \`tools/README.md\` |`，
`checkSurface` 仍返回 `{ ok: true }`——一个存在但完全错误的文件也算“where it went”。

live 表里还有一条更具体的例子：`tools/openspec/<status-audit>.mjs` → `checks/gates/archive-status.mjs`。
旧文件是有 shebang + `main()` 的 CLI；新文件头部明说
“it has no CLI of its own”（[archive-status.mjs](../../checks/gates/archive-status.mjs)）。读者按 redirect
表打开新路径，得到的是一个不能运行的模块，而不是旧 entry 的当前入口。

## 根因

`redirectErrors` 没有内容/rename-map 身份检查，只 `exists(to)`；`ledger` 的语义是
“where a retired path went”（[docs/surface-redirects.md](../../docs/surface-redirects.md)），
但门禁只实现了“a path that exists”。owner：`checks/gates/surface.mjs` +
`docs/surface-redirects.md`。boundary：旧路径仍必须不存在；新路径仍必须存在；目录行仍覆盖其子路径；
`RETIRED_PREFIXES` 与表的双向一致不变。证伪：redirect 指向存在但错误的产品时门禁红，这个观察就不成立。

## 复现

一次性副本；改 redirect 行后：

```sh
node --input-type=module -e "import { checkSurface } from './checks/gates/surface.mjs'; console.log(checkSurface(process.cwd()))"
```

Observed: `{ ok: true }`。Expected: 红，错误说明目标是错的产品，或至少要求 `to` 是 migration
commit 的 rename destination / 一个 declared mapping。

Live 证据：

```sh
git show 44eece7^:tools/openspec/status-audit.mjs | head -25
sed -n '1,14p' checks/gates/archive-status.mjs
```

## 本该红的检查

`surface` 的 redirect ledger。存在性检查已由 `redirect-target-missing` 覆盖；缺的是
“目标是不是那个 entry 的当前产品”。这不是新面，是同一行断言的语义维度。

## 修复编组

- 编组: solo
- 不并组: BUG-096/097/098/103 是"观测"族；BUG-099/100/102 是"范围"族。本卡判的是"目标是不是那个产品"，改写 `surface-redirects.md` 的语义，前后两者都不需要它。

## 修好判据

- 永久回归: `tests/checks/gates/surface.test.mjs` :: `a redirect row must point at the retired entry's current product, not any existing file`
  同时保持 `dev still exists`、`tools/nope`、双向 prefix 一致这三条负例。
  `tools/openspec/<status-audit>.mjs` 行要么指向一个可运行的替代入口，要么显式写
  “retired; run `pnpm openspec:check`”，不能只给一个 no-CLI 模块。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/surface.mjs` + `docs/surface-redirects.md`。同类位置：
`checks/release/<dirty-guard>.mjs` → `tools/release/dirty-guard.mjs` 是 library 行，不是 entry；
修复者要先决定“entry 行”和“library 行”的不同判据，再决定 status-audit 是补 shim 还是改文案。
