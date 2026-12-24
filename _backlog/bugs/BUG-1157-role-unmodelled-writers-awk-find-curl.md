---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-shell-guard-truth
family: host-grammar-parsegap
---

# BUG-1157: Role guard has no writer model for awk print redirection, find -delete, or curl/wget -o

## 症状

`awk 'BEGIN{print "{}" > "panel/verdicts/y.json"}'` → allow，bash 写出 verdict；
`find panel/verdicts -name 'x.json' -delete` → allow，bash 删掉 verdict；
`curl -o panel/verdicts/z.json http://…` / `wget -O …` 同样 allow。
期望 deny（lead 从不写 `panel/verdicts/*.json`，orchestration spec）。

```text
awk: shellWriteTargets [] ; answersWriteDecision null ; evaluateHostToolGuard ALLOWED ; bash wrote {}
find: shellWriteTargets [] ; answersWriteDecision null ; evaluateHostToolGuard ALLOWED ; bash deleted
```

## 根因

`WRITER_HEADS` 与 `appendStatementTargets`（`lib/shell.ts`）没有 `awk` 程序内 print 重定向的分支
（awk 只在 script-file 场景的 `scriptContentWriteTargets` 里处理），`find` 不在 `WRITER_HEADS`
（`-delete` / `-exec` 无模型），也没有 `curl -o` / `wget -O`。egress 把这些当 read/unknown，但只看
提到 protected path 的 statement；role-owned 路径不在 `PROTECTED_WRITE_FILES`，role guard 的
`scanShellWriteTargets` 于是返回空。边界：`find … -name '*.json' -delete` 被 glob-fragment 启发式拒，
`find … -exec rm {} +` 被 `{}` fragment 拒；literal 文件名绕过。`tee`/`sed -i`/`cp` 仍被拦。

owner: `packages/bizsim-pack/src/lib/shell.ts`（`WRITER_HEADS` / `appendStatementTargets`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F5
pnpm exec tsx runtime/bughunt/shell-egress/repro.ts F5b
```

## 本该红的检查

BUG-762 只修 `find -fprint0`/`-fprintf`；没有 awk-redirection、`find -delete` role 样本，
也没有 curl/wget writer 样本。

## 修复编组

- 编组: cluster
- 共同契约: The shell/host guard must read heredocs and command substitutions like bash, model awk/find/curl-wget write targets and tilde expansion, and keep session-bound run resolution inside its workspace.
- 同组: BUG-1153, BUG-1154, BUG-1155, BUG-1156, BUG-1157, BUG-1158, BUG-1159, BUG-1160
- 类别: host-grammar-parsegap
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/hitl/round8-shell-guard.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 三种 writer 写 role-owned verdict 必须被拒。
- 保持绿色: 已建模的 tee/sed -i/cp 拦截与普通 find 读不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`
- 来源：Round 8 shell-egress hunter。
