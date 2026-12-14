---
status: 修就绪
opened: 2026-12-14
severity: P2
fix: none
family: command-commit-atomicity
---

# BUG-786: research plan writes plan.json, then fails its derived Markdown

## 症状

`research/RESEARCH_PLAN.md` 换成同名目录后：

~~~text
bsim research plan <case> --file plan.json   -> exit 2
research/plan.json: 已写入新的 draft plan
research/RESEARCH_PLAN.md: 仍是目录（没有更新）
~~~

命令报告失败，但机器视图已经更新；恢复 Markdown 后重试仍会先写 plan.json 再失败，无法通过
重试达到「成功」。契约：`writePlan` 的两个视图（JSON 机器视图 + Markdown 人类视图）描述同一份
计划，不能一个提交、一个失败。

## 根因

`packages/bizsim-pack/src/lib/research.ts::writePlan` 先 `writeJson(plan.json)`，再
`writeAtomic(RESEARCH_PLAN.md)`；两次独立提交。owner 是 `writePlan`，不是命令 handler。

边界：正常 plan 的 JSON 与 Markdown 必须同时更新；`research approve` 复用 `writePlan` 时也应
保持同一事务；不改变 plan schema/validate 规则。

## 复现

~~~sh
rm <case>/research/RESEARCH_PLAN.md && mkdir <case>/research/RESEARCH_PLAN.md
node packages/bizsim-pack/scripts/bsim/cli.mjs research plan <case> --file plan.json; echo exit=$?
# exit=2; G19: atomic write failed for RESEARCH_PLAN.md: EISDIR ...
# plan.json exists with the new draft; Markdown still a directory
~~~

## 本该红的检查

`tests/cli/commands.spec.ts` 的 research plan 用例只断言正常写入/终端拒绝，没有在第二次
`writeAtomic` 失败时检查第一次的结果。`writeTransaction` 的 rollback 测试存在，但
`writePlan` 没有使用它。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-779（终端状态守卫，已修）

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a research plan whose derived Markdown write fails leaves no plan.json`
- 边界: 正常 plan 的两个视图一致；`research approve` 的 plan 写入仍成功；终端/blocked 拒绝不变。

## 修复关联

`packages/bizsim-pack/src/lib/research.ts`（`writePlan`）、
`packages/bizsim-pack/src/lib/write.ts`（`writeTransaction`）、`tests/cli/commands.spec.ts`。
