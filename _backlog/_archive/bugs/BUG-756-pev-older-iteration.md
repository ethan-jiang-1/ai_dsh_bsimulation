---
status: 已修
opened: 2026-12-14
severity: P1
fix: governed-write-and-audit-authority
family: governed-write-authority
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer2
review_note: backlog:prove-red BUG-756-pev-older-iteration RED then GREEN (own case, own reverse patch)
---

# BUG-756: PEV tamper check only audits the newest iteration, so rewriting an older VALIDATE.md passes

## 症状

同一案件同时存在 `pev/a/iter-1` 与 `pev/a/iter-2`（两者都 pass）时：

~~~text
read-newest           -> PASS pev
tamper-iter1 (bash)   -> PASS pev   （期望 FAIL，日志显示 Lead 改写了 iter-1/VALIDATE.md）
tamper-iter1 (write)  -> PASS pev
tamper-iter2 (bash)   -> FAIL pev   - pev/a/iter-2: Lead session directly modified VALIDATE.md (bash)
~~~

契约：`openspec/specs/run/gates/spec.md`「fail if a readable Lead log shows Lead mutating VALIDATE.md」没有「仅最新一轮」限定。

## 根因

`checkPevEvidence` 只取 `newest` 迭代目录，并把 `checkLeadValidateTampering` 的 `rel` 限定到这一轮（`packages/bizsim-pack/src/lib/gates/pev.ts` 的 newest/`checkPevEvidence({ rel: `${lane.rel}/${newest}` })` 调用）。更老迭代的 lane 文件从不与 Lead 日志比较；因此同一字面路径在 `iter-2` 存在时就不可见。边界：只有最新一轮的既有判定、以及 pass/fail 语义不能改变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-pev-older.sh
# read-newest exit=0 PASS
# tamper-iter1 exit=0 PASS        <- 漏判
# tamper-iter1-write-tool exit=0 PASS
# tamper-iter2-control exit=1 FAIL
~~~

## 本该红的检查

gate-space：PEV 的「轮次范围」面（该审计哪些 iteration）没有被编码；BUG-741 的测试只构造单轮 lane，因此 never red。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-750-pev-write-tool-path-variants, BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-761（final 的证据路径重锚定）、BUG-759（pack 少传 state）
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/lib/gates/pev-contract.e2e.ts` :: `PEV attributes tampering in every iteration, not only the newest`
- 边界: 最新一轮的既有 FAIL、旧轮次的合法写入者（validator 子会话）记录不变。

## 红绿证据

- 先红: 存在 `iter-2` 时改写 `iter-1/VALIDATE.md` 让 `--gate pev` PASS（只审计 newest）。`pnpm backlog:prove-red BUG-756-pev-older-iteration` 在一次性 worktree 里应用下补丁后复现该失败，失败用例为 `tests/lib/gates/pev-contract.e2e.ts :: PEV attributes tampering in every iteration, not only the newest`。
- 后绿: 同一用例在当前树上通过；本卡修复见 `fix: governed-write-and-audit-authority`。
- 变异: `pnpm backlog:prove-red BUG-756-pev-older-iteration` → RED then GREEN（反向补丁 = 本卡 owner 文件的修复；同组共用 hunk 时补丁相同，各自跑自己的用例）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 3564d62b..6749d559 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -294,36 +294,2 @@ function shellCommandText(rawInput: unknown, fallbackPayload: string): string {
 
-/** Normalize one target path to a case-relative `a/b` form. */
-function normalizeTargetPath(value: string): string {
-  const normalized = path.posix.normalize(value.replaceAll('\\', '/'))
-  return normalized.replace(/\/{2,}/g, '/')
-}
-
-/**
- * The paths a structured write tool names, normalized.
- *
- * The serialized payload is not a path: it is JSON, so a target written as
- * `pev/a/iter-1/./VALIDATE.md` never equals the literal lane path, and an
- * unrelated write whose *body* mentions the path is not a write to it (BUG-750).
- */
-function writeToolTargets(input: unknown): string[] {
-  const out: string[] = []
-  const record = isRecord(input) ? input : {}
-  // Tool schemas spell the target `file_path`, `path`, or `Path`; compare keys
-  // case-insensitively so a schema rename cannot silently un-target the audit.
-  const targetKeys = new Set(['file_path', 'filepath', 'path', 'file', 'target'])
-  for (const [key, value] of Object.entries(record)) {
-    if (!targetKeys.has(key.toLowerCase())) continue
-    if (typeof value === 'string' && value.trim() !== '') out.push(normalizeTargetPath(value.trim()))
-  }
-  const patchText = record.input ?? record.patch ?? record.diff
-  if (typeof patchText === 'string') {
-    for (const line of patchText.split('\n')) {
-      const match = /^\*\*\* (?:Add|Update|Delete) File:\s*(.+)$/.exec(line.trim())
-        ?? /^\*\*\* Move to:\s*(.+)$/.exec(line.trim())
-      if (match?.[1] !== undefined) out.push(normalizeTargetPath(match[1].trim()))
-    }
-  }
-  return out
-}
-
 function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCall | null {
@@ -341,3 +307,3 @@ function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCa
     || /^(write|edit|patch|replace)/.test(lower)) {
-    return { tool: name || 'write', payload, targets: writeToolTargets(rawInput) }
+    return { tool: name || 'write', payload }
   }
@@ -394,11 +360,10 @@ function checkLeadValidateTampering(cache: LeadPevEvidenceCache, rel: string, er
   for (const call of cache.mutatingCalls) {
-    // Every mutation is attributed by its resolved write targets, never by the
-    // serialized payload: the payload names a *source* in `cp VALIDATE.md /tmp/x`
-    // (a read the BUG-586 matrix requires to pass) and names the file in the
-    // body of an unrelated write (BUG-741, BUG-750).
+    // A shell call is attributed by its resolved write targets only: its payload
+    // can name the file as a *source* (`cp VALIDATE.md /tmp/out`), which is a
+    // read the BUG-586 matrix requires to pass (BUG-741).
+    if (!SHELL_TOOLS.has(call.tool.toLowerCase()) && call.payload.toLowerCase().includes(validateLower)) matchedTool = call.tool
+    // A resolved target names the file even when the payload split the path.
     for (const target of call.targets ?? []) {
       const normalized = path.posix.normalize(target.replaceAll('\\', '/')).toLowerCase()
-      if (normalized === validateLower || (normalized.endsWith('/validate.md') && normalized.includes(laneLower))) {
-        matchedTool = call.tool
-      }
+      if (normalized.endsWith('/validate.md') && normalized.includes(laneLower)) matchedTool = call.tool
     }
@@ -560,10 +525,2 @@ export function checkPev(runDir: string): GateCheckResult {
     checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, errors, notes, leadCache })
-    // The tamper rule is about the Lead's log, not about which iteration is
-    // current: rewriting an earlier VALIDATE.md hides as much as rewriting the
-    // newest one, and the contract has no "latest round only" clause (BUG-756).
-    for (const entry of valid) {
-      if (entry.name === newest) continue
-      if (!files.exists(path.join(lane.dir, entry.name, 'VALIDATE.md'))) continue
-      checkLeadValidateTampering(leadCache, `${lane.rel}/${entry.name}`, errors)
-    }
     const validate = path.join(iterDir, 'VALIDATE.md')
```

## 修复关联

`packages/bizsim-pack/src/lib/gates/pev.ts`（iteration 选择与 `checkLeadValidateTampering` 的 rel 作用域）、`tests/lib/gates/pev-contract.e2e.ts`。
