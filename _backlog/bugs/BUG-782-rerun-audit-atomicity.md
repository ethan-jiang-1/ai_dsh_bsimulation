---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
---

# BUG-782: rerun commits the new iteration, then fails its audit append

## 症状

`logs/checks.md` 不可写时：

~~~text
bsim rerun <case> --reason probe   -> exit 2
state.json: phase "basis", iteration 1
history/iter-0: exists
journal.md: Rerun from iteration 0: probe
~~~

re-run 已经真实发生（目录轮转、state、journal 都提交了），但命令报告失败；重试被
`rerun is allowed at simulated|reviewed|validated (current: basis)` 拒绝，案件停在「已轮转但
没有 PASS 行」的状态。

契约同 BUG-780：转移与它的审计行是一次提交；失败不得改变结果。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/rerun.ts` 先 `rotateRunIterationDirs` →
`mutateState`，之后才 `appendJournal` 和 `appendCheckLog`。state 失败会 `rotation.undo()`，
但 audit 失败发生在 state 提交之后，没有回滚路径。owner 是 handler 的后两次 append。

边界：正常 rerun 仍必须轮转目录、递增 iteration、把 H0/research 行带进新迭代，并各写一条
journal/check 行；state 失败时仍必须恢复轮转。

## 复现

~~~sh
mv <case>/logs/checks.md <case>/logs/checks.md.bak
mkdir <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs rerun <case> --reason probe; echo exit=$?
# exit=2; state.json phase=basis, iteration=1; history/iter-0 exists
node packages/bizsim-pack/scripts/bsim/cli.mjs rerun <case> --reason retry; echo exit=$?
# exit=2; "rerun is allowed at simulated|reviewed|validated (current: basis)"
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 的 rerun 用例只断言正常轮转后的 H0/decision 保留，没有在
`mutateState` 之后注入 journal/check append 失败。BUG-780 的原子性用例只覆盖 `advance`，
rerun 的第二次写从未作为失败面被红过。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a rerun whose audit append fails leaves no rotation and no state change`
- 边界: 正常 rerun 的 iteration/rotation、H0 与 research_approve 行保留、journal 行保持不变。

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/rerun.ts`、`packages/bizsim-pack/src/lib/state.ts`
（`mutateStateWithAudit`）、`packages/bizsim-pack/src/lib/ledger.ts`（`appendJournal`/
`appendCheckLog`）、`tests/cli/commands.spec.ts`。
