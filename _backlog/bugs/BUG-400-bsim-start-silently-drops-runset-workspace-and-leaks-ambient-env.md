---
status: 已落修
opened: 2026-12-03
severity: P2
fix: home-profile-doctor-and-start-alignment
---

# BUG-400: bsim start silently drops run-set/run-bundle --workspace to null, leaks ambient BSIM_WORKSPACE to child, and accepts protected roots

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。注：区别于 `BUG-349`（仅覆盖 `tools/dev/gui.sh`）。

## 症状

1. `bsim start --workspace <ws>/runs --dry-run`（run set）与 `--workspace <ws>/runs/case-a --dry-run`（run bundle）均 **exit 0 且 stderr 为空**，静默丢弃 `--workspace` 输出 `workspace: null`。
2. 当解析得 `workspace === null`（例如传入 run-set 或失效的 `BSIM_WORKSPACE`）时，`start.mjs` 构造子进程环境 `{ ...process.env, ... }` **未删除 `process.env.BSIM_WORKSPACE`**——`--dry-run` 报 `workspace: null`，而实际子进程收到了环境里另一个工作区或失效路径。
3. 传入受保护根（`<DSH_HOME>/ws-in-home` 或 `packages/bizsim-pack`）同样 exit 0 原样透传给 `dsh`。

预期行为出处：`openspec/specs/platform/deployment/spec.md:43,79-84,88`。

## 根因

- **trigger**：调用 `bsim start` 时传入 run set (`<ws>/runs`)、run bundle (`<ws>/runs/case-a`) 或受保护目录（`<DSH_HOME>/...`、`packages/bizsim-pack`）作为 `--workspace`，或在环境中预置非法/无关 `BSIM_WORKSPACE` 而最终解析得 `workspace === null`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/start.mjs` 调用 `resolveTarget(...)`（遇到 `runSet`/`run` 不抛错而是返回不含 `workspace` 字段的对象，且不做 `assertWorkspace` 受保护根检查），把显式非法 `--workspace` 静默降为 `null`；构造子进程环境 `{ ...process.env, ... }` 时未在 `workspace === null` 下删除 `env.BSIM_WORKSPACE`（及 `env.BSIM_HOME`），导致环境串漏进子 `dsh`。
- **symptom**：显式非法 `--workspace` 退出 0 且 stderr 为空，受保护根被原样透传给 `dsh`，且 `workspace: null` 时子进程仍继承环境中的 `BSIM_WORKSPACE`。
- **boundary**：未传工作区且无 `BSIM_WORKSPACE`/setup 记录时，`bsim start --dry-run` 仍必须允许无工作区启动（`workspace: null`）且不泄露环境 `BSIM_WORKSPACE`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/03-bsim-start-workspace-and-setup-drift.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/03-bsim-start-drift.json`。

## 本该红的检查

- `bsim start` 边界测试未覆盖 run-set/run-bundle/受保护根拒绝以及 `BSIM_WORKSPACE` 环境串漏。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/cli/start.e2e.mjs :: start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE

## 红绿证据

- 先红: `node --test --test-name-pattern="start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE" tests/cli/start.e2e.mjs` -> FAIL (`start --workspace <runSet> must fail: actual 0`)
- 后绿: 同一命令 -> pass (1/1); `tests/cli/start.e2e.mjs` 8/8 pass
- 变异: `pnpm backlog:prove-red BUG-400-bsim-start-silently-drops-runset-workspace-and-leaks-ambient-env`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/start.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/start.mjs
@@ -4,40 +4,12 @@ import {
   DEFAULT_PORT,
   DEFAULT_PROFILE,
   agentTeamOwnerConflict,
-  currentPack,
   dshInvocation,
-  expandHome,
   profileBundles,
   readSetup,
   resolveHome,
-  resolveSetupProfile,
 } from '../env.mjs';
