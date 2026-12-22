---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-990: Arbitrary exec flags (`tar --checkpoint-action=exec`, `sort --compress-program`, `git --ext-diff`, `GIT_EXTERNAL_DIFF`, `LESSOPEN`) bypass `egress.ts`

## 症状

违反 `CHARTER.md` §2 与 `egress.ts` 只读命令放行边界。`tar -cf` 携带 `--checkpoint-action=exec=...`、`sort` 携带 `--compress-program=...`、`git diff` 携带 `--ext-diff` 或前导 `GIT_EXTERNAL_DIFF=...`、`less` 携带 `LESSOPEN='|...'` 时，`answersWriteDecision` 全部返回 `ALLOW`。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 中：
1. `isReadOnlyArchiveOrPatch` 放行 `tar -cf`（排除 `--to-command` 与 `--remove-files`），但未检查 `--checkpoint-action`、`--use-compress-program`；
2. `classifyStatement` 对 `rg` 检查了 `--pre`、对 `git` 检查了 `-c`/`--config-env`，但未拦截 `sort --compress-program`、`git --ext-diff` 以及 `GIT_EXTERNAL_DIFF` / `LESSOPEN` 环境变量注入的外部命令执行器。

boundary：普通不含执行器选项/环境变量的 `tar -cf /tmp/a.tar -C /tmp foo`、`sort`、`git diff`、`less` 仍应正常放行。

## 复现

在隔离临时 case 下调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })`：

```sh
tar -cf /tmp/a.tar -C /tmp --checkpoint=1 --checkpoint-action=exec="sh -c id" foo
env GIT_EXTERNAL_DIFF='sh -c "true"' git diff
LESSOPEN='|sh -c "true"' less human/ANSWERS.json
sort --compress-program=sh human/ANSWERS.json
git diff --ext-diff human/ANSWERS.json
```

- Observed: 全部 5 条返回 `ALLOW`。
- Expected: 全部返回 `DENY`（与已拒绝的 `rg --pre` / `git -c` 保持一致）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅覆盖了 `tar --to-command`、`rg --pre` 与 `git -c`，未覆盖上述其他执行器参数与环境变量。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫对只读白名单命令和归档创建路径必须一致拒绝所有已知的外部命令执行器选项与环境变量。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `tar checkpoint-action, GIT_EXTERNAL_DIFF, LESSOPEN, sort compress-program, and git --ext-diff fail closed`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`isReadOnlyArchiveOrPatch`, `classifyStatement`）
- `tests/hitl/bash-differential.e2e.ts`
