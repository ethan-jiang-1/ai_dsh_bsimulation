---
status: 已修
opened: 2026-11-12
severity: P1
fix: workspace-guard
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Run bundle/root refused before write; targeted guard/CLI/route tests, pnpm test 1080 pass, verify:fast PASS
---

# BUG-033: workspace 校验接受 run bundle / 文件系统根，导致 case 套 case

## 症状

`assertWorkspace` 只拒绝「run set」（`<project>/runs`）、pack 和 DSH home，**不拒绝
一个 run bundle**，也不拒绝文件系统根。于是：

```sh
# 在一个已有 case 上再建 case（成功，写出 <case>/runs/case-inner）
bsim init --workspace <project>/runs/case-outer \
  --slug inner --bp <bp> --type quick_review
# 结果：<case-outer>/runs/case-inner，外层 case 里多了一个 run set
```

```js
// settings 路由也接受 run bundle 作为 workspace，写 <case>/runs/_run-settings.json
POST /bizsim/run-settings
{ "workspace": "<project>/runs/case-outer", "settings": { "pace": "fast" } }
// 200，文件落到 case-outer/runs/_run-settings.json
```

`assertWorkspace('/')` 也返回 `/`。这违反 D89/D90 的「`runs/` 是 run set，一个 run
是一个 bundle」，也让 `bsim list` / cases 列表看不到这些嵌套数据。

## 根因

[`assertWorkspace`](../../packages/bizsim-pack/src/lib/workspace.mjs#L128) 的实现是
`requireDirectory` + `refuseRunSet` + pack/home 检查：

- `refuseRunSet` 只看目录里有没有 `.bizsim.json` 或「子目录里有 state.json」；
  run bundle 的根 state.json 不在这个判据里；
- 没有 `isRunDir(target)` 检查；
- 没有 `path.dirname(target) === target`（文件系统根）检查。

`workspaceOfInput`（读路径分类器）其实知道 `kind: 'run'`，但写路径的 `assertWorkspace`
没有复用它。`createCase` / `bsim init` / `/bizsim/run-settings` 都走这个写 guard。

## 复现

```sh
node runtime/tmp/explore/round2-route.mjs
# R2-12 输出里 run dir 被接受（被 canonical path 显示为真）；
# R2-13 输出 "/ -> /"（根被接受）
```

手工命令：

```sh
TMP=$(mktemp -d /tmp/bsim-nested-XXXXXX)
mkdir -p "$TMP/project"
cp tests/fixtures/bp/sample.md "$TMP/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace "$TMP/project" \
  --slug outer --bp "$TMP/bp.md" --type quick_review
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace "$TMP/project/runs/case-outer" \
  --slug inner --bp "$TMP/bp.md" --type quick_review
ls "$TMP/project/runs/case-outer/runs"   # case-inner
```

## 本该红的检查

`assertWorkspace` 缺少 `isRunDir` 与文件系统根校验，`tests/cli/case-creation.e2e.mjs` 未拦截在 run bundle 目录内再次 `bsim init`。

## 修好判据

- 永久回归: tests/cli/case-creation.e2e.mjs :: init refuses a run bundle as workspace and writes nothing inside it

- `assertWorkspace` 在 `requireDirectory` 后拒绝 `isRunDir(target)`（含 `state.json`），
  错误点名「这是 case，父目录是 workspace」；拒绝文件系统根（`parent === target`）。
- `bsim init` / `createCase` / `POST /bizsim/run-settings` 三条写路径共用该 guard，
  负例都不创建任何文件；run set 的既有拒绝不变。
- 普通空项目目录仍可当 workspace（新 case 路径不能因此被一刀切）。
- 测试：run bundle、根、run set、正常空目录四条；`pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: workspace-guard`（已归档，2026-11-13；review: agent）。修复：
`assertWorkspace` 在 `requireDirectory` 后拒绝 run bundle（含 `state.json`，错误
点名父项目）与文件系统根；`bsim init` / `createCase` / `POST /bizsim/run-settings`
三条写路径共用该 guard，负例不创建任何文件。证据：
`tests/cli/workspace-resolve.test.mjs :: a run bundle is refused as a workspace and
the parent is named`、`:: the filesystem root is refused as a workspace`；
`tests/cli/case-creation.test.mjs :: init refuses a run bundle as workspace and writes
nothing inside it`；`tests/lib/cockpit/cockpit-cases.test.mjs :: the settings route
refuses a run bundle as workspace`。来源：[`2026-11-12-exploratory-run-settings`](../issues/2026-11-17-exploratory-tree-move.md) R2-X1/X3。
