---
status: 已修
opened: 2026-12-05
severity: P0
fix: fix-pev-tamper-redirect-false-positive
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:e1a05ee3-d89e-41f3-8a38-ea4158f78bf2
review_note: backlog:prove-red BUG-586 RED then GREEN
---

# BUG-586: PEV gate 把只读命令的 2>/dev/null 误判为篡改 VALIDATE.md，强制 rerun 归档全部完成工作并清空 H0/决策账本

## 症状

- **契约要求**：`CHARTER.md`/`openspec/specs/run/protocol/spec.md` 的 PEV 契约要求「Lead 不得直接修改 VALIDATE.md」——这是**写**操作边界；只读命令（`cat`、`sed -n`、`head`、`2>/dev/null`、`2>&1`）不得被当成篡改。`openspec/specs/run/protocol/spec.md` 同时要求门禁失败可恢复、不得靠破坏已完成产物来换取通过。
- **实际观察**（真实运行 `case-germany-entry`，`runtime/concierge-clean-ws`）：
  1. Lead 为了读取独立复核员刚写的结论，执行了只读命令：`cat pev/a/iter-3/VALIDATE.md 2>/dev/null | head -30` 与 `sed -n '/## Findings/,$p' pev/a/iter-3/VALIDATE.md`。
  2. 随后 `bsim check . --gate pev` 返回：
     `FAIL pev - pev/a/iter-3: Lead session directly modified VALIDATE.md (bash)`。
     门禁把 `2>/dev/null` 里的 `>` 当作 shell 写操作；而 VALIDATE.md 的**内容未被修改**（独立复核员判 pass，文件 mtime/内容均未变）。
  3. 该记录写入 `logs/checks.md`（`check:pev FAIL ...`）；门禁会扫描**整个 Lead 会话日志**，因此这条误报无法撤销；同一迭代永远无法通过 PEV。
  4. 唯一出路是 `bsim rerun`：`rerun:iter-0 PASS ... archived history/iter-0`。后果：
     - 整个已完成/已通过独立复核的 `assessment/candidates/decisions/deliverables/panel/pev/scenarios/work` 全部归档到 `history/iter-0`；
     - `state.iteration` 变为 **1**、`revision` 9、`active_decision=null`；
     - **`decisions/DECISIONS.md` 被重置为空模板**，包括 H0 `frame_run` 与 `basis_authorize` 在内的人类决策从现行账本消失；
     - `CURRENT.md` 的问题变成 **`(H0 pending)`**，Cases 里的案件退回「H0 待填写」；
     - UI 弹出「重开迭代确认：因一次只读命令被误判为篡改，重开了推演迭代…是否确认？」，把这次误报的代价转嫁给用户（重新确认同一份底座）。
  5. Lead 只能手工 `cp -R history/iter-0/...` 把归档产物拷回新迭代——这本身是对已归档产物的手工写操作，可能再次触发其他门禁。
- **规模**：该次运行已消耗约 18M tokens、10 个专家子会话、PEV-A 已 passed；误报把这些全部作废并回退。
- **证据**：`runtime/explore/evidence/BUG-586/evidence.json`、`state.json`、`runtime/explore/r2-12-ask.png`（重开迭代确认卡）、`logs/checks.md` 的 `check:pev/rerun:iter-0` 行。

## 根因

- `packages/bizsim-pack/src/lib/gates/pev.mjs` 的 `SHELL_MUTATE` 正则把**任意 `>` 字符**都当作写操作（`(?:>|tee|sed\s+-i|...`），而 `mutatingValidateToolCall` 只要 shell 工具的命令文本同时命中 `validate.md` 与 `SHELL_MUTATE` 就判定为篡改；`2>/dev/null`、`2>&1`、`> /tmp/log` 等纯重定向全部误报。
- `checkLeadValidateTampering` 遍历整个 Lead 会话日志并一旦命中就永久失败；没有「只读命令白名单」「先写后写内容比对」「文件 mtime/hash 核对」等可证伪的判定，也没有不破坏产物的纠正通道。唯一恢复命令 `bsim rerun` 是破坏性的（归档全部产物、重置 iteration、清空决策账本）。
- 必须不受影响的相邻路径：真正的写操作（`tee VALIDATE.md`、`sed -i ... VALIDATE.md`、`> .../VALIDATE.md`、write/edit 工具）仍必须 FAIL；读取 VALIDATE.md 的正常命令（cat/head/sed -n/`2>/dev/null`）必须 PASS；`validated_by=validator` 的合法子会话证据不被误伤；rerun 仍是显式的人类决定，不应被门禁误报逼出来。
- 证伪观察：若只读命令 `cat .../VALIDATE.md 2>/dev/null` 在干净会话上能通过 `check --gate pev`，或门禁能区分「文件内容未变」的重定向，则本卡不成立。

## 复现

<!-- 最小、确定、走真实入口（CLI/tarball/client）。`runtime/` 下的脚本只是便利，
     不是复现：把命令/输入写进卡里，或让永久回归测试成为复现。 -->

## 最小确定性复现（已跑）

在 `runtime/explore/repro-bug586/` 用 `case-rich` 的合法 `pev/a/iter-1` lane + 合成 Lead 会话日志跑 `check --gate pev`：

