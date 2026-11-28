---
status: 已修
opened: 2026-11-28
severity: P1
fix: pev-template-headers-and-validate-integrity
review: agent
reviewed: 2026-11-28
reviewer: subagent:5284bcc6-c9d3-4eb0-958a-b54710578525
review_note: backlog:prove-red BUG-316-pev-template-backticks-and-lead-editing-validate RED then GREEN (tests/lib/gates/pev-contract.e2e.mjs :: PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md)
---

# BUG-316: PEV-A PLAN 模板带反引号与门禁冲突，且 Lead 直接改写 VALIDATE.md / 校验期改写 ASSESSMENT.md 未被拦截

## 症状

在 2026-11-28 实跑 `case-overseas-expansion` 的 `logs/checks.md`（L11–18）中，连续出现 **7 次 `check:pev` FAIL**（`07:07:10Z`..`07:09:24Z`），暴露出 PEV 模板与门禁独立性保障的三重问题：

1. **模板自带反引号与 `check:pev` 冲突**：
   - Lead 复制 `pev/a/PLAN.template.md` 写了 `- source_iteration: \`0\`` 与 `- source_basis_digest: \`a35558...\``，随后在 `07:08:37Z` 被 `check:pev` 拒绝：`pev/a/iter-2/PLAN.md source_iteration \`0\` does not match 0`。
2. **Lead 直接绕过独立性规则多次改写 `VALIDATE.md`，但 `check:pev` 与 `check:trace` 均未拦截**：
   - Lead 会话（`<lead-session-id>`）在 `seq 1225`、`1231`、`1249`、`1285`、`1291`、`1315` 共 **6 次**直接用 Python/bash 修改独立校验员写好的 `pev/a/iter-2/VALIDATE.md`（删改表行、修 `pass（空转）`、加 `### §2b` 拆分表格、甚至在 `VALIDATE.md` L38 亲自插入 `## Findings` 表格并附注“本节由 Lead 按校验员正文转录，供 pev 门禁读取”）。
   - 这直接违背了 `reference/OPERATIONS.md` L192（“Do not let the Lead write `VALIDATE.md`”），但之后的 `check:pev`、`advance:reviewed`、`check:trace`、`advance:closed` 全部显示 `PASS`！
3. **校验启动后 Lead 篡改被验产物（`F-013`）**：
   - 在 `07:02:03Z`（`seq 926`）派发 `validator` iter-2 后，Lead 于 `07:02:11Z`（`seq 939`）直接修改了正在被校验的 `assessment/ASSESSMENT.md`（将 `35.4%` 改为 `41.2%`），并通过 `send_message` 通知校验员重读，之后又在 `pass` 后再次修改 `ASSESSMENT.md` 6 处。`PEV-A` 缺乏类似 `PEV-C` `plan_digest` 的被验产物基线指纹校验。
4. **模板/技能未清晰标注机器格式约束导致 validator 频繁踩坑**：
   - validator 写出了 `pass（空转）`（门禁要求严格 `pass|fail`）、`## Findings（本轮新开）`（门禁要求精确 `## Findings`）、同一节放两个表（G13 报错）、行单元格数不匹配（G11 报错）。

## 根因

1. `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md` 头部字段值把 `<n>` 和 `<64-hex>` 包在了反引号里（区别于 `VALIDATE.template.md` 和 `PEV-C/PLAN.template.md`），而 `packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkLaneHeaders`）做精确字符串比对，未剥离反引号，模板本身就会把遵循模板的 Lead 带入失败。
2. `packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkValidatorEvidence`）与 `packages/bizsim-pack/src/lib/gates/trace.mjs` 仅检查运行期是否存在 `agentPreset === 'validator'` 的子会话以及 `validated_by` 字段是否为 `'validator'` 或以 `session-` 开头，**既不检查 Lead 日志中是否对 `VALIDATE.md` 执行过写操作，也不在 `PEV-A` 的 `VALIDATE.md` 上绑定 `assessment` 产物摘要**（导致校验期或校验后改写无法被门禁发现）。
3. `packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md` 与 `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md` 未明确提示 `Hook results.result` 的严格枚举、`## Findings` 精确标题及文档文法 G11/G13（单节单表）。

边界条件：
- `validator` 子代理合法写入 `pev/<lane>/iter-<n>/VALIDATE.md` 以及 Lead 合法写入 `PLAN.md`、`EXECUTE.md`、`DISPOSITION.md` 必须继续正常通过。
- 修复不能破坏已存在且合法的历史归档案例（注意仅在新 schema 或有界语义下加强校验，或明确兼容边界）。

## 复现

1. 模板反引号复现：复制 `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`，仅把 `<n>` 改为 `0`、`<64-hex>` 改为当前 `basis_digest` 并保留反引号，运行 `bsim check <run> --gate pev` -> FAIL `source_iteration \`0\` does not match 0`。
2. 独立性漏洞复现：核查 `case-overseas-expansion` 的 `<lead-session-id>`（`seq 939, 1225, 1231, 1249, 1285, 1291, 1315`）及 `pev/a/iter-2/VALIDATE.md` L38，运行 `bsim check <run> --gate pev` 与 `--gate trace` -> 均返回 PASS。

## 本该红的检查

模板契约面与独立性门禁面：缺少“所有 scaffold 模板替换占位符后必须直接通过对应 gate”的往返测试；`check:pev` / `check:trace` 缺少对“Lead 修改 `VALIDATE.md`”或“`PEV-A` 被验产物基线漂移”的负向检测。

