---
status: 修就绪
opened: 2026-11-19
severity: P2
fix: none
---

# BUG-168: export --out through a symlink bypasses the inside-case guard and writes into the case

## 症状

`--out <case>/export.tar` 是一个指向 case 外文件的 symlink。`bsim export
<case> --out <case>/export.tar --force` exit 0，把 symlink 替换成
101376-byte 的普通 tar，**写进了 case 内部**；case 外的目标文件没有变。一个
dangling symlink 不加 `--force` 也 exit 0 并写入 case。契约要求 `--out` 在
case 内时失败并保持 case 不变。

## 根因

[case-export.mjs](../../packages/bizsim-pack/src/lib/case-export.mjs) 的
`insidePath(source,target)` 会 realpath/canonicalize target，跟随 symlink 到
case 外，判定“不在 case 内”；[case-tar.mjs](../../packages/bizsim-pack/src/lib/case-tar.mjs)
的 `writeTar` 在 lexical target 上写/rename，于是实际写到 case 内。owner：
`packages/bizsim-pack/src/lib/case-export.mjs` + `case-tar.mjs`。boundary：
普通 case 内 `--out` 仍拒绝；case 外普通 target 仍允许；symlink target 要按
lexical 位置判定（或 lstat 拒绝）。证伪：该 symlink 被拒绝，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §1：
init run；`ln -s $T/outside.tar $RUN/export.tar`；
`bsim export $RUN --out $RUN/export.tar --force` → exit 0，case 内的 symlink
变成 regular tar。

## 本该红的检查

run-protocol “An unsafe output”: `--out` inside the case fails and leaves the
case unchanged；source read-only。现有
[case-export.spec.mjs](../../tests/lib/case/case-export.spec.mjs) 只测普通 inside
路径和 case 内 symlink，没有 symlink 作为 `--out`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-export.spec.mjs` :: `a symlink --out inside the case is refused`
  同时保持普通 inside/outside、force、source hash。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `case-export.mjs` + `case-tar.mjs`。同类位置：
[BUG-174](BUG-174-final-symlink-outside-case.md) 的 symlink containment。
