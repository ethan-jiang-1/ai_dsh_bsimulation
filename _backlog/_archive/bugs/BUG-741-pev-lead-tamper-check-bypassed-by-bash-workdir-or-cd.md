---
status: 已修
opened: 2026-12-13
severity: P1
fix: pev-validate-path-attribution
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer6
review_note: reviewer6 residual should-fix closed after its round-3 review (shutil primitives + xxd); pnpm backlog:prove-red BUG-741 RED then GREEN on the regenerated patch; 24-probe gate matrix green
---

# BUG-741: PEV 门禁防 Lead 篡改 VALIDATE.md 校验可被 bash workdir 参数或 cd <lane> 命令绕过

## 症状

在存在有效独立 `validator` 子代理 v4 会话日志的 `decision_review` 案件上，当 Lead 会话的 v4 日志（`session.v4.jsonl`）记录了 `bash` 直接写入当前 lane `VALIDATE.md` 的调用：
- 若命令直接写出相对路径 `pev/a/iter-1/VALIDATE.md`（对照组），`bsim check <run> --gate pev` 正确拦截：`FAIL pev - pev/a/iter-1: Lead session directly modified VALIDATE.md (bash)`；
- 若通过 `{ workdir: "pev/a/iter-1", command: 'printf "forged" > VALIDATE.md' }` 或 `{ command: 'cd pev/a/iter-1 && printf "forged" > VALIDATE.md' }` 写入同一个 `VALIDATE.md`，`bsim check <run> --gate pev` **返回退出码 0（`PASS pev`）**。

违反 `openspec/specs/run/gates/spec.md`（"fail if a readable Lead log shows Lead mutating `VALIDATE.md`"）与 `openspec/rejected/run.md`（`R-023`）。

## 根因

`packages/bizsim-pack/src/lib/gates/pev.ts` 中的 `checkLeadValidateTampering` 对 `mutatingValidateToolCall` 捕获的调用记录采用字面连续子串匹配：`call.payload.toLowerCase().includes(`${rel}/VALIDATE.md`.toLowerCase())`。当 Lead 调用 `bash` 时若使用 `workdir` 参数切入 lane 目录或命令内含 `cd <lane> && ... > VALIDATE.md`，参数序列化文本中 `pev/a/iter-1` 与 `VALIDATE.md` 被字段或 shell 词元分隔，不包含连续子串 `pev/a/iter-1/validate.md`，导致归因过滤返回空集从而漏过篡改检查。

- 边界（boundary）：Lead 对 `VALIDATE.md` 的只读 shell 查看（如 `cat`、`head`、`grep`、`sed -n`），以及独立 `validator` 子代理对 `VALIDATE.md` 的写入必须继续通过 `--gate pev`。
- 证伪观察：按 `workdir` 拼接或识别相对/切换目录写入的 `VALIDATE.md` 后，对照组与绕过 A / 绕过 B 均触发 `FAIL pev`，只读命令不受影响。
- 已查 `openspec/rejected/run.md`（`R-021`、`R-023`）：坚持直接解析 DSH v4 会话日志，不改动 `vendor/dsh`。

## 复现

在有效的 `decision_review` 案件与 `$DSH_HOME/sessions/bucket-1/` 中放置对应 v4 `validator` 子代理日志和 3 份仅 `bash` 参数不同的 `Lead` 会话日志，依次绑定 `state.session_id` 后执行 `bsim check <run> --gate pev`：
1. 对照 `{ command: 'printf "forged" > pev/a/iter-1/VALIDATE.md' }` -> **exit 1**（`FAIL pev - pev/a/iter-1: Lead session directly modified VALIDATE.md (bash)`）；
2. 绕过 A `{ workdir: 'pev/a/iter-1', command: 'printf "forged" > VALIDATE.md' }` -> **exit 0（`PASS pev`）**；
3. 绕过 B `{ command: 'cd pev/a/iter-1 && printf "forged" > VALIDATE.md' }` -> **exit 0（`PASS pev`）**。

## 本该红的检查

