---
status: 已修
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
review: agent
reviewed: 2026-11-18
reviewer: subagent:f5469483-630b-4cb0-a8fe-ed6cd365c2e7
review_note: backlog:prove-red BUG-150-setup-create-residue RED then GREEN (its own named regression, minimal hunk patch)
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

- 先红: `node --test --test-name-pattern="a failed dsh preflight leaves no created workspace" tests/cli/setup-boundaries.e2e.mjs` -> `--create` 先建目录，missing dsh 后退出 2 但目录留下
- 后绿: 同一命令 -> pass；`pnpm test:e2e` 47 files pass
- 变异: `pnpm backlog:prove-red BUG-150-setup-create-residue`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 16172db..6fea8b6 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -136,14 +129,6 @@ export const setup = {
     const requestedWorkspace = flags.workspace !== undefined
       ? flags.workspace
       : (envWorkspace !== '' ? envWorkspace : (existing?.workspace?.path ?? null));
-    // Validate the port before touching the host: a usage error must not probe
-    // or start anything.
-    const port = numberFlag(flags, 'port', DEFAULT_PORT);
-    // Preflight the host before `--create` makes a directory: a missing dsh must
-    // not leave a workspace behind.
-    const invocation = dshInvocation(flags);
-    const version = dshVersion(invocation);
-    if (!version) throw new Error('dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)');
     let wsTarget = null;
     if (requestedWorkspace !== null && requestedWorkspace !== undefined) {
       if (typeof requestedWorkspace !== 'string' || requestedWorkspace.trim() === '') throw new Error('missing --workspace <dir>');
@@ -152,6 +137,10 @@ export const setup = {
       // setup must not leave a workspace inside the home or the pack.
       wsTarget = assertWorkspace(candidate, { packRoot: pack.root, home, create: flags.create === true });
     }
+    const port = numberFlag(flags, 'port', DEFAULT_PORT);
+    const invocation = dshInvocation(flags);
+    const version = dshVersion(invocation);
+    if (!version) throw new Error('dsh not found; install DSH or pass --dsh <path> (or set DSH_BIN)');
 
     ensureDirectory(home, 'home');
     const env = { ...process.env, DSH_HOME: home, ...(wsTarget ? { BSIM_WORKSPACE: wsTarget } : {}) };
```

## 修复关联

fixed by `setup-doctor-hygiene`；owner `packages/bizsim-pack/scripts/bsim/commands/{setup,doctor}.mjs`，回归在 `tests/cli/setup-boundaries.e2e.mjs`。本卡的补丁只含 reintroduce 自己症状的最小 hunk（157/158 共享 setup 的打印 hunk；158/159 共享 doctor 的 `setupRecordChecks` hunk，因为两处修复相邻）。
