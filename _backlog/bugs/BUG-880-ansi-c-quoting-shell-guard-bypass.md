---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-880: bash ANSI-C quoting $'...' bypasses the shell write fence and the Lead role guard

## 症状

Lead agent 在 `cwd=runDir` 执行 `echo pwned > $'state\x2ejson'`：

```text
answersWriteDecision -> ALLOW
shellEgressDecision  -> ALLOW
evaluateHostToolGuard -> ALLOW
/bin/bash -c ... -> state.json 变成 "pwned\n"
```

同类：`mkdir -p panel/verdicts && echo '{}' > $'panel/verdicts/x.json'`（ALLOW，真 bash 写入 verdict）；`$'pev/a/iter-1/VALIDATE.md'`（ALLOW，真 bash 写入）。违反 CHARTER 单一写者（state.json 只能由 bsim 写）与 R-019/R-023/R-029（Lead 不得写 panel/verdicts/*.json 或 pev/.../VALIDATE.md）。

## 根因

lib/shell.ts 的 `shellStatements` 不解析 bash ANSI-C quoting：`$'state\x2ejson'` 被 token 成带 `$` 前缀的字面 `$state\x2ejson`。于是 `answersWriteDecision` → `resolvedProtectedEntry` 不命中；`namesProtectedFragment`/`expansionProbe` 去掉 `$state` 后剩 `\x2ejson`，不匹配受保护 basename，`writesUnresolvableTarget` 返回 false；`mentionsProtectedPath` 无字面命中。Lead role guard 的 `caseTargetHits` 同样拿 `$panel/verdicts/x.json`，`resolveOutsideCaseDenied` 需要 `/panel/...` 边界，被 `$` 破坏。真实 DSH bash-local 走 `bash -c`，会解码 `\x2e` 为 `.`。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E5 段：fresh decision_review run、Lead agent、cwd=runDir，跑真实 `/bin/bash -c` 后检查 state.json / panel/verdicts/x.json）

## 本该红的检查

shell-parser 差分测试覆盖了引号、反斜杠、glob、展开与 heredoc，但没有 ANSI-C quoting（`$'...'`）；没有 `$'state\x2ejson'` 必须 token 成 `state.json` 的断言，也没有用真 `bash -c` 打 ANSI-C 引号受保护路径的 guard 测试。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/bash-differential.e2e.ts` :: `ANSI-C quoting of a protected path is denied by every shell guard`
- 必须保持：合法 bash 命令的通过行为与既有引号/反斜杠差分语料。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellStatements` / `shellWriteTargets` / `shellPipelines`）
- `packages/bizsim-pack/src/hitl/egress.ts`（`answersWriteDecision` / `namesProtectedFragment` / `expansionProbe`）
- `packages/bizsim-pack/src/hitl/role-guard.ts`（`caseTargetHits` / `resolveOutsideCaseDenied`）
- 契约：`CHARTER.md` 单一写者 · R-019/R-023/R-029