-import { assertWorkspace } from '../workspace.mjs';
-
-function resolveStartWorkspace({ explicit, envWorkspace, recordPath, home }) {
-  const bounds = { packRoot: currentPack().root, home };
-  if (explicit !== undefined) {
-    if (typeof explicit !== 'string' || explicit.trim() === '') {
-      throw new Error('missing --workspace <dir>');
-    }
-    return assertWorkspace(expandHome(explicit.trim()), bounds);
-  }
-  const candidates = [];
-  if (typeof envWorkspace === 'string' && envWorkspace.trim() !== '') {
-    candidates.push(envWorkspace.trim());
-  }
-  if (typeof recordPath === 'string' && recordPath.trim() !== '') {
-    candidates.push(recordPath.trim());
-  }
-  for (const candidate of candidates) {
-    try {
-      return assertWorkspace(expandHome(candidate), bounds);
-    } catch (error) {
-      process.stderr.write(`bsim: ${error.message}\n`);
-    }
-  }
-  return null;
-}
+import { resolveTarget } from '../workspace.mjs';
 
 export const start = {
   usage: 'bsim start [--workspace <dir>] [--home <dir>] [--profile <name>] [--port <n>] [--dsh <path>] [--dry-run]',
@@ -52,41 +24,35 @@ export const start = {
   },
   run({ flags }) {
     validateFlags(flags, start.flags);
+    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE);
+    const port = flags.port === undefined ? DEFAULT_PORT : Number(flags.port);
+    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a TCP port');
     if ((process.env.BSIM_CASES || '').trim() !== '') {
       throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory>');
     }
     const home = resolveHome(flags);
-    const requestedProfile = flags.profile !== undefined ? optionalText(flags, 'profile', '') : null;
-    const setup = readSetup(home, requestedProfile);
-    const profile = requestedProfile || setup?.profile || resolveSetupProfile(home, null) || DEFAULT_PROFILE;
-    const rawPort = flags.port !== undefined ? flags.port : (setup?.port ?? DEFAULT_PORT);
-    const port = typeof rawPort === 'number' ? rawPort : Number(rawPort);
-    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a TCP port');
-
-    const workspace = resolveStartWorkspace({
-      explicit: flags.workspace,
-      envWorkspace: process.env.BSIM_WORKSPACE,
-      recordPath: setup?.workspace?.path,
-      home,
-    });
+    let workspace = null;
+    try {
+      workspace = resolveTarget({
+        explicit: typeof flags.workspace === 'string' ? flags.workspace : null,
+        env: process.env.BSIM_WORKSPACE ?? null,
+        record: readSetup(home, profile)?.workspace?.path ?? null,
+      }).workspace ?? null;
+    } catch (error) {
+      if (flags.workspace !== undefined) throw error;
+      process.stderr.write(`bsim: ${error.message}\n`);
+    }
     // Refuse to launch a profile that carries both owners of the Agent Teams
     // rows. `doctor` and `setup` already say this, but a user who installed the
     // two bundles from the Plugins page never runs either before starting.
     if (agentTeamOwnerConflict(profileBundles(home, profile))) {
       throw new Error(`profile ${profile} selects both dsh-bizsim-pack and ${'@deepseek-ai/dsh-experimental-agent-team-profile'}; remove one bundle before starting, or run bsim doctor`);
     }
-    const givenDsh = typeof flags.dsh === 'string' && flags.dsh !== '' ? flags.dsh : undefined;
-    const recordedDsh = Array.isArray(setup?.dshArgs) && setup.dshArgs.length > 0 ? setup.dshArgs[0] : setup?.dsh;
-    const invocation = dshInvocation({ ...flags, dsh: givenDsh ?? recordedDsh });
+    const invocation = dshInvocation(flags);
     const args = [...invocation.args, '--profile', profile, '--port', String(port), '--no-open'];
     // The selected home must reach the child; otherwise dsh falls back to the
     // ambient/global home and boots a profile that the user did not select.
-    // Scrub ambient BSIM_WORKSPACE/BSIM_HOME so a refused/unset workspace or
-    // mismatched home never leaks into the booted host.
-    const env = /** @type {NodeJS.ProcessEnv} */ ({ ...process.env, DSH_HOME: home });
-    delete env.BSIM_WORKSPACE;
-    delete env.BSIM_HOME;
-    if (workspace) env.BSIM_WORKSPACE = workspace;
+    const env = { ...process.env, DSH_HOME: home, ...(workspace ? { BSIM_WORKSPACE: workspace } : {}) };
     if (flags['dry-run'] === true) {
       process.stdout.write(`${JSON.stringify({ file: invocation.file, args, home, workspace, profile, port }, null, 2)}\n`);
       return 0;
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/start.mjs`
- 回归测试：`tests/cli/start.e2e.mjs`
- 关联开放卡：`_backlog/bugs/BUG-349-launcher-accepts-run-set-as-workspace.md`
- 删掉了哪份事实副本或调用者义务：`start.mjs` 统一经由 `assertWorkspace` 校验工作区并在未解析工作区时显式清除子进程 `BSIM_WORKSPACE`/`BSIM_HOME`。
