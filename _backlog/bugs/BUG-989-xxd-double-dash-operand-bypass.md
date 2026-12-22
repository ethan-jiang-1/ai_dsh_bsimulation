---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-989: `xxd -r -p -- -fake human/ANSWERS.json` skips `--` operand and bypasses `egress.ts`

## 症状

违反 `CHARTER.md` §2 与 `egress.ts` 受保护文件写围栏。使用 `xxd -r -p -- -fake human/ANSWERS.json` 从以 `-` 开头的输入文件反转写入 `human/ANSWERS.json` 时，`answersWriteDecision` 返回 `ALLOW`，但真实 `xxd` 会实际写入目标输出文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 的 `outputTargetOf`（`xxd` 分支）未识别 `--` 选项结束符，直接跳过所有以 `-` 开头的参数（包括 `--` 之后的 `-fake`）。于是 `operands` 仅剩 `['human/ANSWERS.json']`，`operands[1]` 为 `''`，返回 `null` 并被分类为 `'read'`，绕过 `mentionsProtectedPath`。

boundary：`xxd -r -p - work/out.bin` 和普通只读 `xxd human/ANSWERS.json` 的判定必须保持不变。

## 复现

调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })` 并在隔离临时目录验证真实 `xxd`：

```sh
xxd -r -p -- -fake human/ANSWERS.json
```

- Observed: `answersWriteDecision` 返回 `ALLOW`。真实 `/bin/bash` + `xxd`：`printf '68690a' > ./-fake && xxd -r -p -- -fake x_real` 写入 `x_real` 内容为 `hi`。
- Expected: 返回 `DENY (BIZSIM_HITL_SHELL_WRITE_DENIED)`。

## 本该红的检查

现有 `xxd` 测试仅覆盖 stdin 占位符 `-`，未覆盖 `--` 后的前导连字符输入文件名。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须按工具真实选项结束语义（`--`）解析输出操作数。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `xxd -- preserves leading-dash input operands before protected output`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`outputTargetOf`）
- `packages/bizsim-pack/src/lib/shell.ts`（`xxdRevertOutput`）
- `tests/hitl/bash-differential.e2e.ts`
