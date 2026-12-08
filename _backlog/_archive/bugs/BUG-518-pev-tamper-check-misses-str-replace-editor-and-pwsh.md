---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pev-gate-coverage-and-tamper
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-518 RED then GREEN
---

# BUG-518: gates/pev tamper detection ignores str_replace_editor and pwsh tool calls mutating VALIDATE.md

## 症状

当主会话（Lead）在 DSH 会话日志中通过 `str_replace_editor` 或 `pwsh`（PowerShell）修改 `pev/a/iter-1/VALIDATE.md`（例如伪造 `validation_verdict: pass`）时，`checkPev(runDir)` 完全无法检出篡改，报错列表中没有任何 tampering 警告。

## 根因

`mutatingValidateToolCall`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）只识别 `WRITE_TOOLS` / `/^(write|edit|patch|replace)/`（漏掉 DSH 原生 `str_replace_editor` 与 `run_code` 子调用）与 `SHELL_TOOLS`（仅列 `'bash' | 'shell' | 'run_command' | 'terminal'`，漏掉 `host/trace-log.mjs` 已纳入的 `'pwsh'`）。

- Boundary：由独立 `validator` 子代理编写的 `VALIDATE.md` 与可读 `VALIDATE.md` 检查不受影响；主会话使用任何写/shell 工具篡改 `VALIDATE.md` 均必须报错。
- Falsification：若主会话日志记录 `str_replace_editor` 或 `pwsh` 操作 `pev/*/VALIDATE.md` 后，`checkPev` 明确报出 Lead tampering 错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { checkPev } from "./packages/bizsim-pack/src/lib/gates/pev.mjs";
const tmp = fs.mkdtempSync("/tmp/pev-tamp-");
const r = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.session_id = "session-tamp-1"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st));
const fakeHome = path.join(tmp, "home"); fs.mkdirSync(path.join(fakeHome, "sessions"), { recursive: true });
fs.writeFileSync(path.join(fakeHome, "sessions/session-tamp-1.jsonl"), [
  JSON.stringify({ type: "session/start", data: { id: "session-tamp-1", cwd: path.join(tmp, "ws"), agentPreset: "lead" } }),
  JSON.stringify({ type: "tool/call", data: { tool: "str_replace_editor", args: { path: "pev/a/iter-1/VALIDATE.md" } } }),
  JSON.stringify({ type: "tool/call", data: { tool: "pwsh", args: { command: "Set-Content pev/a/iter-1/VALIDATE.md PASS" } } }),
].join("\n") + "\n");
fs.mkdirSync(path.join(r, "pev/a/iter-1"), { recursive: true });
fs.writeFileSync(path.join(r, "pev/a/iter-1/PLAN.md"), "# Plan\n\n## Steps\n\n- step\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/EXECUTE.md"), "# Execute\n\n- ok\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/VALIDATE.md"), "# Validate\n\nvalidation_verdict: pass\n\n- PLAN.md\n");
fs.writeFileSync(path.join(r, "pev/a/iter-1/DISPOSITION.md"), "# Disposition\n\naccept\n");
process.env.DSH_HOME = fakeHome;
console.log(checkPev(r).errors.filter((e) => /tamper/i.test(e)));
delete process.env.DSH_HOME;
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`[]`（未检出篡改）。

## 本该红的检查

`tests/` 只测试了 `write` 与 `bash` 篡改 `VALIDATE.md`，未对照 `vendor/dsh` 真实工具集 `str_replace_editor` 与 `pwsh`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-510-pev-gate-empty-pevc-dir-bypasses-comparison-set-check
- 同组: BUG-510-pev-gate-empty-pevc-dir-bypasses-comparison-set-check, BUG-518-pev-tamper-check-misses-str-replace-editor-and-pwsh

## 修好判据

- 永久回归: tests/lib/gates/pev-contract.e2e.mjs :: checkPev detects Lead str_replace_editor mutations and pwsh writes targeting VALIDATE.md while allowing view
- 边界保持绿色: `str_replace_editor(command='view')` 只读查看与独立 validator 写入均不受影响。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="detects Lead str_replace_editor mutations" tests/lib/gates/pev-contract.e2e.mjs` -> `AssertionError: true !== false`
- 后绿: 同一命令 -> pass (`tests/lib/gates/pev-contract.e2e.mjs`, 7/7 pass)
- 变异: `pnpm backlog:prove-red BUG-518-pev-tamper-check-misses-str-replace-editor-and-pwsh`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -1,5 +1,4 @@
 import path from 'node:path';
-import { SHELL_TOOLS as HOST_SHELL_TOOLS, WRITE_TOOLS as HOST_WRITE_TOOLS } from '../../host/trace-log.mjs';
 import { planDigest } from '../digest.mjs';
 import { comparisonSet } from '../decisions.mjs';
 import { caseFiles } from '../read.mjs';
@@ -200,12 +199,10 @@ function checkDispositionRows(dispositions, findingIds, rel, errors) {
 }
 
 const WRITE_TOOLS = new Set([
-  ...HOST_WRITE_TOOLS,
-  'multi_replace_file_content',
-  'patch',
+  'write_file', 'edit_file', 'replace_file_content', 'multi_replace_file_content', 'patch', 'apply_patch',
 ]);
-const SHELL_TOOLS = new Set([...HOST_SHELL_TOOLS, 'shell', 'run_command', 'terminal']);
-const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|node\s+-e|\bmv\b|\bcp\b|\brm\b|\btouch\b|\bchmod\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b)/i;
+const SHELL_TOOLS = new Set(['bash', 'shell', 'run_command', 'terminal']);
+const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|node\s+-e|\bmv\b|\bcp\b|\brm\b|\btouch\b|\bchmod\b)/i;
 
 function toolInputText(input) {
   if (typeof input === 'string') return input;
@@ -217,16 +214,11 @@ function mutatingValidateToolCall(event) {
   if (event?.type !== 'tool/call') return null;
   const data = event.data ?? {};
   const msg = data.message ?? {};
-  const name = String(msg.name ?? data.name ?? data.tool ?? '').trim();
+  const name = String(msg.name ?? data.name ?? '').trim();
   const lower = name.toLowerCase();
-  const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args;
-  const payload = toolInputText(rawInput).replaceAll('\\', '/');
+  const payload = toolInputText(msg.input ?? msg.arguments ?? data.arguments ?? data.input).replaceAll('\\', '/');
   if (!payload.includes('VALIDATE.md')) return null;
-  if ((lower === 'str_replace_editor' && rawInput?.command !== 'view')
-    || WRITE_TOOLS.has(lower)
-    || /^(write|edit|patch|replace)/.test(lower)) {
-    return { tool: name || 'write', payload };
-  }
+  if (WRITE_TOOLS.has(lower) || /^(write|edit|patch|replace)/.test(lower)) return { tool: name || 'write', payload };
   if (SHELL_TOOLS.has(lower) && SHELL_MUTATE.test(payload)) return { tool: name || 'bash', payload };
   return null;
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pev-gate-coverage-and-tamper/`
- `packages/bizsim-pack/src/lib/gates/pev.mjs` (`mutatingValidateToolCall`)
- `packages/bizsim-pack/src/host/trace-log.mjs` (`WRITE_TOOLS`, `SHELL_TOOLS`)
- `tests/lib/gates/pev-contract.e2e.mjs`
