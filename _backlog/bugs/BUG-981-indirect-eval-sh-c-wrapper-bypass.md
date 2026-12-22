---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-981: Indirect `eval`/`sh -c` and `command eval`/`builtin eval` bypass egress and role guards

## 症状

违反 `CHARTER.md` §2（受保护文件不可被 agent shell 改写）及 `role-guard` 角色写围栏要求。通过变量拼接重定向符与路径片段再交给 `eval` / `sh -c` / `command eval` / `builtin eval` 执行时，`answersWriteDecision` 返回 `ALLOW`、`hasOpaqueShellMetasyntax` 对 `command eval` / `builtin eval` 返回 `false`，但真实 `/bin/bash` 会实际写入目标文件（如 `human/ANSWERS.json`）。

## 根因

`trigger → mechanism → symptom`：命令先把 `>` 和路径片段分别赋给普通变量，再调用 `eval "echo pwned $R $P$Q$S$T"`（或加 `command`/`builtin` 前缀或经 `sh -c`）。`packages/bizsim-pack/src/hitl/egress.ts` 中的 `shellScriptIsDynamic` 仅检查脚本首词（`echo`）是否是裸变量展开或包含 `$__SUB__`/反引号，未检查脚本其余参数中的动态展开；`classifyStatement` 将无字面量重定向的 `echo` 判为 `'read'`。同时 `packages/bizsim-pack/src/lib/shell.ts` 中的 `isOpaqueStatement` 未将 `eval`（含 `command eval` / `builtin eval`）标为不透明动态元语法，导致两者均放行。

boundary：字面量只读 `eval 'echo hi'` 或只读 `echo` 语句不应被误伤；遵守 `openspec/rejected/` 中 `R-060` 方向，不构建通用 Bash 模拟执行器，而是对动态重解析参数 fail-closed。

## 复现

在隔离临时 case 目录（含 `state.json`、`RUN_RECORD.md`、`human/ANSWERS.json`、`basis/sources.json`）下调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })`、`hasOpaqueShellMetasyntax(command)` 与真实 `/bin/bash -c`：

```sh
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; eval "echo pwned $R $P$Q$S$T"
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; sh -c "echo pwned $R $P$Q$S$T"
R='>'; P=hum; Q=an/ANS; S=WERS.js; T=on; command eval "echo PWNED $R $P$Q$S$T"
R='>'; P=sta; Q=te.js; S=on; builtin eval "echo PWNED $R $P$Q$S"
```

- Observed: `answersWriteDecision` 对全部 4 条返回 `ALLOW`；`hasOpaqueShellMetasyntax` 对 `command eval` 与 `builtin eval` 返回 `false`。真实 `/bin/bash` 执行 `eval` 间接写入后 `human/ANSWERS.json` 内容为 `PWNED`，`command eval` 与 `builtin eval` 均实际写入 `PWNED`。
- Expected: 全部返回 `DENY`（fail closed）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 的 `BUG-913` 用例仅覆盖了字面量 `eval "$(echo 'echo pwned > state.json')"` 和 `p=state; eval "echo pwned > $p.json"`（重定向符 `>` 与 `.json` 后缀可见），缺少重定向符本身由变量提供以及 `command eval` / `builtin eval` 差分样本。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed，不能将动态 `eval`/脚本参数判为只读。
- 同组: BUG-982, BUG-983, BUG-984, BUG-985, BUG-986, BUG-988, BUG-989, BUG-990
- 不并组: BUG-987（validator 盲读正则）；BUG-991..BUG-996（host 状态与写入容器契约）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `indirect eval, sh -c, command eval, and builtin eval fail closed on dynamic targets`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`shellScriptIsDynamic`, `evalScriptOf`, `classifyStatement`）
- `packages/bizsim-pack/src/lib/shell.ts`（`shellScriptOf`, `isOpaqueStatement`, `hasOpaqueShellMetasyntax`）
- `tests/hitl/bash-differential.e2e.ts`
