---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-deployment-refusal-paths
---

# BUG-062: restore sidecar 的 original_basename 可逃出 runs

## 症状

`.archive/<case>.json` sidecar 的 `original_basename` 可带 `..`，restore 默认把
run bundle 移出 `<workspace>/runs`：

```text
sidecar original_basename: "../escaped"
restore exit 0
target: <workspace>/escaped
<workspace>/escaped/state.json exists
<workspace>/runs/case-x/state.json absent
```

`assertCaseRoot` 只拦 pack/home/DSH-owned roots，不要求 target 在 `runs/` 下。

## 根因

`packages/bizsim-pack/src/lib/case-archive.mjs` 的 `restoreCase`：

```js
const original = sidecar?.original_basename ?? ...;
const target = to ? path.resolve(to) : path.join(path.dirname(path.dirname(source)), original);
assertCaseRoot(target);
```

默认路径直接拼接 sidecar 字符串，没有 `path.basename`/runs 归属检查；sidecar 可被
编辑或损坏。

## 复现

```sh
bsim init --workspace <ws> --slug x ...
bsim archive <ws>/runs/case-x --yes
# 编辑 <ws>/runs/.archive/case-x__*.json: original_basename = "../escaped"
bsim restore <ws>/runs/.archive/case-x__*
# exit 0; <ws>/escaped/state.json exists
```

## 本该红的检查

`tests/cli/archive.e2e.mjs` 覆盖默认 basename 和 `--to` 边界，没有恶意/损坏
sidecar 的默认路径；`path.basename` 没有在 sidecar 读取处使用。

## 修好判据

- 永久回归: `tests/cli/archive.e2e.mjs` ::
  `a sidecar basename cannot escape runs/`。
- 默认 target 使用 `path.basename(original)`，并检查 target 的 parent 是
  `<workspace>/runs`（或至少 inside 原 runs root）；显式 `--to` 仍走
  `assertCaseRoot` 的边界。
- 缺 sidecar 的 fallback 不变。

## 修复关联

- 期望 `fix: direct`（restore default path）。
- oracle：run bundle 位于 `<workspace>/runs`；`assertCaseRoot` 已用于显式 target，
  sidecar 默认路径应同样受边界约束。
