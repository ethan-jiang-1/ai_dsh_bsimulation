---
status: 已修
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
review: agent
reviewed: 2026-11-18
reviewer: subagent:f5469483-630b-4cb0-a8fe-ed6cd365c2e7
review_note: backlog:prove-red BUG-157-setup-prints-failing-doctor-without-workspace RED then GREEN (its own named regression, minimal hunk patch)
---

# BUG-157: a valid no-workspace setup prints a doctor command that fails

## 症状

`bsim setup --home H --profile bizsim`（没有 `--workspace`、没有
`BSIM_WORKSPACE`、没有旧记录）按 deployment spec 的 “No workspace given”
成功退出 0，记录里没有 workspace；它打印的验证命令
`bsim doctor --home H --profile bizsim` 却以 1 退出，唯一的失败是
`FAIL workspace: no workspace; pass --workspace ...`。setup 和 doctor 对“这次
setup 是否成功”给出相反答案。

## 根因

[doctor.mjs](../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs) 在
`requestedWorkspace` 为空时无条件
`add('workspace', false, 'no workspace; ...')`，不区分“记录本来就没有
workspace”和“记录有但无效”；[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs)
的输出块总是打印未加 `--workspace` 的 doctor 命令。owner：
`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` +
`setup.mjs`。boundary：有 workspace 的 setup/doctor 不变；记录有 workspace 但
不存在仍 FAIL；记录本来没有 workspace 应是 WARN 或 setup 输出要带
`--workspace`/说明。证伪：no-workspace setup 打印的 doctor 命令退出 0，这个观察
就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe2.mjs` 的
case F：setup status 0、workspace field undefined；doctor status 1，唯一 FAIL
是 workspace，其它 PASS。日志 `.../install/probe2.log`。

## 本该红的检查

deployment 的 setup/doctor 一致性：setup “No workspace given” 成功 vs doctor
“A clean setup … THEN doctor exits 0”；以及 setup 自己的输出块。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-147（the recorded deployment is the truth）
- 同组: BUG-147-doctor-fails-normal-version-upgrade（primary）

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0`
  同时保持有 workspace、缺失 workspace、记录有但不存在、doctor FAIL 的现有路径。

## 红绿证据

- 先红: `node --test --test-name-pattern="the doctor command setup prints for a no-workspace setup exits 0" tests/cli/setup.e2e.mjs` -> no-workspace setup 打印的 doctor 命令退出 1
- 后绿: 同一命令 -> pass；`pnpm test:e2e` 47 files pass
- 变异: `pnpm backlog:prove-red BUG-157-setup-prints-failing-doctor-without-workspace`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 16172db..6fea8b6 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -227,10 +216,7 @@ export const setup = {
       `bsim: ${shellQuote(cli)}`,
       record.dshCommand,
       ...(wsTarget ? [`bsim init --workspace ${shellQuote(wsTarget)} --bp <bp> --type quick_review`] : []),
-      `bsim doctor --home ${shellQuote(home)} --profile ${shellQuote(profile)}`
-        + (wsTarget ? ` --workspace ${shellQuote(wsTarget)}` : '')
-        // A node-run host is probed through its script, not through `node`.
-        + (probeOf(invocation) !== 'dsh' ? ` --dsh ${shellQuote(probeOf(invocation))}` : ''),
+      `bsim doctor --home ${shellQuote(home)} --profile ${shellQuote(profile)}`,
       '',
     ].join('\n'));
     return 0;
diff --git b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
index 9d40773..3299139 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/doctor.mjs
@@ -226,13 +206,7 @@ export const doctor = {
     if (workspaceError) {
       add('workspace', false, workspaceError);
     } else if (!workspace) {
-      // A no-workspace setup is a valid deployment (deployment spec): the printed
-      // doctor command must not fail on the absence it recorded.
-      if (setup && flags.workspace === undefined && (process.env.BSIM_WORKSPACE || '').trim() === '') {
-        add('workspace', false, 'no workspace recorded; pass --workspace <dir> to check one', 'warning');
-      } else {
-        add('workspace', false, 'no workspace; pass --workspace <dir> or rerun bsim setup --workspace <dir>');
-      }
+      add('workspace', false, 'no workspace; pass --workspace <dir> or rerun bsim setup --workspace <dir>');
     } else {
       add('workspace', isDirectory(workspace), workspace);
       const runsStat = statOf(casesRoot);
```

## 修复关联

fixed by `setup-doctor-hygiene`；owner `packages/bizsim-pack/scripts/bsim/commands/{setup,doctor}.mjs`，回归在 `tests/cli/setup.e2e.mjs`。本卡的补丁只含 reintroduce 自己症状的最小 hunk（157/158 共享 setup 的打印 hunk；158/159 共享 doctor 的 `setupRecordChecks` hunk，因为两处修复相邻）。
