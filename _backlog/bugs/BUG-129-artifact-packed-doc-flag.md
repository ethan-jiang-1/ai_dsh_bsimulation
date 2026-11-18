---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: packed-doc-flag-paths
---

# BUG-129: artifact doc scan misses repo paths in command flags

## 症状

`artifactViolations({docs:[{rel:'README.md', text:'Run \`bsim pack --out=docs/x.md\`.'}]})`
返回 `[]`。`--out=docs/x.md` 里的 `docs/` 是仓库路径，但 `REPO_ONLY_ANY` 只认
空白/括号/引号/backtick 后的 `docs/`，不认 `=`（也不认 `--out:` 等 flag 形状）。
一个 shipped README 可以把仓库路径写进命令参数而不红。

## 根因

[artifact.mjs](../../checks/release/artifact.mjs) 的 `REPO_ONLY_ANY` 边界类是
`(^|[\s(（"'\`])`；`--out=docs/x.md` 的前缀是 `=`，所以既不命中
`REPO_ONLY`（token 不以 `docs/` 开头）也不命中 `REPO_ONLY_ANY`。owner：
`checks/release/artifact.mjs`。boundary：URL、pack-relative token、diff fence
仍跳过；真正的 repo path 在 prose/link/flag 里都必须红。证伪：`--out=docs/x.md`
让 gate 红，这个观察就不成立。

## 复现

```sh
node runtime/tmp/explore/low-confidence/probe-fix-boundaries.mjs
# artifact-doc-flag-repo-path -> CONFIRMED (flag-shaped repo path missed)
```

或直接调用 `artifactViolations`（valid files + docs 一段 `--out=docs/x.md`），
Observed：`[]`；Expected：一条 `repository-only path` 错误。

## 本该红的检查

`artifact` 的 packed-document rule。BUG-106/107 的修复覆盖了 `docs/...`、
`../docs/...`、Markdown link 和 diff fence，但漏了 flag 形状。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/release/artifact-clean.test.mjs` :: `a repo path in a command flag is red in a packed document`
  同时保持 URL、`scaffold/AGENTS.md`、diff block 的现有 clean case。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/release/artifact.mjs`。同类位置：
`--out:docs/x`、`--input=docs/x` 等 flag 形状；修复者应先定义“path 前后什么边界
算 claim”，再写负例。
