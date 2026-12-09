---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: docs-command-and-artifact-truth
family: doc-command-truth
---

# BUG-682: The run playbook prints digest and calc commands that omit the run directory


# BUG-682: The run playbook prints digest and calc commands that omit the run directory

## 症状

From inside the run: `./bin/bsim digest` -> `bsim: missing run directory`, exit 2; `./bin/bsim calc` -> same. With the dot (`./bin/bsim digest .`) digest runs (and fails later only because BASIS.md is missing at intake), confirming the positional is required.

契约：docs/distribution/run-playbook.md:40 — "record `basis_authorize approve` with `./bin/bsim digest`"; :134 repair table "`basis_authorize approve --digest "$(bsim digest)"`"; :136 "fix inputs/rows; `bsim calc`; recheck"

影响：Step 2 of the documented operator flow — the digest that the `basis_authorize` decision must cite — errors out as written, as does the scenario repair row. An operator mid-run reads that as a broken run/CLI rather than a doc typo, and the gate cannot be satisfied from the runbook.

## 根因

期望：The documented invocation prints the basis digest (and calc recomputes) from inside the case, as `./bin/bsim brief . --write` does on line 45.

文档与实现分叉：`packages/bizsim-pack/scripts/bsim/commands/runs.ts:167-172 (`bsim digest <runDir>`), packages/bizsim-pack/scripts/bsim/commands/calc.ts:10-15 (`bsim calc <runDir>`), args.ts requireDir`；修复落在文档（或实现）一侧，并补一条可执行的真值检查。

## 复现

```sh
cd <workspace>/runs/case-shipped && ./bin/bsim digest  ->  `bsim: missing run directory`, exit 2; ./bin/bsim calc -> same; ./bin/bsim digest . -> proceeds.
```

## 本该红的检查

文档门禁（docs-links / readme-limits）只看链接与长度，不执行文档里打印的命令，所以该形状没有红的检查。

## 修复编组

- 编组: cluster
- 共同契约: 文档里打印的每个命令/取值都必须可在当前树上原样执行或与产物一致。
- 同组: BUG-675, BUG-676, BUG-677, BUG-678, BUG-679, BUG-680, BUG-681, BUG-683, BUG-684, BUG-685, BUG-686
- primary: BUG-675

## 修好判据

永久回归断言：`the playbook digest and calc commands carry the run directory`；相邻文档保持既有声明。
- 永久回归: `tests/contracts/docs-truth.spec.ts` :: `the playbook digest and calc commands carry the run directory`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/runs.ts:167-172 (`bsim digest <runDir>`), packages/bizsim-pack/scripts/bsim/commands/calc.ts:10-15 (`bsim calc <runDir>`), args.ts requireDir`
