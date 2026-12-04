---
status: 已落修
opened: 2026-12-04
severity: P0
fix: fix-pre-execute-containment-and-egress
family: none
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
--- a/packages/bizsim-pack/src/hitl/egress.mjs
+++ b/packages/bizsim-pack/src/hitl/egress.mjs
@@ -95,4 +95,5 @@
 const READ_ONLY_SHELL_RE = /^\s*(?:cat|head|tail|less|more|grep|rg|wc|ls|stat|file)\b[^\u0000-\u0008\u000a-\u001f\u007f;&|`$<>]*$/;
+const ANSWERS_SHELL_MUTATION_RE = /(?:>>?\s*[^\n;&|]*human[/\\]ANSWERS\.json|\b(?:tee|cp|mv|rm|truncate|install|Set-Content|Out-File|writeFileSync|writeFile)\b[^\n]*human[/\\]ANSWERS\.json|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n]*human[/\\]ANSWERS\.json)/i;
 const BIN_BSIM_MUTATION_RE = /(?:(?:>>?|<<)\s*["']?[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:tee|cp|mv|rm|ln|install|dd|truncate|chmod|chown|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bsed\s+(?:-[a-zA-Z]*i|--in-place)\b[^\n;&|`]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\b(?:python\d*|perl|ruby|php)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b|\bnode\s+(?:[^\n]*\s)?(?:-e|--eval|-p|--print|--input-type)\b[^\n]*?\bbin\/bsim(?:\.mjs|\.cmd)?\b)/i;
@@ -122,9 +123,9 @@
   if (SHELL_TOOLS.has(toolName)) {
     const rawCommand = argCommandOf(args);
     const normalized = normalizeShellCommand(rawCommand);
-    if (/\banswers\.json\b/i.test(normalized) && !READ_ONLY_SHELL_RE.test(rawCommand)) {
+    if (ANSWERS_SHELL_MUTATION_RE.test(rawCommand)) {
       return {
         kind: 'deny',
         reason: 'HITL write denied: human/ANSWERS.json is human-owned and cannot be modified by shell tools',
       };
     }
```

## 修复关联

- fix change: `fix-pre-execute-containment-and-egress`
- landed: `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/hitl/hitl.spec.mjs`
- swept: normalized `./`, `//`, `\` across both `ANSWERS.json` and `bin/bsim*` shell guards in `egress.mjs`
