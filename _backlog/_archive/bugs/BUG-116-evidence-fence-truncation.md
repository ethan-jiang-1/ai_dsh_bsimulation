---
status: 已修
opened: 2026-11-18
severity: P2
fix: evidence-fence-parse
review: agent
reviewed: 2026-11-18
reviewer: subagent:0eae38df-debc-4314-93c2-43c24308b5d0
review_note: backlog:prove-red BUG-116 RED then GREEN (not ok 1 - a reverse patch that contains a fenced code line is read whole); independent review PASS WITH FINDINGS (end-to-end apply, longer-fence escape, nit) — all addressed in 9b26a06; verify:fast PASS; the install-guidance README patch now reads whole
---

# BUG-116: a reverse patch containing a fenced code line truncates at the first fence

## 症状

`pnpm backlog:prove-red` 从卡的红绿证据里读 ```diff 反向补丁。解析器
（`tools/backlog/card.mjs` 的 `redGreenEvidence`）用
`/```diff\r?\n([\s\S]*?)```/` 取内容，**闭合围栏只要出现任意三个反引号**就结束——
不是"行首的三个反引号"。

于是一条修复 README/Markdown 代码块的补丁无法被证明：补丁的上下文行里会出现
` ```sh `（或以 `-```sh` 形式出现的变更行），解析在第一个这样的行就截断，剩下半截补丁
`git apply` 报 `corrupt patch`。实测：`BUG-108`（pack README 的 Install 块）的反向补丁
在 `prove-red` 里报 `the reverse patch does not apply to HEAD: error: corrupt patch at line 13`；
把补丁手工从卡里取出再 `git apply --check` 是能应用的。

违反的契约：[`_backlog/methods/bug-fix.md`](../methods/bug-fix.md) 的"反向补丁 = 修复本身"、
`pnpm backlog:prove-red` 的"RED then GREEN"：一张卡不能因为证据里含有代码围栏而被证明不了。

## 根因

Trigger：反向补丁的内容里出现三个连续反引号（任何位置，含以 `-`/`+`/空格开头的行）。
Mechanism：`redGreenEvidence` 用一个**非行锚**的非贪婪正则取围栏内容，闭合匹配是子串
而不是"自己一行的围栏"，因此代码块行 ` ```sh ` 被当成卡的结束围栏，补丁被截断；
`prove-red` 再把截断的文本喂给 `git apply`。Owner：`tools/backlog/card.mjs` 的
`redGreenEvidence`。

Boundary：普通卡（补丁里没有围栏）解析不变；红绿证据之后的 `## 修复关联` 仍是 section
边界；`先红/后绿/变异` 字段抽取不变。Falsifier：一个含代码围栏行的补丁被完整读出并应用，
这个观察就不成立。

## 复现

```sh
node --input-type=module -e "
import { redGreenEvidence } from './tools/backlog/card.mjs';
const body = ['## 红绿证据', '', '- 先红: x', '- 后绿: y', '- 变异: pnpm backlog:prove-red a', '',
  '```diff', 'diff --git a/x.md b/x.md', '--- a/x.md', '+++ b/x.md', '@@ -1,2 +1,2 @@',
  ' \`\`\`sh', '-old', '+new', '```'].join('\n');
const ev = redGreenEvidence(body);
console.log(ev.patch.includes('+new'), JSON.stringify(ev.patch.split('\n').slice(-3)));
"
```

Observed：`false`，`patch` 在内部围栏行之前结束。
Expected：`true`，补丁保留到卡的闭合围栏。

## 本该红的检查

`none: this is a new face`。`prove-red` 的既有用例的补丁里没有代码围栏行，所以解析器的
"子串闭合"从未被观察到。

## 修复编组

- 编组: solo
- 不并组: 本卡是证据/工具解析；BUG-104 是源码注释剥离；两者都"用正则猜文本"，但 owner 与症状不同。

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.mjs` :: `a reverse patch that contains a fenced code line is read whole`
  同时保持既有卡的解析（普通补丁、缺补丁、占位符三条负例）。

## 红绿证据

- 先红: `node --test --test-name-pattern="a reverse patch that contains a fenced code line is read whole" tests/checks/backlog/prove-red.test.mjs` -> 补丁在内部 ` ```sh ` 行截断，`evidence.patch.includes('+pnpm dsh …')` 为 false
- 后绿: 同一命令 -> pass；`node --test tests/checks/backlog/*.test.mjs` 27 pass
- 变异: `pnpm backlog:prove-red BUG-116-evidence-fence-truncation`（反向补丁见下）

```diff
diff --git b/tools/backlog/card.mjs a/tools/backlog/card.mjs
index a448092..8a88dcb 100644
--- b/tools/backlog/card.mjs
+++ a/tools/backlog/card.mjs
@@ -459,12 +459,7 @@ export function permanentRegression(text) {
 export function redGreenEvidence(text) {
   const body = section(text, '红绿证据');
   if (body === null) return null;
-  // The closing fence is a line of its own: a patch may quote a code fence
-  // (` ```sh ` in context, `-```sh` as a change) and must not be truncated there.
-  // The opener may be longer than three backticks (the Markdown escape) and the
-  // close must use the same run length; trailing spaces after either are fine.
-  const fence = body.match(/(^|\n)(`{3,})diff[ \t]*\r?\n([\s\S]*?)\r?\n\2[ \t]*(?:\r?\n|$)/);
-  const patch = fence?.[3]?.trim() ?? '';
+  const patch = body.match(/```diff\r?\n([\s\S]*?)```/)?.[1]?.trim() ?? '';
   return {
     firstRed: field(body, '先红'),
     green: field(body, '后绿'),
```

## 修复关联

fixed by `evidence-fence-parse`；落地 `tools/backlog/card.mjs` 的 `redGreenEvidence`（闭合围栏必须是自成一行，可带行尾空白），回归在 `tests/checks/backlog/prove-red.test.mjs`。同类位置：红绿证据的 section 边界不变；`prove-red` 的既有卡解析不变。这个修复同时解锁了 `install-guidance`（BUG-108）的 README 反向补丁。
