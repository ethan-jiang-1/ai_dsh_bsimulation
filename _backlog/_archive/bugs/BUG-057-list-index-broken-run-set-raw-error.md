---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-057: list/index 遇到 runs 是文件直接抛 ENOTDIR

## 症状

`<workspace>/runs` 是普通文件时，`bsim list --workspace <ws>` 与
`bsim index --workspace <ws>` 直接抛原始 ENOTDIR：

```text
bsim: ENOTDIR: not a directory, scandir '<ws>/runs'
```

没有 actionable 的“run set 是文件/如何修”消息，也没有 invalid row。

## 根因

- `packages/bizsim-pack/scripts/bsim/commands/runs.mjs` 的 `listRuns`：
  `fs.readdirSync(runsRoot, { withFileTypes: true })` 没有 try；`runsRoot` 为文件时
  抛 ENOTDIR。
- `resolveWorkspace`/`workspaceAt` 只用 `workspaceOfInput` 验证 workspace，没有验证
  `<ws>/runs` 的类型；`index` 在 `listRuns` 之前只做 `assertCaseRoot`。

## 复现

```sh
base=$(mktemp -d); mkdir "$base/project"; touch "$base/project/runs"
node packages/bizsim-pack/scripts/bsim/cli.mjs list --workspace "$base/project"
node packages/bizsim-pack/scripts/bsim/cli.mjs index --workspace "$base/project"
# 两者 status 2，stderr: bsim: ENOTDIR ... scandir .../runs
```

## 本该红的检查

`tests/cli/runs.e2e.mjs` 覆盖空/多 run、renamed、invalid state，没有 “runs 是文件”；
`listRuns` 的 try 只包 `readState`，不包 `readdirSync`。

## 修好判据

- 永久回归: `tests/cli/runs.e2e.mjs` ::
  `list and index name a runs file instead of throwing ENOTDIR`。
- `listRuns` 检测 `runsRoot` 不是目录（或 `readdirSync` 捕获 ENOTDIR）返回一条
  invalid row/actionable error；CLI 输出 `bsim: <ws>/runs is a file; move it or choose
  another workspace`。
- doctor 的 run-set 检查同步收紧（见 related card）。

## 修复关联

- 期望 `fix: direct`（listRuns + resolve/read error）。
- oracle：`bsim list` 的 read-only 枚举契约；doctor 同边界。
- 证据（2026-11-14，direct）: `tests/cli/runs.e2e.mjs` :: list and index name a runs file instead of throwing ENOTDIR 先红后绿；`pnpm test` 全lane通过。
