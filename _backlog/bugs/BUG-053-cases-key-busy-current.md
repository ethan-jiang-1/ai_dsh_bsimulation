---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-cockpit-client-state
---

# BUG-053: cases 同一 workspace 多卡共用 key 且 busy/current 串

## 症状

同一 workspace 的两个 run 在 Cases 里：

```text
cards rendered: 2
React keys in order: [ 'w1', 'w1' ]
after clicking Open on case-a, busy flags: [ 'case-a=true', 'case-b=true' ]
```

两卡共用 key；点一个两条都显示 “Opening…”/disabled。`current` 标签与
current-first 排序也因 run-path vs workspace-cwd 比较而不触发。

## 根因

`packages/bizsim-pack/src/client/surfaces/cases.mjs`：

- `key: item.workspace.workspaceId`，但 `joinCases` 每个 run 产一项（同一 workspace
  多 run 必然重复 key）；
- `busy: opening.id === item.workspace.workspaceId`，`opening.id` 也是 workspace id；
- `current: normalizePath(item.row.path) === normalizePath(currentCwd)` 与
  `cases.mjs:64` 的排序把 run path 和 workspace cwd 比较。

## 复现

```sh
node runtime/tmp/explore/audit-client/repro-cases-keys.mjs
```

## 本该红的检查

Cases 的 hook 测试只有单 run；没有“同 workspace 两 run 的唯一 key / 单卡 busy /
current 命中”的断言。

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` ::
  `two runs in one workspace render distinct keys and one busy card`，以及
  `the current run is marked from the session binding`。
- key/busy 用 run path（或 workspaceId+run path 的稳定组合）；current 用 run path
  与 session 的 bound run/working directory 比较，而不是 workspace cwd。

## 修复关联

- 期望 `fix: direct`（Cases 列表身份）。
- oracle：`openspec/specs/cockpit/spec.md:205-210`（列出同一 workspace 的两个 run）、
  `docs/design/40-cockpit.md:96-97`（per-case open）；React key 唯一性。