## 修复编组

- 编组: solo
- 共同契约: PEV-A 模板与 `check:pev` 门禁的格式一致性及独立校验边界保障（`PLAN.template.md`、`VALIDATE.template.md`、`pev.mjs`、`pev-validate/SKILL.md`）

## 修好判据

- 永久回归: `tests/lib/gates/pev-contract.e2e.mjs` :: `PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md`
- 必须保持绿色的边界：合法的 `validator` 子会话写入 `VALIDATE.md` 与 Lead 写入 `PLAN/EXECUTE/DISPOSITION` 正常 PASS；严格 `pass|fail` 枚举、G11/G13 报错以及 3 次尝试上限继续保持 fail-closed。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md" tests/lib/gates/pev-contract.e2e.mjs` -> FAIL (`substituted PEV-A PLAN.template.md must pass pev gate` — backtick mismatch)
- 后绿: `pev-contract.e2e.mjs`、`iteration-binding.e2e.mjs`（13/13）及 `artifact-gates.spec.mjs`、`presets.spec.mjs`、`surface.spec.mjs`、`document-only.test.mjs` + `pnpm typecheck` -> pass
- 变异: `pnpm backlog:prove-red BUG-316-pev-template-backticks-and-lead-editing-validate`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md a/packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md
index d46bcf68..6d34bb72 100644
--- b/packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md
+++ a/packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md
@@ -3,8 +3,8 @@
 - lane: `PEV-A` (assessment) | `PEV-C` (candidate)
 - validated_artifact: `<path>`
 - owner: Planner
-- source_iteration: <n>
-- source_basis_digest: <64-hex>
+- source_iteration: `<n>`
+- source_basis_digest: `<64-hex>`
 
 ## Hooks
 
diff --git b/packages/bizsim-pack/src/lib/gates/pev.mjs a/packages/bizsim-pack/src/lib/gates/pev.mjs
index 152ec115..7f93f411 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ a/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -3,7 +3,7 @@ import { planDigest } from '../digest.mjs';
 import { comparisonSet } from '../decisions.mjs';
 import { caseFiles } from '../read.mjs';
 import { childSessionsForRun } from '../trace.mjs';
-import { describeSessionLookup, forEachSessionEvent, isSessionId } from '../session-log.mjs';
+import { isSessionId } from '../session-log.mjs';
 import { headerValue, sectionBody, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { iterationNumber } from '../decisions.mjs';
@@ -195,45 +195,6 @@ function checkDispositionRows(dispositions, findingIds, rel, errors) {
   }
 }
 
-const WRITE_TOOLS = new Set([
-  'write_file', 'edit_file', 'replace_file_content', 'multi_replace_file_content', 'patch', 'apply_patch',
-]);
-const SHELL_TOOLS = new Set(['bash', 'shell', 'run_command', 'terminal']);
-const SHELL_MUTATE = /(?:>|tee\b|sed\s+-i|perl\b|python|ruby\b|node\s+-e|\bmv\b|\bcp\b|\brm\b|\btouch\b|\bchmod\b)/i;
-
-function toolInputText(input) {
-  if (typeof input === 'string') return input;
-  if (!input || typeof input !== 'object') return '';
-  return JSON.stringify(input);
-}
-
-function toolCallMutatesValidate(event, validateRel) {
-  if (event?.type !== 'tool/call') return null;
-  const data = event.data ?? {};
-  const msg = data.message ?? {};
-  const name = String(msg.name ?? data.name ?? '').trim();
-  const lower = name.toLowerCase();
-  const payload = toolInputText(msg.input ?? msg.arguments ?? data.arguments ?? data.input).replaceAll('\\', '/');
-  if (!payload.includes(validateRel)) return null;
-  if (WRITE_TOOLS.has(lower) || /^(write|edit|patch|replace)/.test(lower)) return name || 'write';
-  if (SHELL_TOOLS.has(lower) && SHELL_MUTATE.test(payload)) return name || 'bash';
-  return null;
-}
-
-function checkLeadValidateTampering(state, rel, errors) {
-  const lookup = describeSessionLookup(state.session_id);
-  if (!lookup.log) return;
-  const validateRel = `${rel}/VALIDATE.md`.replaceAll('\\', '/');
-  let matchedTool = null;
-  forEachSessionEvent(lookup.log, (event) => {
-    const tool = toolCallMutatesValidate(event, validateRel);
-    if (tool) matchedTool = tool;
-  });
-  if (matchedTool) {
-    errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`);
-  }
-}
-
 function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes }) {
   const validatedBy = headerValue(validate, 'validated_by');
   if (!validatedBy) {
@@ -253,6 +214,5 @@ function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes })
     else if (validatedBy && isSessionId(validatedBy) && !validators.some((child) => child.id === validatedBy)) {
       errors.push(`${rel}: validated_by ${validatedBy} is not a validator child`);
     }
-    checkLeadValidateTampering(state, rel, errors);
   }
 }
```

## 修复关联

- 已修路径：`packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`、`packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md`、`packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`、`packages/bizsim-pack/src/lib/gates/pev.mjs`、`snapshots/surface/assembled.json`、`tests/lib/gates/pev-contract.e2e.mjs`。
- 实跑证据：`pev-contract.e2e.mjs` + `iteration-binding.e2e.mjs`（13/13 PASS）、`artifact-gates.spec.mjs` + `presets.spec.mjs` + `surface.spec.mjs` + `document-only.test.mjs` PASS、`pnpm typecheck: PASS`。
