---
status: 调查中
opened: 2026-12-14
severity: P2
fix: none
family: none
---

# BUG-772: The shell fence denies its own allowlisted read-only and copy-out spellings

## 症状

同一语义的两种写法，一种允许、一种拒绝：

~~~text
git diff human/ANSWERS.json          -> ALLOW
git -C . diff human/ANSWERS.json     -> DENY BIZSIM_HITL_SHELL_WRITE_DENIED
cp human/ANSWERS.json work/          -> ALLOW
cp -t work human/ANSWERS.json        -> DENY（GNU: 源不变，只是拷出）
cd human && cat ANSWERS.json         -> DENY（纯读）
~~~

`cp -t` 在本机 BSD 上不可用，但 `git -C` 的误判是平台无关的。

## 根因

`READ_ONLY_GIT` 取第一个非 `-` token 作为 subcommand，`-C` 的目录值被当成 subcommand；`copyVerdict` 把最后一个非 flag operand 当 destination，没有排除 `-t/--target-directory` 的值；`cd human` 后 `cat ANSWERS.json` 仍被 statement 的 `human/` 提及判为保护目录写入。边界：真正的写（`cp /tmp/x human/ANSWERS.json`、`rm`、`sed -i`）必须仍拒绝。

## 复现

~~~sh
node --import tsx/esm -e "
import { answersWriteDecision } from './packages/bizsim-pack/src/hitl/egress.ts';
const run = process.argv[1];
for (const c of ['git -C . diff human/ANSWERS.json','cp -t work human/ANSWERS.json','cd human && cat ANSWERS.json','git diff human/ANSWERS.json'])
  console.log(c, '->', answersWriteDecision(run,'bash',{command:c})?.info.code ?? 'ALLOW');
" <case>
~~~

## 本该红的检查

gate-space：围栏自己的只读/copy-out allowlist 没有回归用例；BUG-732/733/734 的测试聚焦拒绝面。

## 修复编组

- 编组: solo
- 不并组: BUG-752/762（真正的写绕过）

## 修好判据

- 永久回归: `tests/hitl/egress.spec.ts` :: `git -C, cp -t, and cd-then-read keep protected reads allowed`
- 边界: 所有已拒绝的写形态保持拒绝；`cp human/ANSWERS.json work/` 仍允许。

## 修复关联

`packages/bizsim-pack/src/hitl/egress.ts`（`READ_ONLY_GIT`/`copyVerdict`/`statementHead`）、`packages/bizsim-pack/src/lib/shell.ts`、`tests/hitl/egress.spec.ts`。
