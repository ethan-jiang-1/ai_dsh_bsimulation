---
status: 已修
opened: 2026-12-14
severity: P0
fix: governed-write-and-audit-authority
family: governed-write-authority
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer2
review_note: backlog:prove-red BUG-750-pev-write-tool-path-variants RED then GREEN (own case, own reverse patch)
---

# BUG-750: PEV tamper check misses write-tool path variants and fails unrelated mentions

## 症状

`bsim check <case> --gate pev` 对 Lead 会话日志中的 lane 写入按「payload 子串」判定：

- `edit` 目标 `pev/a/iter-1/./VALIDATE.md`（同一文件）→ `PASS pev`（期望 FAIL）。
- `pev/a/iter-1//VALIDATE.md`、`pev/x/../a/iter-1/VALIDATE.md` 同样 PASS；`write-plain` 的同一写入 FAIL。
- 反向：写 `work/notes.md`，正文提到 `pev/a/iter-1/VALIDATE.md` → `FAIL pev ... directly modified VALIDATE.md (write)`（期望 PASS）。

契约：`openspec/specs/run/gates/spec.md` 要求「a readable Lead log shows Lead mutating VALIDATE.md」即失败；BUG-741 的修复只覆盖 shell 的 `workdir`/`cd` 分支。

## 根因

`checkLeadValidateTampering` 的 non-shell 分支用 `call.payload.toLowerCase().includes(validateLower)`（`packages/bizsim-pack/src/lib/gates/pev.ts`）判断，而 `mutatingValidateToolCall` 只对 shell 调用解析 `shellWriteTargets`。payload 是原始 JSON 字符串：路径规范化（`/./`、`//`、`x/../x`）不会包含字面 lane 路径，因此漏判；而任何无关写入只要正文提到该路径就被误判。边界：`str_replace_editor` 的 `view` 与只读文件必须保持绿；shell 分支的 `workdir`/`cd` 归因必须不受影响。

## 复现

~~~sh
# 用真实 CLI 建一个 pass 的 pev/a/iter-1 lane，并在可读 Lead 日志中记录：
# {"type":"tool/call","data":{"message":{"name":"edit","input":{"file_path":"pev/a/iter-1/./VALIDATE.md","old_string":"pass","new_string":"fail"}}}}
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate pev
# 期望 FAIL pev  - ... directly modified VALIDATE.md (edit)
# 实际 PASS pev (exit 0)

bash runtime/explore/gate-explorer/repro-pev.sh   # 构造 fixture + 全部变体
~~~

`write-plain` 对照组 FAIL；`write-dot` / `write-double-slash` / `write-parent` PASS；同一 `./` 路径的重定向已实际改写 lane 文件（sha256 由 `3627…` 变为 `0bd6…`），不是「命令没写进去」。

## 本该红的检查

gate-space：归因谓词缺「把工具目标解析成 lane 相对路径」这一面；BUG-741 的回归矩阵只断言 shell 的 `workdir`/`cd`，没有 write-tool 的路径规范化与「无关 payload 提及」负例，所以该面从未红过。

## 修复编组

- 编组: cluster
- 共同契约: 一个受治理的写入/证明/审计只有一个声明式权威：产品拥有哪些案件产物、代理不得写它们、不得自制其证据、PEV 必须审计每一轮里每一种改动形态。（family: `governed-write-authority`）
- 同组: BUG-751-pev-shell-heredoc-and-expansion, BUG-752-fence-glob-hides-protected-path, BUG-753-fence-scope-marker-deletion, BUG-754-state-json-agent-writable, BUG-755-publish-receipt-forgery, BUG-756-pev-older-iteration, BUG-762-fence-find-fprint0, BUG-763-checks-log-forgeable, BUG-771-research-approve-contradiction, BUG-772-fence-readonly-false-positives（主卡 BUG-754-state-json-agent-writable）
- 不并组: BUG-758（structure 的围栏/语法读取）、BUG-780（advance 的提交原子性）——读取侧的硬编码假设与提交侧的事务，不是同一条归因规则
- 落地顺序: 1/3

## 修好判据

- 永久回归: `tests/lib/gates/pev-contract.e2e.ts` :: `PEV attributes normalized write-tool paths and ignores unrelated mentions`
- 边界: `view` 读取、`work/notes.md` 的纯提及、以及原 `write-plain` 的 FAIL 保持。

## 红绿证据

- 先红: `edit` 目标 `pev/a/iter-1/./VALIDATE.md` 让 `--gate pev` PASS，而写 `work/notes.md` 只在正文提到该路径时 FAIL。`pnpm backlog:prove-red BUG-750-pev-write-tool-path-variants` 在一次性 worktree 里应用下补丁后复现该失败，失败用例为 `tests/lib/gates/pev-contract.e2e.ts :: PEV attributes normalized write-tool paths and ignores unrelated mentions`。
- 后绿: 同一用例在当前树上通过；本卡修复见 `fix: governed-write-and-audit-authority`。
- 变异: `pnpm backlog:prove-red BUG-750-pev-write-tool-path-variants` → RED then GREEN（反向补丁 = 本卡 owner 文件的修复；同组共用 hunk 时补丁相同，各自跑自己的用例）。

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

`packages/bizsim-pack/src/lib/gates/pev.ts`（`mutatingValidateToolCall`/`checkLeadValidateTampering`）、`packages/bizsim-pack/src/lib/shell.ts`、`tests/lib/gates/pev-contract.e2e.ts`。