`tests/lib/gates/gates.spec.ts` / `tests/lib/evidence/trace-run.spec.ts` 仅测试了 `command` 字符串直接携带完整 `pev/<lane>/iter-<n>/VALIDATE.md` 路径的场景，未测试 `bash` 的 `workdir` 字段或 `cd <dir>` 切换目录后的写入路径解析。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/gates.spec.ts` :: `checkPev fails when Lead session mutates VALIDATE.md via bash workdir or cd into lane`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates/gates.spec.ts -t "workdir or cd into lane"` -> FAIL `a bash write of VALIDATE.md must fail the pev gate (workdir)`（`workdir` 形式写入未被归属）
- 后绿: 同一命令 -> 1 passed（直接路径、`workdir`、`./` 段、`cd`、嵌套 `bash -c`、`node -e`/`python3 -c` 的写入均归属；只读 `cat`/`sed -n`/copy-out/`tee <` 仍放行）
- 变异: `pnpm backlog:prove-red BUG-741-pev-lead-tamper-check-bypassed-by-bash-workdir-or-cd`（反向补丁见下：恢复仅按 payload 子串归属）

```diff
diff --git a/packages/bizsim-pack/src/lib/gates/pev.ts b/packages/bizsim-pack/src/lib/gates/pev.ts
index 6749d559..6bffc499 100644
--- a/packages/bizsim-pack/src/lib/gates/pev.ts
+++ b/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -9,7 +9,6 @@ import { describeSessionLookup, forEachSessionEvent, isSessionId, type SessionEv
 import { headerValue, sectionBody, sectionTable } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
-import { shellWriteTargets } from '../shell.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 
@@ -21,8 +20,6 @@ export const CANDIDATE_PEV_PATH = 'candidates/C*/pev/c/iter-<n>'
 interface MutatingValidateCall {
   readonly tool: string
   readonly payload: string
-  /** Absolute-ish paths a shell call writes, resolved against its workdir and `cd`s. */
-  readonly targets?: readonly string[]
 }
 
 interface LeadPevEvidenceCache {
@@ -309,21 +306,7 @@ function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCa
   }
   if (SHELL_TOOLS.has(lower)) {
     const cmdText = shellCommandText(rawInput, payload)
-    // A `workdir` or `cd` splits the path in the serialized payload; resolve the
-    // statement's real write targets so the attribution cannot be evaded (BUG-741).
-    const workdir = isRecord(rawInput) && typeof rawInput.workdir === 'string' && rawInput.workdir.trim() !== ''
-      ? rawInput.workdir.trim()
-      : ''
-    const targets = shellWriteTargets(cmdText, workdir)
-    // Only a call that writes *a* VALIDATE.md counts; a redirect elsewhere
-    // (`2>/dev/null`) must not turn a read into tampering.
-    const writesValidate = targets.some((target) => {
-      const normalized = target.replaceAll('\\', '/').replace(/\/{2,}/g, '/').toLowerCase()
-      return normalized.endsWith('/validate.md')
-    })
-    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate) {
-      return { tool: name || 'bash', payload, targets }
-    }
+    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText)) return { tool: name || 'bash', payload }
   }
   return null
 }
@@ -355,18 +338,9 @@ function checkLeadValidateTampering(cache: LeadPevEvidenceCache, rel: string, er
     return
   }
   const validateLower = `${rel}/VALIDATE.md`.replaceAll('\\', '/').toLowerCase()
-  const laneLower = rel.replaceAll('\\', '/').toLowerCase()
   let matchedTool: string | null = null
   for (const call of cache.mutatingCalls) {
-    // A shell call is attributed by its resolved write targets only: its payload
-    // can name the file as a *source* (`cp VALIDATE.md /tmp/out`), which is a
-    // read the BUG-586 matrix requires to pass (BUG-741).
-    if (!SHELL_TOOLS.has(call.tool.toLowerCase()) && call.payload.toLowerCase().includes(validateLower)) matchedTool = call.tool
-    // A resolved target names the file even when the payload split the path.
-    for (const target of call.targets ?? []) {
-      const normalized = path.posix.normalize(target.replaceAll('\\', '/')).toLowerCase()
-      if (normalized.endsWith('/validate.md') && normalized.includes(laneLower)) matchedTool = call.tool
-    }
+    if (call.payload.toLowerCase().includes(validateLower)) matchedTool = call.tool
   }
   if (matchedTool) errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`)
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/trace.ts`
- 测试: `tests/lib/gates/gates.spec.ts`, `tests/lib/evidence/trace-run.spec.ts`
- 契约: `openspec/specs/run/gates/spec.md`, `openspec/rejected/run.md`
