---
status: 调查中
opened: 2026-12-14
severity: P2
fix: none
family: none
---

# BUG-780: advance commits the phase, then fails its audit append and exits 2

## 症状

`logs/checks.md` 换成同名目录后：

~~~text
bsim advance <case> --to basis
bsim: G19: append failed for checks.md: EISDIR ... (exit 2)
state.json: "phase": "basis", revision 3
CURRENT.md: - phase: basis
重试 -> 同样 exit 2（审计写入仍失败）
~~~

即转移已发生、compass 已更新，但命令报告失败且无法重试到「成功」。契约：转移与它的审计行是一次提交，或失败不得改变结果。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` 的 `advance` 先 `mutateState(...)`（含 `writeCurrent`），随后 `appendCheckLog(...)`；审计失败在 commit 之后抛出。边界：正常 advance 的 state+compass+audit 仍一致；失败时不得留下半态。

## 复现

~~~sh
cp -R <case> <copy> && rm -f <copy>/logs/checks.md && mkdir <copy>/logs/checks.md
bsim advance <copy> --to basis; echo exit=$?   # 2
grep '"phase"' <copy>/state.json               # basis
~~~

## 本该红的检查

gate-space：advance 的提交原子性；BUG-768 是 decide 的同一 contract（建议同组），现有测试没有在 commit 后注入 append 失败。

## 修复编组

- 编组: cluster
- 共同契约: 命令的可见结果与 durable 结果必须一致：ledger/audit 与 state/compass 要么一起提交，要么一起不提交。
- 同组: BUG-768（decide 先 append 后 state）
- 不并组: BUG-774（publish 拒绝的审计行是纯遗漏，不是原子性）

## 修好判据

- 永久回归: `tests/cli/lifecycle.e2e.ts` :: `a failed audit append never reports a transition that committed`
- 边界: 正常 advance 的 PASS 行、compass 字节、revision 不变。

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`、`packages/bizsim-pack/src/lib/state.ts`、`tests/cli/lifecycle.e2e.ts`。
