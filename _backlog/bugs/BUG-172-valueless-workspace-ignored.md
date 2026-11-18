---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: none
---

# BUG-172: a valueless --workspace is ignored and falls back to an ancestor

## 症状

在一个 workspace 里运行 `bsim list --workspace` 或 `bsim index --workspace`
（没有值）。两者 exit 0：list 列出祖先 workspace 的 cases，index 写
`<cwd>/runs/INDEX.md`。`--workspace` 的用法要求一个目录，缺值应 exit 2，而
不是静默回退到 env/setup/ancestor。

## 根因

[args.mjs](../../packages/bizsim-pack/scripts/bsim/args.mjs) 把无值 flag 解析成
`true`；[runs.mjs](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs)
只接受 `typeof explicit === 'string'`，于是 `true` 当作“没给”，
`workspaceOfInput` 走 env/setup/ancestor。owner：
`packages/bizsim-pack/scripts/bsim/commands/runs.mjs` +
`args.mjs`。boundary：真正的 `--workspace <dir>` 不变；缺值的
`--workspace` 应 usage error；`--workspace` 在其它命令的现有行为不变。
证伪：无值 `--workspace` exit 2，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §5：
`cd $W; bsim list --workspace; bsim index --workspace` → 都 exit 0。

## 本该红的检查

deployment 的 “A valueless flag is a usage error”；list/index usage。
[runs.e2e.mjs](../../tests/cli/runs.e2e.mjs) 只测缺失路径字符串，没有无值 flag。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/runs.e2e.mjs` :: `a valueless --workspace is a usage error`
  同时保持 `--workspace <dir>`、缺失路径、env/setup 回退。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `runs.mjs` + `args.mjs`。同类位置：
[BUG-171](BUG-171-index-workspace-run-dir.md) 的 workspace 解析。
