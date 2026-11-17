---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: gate-scope-structure
---

# BUG-099: docs-links does not scan the tracked install manual

## 症状

`_dist/安装手册.md` 是 `_dist/` 里唯一被跟踪的文件，也是用户拿到的安装入口；但
[checks/gates/docs-links.mjs](../../checks/gates/docs-links.mjs) 的 roots 列表没有 `_dist`
（只有 `README.md`、`docs`、`checks`、`tests`、`probes`、`tools`、`snapshots`、`_backlog`、
`openspec`、pack 路径）。在一次性副本里给手册追加一行 `` `checks/<probe>.mjs` ``，
`checkDocsLinks` 仍返回 `{ ok: true }`。搬动/清扫可以在手册里留下一个用户可见的死路径，
而 no gate 发现。

## 根因

`checkDocsLinks` 只扫描硬编码的 roots；`_dist` 被当作生成目录排除。
[checks/gates/release.mjs](../../checks/gates/release.mjs) 的 `distManualProblems` 只校验
版本、tarball 名、SHA-256、baseline，不校验手册里的路径。owner：`checks/gates/docs-links.mjs`
（或 `checks/gates/release.mjs` 加一个 manual-specific path check）。boundary：版本/摘要/
baseline 检查必须保持；手册仍是唯一可跟踪的 `_dist` 文件。证伪：手册里的死路径会让某个门禁红，
这个观察就不成立。

## 复现

一次性副本（`git worktree` 给出干净树；`_dist/安装手册.md` 在 HEAD 里是跟踪文件，
追加只发生在副本里）：

```sh
git worktree add --detach /tmp/manual-probe HEAD
cd /tmp/manual-probe
printf '\n`checks/<probe>.mjs`\n' >> _dist/安装手册.md
node --input-type=module -e "import { checkDocsLinks } from './checks/gates/docs-links.mjs'; console.log(checkDocsLinks(process.cwd()))"
cd - >/dev/null && git worktree remove --force /tmp/manual-probe
```

Observed: `{ ok: true }`。Expected: 红，错误命名 `_dist/安装手册.md` 里的死路径。
完整矩阵：`runtime/tmp/explore/tree-audit/probe-empty-inputs.mjs` 的
`N1-docs-links-dist-manual-dead-path`，结果在 `runtime/tmp/explore/tree-audit/r32-probes.json`。

## 本该红的检查

`docs-links`（或 manual check）。手册是 live carrier，不是 history；`_dist` 是 handoff 目录，
不是“不检查”的理由。`docs-links` 的 roots 漏了它，`release` 只查版本/摘要。

## 修复编组

- 编组: cluster
- 共同契约: a gate's scope is the class of live members, discovered by rule, not a hand-maintained list that can omit one.
- 同组: BUG-100, BUG-102
- 不并组: BUG-096/097/098/103 是"观测"族（匹配是不是文件、扫描是不是空）；BUG-101 是"身份"族（redirect 指向哪个产品）。

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `a dead path in the tracked install manual is red`
  同时保持 `release` 的版本/tarball/SHA-256/baseline 检查绿；`_dist` 里出现第二个 tracked 文件仍红。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/docs-links.mjs` / `checks/gates/release.mjs`。同类位置：`_dist` 之外
的 `snapshots/README.md` 已在 roots 里；archive 仍是历史、不重写。修复不能把生成手册变成手改对象。
