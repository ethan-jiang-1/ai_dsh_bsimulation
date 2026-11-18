---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
---

# BUG-158: doctor ignores the recorded dsh and setup's printed doctor drops --dsh

## 症状

`bsim setup --dsh /custom/bin/dsh ...` 在 `setup.json` 记录 `dsh`/`dshArgs`，
但它打印的验证命令是 `bsim doctor --home H --profile p`，没有 `--dsh`。当
`/custom/bin/dsh` 不在 PATH 时，doctor 走 bare `dsh`，以
`FAIL dsh: --version failed; install DSH or pass --dsh` 退出 1；记录里的
`/custom/bin/dsh` 明明存在。`bsim start` 同样不读记录里的 invocation。

## 根因

[doctor.mjs](../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs) 只用
`dshInvocation(flags)`，从不读 `setup.dsh`/`setup.dshArgs`；
[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs) 的输出块
打印 doctor 时也不带 `--dsh`。owner：
`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` +
`setup.mjs`。boundary：显式 `--dsh` 仍最优先；没有记录的旧 setup 仍走 PATH；
记录有 dsh 时 doctor/打印命令要用它。证伪：setup 打印的 doctor 在
`--dsh` 不在 PATH 时仍 PASS，这个观察就不成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe1.mjs` 的
case E：setup 用 `<base>/bin/dsh`；`PATH=/usr/bin:/bin`、`DSH_BIN=''`；
doctor 不带 `--dsh` → status 1，record.dsh 是自定义路径。日志
`.../install/probe1.log`。

## 本该红的检查

deployment 的 setup record（pack identity、CLI path、start command）与 doctor
的 DSH 检查。现有 setup/doctor 测试总是同时给两个命令传 `--dsh`，记录字段从未
被读回。契约的“doctor MUST 读记录”是较强读法；若修复者判定记录只供 `start`，
至少 setup 打印的 doctor 必须带 `--dsh`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-147（the recorded deployment is the truth）
- 同组: BUG-147-doctor-fails-normal-version-upgrade（primary）

## 修好判据

- 永久回归: `tests/cli/setup.e2e.mjs` :: `doctor uses the recorded dsh when no --dsh is given`
  同时保持显式 --dsh、无记录的 PATH/FAIL、setup 输出命令。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` +
`setup.mjs`。同类位置：
[BUG-157](BUG-157-setup-prints-failing-doctor-without-workspace.md) 的 setup
输出与 doctor 不一致。
