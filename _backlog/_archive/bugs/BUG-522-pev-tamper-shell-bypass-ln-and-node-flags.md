---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-run-protocol-and-gate-enforcement
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:580c1447-ce9e-4cde-a1c7-5d504f7cf053
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit beb244a4)
---

# BUG-522: checkPev tamper detection bypassed by node flags and ln/install/dd shell mutations

## 症状

当主会话（Lead）在 DSH 会话日志中通过 `bash` 使用 `ln -sf`（创建指向案内部伪造 pass 文件的符号链接）、`node --input-type=module -e ...`（带额外 flag 的 `node` 命令）、`install` 或 `dd of=...` 篡改 `pev/a/iter-1/VALIDATE.md`（或 `candidates/*/pev/c/iter-*/VALIDATE.md`）时，`checkPev(runDir)` 完全无法检出篡改，返回 `tamper errors: []`。

## 根因

`mutatingValidateToolCall`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）中的 `SHELL_MUTATE` 正则仅覆盖 `node\s+-e`（不匹配 `node --input-type=module -e` 或其他 flag 在 `-e` 之前的调用）以及有限几个文件命令（遗漏 `ln`、`install`、`dd`），且 `payload.includes('VALIDATE.md')` 为大小写敏感子串匹配。在 macOS 默认大小写不敏感文件系统或配合 `ln -sf` 指向案内部文件（`G18` 允许案内部软链）时，`checkPev` 彻底漏检。

- Boundary：只读查看命令（如 `cat pev/a/iter-1/VALIDATE.md`、`str_replace_editor(command='view')`）与独立 `validator` 子代理写入仍须放行。
- Falsification：若 Lead 日志中出现上述 `ln -sf` 或 `node --input-type=module -e` 写入 `VALIDATE.md` 后，`checkPev` 明确报出 `Lead session directly modified VALIDATE.md`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPev } from "./packages/bizsim-pack/src/lib/gates/pev.mjs";
const tmp = fs.mkdtempSync("/tmp/bug522-");
const r = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.session_id = "session-tamp-2"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
const fakeHome = path.join(tmp, "home"); fs.mkdirSync(path.join(fakeHome, "sessions"), { recursive: true });
fs.writeFileSync(path.join(fakeHome, "sessions/session-tamp-2.jsonl"), [
  JSON.stringify({ type: "session/start", data: { id: "session-tamp-2", cwd: path.join(tmp, "ws"), agentPreset: "lead" } }),
  JSON.stringify({ type: "tool/call", data: { tool: "bash", args: { command: "ln -sf /tmp/pass.md pev/a/iter-1/VALIDATE.md" } } }),
  JSON.stringify({ type: "tool/call", data: { tool: "bash", args: { command: "node --input-type=module -e \"fs.writeFileSync(\x27pev/a/iter-1/VALIDATE.md\x27,\x27pass\x27)\"" } } }),
].join("\n") + "\n");
fs.mkdirSync(path.join(r, "pev/a/iter-1"), { recursive: true });
fs.writeFileSync(path.join(r, "pev/a/iter-1/PLAN.md"), "# Plan\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-1 | c | e | p |\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/EXECUTE.md"), "# Execute\n\n- ok\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/VALIDATE.md"), "# Validate\n\nvalidation_verdict: pass\n\n## Hook results\n\n| hook_id | result | evidence |\n|---|---|---|\n| H-1 | pass | ok |\n\n## Findings\n\n| finding_id | severity |\n|---|---|\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/DISPOSITION.md"), "# Disposition\n\n## Next\n\ndone\n");
process.env.DSH_HOME = fakeHome;
console.log("tamper errors:", checkPev(r).errors.filter((e) => /tamper/i.test(e)));
delete process.env.DSH_HOME;
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`tamper errors: []`。

## 本该红的检查

`tests/lib/gates/pev-contract.e2e.mjs` 仅测试了 `bash` 下的 `echo >`、`str_replace_editor` 与 `pwsh`，未覆盖 `ln -sf`、`install`、`dd` 及带前置参数的 `node --input-type=module -e`。

## 修复编组

- 编组: cluster (fix-run-protocol-and-gate-enforcement)
- 共同契约: `bsim` 运行协议与门禁执行层（`lifecycle.mjs`, `agent-pack.mjs`, `check.mjs`, `gates/pev.mjs`, `gates/final.mjs`, `ledger.mjs`, `decisions.mjs`）必须按声明契约严格失败闭合，消除门禁绕过与状态死锁。
- 同组: BUG-528-advance-schema-downgrade-bypass, BUG-522-pev-tamper-shell-bypass-ln-and-node-flags, BUG-530-ledger-cell-backslash-pipe-corrupts-g11, BUG-532-final-gate-skips-missing-or-malformed-brief-digest, BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/gates/pev-contract.e2e.mjs :: checkPev catches ln install dd and node flag shell tampering on VALIDATE
- Boundary: read-only shell commands like cat VALIDATE.md and validator subagent writes continue to pass

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="checkPev catches ln install dd and node flag shell tampering on VALIDATE" tests/lib/gates/pev-contract.e2e.mjs` -> AssertionError: expected tamper rejection (got true !== false)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-522-pev-tamper-shell-bypass-ln-and-node-flags`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -205,7 +205,7 @@ const WRITE_TOOLS = new Set([
   'patch',
 ]);
 const SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal']);
-const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|\bnode\b[^\n]*(?:\s(?:-e|--eval|-p|--print)\b|--input-type)|\bmv\b|\bcp\b|\brm\b|\bln\b|\binstall\b|\bdd\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;
+const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|node\s+-e|\bmv\b|\bcp\b|\brm\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;
 
 function toolInputText(input) {
   if (typeof input === 'string') return input;
@@ -221,7 +221,7 @@ function mutatingValidateToolCall(event) {
   const lower = name.toLowerCase();
   const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args;
   const payload = toolInputText(rawInput).replaceAll('\\', '/');
-  if (!/validate\.md/i.test(payload)) return null;
+  if (!payload.includes('VALIDATE.md')) return null;
   if ((lower === 'str_replace_editor' && rawInput?.command !== 'view')
     || WRITE_TOOLS.has(lower)
     || /^(write|edit|patch|replace)/.test(lower)) {
@@ -257,10 +257,10 @@ function checkLeadValidateTampering(cache, rel, errors) {
     }
     return;
   }
-  const validateLower = `${rel}/VALIDATE.md`.replaceAll('\\', '/').toLowerCase();
+  const validateRel = `${rel}/VALIDATE.md`.replaceAll('\\', '/');
   let matchedTool = null;
   for (const call of cache.mutatingCalls) {
-    if (call.payload.toLowerCase().includes(validateLower)) matchedTool = call.tool;
+    if (call.payload.includes(validateRel)) matchedTool = call.tool;
   }
   if (matchedTool) {
     errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`);
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-run-protocol-and-gate-enforcement/proposal.md`
- `packages/bizsim-pack/src/lib/gates/pev.mjs` (`SHELL_MUTATE`, `mutatingValidateToolCall`, `checkLeadValidateTampering`)
- `tests/lib/gates/pev-contract.e2e.mjs`
