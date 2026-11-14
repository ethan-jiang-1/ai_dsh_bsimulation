---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
---

# BUG-064: run-set 拒绝面板丢失父目录和 run set 路径

## 症状

run-set 拒绝时，面板不命名任何目录：

```text
store failure retained: {"code":"run-set-as-workspace","status":404}
projectionState: {"kind":"run-set","workspace":null}
visible text: ...请打开它的上一级项目目录；案件都在那里
parent directory rendered: false
run-set directory rendered: false
```

host 已经在 404 body 里带 `workspace:<parent>`，但客户端丢了它；用户不知道该打开
哪个路径。

## 根因

`packages/bizsim-pack/src/client/store.mjs:70-73` 的 `load` 失败对象只保留
`{code,status}`：
```js
current.failure = { code: error.code || 'error', status: error.status || 0 };
```
`helpers.mjs:77-79` 读 `failure.workspace`；`RunSetState` 只在有 `props.workspace`
时渲染 `<code>`。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-run-set-workspace.mjs
```

## 本该红的检查

run-set 的客户端测试只断言 `kind:'run-set'`，没有断言 parent/run-set 路径出现在
可见文本；host 的 404 body 测试有 workspace。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` ::
  `a run-set refusal renders the parent and run-set paths`。
- `load` 失败对象保留 `workspace`（和其它可渲染字段）；`RunSetState` 同时显示
  run-set 目录与 parent，文案按 spec。
- 不改变普通 no-run/error 分支。

## 修复关联

- 期望 `fix: direct`（store failure shape + RunSetState）。
- oracle：`openspec/specs/cockpit/spec.md:370-377`、`:384-388`。
