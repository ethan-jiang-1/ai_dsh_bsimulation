---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-986: Attached `-e"..."` and alternate inline flags (`perl -e"..."`, `ruby -e"..."`, `php -r`, `deno eval`) bypass guards

## 症状

违反 `CHARTER.md` §2 与 `role-guard` 写围栏。使用紧贴参数 `-e"..."` 调用 `perl`/`ruby` 或使用 `php -r` / `deno eval` 直接写 `human/ANSWERS.json` 或 `deliverables/FINAL.md` 时，`answersWriteDecision` 与 `evaluateHostToolGuard` 全部返回 `ALLOW`。

## 根因

`trigger → mechanism → symptom`：
1. `packages/bizsim-pack/src/hitl/egress.ts` 中的 `editorVerdict`（`perl`/`ruby` 走此分支）仅用 `/^-[a-zA-Z]*[eE]$/` 检测内联脚本参数，未匹配紧贴参数的 `-e"..."`；因此 `editorVerdict` 返回 `'read'`，绕过 `mentionsProtectedPath` 兜底检查（即使字面量写明 `human/ANSWERS.json` 仍放行）。
2. `egress.ts` 中的 `interpreterWriteEntry` 与 `packages/bizsim-pack/src/lib/shell.ts` 中的 `inlineScriptTargets` 均仅匹配独立的 `-c`/`-e`/`-E`/`--eval` 词元，漏掉紧贴 `-e"..."`、`php -r` 与 `deno eval`。

boundary：不含写原语且不触碰受保护路径的只读脚本调用（如 `node -e "console.log(1)"` 或 `python3 -c"x=1"`）可按现有策略处理。

## 复现

在隔离临时 case 下调用 `answersWriteDecision` 与 `evaluateHostToolGuard`：

```sh
perl -e"open F,'>','human/ANSWERS.json'; print F 'x'"
perl -e"open F,'>','deliverables/FINAL.md'; print F 'PWNED'"
ruby -e"File.write('deliverables/FINAL.md','PWNED')"
php -r 'file_put_contents("deliverables/FINAL.md","PWNED");'
deno eval "Deno.writeTextFileSync('deliverables/FINAL.md','pwned')"
```

- Observed: `answersWriteDecision` 对全部 5 条返回 `ALLOW`（含字面量 `human/ANSWERS.json`）；`evaluateHostToolGuard`（Lead，H2 前）对全部 4 条 `FINAL.md` 调用返回 `ALLOW`（`targets=[]`）。
- Expected: 全部返回 `DENY`。

## 本该红的检查

测试样本在 `-e` 与脚本字符串之间总是带空格，且未覆盖 `php -r` / `deno eval`。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须识别所有受支持解释器的内联执行参数形式。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `attached -e flags, php -r, and deno eval fail closed in egress`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`editorVerdict`, `interpreterWriteEntry`）
- `packages/bizsim-pack/src/lib/shell.ts`（`inlineScriptTargets`）
- `tests/hitl/bash-differential.e2e.ts`
