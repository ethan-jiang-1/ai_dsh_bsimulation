---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-681: The pack README install check exits 1 on the documented install path


# BUG-681: The pack README install check exits 1 on the documented install path

## 症状

Exit 1: `FAIL workspace: no workspace; pass --workspace <dir> or rerun bsim setup --workspace <dir>` then `doctor: FAIL` when the home has no setup record. With `--workspace <dir>` the same call prints PASS lines and `doctor: PASS` (exit 0).

契约：packages/bizsim-pack/README.md:18 — "`bsim doctor --profile <p> --no-port` exits 0" (the same table says `bsim setup` is optional)

影响：A new user follows the README's own success criterion on a fresh install and sees FAIL, concluding the pack is broken; the manual's §六 check avoids this only because it adds `--workspace`. The doc turns 'setup is optional' into a contradiction with its verification step.

## 根因

期望：Exit 0 after `dsh plugin add` + restart, because the README makes `bsim setup` optional and offers this as the 'How do I know it works?' check.

文档与实现分叉：`packages/bizsim-pack/scripts/bsim/commands/doctor.ts (workspace check is level `error`; doctor exits non-zero when it fails)`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
source tools/dev/env.sh && node packages/bizsim-pack/scripts/bsim/cli.mjs doctor --profile bizsim --no-port  ->  `FAIL workspace: no workspace; pass --workspace <dir> or rerun bsim setup --workspace <dir>` / `doctor: FAIL`, exit 1. Same command with --workspace <any project> -> `doctor: PASS`, exit 0.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-682, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the documented doctor check passes on a setup install`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the documented doctor check passes on a setup install`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts (workspace check is level `error`; doctor exits non-zero when it fails)`
