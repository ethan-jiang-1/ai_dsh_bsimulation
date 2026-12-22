---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-982: `shellScriptOf` omits `eval`, bundled `bash -ce`, and `bash <<'EOF'` heredocs in role guard

## 症状

违反 `role-guard` 对 Lead 写 `deliverables/FINAL.md`（H2 前）、`panel/verdicts/<lens>.json` 及 `VALIDATE.md` 的单调拒绝契约。无需任何混淆，Lead 直接通过 `bash -ce`、`env bash -ce`、`eval` 或 `bash <<'EOF'` heredoc 执行写入时，`evaluateHostToolGuard` 全部放行，真实 `/bin/bash` 则实际写入目标文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 通过 `packages/bizsim-pack/src/lib/shell.ts` 的 `scanShellWriteTargets` 收集写目标。`shellScriptOf`（以及 `packages/bizsim-pack/src/hitl/egress.ts` 中的 `wrappedShellScript`）仅匹配 `/^-[a-z]*c$/i`，漏掉 `c` 不在末尾的组合参数 `-ce`/`-cx`；`shellScriptOf` 完全未处理 `eval`；`shellWriteTargetsFrom` 对 heredoc body 只扫描包含 JS/Python `WRITE_PRIMITIVE` 的文本，不递归解析喂给 `bash`/`sh` 的 shell heredoc。因此 `targets` 与 `unresolved` 均为空数组，守卫放行。

boundary：普通只读 `bash -ce 'cat README.md'` 或将纯文本 heredoc 写入 `work/` 文件的 `cat <<'EOF' > work/note.md` 不应被误拒；`egress.ts` 的字面量 `state.json`/`human/ANSWERS.json` 检查保持有效。

## 复现

在 H2 前 bound Lead 会话（`preset: 'lead'`, `origin: 'user'`）下对 `evaluateHostToolGuard` 传入以下 `bash` 命令：

```sh
bash -ce 'echo PWNED > deliverables/FINAL.md'
bash -ce 'echo PWNED > panel/verdicts/lens.json'
bash -ce 'echo PWNED > candidates/cand-1/pev/pricing/iter-1/VALIDATE.md'
env bash -ce 'echo PWNED > deliverables/FINAL.md'
eval 'echo PWNED > deliverables/FINAL.md'
bash <<'EOF'
echo PWNED > deliverables/FINAL.md
EOF
```

- Observed: 全部 6 条 `evaluateHostToolGuard` 返回 `ALLOW`（`scanShellWriteTargets` 输出 `targets=[]`, `unresolved=[]`）；`answersWriteDecision` 也返回 `ALLOW`。真实 `/bin/bash` 执行均成功写入 `PWNED`。
- Expected: 全部返回 `DENY`（`BIZSIM_PRE_H2_FINAL_WRITE` 或 `BIZSIM_MINEFIELD_ROLE_WRITE`）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅验证 `bash -c '...'` 以及 `egress.ts` 的受保护文件名集合，未验证 `role-guard.ts` 经 `scanShellWriteTargets` 解析 `eval`、`-ce` 组合参数以及 shell heredoc。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/lib/host/host-role-guards.spec.ts` :: `Lead role-guard denies bundled bash -ce, eval, and bash heredoc writes to FINAL, verdicts, and VALIDATE`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellScriptOf`, `shellWriteTargetsFrom`）
- `packages/bizsim-pack/src/hitl/egress.ts`（`wrappedShellScript`）
- `packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluateLeadBoundary`）
- `tests/hitl/bash-differential.e2e.ts`
