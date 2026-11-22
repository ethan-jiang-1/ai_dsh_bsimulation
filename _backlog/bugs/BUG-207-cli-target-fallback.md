---
status: 修就绪
opened: 2026-11-22
severity: P1
fix: cli-target-integrity
---

# BUG-207: cli-target-fallback

## 症状

命令的目标参数缺失或放错位置时，CLI 不报错，而是**静默回退到环境/cwd 的默认目标**，
于是在一个调用者没有点名的位置上执行动作。最重的一例是破坏性的：

- `DSH_HOME=<homeA> bsim clean <homeB> --yes` → 报 `"home": "<homeA>"`，
  **删掉 `<homeA>/bizsim/setup.json`**，`<homeB>` 原封不动（本轮已复现）。
- `DSH_HOME=<homeA> bsim clean --yes`（不带 `--home`）→ 同样删掉 `<homeA>` 的记录，
  尽管 usage 与 `docs/guides/66-standalone.md:104` 都把 `--home <dir>` 写成该命令的目标。
- `bsim index <runsPath>`（usage 只收 `--workspace`）→ 位置参数被丢弃，
  把 `INDEX.md` 写进**解析出的默认 run set**（本轮实际写进了本仓的 `runs/INDEX.md`）。

## 根因

`packages/bizsim-pack/scripts/bsim/args.mjs` 的 `parseCommand` 把所有非 flag 收进
`positional`；`cli.mjs` 原样传给命令。**没有任何命令校验位置参数个数**（全仓 grep
`positional.length` 无命中），`validateFlags` 只校验 flag。于是：
- 多余的位置参数被静默丢弃；
- 目标是 `--home`/`--workspace` 时，`resolveHome`/`resolveWorkspace` 在缺省时回退到
  `DSH_HOME`/cwd/记录，命令照常执行。

boundary：合法调用（正确的 `--home`/`--workspace`、或者确实要默认目标且不带多余参数）行为不变；
`clean`/`uninstall` 的显式目标要求与 usage 一致；错误信息点出多余的参数或缺失的 flag。

## 复现

1. `mkdir -p <A>/bizsim <B>/bizsim`，各写一个合法 `setup.json`；
2. `DSH_HOME=<A> bsim clean <B> --yes --json`；
3. 观察 `home` 是 `<A>`、`removed: ["*"]`，`<A>/bizsim/setup.json` 被删；`<B>` 仍在。

## 本该红的检查

没有任何 CLI 测试断言“目标参数必须存在/多余位置参数必须被拒”；`tests/cli/*` 只测 happy path 与
个别拒绝（run set、symlink）。

## 修复编组

- 编组: cluster
- 共同契约: a command acts only on the target it was given; a target argument it declares is required, and an argument it does not take is an error.
- 同组: BUG-209（同一“目标必须显式且被验证”的家族）
- 不并组: BUG-208（doctor 缺检查，不是目标解析）

## 修好判据

- 永久回归: `tests/cli/target-argument.e2e.mjs` :: `an extra positional argument is refused instead of retargeting the command`
- boundary: 合法 `clean --home`/`index --workspace` 不变；`clean`/`uninstall` 缺 `--home` 时拒绝并点名
  flag；不改任何命令的既有输出格式。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `packages/bizsim-pack/scripts/bsim/args.mjs`（新增位置参数上界校验）+
  `packages/bizsim-pack/scripts/bsim/commands/clean.mjs`、`uninstall.mjs`（要求显式 `--home`）
- 回归: `tests/cli/target-argument.e2e.mjs`
- change: 待编组（primary）
