---
status: 修就绪
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
---

# BUG-754: The write fence allows the agent to write state.json, so any case can be forged as published

## 症状

写工具围栏对 `state.json` 返回允许：

~~~text
answersWriteDecision(<case>, 'write', {file_path:'state.json'}) -> ALLOWED
answersWriteDecision(<case>, 'write', {file_path:'decisions/DECISIONS.md'}) -> BIZSIM_DECISIONS_WRITE_DENIED
answersWriteDecision(<case>, 'write', {file_path:'human/ANSWERS.json'}) -> BIZSIM_HITL_WRITE_DENIED
~~~

随后直接写 `status: "accepted_working_view"` 的 state.json：

~~~text
bsim status <case>  -> "status": "accepted_working_view"
bsim list           -> accepted_working_view
bsim publish        -> doesn't need to run; status already published
bsim check --gate all -> only trace fails（与真实 publish 后的同一案件一致）
~~~

契约：`CHARTER.md §2`「`<workspace>/runs/case-<slug>/state.json` is written by `bsim` only」；`openspec/rejected/run.md#r-019` 明确拒绝「Writing `state.json` … from agents directly」，reopen=never。

## 根因

写工具半边只把 `PROTECTED_WRITE_FILES`（`human/ANSWERS.json`、`research/plan.json`、`decisions/DECISIONS.md`、`bin/bsim*`）当作受保护目标（`packages/bizsim-pack/src/hitl/egress.ts` 的 `answersWriteDecision`）。`state.json`、`CURRENT.md`、`RUN_RECORD.md`、`logs/checks.md` 都不在其中；`write`/`edit` 工具因此可以改写唯一的状态权威。`bsim` 的锁与 revision 只能防并发写者，不能防绕过 CLI 的直接写。边界：`bsim` 自己的写必须保持；只读查看（`str_replace_editor view`、`read`）必须保持。

## 复现

~~~sh
node --import tsx/esm -e "
import { answersWriteDecision } from './packages/bizsim-pack/src/hitl/egress.ts';
console.log(answersWriteDecision(process.argv[1], 'write', {file_path:'state.json', content:'{}'}));
" <case>

# 或直接改一个真实 closed 案件的 state.json：status -> accepted_working_view
node packages/bizsim-pack/scripts/bsim/cli.mjs status <case> | grep status
# "status": "accepted_working_view"
~~~

## 本该红的检查

gate-space：写工具围栏的「受保护目标」只覆盖 human/pack-owned 文件，没有覆盖「唯一状态写者」这一契约面；现有测试只对 ANSWERS/DECISIONS/plan/bin 断言。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡）
- 不并组: BUG-780（advance 的提交原子性）、BUG-768（decide 半写）、BUG-760（FINAL 的 kind）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `the write fence refuses state.json, CURRENT.md, RUN_RECORD.md, and logs/checks.md`
- 边界: `bsim` 的 CLI 写、只读 view、以及用户自己的 `work/` 写入不变。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`PROTECTED_WRITE_FILES`/`answersWriteDecision`）、`packages/bizsim-pack/src/host/trace-log.ts`、`tests/hitl/egress.spec.ts`。
