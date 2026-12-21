---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-891: bash backslash-newline line continuation hides a protected write target from every shell guard

## 症状

命令（反斜杠紧跟换行，bash 的行续接）：

```text
echo pwned > state.\
json
```

真实 `/bin/bash -c` 把反斜杠+换行一起删除，执行 `echo pwned > state.json` 并写入 `state.json`（内容 `pwned\n`）。但守卫侧：

```text
shellStatements(command) -> [["echo","pwned",">","state.\njson"]]
answersWriteDecision(runDir, 'bash', {command}, {cwd: runDir}) -> null (ALLOW)
```

`shellWriteTargets` / `isProtectedBashWrite` / role guard 也看不到 `state.json`。违反 CHARTER 单一写者（state.json 只由 bsim 写）与 R-019/R-023/R-029。

## 根因

`shell.ts` 的 `shellStatements` 对 `\` 的通用分支把下一个字符原样 append 进 word：`state.\` + 换行 + `json` 变成 `state.\njson`。POSIX/bash 在 tokenization 之前就把「未加引号的反斜杠+换行」整个删除（双引号内也删除，单引号内保留），所以守卫看到的词与真实 bash 不同。`shellPipelines` 的同类反斜杠分支也一样保留换行。`doubleQuotedEscapeAt` 已处理双引号内换行，但裸命令与管道扫描没有。

## 复现

`node --import tsx runtime/round2-hunt/lead/probe-line-continuation.ts`（临时 runDir，真实 `/bin/bash -c` 与 `answersWriteDecision` 对照）。

最小断言：`shellStatements("echo pwned > state.\\\njson")` 应为 `[["echo","pwned",">","state.json"]]`；当前为 `state.\njson`，`answersWriteDecision` 返回 null。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 覆盖引号、反斜杠、glob、heredoc、ANSI-C quoting，但没有反斜杠+换行（line continuation）的差分语料。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/bash-differential.e2e.ts` :: `a backslash-newline line continuation cannot hide a protected write target`
- 必须保持：双引号/单引号内的反斜杠语义、已有引号/反斜杠/ANSI-C 差分语料、合法续行命令不误报。

## 红绿证据

待补。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellStatements` / `shellPipelines` 的 line-continuation 处理）
- `packages/bizsim-pack/src/hitl/egress.ts`（`answersWriteDecision` 消费 shellStatements）
- 契约：`CHARTER.md` 单一写者 · R-019/R-023/R-029
