---
status: 已修
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
review: agent
reviewed: 2026-11-18
reviewer: subagent:f5469483-630b-4cb0-a8fe-ed6cd365c2e7
review_note: backlog:prove-red BUG-149-setup-valueless-port-records-one RED then GREEN (its own named regression, minimal hunk patch)
---

# BUG-149: a valueless --port silently records port 1

## 症状

`bsim setup --home H --workspace W --port --dsh <fake> --json`（`--port` 后没有
值）退出 0，`setup.json` 记录 `"port": 1`，打印的 start 命令是
`--port 1`。用户以为只是漏了个数字，实际写进了一个需要 root 的端口；随后
`bsim doctor` 的 port check 会 FAIL。`--port` 的用法是 `[--port <n>]`，缺值应
像 `--home`/`--workspace` 一样报错。

## 根因

[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 的
`numberFlag` 执行 `const value = Number(flags[name])`；[args.mjs](../../packages/bizsim-pack/scripts/bsim/args.mjs)
把无值 flag 解析成 `true`，`Number(true) === 1`，于是通过 `value >= 1` 的校验。
owner：`packages/bizsim-pack/scripts/bsim/commands/setup.mjs`。boundary：
`--port 0`/`--port 70000`/非数字仍报错；真实 `5`/`65535` 仍接受；doctor 对
`flags.port === true` 的现有 FAIL 不变。证伪：无值 `--port` 退出非 0，这个观察
就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe1.mjs` 的
case A：`bsim setup ... --port --dsh <fake> --json` → status 0，recorded
`port=1`。日志 `.../install/probe1.log`。

## 本该红的检查

CLI 的 required-value 约定。现有 setup 测试覆盖 0/70000/非数字，没有覆盖无值
`--port`；doctor 测试覆盖 doctor 侧，但 setup 先写坏了记录。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-147（the recorded deployment is the truth）
- 同组: BUG-147-doctor-fails-normal-version-upgrade（primary）

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `a valueless --port is a usage error, not port 1`
  同时保持 0/70000/非数字、5/65535、doctor 侧的无值 FAIL。

## 红绿证据

- 先红: `node --test --test-name-pattern="a valueless --port is a usage error, not port 1" tests/cli/setup.e2e.mjs` -> valueless `--port` 记录成 1，退出 0
- 后绿: 同一命令 -> pass；`pnpm test:e2e` 47 files pass
- 变异: `pnpm backlog:prove-red BUG-149-setup-valueless-port-records-one`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
index 16172db..6fea8b6 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/setup.mjs
@@ -27,8 +27,6 @@ const PACK_NAME = 'dsh-bizsim-pack';
 
 function numberFlag(flags, name, fallback) {
   if (flags[name] === undefined) return fallback;
-  // A valueless flag parses as `true`; Number(true) is 1, a port nobody asked for.
-  if (typeof flags[name] === 'boolean') throw new Error(`--${name} must be a TCP port`);
   const value = Number(flags[name]);
   if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`--${name} must be a TCP port`);
   return value;
```

## 修复关联

fixed by `setup-doctor-hygiene`；owner `packages/bizsim-pack/scripts/bsim/commands/{setup,doctor}.mjs`，回归在 `tests/cli/setup.e2e.mjs`。本卡的补丁只含 reintroduce 自己症状的最小 hunk（157/158 共享 setup 的打印 hunk；158/159 共享 doctor 的 `setupRecordChecks` hunk，因为两处修复相邻）。
