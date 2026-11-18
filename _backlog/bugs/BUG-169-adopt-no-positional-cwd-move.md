---
status: 修就绪
opened: 2026-11-19
severity: P1
fix: none
---

# BUG-169: adopt with no caseDir resolves cwd, and --move deletes that run

## 症状

`cd` 进一个已初始化的 run，运行
`bsim adopt --workspace <W> --move`（没有 `<caseDir>`）。exit 0，JSON
`{source:"<RUN>", target:"<W>/runs/<base>", moved:true}`；源 run 被删除，目标
是它的 copy。一个漏掉位置的命令把当前 run 移走/删了。

## 根因

[adopt.mjs](../../packages/bizsim-pack/scripts/bsim/commands/adopt.mjs) 的
`path.resolve(positional[1] ?? '')`：缺 positional 变成 cwd；`flags.move ===
true` 时删除源。owner：
`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`。boundary：有
`<caseDir>` 的 adopt/move 不变；cwd 不是 run 时现有“not a run bundle”不变；
缺 positional 应 usage error（exit 2），源不动。证伪：缺 positional 退出 2 且
源在，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §2：
`cd $RUN; bsim adopt --workspace $W --move` → exit 0，`moved:true`，源删除。

## 本该红的检查

adopt usage `<caseDir> ... [--move]` 与 “source only with explicit --move”。
现有 [adopt.e2e.mjs](../../tests/cli/adopt.e2e.mjs) 的
“adopt with no positional resolves the current directory and refuses it” 只从
repo cwd 跑（不是 run），没有 cwd-is-run + `--move`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` :: `a missing caseDir is a usage error even inside a run`
  同时保持显式 caseDir、cwd 非 run、`--move` 的成功路径。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `adopt.mjs`。同类位置：
[BUG-170](BUG-170-boolean-flag-eats-positional.md) 的同一条 positional 解析。