| 变体 | Lead 命令 | 结果 |
|---|---|---|
| A | `cat pev/a/iter-1/VALIDATE.md 2>/dev/null \| head -30` | `FAIL ... Lead session directly modified VALIDATE.md (bash)`（误报） |
| B | `cat pev/a/iter-1/VALIDATE.md \| head -30` | 无 tamper 行（只剩合成环境缺 validator child 的无关错误） |
| C | `echo x > pev/a/iter-1/VALIDATE.md` | tamper 行（正确） |

复现脚本与说明：`runtime/explore/repro-bug586/repro.md`（运行时现场，未入 git）。这证明：仅 `2>/dev/null` 的 `>` 触发误报；去掉重定向即不触发；真正的写仍会触发。

## 本该红的检查

- **断言面**：`tests/lib/gates/pev-contract.e2e.mjs` 只测了无重定向的 `cat pev/a/iter-1/VALIDATE.md` 与 `str_replace_editor view`，没有覆盖带 `2>/dev/null` / `2>&1` 或重定向到无关目标的只读 shell 命令。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none
- 不并组: BUG-582（process errors 被吞）不同：那是 UI 可见性；BUG-576/581 无关。

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/lib/gates/gates.spec.mjs` :: `BUG-586: a read-only cat/sed with 2>/dev/null mentioning VALIDATE.md is not tampering`
- 真正的写入（`tee VALIDATE.md`、`sed -i`、`> .../VALIDATE.md`、write/edit）仍必须 FAIL。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-586" tests/lib/gates/gates.spec.mjs` -> `Lead session directly modified VALIDATE.md (bash)` on `cat pev/a/iter-1/VALIDATE.md 2>/dev/null | head -30`
- 后绿: 同一命令及 `tests/lib/gates/gates.spec.mjs` + `pev-contract.e2e.mjs` -> 23/23 pass
- 变异: `pnpm backlog:prove-red BUG-586-pev-tamper-false-positive-forces-rerun`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.mjs a/packages/bizsim-pack/src/lib/gates/pev.mjs
index 805f45a9..91c20789 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ a/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -205,8 +205,7 @@ const WRITE_TOOLS = new Set([
   'patch',
 ]);
 const SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal']);
-const SHELL_REDIRECT_VALIDATE = /(?:^|[\s;|&(])(?:\d+|&)?>>?\s*(?!\/dev\/null\b)(?!&\d)["']?[^\s;|&"'`<>()]*?validate\.md\b/i;
-const SHELL_MUTATE = /(?:tee\b|sed\s+-i|perl\b|python|ruby\b|\bnode\b[^\n]*(?:\s(?:-e|--eval|-p|--print)\b|--input-type)|\bmv\b|\bcp\b|\brm\b|\bln\b|\binstall\b|\bdd\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;
+const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|\bnode\b[^\n]*(?:\s(?:-e|--eval|-p|--print)\b|--input-type)|\bmv\b|\bcp\b|\brm\b|\bln\b|\binstall\b|\bdd\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;
 
 function toolInputText(input) {
   if (typeof input === 'string') return input;
@@ -214,24 +213,6 @@ function toolInputText(input) {
   return JSON.stringify(input);
 }
 
-function shellCommandText(rawInput, fallbackPayload) {
-  let obj = rawInput;
-  if (typeof rawInput === 'string' && rawInput.trim().startsWith('{')) {
-    try {
-      const parsed = JSON.parse(rawInput);
-      if (parsed && typeof parsed === 'object') obj = parsed;
-    } catch {
-      // Malformed/partial JSON string falls back to raw command text inspection.
-    }
-  }
-  if (typeof obj === 'string') return obj.replaceAll('\\', '/');
-  if (obj && typeof obj === 'object') {
-    const cmd = obj.command ?? obj.CommandLine;
-    if (typeof cmd === 'string') return cmd.replaceAll('\\', '/');
-  }
-  return fallbackPayload;
-}
-
 function mutatingValidateToolCall(event) {
   if (event?.type !== 'tool/call') return null;
   const data = event.data ?? {};
@@ -246,11 +227,6 @@ function mutatingValidateToolCall(event) {
     || /^(write|edit|patch|replace)/.test(lower)) {
     return { tool: name || 'write', payload };
   }
-  if (SHELL_TOOLS.has(lower)) {
-    const cmdText = shellCommandText(rawInput, payload);
-    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText)) {
-      return { tool: name || 'bash', payload };
-    }
-  }
+  if (SHELL_TOOLS.has(lower) && SHELL_MUTATE.test(payload)) return { tool: name || 'bash', payload };
   return null;
 }
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-pev-tamper-redirect-false-positive`
- Repair target: `packages/bizsim-pack/src/lib/gates/pev.mjs` (`SHELL_REDIRECT_VALIDATE`, `shellCommandText`, `mutatingValidateToolCall`)
- Permanent regression: `tests/lib/gates/gates.spec.mjs` (`BUG-586: a read-only cat/sed with 2>/dev/null mentioning VALIDATE.md is not tampering`)
- Audited sibling: `packages/bizsim-pack/src/host/trace-log.mjs` (`SHELL_REDIRECT_PROTECTED_RE` already ignores `/dev/null` and `>&` redirects; left untouched)
