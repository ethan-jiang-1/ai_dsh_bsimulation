---
status: 已修
opened: 2026-11-03
severity: P2
fix: workspace-of-input
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: workspace-resolve + setup tests cover the refusal; verify+test green after archive
---

# BUG-008: run-set-accepted-as-workspace

## 症状

把 **run set**（`<project>/runs`，本仓开发用的 `runs/`）当成 `--workspace` 传进去时，
读命令静默给出空结果，`doctor` 还 PASS 一个不存在的路径：

```sh
bsim list --workspace .       # 列出 20+ 个 case
bsim list --workspace runs    # (no runs)        ← 假空
bsim doctor --workspace runs  # PASS run-set: <repo>/runs/runs   ← 该目录不存在
```

用户看到的是"我的案件没了"，而不是"你传错了目录"。

## 根因

同一个问题（"哪个目录是 workspace"）有三份实现，只有一份知道 run set 存在：

- `src/lib/workspace.mjs#resolveTarget`（`start` 用）：会把 run set 分类成 `kind: runSet`，正确；
- `scripts/bsim/commands/runs.mjs#workspaceAt`（`list`/`index`/… 用）：只认 workspace，把
  传入路径当项目目录，于是 root = `<输入>/runs`；
- `scripts/bsim/commands/doctor.mjs`：自己又写了一遍 `flags.workspace || env || setup`
  的解析，同样只认 workspace。

后两份没有 run-set 判据，所以 `runs` 被当成项目目录，`root` 变成 `runs/runs`。

## 复现

```sh
bsim list --workspace "$PWD/runs"       # (no runs)
bsim doctor --home "$DSH_HOME" --workspace "$PWD/runs" --no-port   # PASS run-set: .../runs/runs
```

## 修好判据

- `lib/workspace.mjs` 暴露唯一的 `workspaceOfInput(value, source)`：目录不存在/不是目录 → 报错
  并给命令；**是 run set 且不是 workspace → 报错并给它的父目录**；否则返回 `{workspace, runSet}`。
- `list`/`index`/… 与 `doctor` 都用它，`doctor` 把拒绝渲染成 `FAIL workspace`。
- 负例测试：`list --workspace <runSet>` 退出码 2 且提示父目录；`doctor --workspace <runSet>` 非零。
- 正常路径不变：`--workspace <project>`、祖先发现、setup 记录、`run` 目录（`resolveTarget` 已有）。

## 修复关联

fix change `workspace-of-input`（一条 MODIFIED requirement 或 ADDED，`class: contract`）。
