---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
---

# BUG-150: a failed setup --create leaves the new workspace behind

## 症状

`bsim setup --home H --workspace <new> --create --dsh <missing>` 先创建
`<new>`，然后 `dsh not found` 退出 2；`setup.json` 没有写入，但空 workspace
目录留在磁盘上。失败命令产生了持久副作用，用户重跑时 `--create` 已不再需要，
目录却已经存在。

## 根因

[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 在
`dshInvocation`/`dshVersion` 和 `ensureDirectory(home)` 之前调用
`assertWorkspace(candidate, { create: flags.create === true })`；
[workspace.mjs](../../packages/bizsim-pack/src/lib/workspace.mjs) 的
`assertWorkspace` 最后一步 `mkdirSync`。owner：
`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`。boundary：成功的
`--create` 仍创建目录并写记录；protected root 仍拒绝；`dsh` 存在但后续 profile
检查失败时不应留下记录（目录是否保留由修复者定，但至少要在验证后创建）。
证伪：missing dsh 后 `<new>` 不存在，这个观察就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe1.mjs` 的
case B：status 2，`workspace left behind: true`，`setup.json written: false`。
日志 `.../install/probe1.log`。

## 本该红的检查

setup 的 verify-before-write。现有
[setup-boundaries.e2e.mjs](../../tests/cli/setup-boundaries.e2e.mjs) 的
"an allowed --create still creates the workspace before install" 使用的是
版本调用**之后**才失败的 fake dsh，等于把“先创建”固化了；refused-create 只测
protected root，没有测 missing dsh。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-147（the recorded deployment is the truth）
- 同组: BUG-147-doctor-fails-normal-version-upgrade（primary）

## 修好判据

- 永久回归: `tests/cli/setup-boundaries.e2e.mjs` :: `a failed dsh preflight leaves no created workspace`
  同时保持成功的 --create、protected root、missing pack/skill preflight。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`。同类位置：
[BUG-149](BUG-149-setup-valueless-port-records-one.md) 的 setup 先写后验。
