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

# BUG-055: doctor 把 runs 是文件的工作区报成 PASS run-set

## 症状

当 `<workspace>/runs` 是一个**普通文件**时，`bsim doctor` 报：

```text
PASS run-set: <ws>/runs
```

但 `bsim init --workspace <ws>` 会在同一路径失败 `EEXIST: mkdir <ws>/runs`；
doctor 把不可写/不可能创建 run set 的工作区诊断成 PASS。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs:253`：

```js
add('run-set', isDirectory(casesRoot) || writableParent(casesRoot), casesRoot);
```

`writableParent(casesRoot)` 在 `casesRoot` 是文件时 `probe = casesRoot`，对该文件做
W_OK 检查成功，所以返回 true；它没有判断 `runs` 必须是目录或不存在。

## 复现

```sh
base=$(mktemp -d); mkdir "$base/project"; touch "$base/project/runs"
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor \
  --home "$base/home" --profile bizsim --workspace "$base/project" --no-port
# PASS run-set: .../project/runs; 其它检查失败，但 run-set 是假 PASS
```

## 本该红的检查

doctor 测试没有“`runs` 是文件”的用例；`writableParent` 的单测只测祖先可写。

## 修好判据

- 永久回归: `tests/cli/doctor.e2e.mjs` ::
  `a runs file is FAIL run-set, not PASS`。
- `run-set` 检查：`runs` 为目录 → PASS；不存在且父目录可写 → PASS；`runs` 是文件 →
  FAIL 并命名 `bsim init` 会失败。
- 不改变正常 workspace 的 PASS。

## 修复关联

- 期望 `fix: direct`（doctor 的 run-set 判断）。
- oracle：doctor 输出应描述实际边界；与同轮的 `list/index` raw ENOTDIR 同属
  broken-run-set 处理。
- 证据（2026-11-14，direct）: `tests/cli/doctor.e2e.mjs` :: a runs file is FAIL run-set, not PASS 先红后绿；`pnpm test` 全lane通过。
