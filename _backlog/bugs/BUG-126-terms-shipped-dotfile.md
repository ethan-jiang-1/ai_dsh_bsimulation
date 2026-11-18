---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: shipped-tree-dotfiles
---

# BUG-126: terms scan misses retired words in shipped dot-directories

## 症状

`terms` 的“shipped Markdown”来自 `package.json#files` 的 `fs.globSync`；一个
`presets/<hidden>/SKILL.md` 里的 “data plane” 不会被扫描，`checkTerms` 仍
`ok:true`。但 `pnpm pack` 会把这个 dot-directory 打进 tarball——一个模型可见的
skill 可以重新引入 retired term 而不红。

## 根因

[terms.mjs](../../checks/terms.mjs) 的 `packagedMarkdown` 对 glob 入口用
`fs.globSync(path.join(base, rel))` 的默认行为（不匹配 dotfile/dot-directory）；
BUG-105 的修复把“shipped tree”作为扫描源，但没有覆盖 dotfile。owner：
`checks/terms.mjs`。boundary：`LIVE_DIRS`/`LIVE_FILES`、`PACK_FILE`、
`docs/CONTEXT.md` 的 registered term 仍必须扫描；非 dot 的 shipped Markdown
行为不变。证伪：dot-directory 里的 retired term 让 gate 红，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs
# terms-shipped-dotfile -> CONFIRMED (dotfile term missed)
```

fixture：`packages/bizsim-pack/package.json` = `{"files":["presets/**"]}`，
`presets/<hidden>/SKILL.md` 含 “data plane”；`checkTerms` 返回 `ok:true`。
`pnpm pack` 会带这个文件。

## 本该红的检查

`terms` 的 shipped-Markdown walk。BUG-105 的目标是“a new shipped tree is scanned
because it ships”；dot-directory 也是 shipped tree。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-125（a shipped-tree scanner sees dot entries）
- 同组: BUG-125-pack-identity-shipped-dotfile（primary）

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped dot-directory is red`
  同时保持 `presets/**`、`locale/<probe>.md`、新 shipped tree 的现有负例。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/terms.mjs`。同类位置：
[BUG-125](BUG-125-pack-identity-shipped-dotfile.md) 的 identity glob 是同一
dot-default 根因。
