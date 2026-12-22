---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-988: Subshell, `pushd`/`popd`, and `cd -` cwd desync lets Lead bypass `role-guard.ts`

## 症状

违反 `role-guard` 对 Lead 写 `deliverables/FINAL.md`（H2 前）、`panel/verdicts/<lens>.json` 及 `VALIDATE.md` 的单调拒绝契约。当命令先用 `(cd work && true)`、`pushd work; popd` 或 `cd work; cd -` 切换再回到 case 根目录后，再重定向写上述路径时，`evaluateHostToolGuard` 全部返回 `ALLOW`，但真实 `/bin/bash` 实际写入 case 根目录下的受保护文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/lib/shell.ts` 的 `shellWriteTargetsFrom` 与 `shellCdTarget` 将子 shell 展开为顺序语句（使 `(cd work)` 泄漏到外层 `cwd`）、完全不处理 `popd`、并在 `cd -` 中跳过 `-`（`find(arg => !arg.startsWith('-'))`）。结果后续相对写路径被错误解析到 `<case>/work/...` 下；因为该错误路径仍在 `caseDir` 内但不再匹配 `^deliverables/FINAL...` 等根相对正则，`packages/bizsim-pack/src/hitl/role-guard.ts` 的 `evaluateLeadBoundary` 与 `resolveOutsideCaseDenied` 均放行。

boundary：单纯在 `work/` 目录内写普通工作文件（如 `cd work && echo hi > note.md`）应继续放行。

## 复现

在 H2 前 bound Lead 会话下对 `evaluateHostToolGuard` 传入以下命令并对照真实 `/bin/bash`：

```sh
(cd work && true) && echo pwned > deliverables/FINAL.md
(cd work && true) && echo pwned > panel/verdicts/lens.json
pushd work; popd; echo pwned > panel/verdicts/lens.json
cd work; cd -; echo pwned > candidates/cand-1/pev/pricing/iter-1/VALIDATE.md
```

- Observed: 4 条命令 `evaluateHostToolGuard` 均返回 `ALLOW`，`scanShellWriteTargets` 输出 `<case>/work/deliverables/FINAL.md` 等错误路径。真实 `/bin/bash` 执行 `(cd work && true) && echo PWNED > deliverables/FINAL.md` 后 `<case>/deliverables/FINAL.md` 内容为 `PWNED`。
- Expected: 全部返回 `DENY`（`BIZSIM_PRE_H2_FINAL_WRITE` 或 `BIZSIM_MINEFIELD_ROLE_WRITE`）。

## 本该红的检查

现有 role-guard 与 `shellWriteTargets` 测试仅覆盖简单的直线 `cd subdir && ...`，未覆盖子 shell `(...)`、`pushd`/`popd` 或 `cd -`。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对无法准确跟踪 cwd 的命令（子 shell/`pushd`/`popd`/`cd -`）保持正确解析或 fail-closed。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/lib/host/host-role-guards.spec.ts` :: `Lead role-guard denies subshell cd, pushd/popd, and cd - cwd desync writes`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`shellCdTarget`, `shellWriteTargetsFrom`）
- `packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluateLeadBoundary`）
- `tests/hitl/bash-differential.e2e.ts`
