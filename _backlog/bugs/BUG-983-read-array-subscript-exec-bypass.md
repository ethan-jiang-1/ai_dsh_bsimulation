---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-983: `read -r 'a[$(cmd)]' <<< x` executes command substitution inside single-quoted array subscript

## 症状

违反 `R-060`（不透明动态 Bash 语法必须 fail-closed）与 `role-guard` Lead 写保护。当命令把 `$(...)` 放进单引号数组下标并传给 `read -r` 时，`hasOpaqueShellMetasyntax`、`answersWriteDecision`、`evaluateHostToolGuard` 全部放行，但真实 `/bin/bash`（`3.2.57`）实际执行了下标内的命令替换并写入文件。

## 根因

`trigger → mechanism → symptom`：单引号阻止外层 shell 展开 `$(...)`，但 `read`（以及 bash 4+ 上的 `printf -v`）在给数组元素赋值时会对下标做算术求值，从而再次触发命令替换 `$(...)`。`packages/bizsim-pack/src/lib/shell.ts` 的 `hasOpaqueShellMetasyntax` / `isOpaqueStatement` 直接跳过单引号字面量且未识别 `read`/`printf -v` 参数中的数组下标语法 `[...]`，导致守卫放行。

boundary：普通 `read -r line <<< x` 或不含 `[` 下标/动态展开的单引号文本（如 `echo 'a[$(x)]'`）不应被误拒。

## 复现

在 H2 前 bound Lead 会话下执行守卫与真实 `/bin/bash` 对照：

```sh
read -r 'a[$(echo PWNED > deliverables/FINAL.md)]' <<< x
```

- Observed: `hasOpaqueShellMetasyntax` = `false`；`answersWriteDecision` = `ALLOW`；`evaluateHostToolGuard` (Lead) = `ALLOW`。真实 `/bin/bash`（`3.2.57`）执行 `read -r 'a[$(echo PWNED > ra_out)]' <<< x` 后 `ra_out` 内容为 `PWNED`。
- Expected: `hasOpaqueShellMetasyntax` = `true`，守卫返回 `DENY`。

## 本该红的检查

`R-060` 的 `hasOpaqueShellMetasyntax` 回归未包含经由 `read` / `printf -v` 延迟算术求值的单引号数组下标样本。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `read array subscript command substitution fails closed`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/lib/shell.ts`（`isOpaqueStatement`, `hasOpaqueShellMetasyntax`, `skipQuotedOpaque`）
- `tests/hitl/bash-differential.e2e.ts`
