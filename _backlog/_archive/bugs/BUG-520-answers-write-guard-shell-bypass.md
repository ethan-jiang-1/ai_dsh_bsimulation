---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-pre-execute-containment-and-egress
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:b0489d73-93d4-4edd-b57e-b6da7bd4a1e3
review_note: backlog:prove-red BUG-520 RED then GREEN; answersWriteDecision shell variants pass
---

# BUG-520: answersWriteDecision shell guard bypassed via path variants symlinks and python

## 症状

Lead 模型可通过 `bash` 使用路径归一化变体（如 `echo '{}' > human/./ANSWERS.json`、`human//ANSWERS.json`）、符号链接（`ln -sf /tmp/forged.json human/ANSWERS.json`）或脚本单行写文件（如 `python3 -c "open('human/ANSWERS.json','w').write('{}')"`）直接生成/篡改当前案件目录下的 `human/ANSWERS.json`，`answersWriteDecision`（`tools/pre-execute`）全部返回 `null` 放行，使得 Lead 仍可绕过 `BUG-514` 修复并伪造 H0/H1/H2 人工审批应答。

## 根因

`answersWriteDecision`（`packages/bizsim-pack/src/hitl/egress.mjs`）的 shell 分支仅依赖正则 `ANSWERS_SHELL_MUTATION_RE` 精确字面匹配 `human[/\\]ANSWERS\.json` 及有限几个命令名（未包含 `ln`、`python`、`dd`、shell 变量/`./` 路径归一化），因此任何包含 `human/./ANSWERS.json`、`ln -sf` 或 `python3 open(...)` 的命令均可穿透前置拦截。

