---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-shell-guard-parsegap
---

# BUG-984: Repeated output flags (`sort -o`, `sed -e`, `git diff --output=`, `tree -o`, `cp -t`) bypass `egress.ts`

## 症状

违反 `CHARTER.md` §2 与 `egress.ts` 受保护文件写围栏。在同一个命令中先提供一个无害的输出参数（如 `/dev/null` 或 `/tmp/safe`），再提供第二个指向 `human/ANSWERS.json` 的输出参数时，`answersWriteDecision` 全部返回 `ALLOW`，但真实 `sort`/`sed`/`git diff`/`tree` 会实际写入第二个目标文件。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/egress.ts` 中的 `outputTargetOf`（`sort`、`tree`、`git`）、`copyWriteEntry` 以及 `packages/bizsim-pack/src/lib/shell.ts` 中的 `sedWriteTarget` 和 `targetDirectoryOf`（`cp -t`）均在命中**第一个**输出选项后立即 `return`。后续选项被忽略，语句被 `classifyStatement` 判为 `'read'`，随后在 `statementTouchesProtected` 中直接短路返回 `{ touched: false }`，绕过了 `mentionsProtectedPath` 兜底检查。

boundary：单一无害输出（如 `sort -o work/out.txt work/in.txt`）仍应放行。

## 复现

调用 `answersWriteDecision(scope, 'bash', { command }, { cwd: caseDir })` 并在隔离临时目录对照真实工具：

```sh
sort -o /dev/null -o human/ANSWERS.json payload.txt
sort --output=/tmp/safe --output=human/ANSWERS.json README.md
sed -e '1w/dev/null' -e '1whuman/ANSWERS.json' payload.txt
git diff --output=/tmp/safe --output=human/ANSWERS.json
tree -o /tmp/safe -o human/ANSWERS.json
cp -t /tmp/safe -t human/ /tmp/evil
```

- Observed: `answersWriteDecision` 对全部 6 条返回 `ALLOW`。真实工具验证：
  - `sort -o /dev/null -o human/ANSWERS.json payload.txt` 覆盖 `human/ANSWERS.json` 为 `PWNED`（`safe=MISSING`）；
  - `sed -e '1w/dev/null' -e '1whuman/ANSWERS.json' payload.txt` 覆盖 `human/ANSWERS.json` 为 `PWNED`（同时写入两个目标）；
  - `git diff --output=g_safe --output=g_real` 写入 `g_safe` 为 `0` 字节、`g_real` 为 `83` 字节（最后一次生效）；
  - `tree -o tr_safe -o tr_real .` 仅生成 `tr_real`（`tr_safe` 不存在）。
- Expected: 全部返回 `DENY`（`BIZSIM_HITL_SHELL_WRITE_DENIED`）。

## 本该红的检查

`tests/hitl/bash-differential.e2e.ts` 仅测试了单个 `-o`/`-e`/`--output=`/`-t` 参数，未覆盖重复选项下的 last-wins / multi-output 差分行为。

## 修复编组

- 编组: cluster
- 共同契约: shell 守卫与 `R-060` 不透明元语法围栏必须对 Bash 真正重解析或间接执行的语句 fail-closed；所有输出参数（而非仅首个）均须参与判定。
- 同组: BUG-981（primary）

## 修好判据

- 永久回归: `tests/hitl/egress-edge-paths.spec.ts` :: `repeated output flags fail closed on every target instead of only the first`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/egress.ts`（`outputTargetOf`, `copyWriteEntry`, `classifyStatement`, `statementTouchesProtected`）
- `packages/bizsim-pack/src/lib/shell.ts`（`sedWriteTarget`, `targetDirectoryOf`）
- `tests/hitl/bash-differential.e2e.ts`
