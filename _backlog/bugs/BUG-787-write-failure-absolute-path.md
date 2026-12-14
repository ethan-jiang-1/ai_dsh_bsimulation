---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: write-failure-identity
family: diagnostic-identity
---

# BUG-787: A failed audit or atomic write leaks the host absolute path and raw errno

## 症状

`logs/checks.md` 是目录或符号链接时，`bsim check` 的失败行把宿主机绝对路径和内核 errno
直接写给用户：

~~~text
bsim: could not append the check audit row: G19: append failed for checks.md: EISDIR: illegal operation on a directory, open '/var/folders/.../case/logs/checks.md'

bsim: could not append the check audit row: G18: /private/var/folders/.../case/logs/checks.md is a symlink -> /etc/hosts; refusing to write through it
~~~

`bsim publish` / `bsim rerun` / `bsim research plan` 的失败也有同样的形状（`G19: ... EACCES:
... '/var/.../plan.json.<pid>.<rand>.tmp'`）。

契约：`CHARTER.md §3`「a gate returns data, never a raw fs exception」；BUG-775/778 已把
「命名 artifact 一次、不泄绝对路径/parser 文本」用于 gate 和 CLI 读路径，audit/writer 失败
路径仍保留 `errorMessageOf(error)` 的宿主细节。

## 根因

`packages/bizsim-pack/src/lib/write.ts::writeAtomic` 的 `GrammarError` 用
`errorMessageOf(error)` 拼 `atomic write failed for <basename>: <raw errno + absolute path>`；
`appendContained` 与 `appendCheckLog` 复用同一段文本。`errorMessageOf` 保留 Node 的
`open '<absolute>'`。owner 是 `write.ts` 的错误渲染，不是某个命令。

边界：错误仍必须点名 run-relative artifact（`logs/checks.md`、`research/plan.json`）和类别
（directory/symlink/permission/atomic failure）；仍必须保留 rule id（G18/G19/G20）；不得
把绝对路径、临时文件名、`EISDIR/ENOENT` 原文暴露给用户。只读/成功路径不变。

## 复现

~~~sh
rm <case>/logs/checks.md && mkdir <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate structure 2>&1 | tail -1
# bsim: could not append the check audit row: G19: append failed for checks.md: EISDIR: ...
#   open '/var/folders/.../case/logs/checks.md'

rm <case>/logs/checks.md && ln -s /etc/hosts <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate structure 2>&1 | tail -1
# G18: /private/var/.../logs/checks.md is a symlink -> /etc/hosts
~~~

## 本该红的检查

`tests/cli/commands-errors.spec.ts` 覆盖 status/research/case-tar 等读路径，没有覆盖
`appendCheckLog` / `writeAtomic` 的失败；`tests/lib/gates/artifact-gates.spec.ts` 的
「names rule and artifact exactly once」只测 gate 返回的 `GrammarError`，不测 CLI 包装后的
绝对路径。BUG-775/778 的永久回归因此没有覆盖 audit sink。

## 修复编组

- 编组: solo
- 共同契约: 错误文本只命名 run-relative artifact 与失败类别，不暴露宿主路径、临时名或 errno 原文。
- 同组: —
- 不并组: BUG-781..786（提交边界；它们的修复会触发这些文本，但错误渲染是独立 owner）

## 修好判据

- 永久回归: `tests/cli/commands-errors.spec.ts` :: `a failed audit append names the artifact, not the host path`
- 边界: 正常 audit 成功行、G18/G19/G20 rule id、错误类别（directory/symlink/permission）保持不变；
  不含 ` /var/`、`/private/`、`/Users/`、`EISDIR`、`ENOENT`、`.tmp`。

## 修复关联

`packages/bizsim-pack/src/lib/write.ts`（`writeAtomic`/`appendContained`/`writeTransaction` 错误渲染）、
`packages/bizsim-pack/src/lib/ledger.ts`（`appendCheckLog`）、
`packages/bizsim-pack/src/lib/value.ts`（`errorMessageOf` 的调用面）、
`tests/cli/commands-errors.spec.ts`。