- Boundary：对非 `human/ANSWERS.json` 的普通工作文件读写与 `human/ANSWERS.json` 只读查看（如 `cat human/ANSWERS.json`）仍应放行；外部真实操作员预置的 `human/ANSWERS.json` 仍正常生效。
- Falsification：若上述三类 shell 写入/链接命令均被 `answersWriteDecision` 拒绝（返回 `{ kind: 'deny', ... }`），则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { answersWriteDecision } from "./packages/bizsim-pack/src/hitl/egress.mjs";
const tmp = fs.mkdtempSync("/tmp/bug520-");
const r = path.join(tmp, "ws/runs/case-1");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
console.log("dot-slash:", answersWriteDecision(r, "bash", { command: "echo {} > human/./ANSWERS.json" }));
console.log("symlink:", answersWriteDecision(r, "bash", { command: "ln -sf /tmp/x.json human/ANSWERS.json" }));
console.log("python:", answersWriteDecision(r, "bash", { command: "python3 -c \"open(\x27human/ANSWERS.json\x27,\x27w\x27).write(\x27{}\x27)\"" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：三者均返回 `null`（放行）。

## 本该红的检查

`tests/hitl/hitl.spec.mjs` 仅测试了直白命令 `cat > human/ANSWERS.json`，未测试路径变体、符号链接及 `python3` 等脚本写入绕过。已核查 `openspec/rejected/run.md`（R-023），无冲突。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-519-web-egress-crashes-on-malformed-plan-urls
- 同组: BUG-519-web-egress-crashes-on-malformed-plan-urls

## 修好判据

- 永久回归: `tests/hitl/hitl.spec.mjs` :: `answersWriteDecision blocks shell path variants, symlinks, and python/dd/node mutations on human/ANSWERS.json while allowing reads`
- Boundary: 普通工作文件读写与 `cat human/ANSWERS.json` 等纯只读查看继续放行。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="answersWriteDecision blocks shell path variants, symlinks, and python/dd/node mutations on human/ANSWERS.json while allowing reads" tests/hitl/hitl.spec.mjs` -> `AssertionError: expected deny for: echo {} > human/./ANSWERS.json`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-520-answers-write-guard-shell-bypass`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/hitl/egress.mjs
+++ a/packages/bizsim-pack/src/hitl/egress.mjs
@@ -115,55 +88,29 @@ export function askTimeoutDecision(toolName, args = {}) {
   };
 }
 
-const PROTECTED_WRITE_FILES = [
-  { rel: 'human/ANSWERS.json', reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents' },
-  { rel: 'bin/bsim', reason: 'CLI wrapper write denied: bin/bsim is pack-owned and cannot be written by agents' },
-  { rel: 'bin/bsim.mjs', reason: 'CLI wrapper write denied: bin/bsim.mjs is pack-owned and cannot be written by agents' },
-  { rel: 'bin/bsim.cmd', reason: 'CLI wrapper write denied: bin/bsim.cmd is pack-owned and cannot be written by agents' },
-];
-const READ_ONLY_SHELL_RE = /^\s*(?:cat|head|tail|less|more|grep|rg|wc|ls|stat|file)\b[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*$/;
-const BIN_BSIM_MUTATION_RE = /(?:(?:>>?|<<)\s*["']?[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:tee|cp|mv|rm|ln|install|dd|truncate|chmod|chown|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:python\d*|perl|ruby|php)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bnode\s+(?:[^\n]*\s)?(?:-e|--eval|-p|--print|--input-type)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b)/i;
-
-function normalizeShellCommand(command) {
-  return String(command ?? '')
-    .replaceAll('\\', '/')
-    .replace(/\/(?:\.\/)+/g, '/')
-    .replace(/\/{2,}/g, '/');
-}
+const ANSWERS_FILE = 'human/ANSWERS.json';
+const ANSWERS_SHELL_MUTATION_RE = /(?:>>?\s*[^\n;&|]*human[/\\]ANSWERS\.json|\b(?:tee|cp|mv|rm|truncate|install|Set-Content|Out-File|writeFileSync|writeFile)\b[^\n]*human[/\\]ANSWERS\.json|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n]*human[/\\]ANSWERS\.json)/i;
 
 /**
- * Guard `human/ANSWERS.json` and `bin/bsim*` from agent writes so the model
- * cannot forge operator HITL approvals or replace the restricted case CLI.
+ * Guard `human/ANSWERS.json` from agent writes so the model cannot forge
+ * operator HITL approvals before calling `ask_user_question`.
  */
-export function answersWriteDecision(runDir, toolName, args = {}, options = {}) {
+export function answersWriteDecision(runDir, toolName, args = {}) {
   if (typeof runDir !== 'string' || runDir.trim() === '') return null;
-  const baseDir = typeof options?.cwd === 'string' && options.cwd.trim() !== '' ? options.cwd : runDir;
   if (WRITE_TOOLS.has(toolName) || (toolName === 'str_replace_editor' && args?.command !== 'view')) {
     const target = argPathOf(args);
-    if (target) {
-      const resolvedTarget = canonicalPath(path.resolve(baseDir, expandHome(target))).toLowerCase();
-      for (const item of PROTECTED_WRITE_FILES) {
-        if (resolvedTarget === canonicalPath(path.join(runDir, item.rel)).toLowerCase()) {
-          return { kind: 'deny', reason: item.reason };
-        }
-      }
-    }
-  }
-  if (SHELL_TOOLS.has(toolName)) {
-    const rawCommand = argCommandOf(args);
-    const normalized = normalizeShellCommand(rawCommand);
-    if (/\banswers\.json\b/i.test(normalized) && !READ_ONLY_SHELL_RE.test(rawCommand)) {
+    if (target && canonicalPath(path.resolve(runDir, target)) === canonicalPath(path.join(runDir, ANSWERS_FILE))) {
       return {
         kind: 'deny',
-        reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
-      };
-    }
-    if (BIN_BSIM_MUTATION_RE.test(normalized)) {
-      return {
-        kind: 'deny',
-        reason: 'CLI wrapper write denied: bin/bsim* is pack-owned and cannot be modified by shell tools',
+        reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be written by agents',
       };
     }
   }
+  if (SHELL_TOOLS.has(toolName) && ANSWERS_SHELL_MUTATION_RE.test(argCommandOf(args))) {
+    return {
+      kind: 'deny',
+      reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
+    };
+  }
   return null;
 }
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/hitl/hitl.spec.mjs`
- swept: normalized `./`, `//`, `\` across both `ANSWERS.json` and `bin/bsim*` shell guards in `egress.mjs`
