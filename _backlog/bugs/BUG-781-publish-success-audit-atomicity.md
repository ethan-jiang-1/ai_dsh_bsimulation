---
status: 修就绪
opened: 2026-12-14
severity: P1
fix: command-commit-integrity
family: command-commit-atomicity
---

# BUG-781: publish commits accepted_working_view, then fails its PASS audit append

## 症状

`bsim publish <case>` 在 `logs/checks.md` 不可写时退出 2，但 `state.json` 已经变成：

~~~text
"status": "accepted_working_view"
~~~

重试同样退出 2（`publish` 先看到 accepted，再走 `fail()` 的 FAIL 追加，仍然写不进 audit），
于是这个案件永久停在「已发布但没有 PASS 行」，且没有任何成功路径可以补写。

契约：`CHARTER.md §5`「每个失败留下 artifact」与 `openspec/specs/run/protocol/spec.md` 的
「publish is the terminal status write」；BUG-780 已为 `advance` 建立「转移与审计行一次提交」，
publish 的**成功**路径仍是两次写。

## 根因

`packages/bizsim-pack/src/lib/publish.ts::accept()` 先 `mutateState`（state.json + CURRENT.md），
再 `appendCheckLog`（logs/checks.md）。audit 失败发生在状态提交之后，命令无法回滚，重试也无法
进入成功分支。owner 是 `accept()` 的两次写，不是 `fail()`（拒绝路径已经写 FAIL）。

边界：publish 的拒绝路径（receipt/FINAL/status）仍必须各留恰好一条 FAIL；正常成功路径仍必须
写一条 PASS；`mutateState` 的 revision/compass 行为不变。

## 复现

在一个 `closed_unpublished`、已链接 session 且有合法 present receipt 的案件上：

~~~sh
mv <case>/logs/checks.md <case>/logs/checks.md.bak
mkdir <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs publish <case>; echo exit=$?
# exit=2; bsim: G19: append failed for checks.md: EISDIR ...
grep '"status"' <case>/state.json
# "status": "accepted_working_view"
mv <case>/logs/checks.md.bak <case>/logs/checks.md   # restore the sink
node packages/bizsim-pack/scripts/bsim/cli.mjs publish <case>; echo exit=$?
# still exit=2; the PASS row is never written
~~~

## 本该红的检查

`tests/lib/delivery/publish.spec.ts` 只断言正常成功会写 `| publish | PASS |`，没有在
`mutateState` 之后注入 audit 失败。已有的 BUG-780 原子性用例只覆盖 `advance`；同一契约的
publish 成功分支从未作为「提交边界」被红过。

## 修复编组

- 编组: cluster
- 共同契约: 一次命令对 state/ledger/audit/derived 文件的写入要么全部提交，要么什么都不留；每个失败命名 artifact 和类别。
- 同组: BUG-781, BUG-782, BUG-783, BUG-784, BUG-785, BUG-786, BUG-788, BUG-789, BUG-790, BUG-791, BUG-792（primary: BUG-781）
- 不并组: BUG-787（错误文本的 identity，不是提交边界）；BUG-768/780（同一契约的 decide/advance 已修，本组补完其余命令）

## 修好判据

- 永久回归: `tests/lib/delivery/publish.spec.ts` :: `a publish whose audit append fails leaves the status and the log unchanged`
- 边界: 正常 publish 的 PASS 行、拒绝路径的恰好一条 FAIL 行、receipt 校验和 `already published` 拒绝保持不变。

## 修复关联

`packages/bizsim-pack/src/lib/publish.ts`（`accept`）、`packages/bizsim-pack/src/lib/state.ts`
（`mutateStateWithAudit`）、`packages/bizsim-pack/src/hitl/egress.ts`（audit 写权限）、
`tests/lib/delivery/publish.spec.ts`。
