---
status: 已修
opened: 2026-11-03
severity: P1
fix: workspace-writes-refuse-run-set
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: init and new-case negatives; verify+test green after archive
---

# BUG-006: init-writes-a-nested-run-set

## 症状

写路径（`bsim init`、`bsim setup`、`bsim adopt`、宿主 `POST /bizsim/cases/new`）把
**run set** 当成项目目录接受，于是把产品数据写进一个新的嵌套目录：

```sh
bsim init --workspace "$P" --slug probe --bp bp.md --type quick_review   # 期望 $P/runs/case-probe
bsim init --workspace "$P/runs" --slug probe --bp bp.md --type quick_review
# 实际创建 $P/runs/runs/case-probe —— 一个平行 run set，`list` 永远看不到它
```

上一条 bug（`run-set-accepted-as-workspace`）修的是**读**路径：现在 `list`/`doctor`
会拒绝 run set。写路径仍然接受，于是"读时说错、写时照写"——两个方向不一致，而且写
出来的东西没人能发现。

## 根因

五个写入口都走同一个校验函数 `assertWorkspace`（`init`/`setup`/`adopt`/`new-case` 与
`workspaceOfInput` 之外的旧调用），但它只检查"目录存在"与"不在 pack/home/DSH 根里"，
没有 run-set 判据。run-set 判据只写在新的 `workspaceOfInput` 里，写路径没接。
**一个判据，两个函数**——又是"同一问题、多处实现"的老毛病。

## 复现

```sh
T=$(mktemp -d); mkdir -p "$T/proj/runs/case-a"; echo '{"run_id":"case-a"}' > "$T/proj/runs/case-a/state.json"
bsim init --workspace "$T/proj/runs" --slug probe --bp tests/fixtures/bp/sample.md --type quick_review
find "$T/proj" -maxdepth 3 -type d     # 出现 $T/proj/runs/runs/case-probe
```

## 本该红的检查

`assertWorkspace` 写路径缺少 `refuseRunSet` 检查，且 `tests/cli/workspace-resolve.spec.mjs` 未对 `init` / `new-case` 等写入口的 run-set 输入红灯拦截。

## 修好判据

- 永久回归: tests/cli/workspace-resolve.spec.mjs :: a run set is refused as a workspace and the parent is named

- run-set 判据只写一处（`refuseRunSet`），`assertWorkspace` 与 `workspaceOfInput` 都调用它。
- 因此 `init`/`setup`/`adopt`/`new-case` 对 run set 输入一律拒绝，并点名父目录；不写任何文件。
- 负例：`init --workspace <runSet>` 退出码 2、父目录出现在 stderr、`<runSet>/runs` 不存在。
- `new-case` 路由对同样的输入返回可判别的拒绝码。
- `pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿。

## 修复关联

fix change `workspace-writes-refuse-run-set`（一条 ADDED requirement，`class: contract`）。
