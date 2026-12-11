---
status: 已修
opened: 2026-12-11
severity: P2
fix: windows-canary-spawn
family: none
review: agent
reviewed: 2026-12-11
reviewer: subagent:win-reviewer
review_note: backlog:prove-red BUG-717 RED then GREEN; 守卫在旧 spawn 上变红、修复后绿；独立评审 subagent:win-reviewer PASS（加强守卫与边界措辞已修）
---

# BUG-717: Windows canary 无法 spawn 生成的 dsh.mjs

## 症状

`release-canary` 的 `windows data-path canary (optional, non-blocking)` job 每次运行都失败：

```text
Error: spawnSync <runner-temp>/bizsim-windows-7gik9/dsh.mjs EFTYPE
    at execFileSync (node:child_process:1039:15)
    at file:///D:/a/ai_dsh_bsimulation/ai_dsh_bsimulation/checks/release/windows-canary.ts:40:3
  errno: -4028, code: 'EFTYPE', syscall: 'spawnSync ...\dsh.mjs'
```

参照：<https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/runs/48558368383>（job `windows data-path canary`）。

期望：该 canary 在 Windows 上跑完 `--dump-config` / `plugin add` / `setup --json` 三个断言。
实际：第一条 `execFileSync(dsh, ...)` 就在 spawn 阶段失败，一条断言都没执行。

## 根因

**trigger**：`checks/release/windows-canary.ts` 用 `execFileSync(dsh, [...])` 直接执行临时目录里的
`dsh.mjs`，而 Windows 没有把 `.mjs` 注册为可执行文件类型（`EFTYPE`），与代码逻辑无关。

**mechanism**：该 canary 想要的是「Windows 上生成的数据路径能被再次读回」。它把「脚本文件」当成
「可执行程序」来 spawn；POSIX 下有 shebang 可跑，Windows 下不行。owner 是 `checks/release/windows-canary.ts`
的 spawn 方式（应显式 `process.execPath` + 脚本路径）。

**boundary**：macOS/Linux 上同样的 spawn 方式可跑；产品代码路径不受影响——这是 canary 自身的启动方式问题。

**falsifier**：把 spawn 改为 `execFileSync(process.execPath, [dsh, ...])` 后，同一次 Windows 运行应越过
第一条断言、进入真实的 dump-config 校验。

## 复现

1. `runs-on: windows-latest`；
2. `node checks/release/windows-canary.ts`；
3. 观测：`EFTYPE`（job 149193656794 / 48708918179 的 windows job）。

本地无法复现（macOS）；复现结论来自 CI 日志，非推断。

## 本该红的检查

`none: this is a new face`——Windows canary 是唯一的 Windows 面，且被标为 `continue-on-error`，
它红了也不会把运行标红，所以没有人被它提醒。

## 修复编组

- 编组: solo
- 共同契约: none: 一个 spawn 方式，一个平台约束
- 同组: none
- 不并组: BUG-714/715/716（canary 的树形与前置）——同文件同 job 家族，但机制是平台可执行性，不是接线

## 修好判据

- 永久回归: `tests/checks/release/windows-canary-spawn.test.ts :: BUG-717: the Windows canary spawns the .mjs script through node, not as a program`
- boundary：`continue-on-error` 语义不变；macOS 上完整 `pnpm verify` 本次**未跑**，不能声称不受影响（只跑了守卫与 `verify:fast`）。

## 红绿证据

- 先红: `pnpm exec vitest run tests/checks/release/windows-canary-spawn.test.ts` -> `AssertionError: the canary must not execute the generated .mjs directly (Windows reports EFTYPE)`
- 后绿: 同一命令 -> 1 passed
- 变异: `pnpm backlog:prove-red BUG-717-windows-canary-spawn-eftype`（反向补丁见下）

```diff
diff --git b/checks/release/windows-canary.ts a/checks/release/windows-canary.ts
index 37b2c01d..8aca7750 100644
--- b/checks/release/windows-canary.ts
+++ a/checks/release/windows-canary.ts
@@ -37,13 +37,12 @@ fs.mkdirSync(workspace, { recursive: true })
 try {
   const dsh = makeFakeDsh(tmp, pack)
   const dshEnv = { ...process.env, DSH_HOME: home }
-  // BUG-717: Windows has no executable association for `.mjs`; run the script through node.
-  execFileSync(process.execPath, [dsh, '--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], {
+  execFileSync(dsh, ['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], {
     cwd: root,
     env: dshEnv,
     stdio: ['ignore', 'pipe', 'pipe'],
   })
-  execFileSync(process.execPath, [dsh, 'plugin', '--profile', 'bizsim', 'add', `file:${pack}`], {
+  execFileSync(dsh, ['plugin', '--profile', 'bizsim', 'add', `file:${pack}`], {
     cwd: root,
     env: dshEnv,
     stdio: ['ignore', 'pipe', 'pipe'],
```

## 修复关联

fix change `windows-canary-spawn`；系统路径 `checks/release/windows-canary.ts`（两处 spawn 改为
`process.execPath` + 脚本路径）与 `tests/checks/release/windows-canary-spawn.test.ts`。
扫过 `makeFakeDsh` 的其余调用点：只有本 canary 直接执行生成的脚本。
