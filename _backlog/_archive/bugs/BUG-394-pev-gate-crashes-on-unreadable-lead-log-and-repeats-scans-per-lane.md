---
status: 已修
opened: 2026-12-03
severity: P2
fix: session-bounded-read-and-hotpath
review: agent
reviewed: 2026-12-02
reviewer: subagent:afa767e5-bc84-4a1b-b37b-4d968e8380d2
review_note: independent review PASS on 9f31eeca; backlog:prove-red BUG-394 RED then GREEN
---

# BUG-394: bsim check --gate pev crashes on unreadable Lead log hiding failing lanes, mishandles whitespace DSH_HOME, and repeats full Lead scans per lane

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C3（`runtime/explore/c3-r2-2026-12-02/`）。

## 症状

在真实的 4-lane `decision_review` PEV 案件（`pev/a` PASS、`C1/pev/c` FAIL、`C2`/`C3` PASS）上运行 `bsim check --gate pev`：
1. **坏/不可读 Lead 日志导致门禁中途崩溃并隐藏后续失败 lane**：截断 zstd 或 `chmod 000` Lead 日志时，`checkLeadValidateTampering` 无 `try/catch` 直接抛出，输出 `FAIL pev / - gate crashed: bad zstd framing`（或 `EACCES`），`C1` 的真实 FAIL verdict 与其余 lane 从未被评估。
2. **空白 `DSH_HOME="   "` 误判**：`pev.mjs` 未 `.trim()`，4 条 lane 全报 `no validator child session` 而非按 unset 处理。
3. **跨 lane 零缓存重复全量扫描**：单次 4-lane `check --gate pev` 重复调用 `childSessionsForRun` + 全量 Lead `forEachSessionEvent`——即使干净 home + catalog 也做 **8 次完整 Lead 日志解压**；无 catalog 时 N=200 做 **816 次 open**；N=5000 合法 zstd 脏 home 耗时 **`60.9 ms → 1368.9 ms`**（`cpu-prof`: `1592.2 ms`，78.1% 为 fs syscall：`45.3% realpath` + `20.2% open`）。

预期行为出处：`openspec/specs/run/gates/spec.md` §PEV gate；作战卡 C3 Oracle。

## 根因

- **trigger**：在多 lane（如 4-lane：`pev/a` + `C1/C2/C3`）`decision_review` 案件上运行 `checkPev`，且 Lead 会话日志损坏/不可读，或存在多条待检 lane。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/pev.mjs::checkPev` 在每条 lane 内重复调用 `checkValidatorEvidence` → `childSessionsForRun` 与 `checkLeadValidateTampering` → `forEachSessionEvent(leadLog)`，零缓存导致每条 lane 重复全量扫描 Lead 与子会话日志；且 `checkLeadValidateTampering` 无 `try/catch`，一旦 Lead 日志为损坏 zstd 或 `EACCES` 即中途抛错，令外层门禁捕获 `gate crashed` 而跳过其余 lane（掩盖 `C1` 的真实 `validation_verdict: fail`）。
- **symptom**：坏 Lead 日志导致 `checkPev` 崩溃并隐藏后续失败 lane；健康 4-lane 运行则重复执行 4× `childSessionsForRun` + 4× Lead 全量解压。

## 复现

```sh
node --test --test-name-pattern="checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run" tests/lib/evidence/session-log-cost.spec.mjs
# 未修前：损坏 Lead zstd 日志使 checkPev 直接抛 bad zstd framing 掩盖 C1 fail；健康 4-lane 重复扫描 Lead 日志多次
```

## 本该红的检查

- `pev` 门禁测试未覆盖多候选（4-lane）+ 坏/不可读 Lead 日志 + 单次运行扫描次数上限。

## 修复编组

- 编组: cluster
- 共同契约: 会话热路径与多 lane 扫描（`findWorkspaceSessions`、`loadBucketTree`、`checkPev`、`installSessionLink`/`attachSession`）必须通过有界头部读取、每运行缓存与热路径节流将 I/O 与解压量绑定在当前案件相关会话内，并对损坏 Lead 日志保持局部故障隔离
- 同组: BUG-346, BUG-347, BUG-395
- 不并组: BUG-345 (contract delta on legacy no-catalog bucket fallback, held for user approval), BUG-392, BUG-393, BUG-396, BUG-356 (lookup/parse resilience & BSIM_HOME, handled in C4a)

## 修好判据

- 永久回归: `tests/lib/evidence/session-log-cost.spec.mjs :: checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run`
- 边界条件: 构造 4-lane（`pev/a` pass、`C1` fail、`C2`/`C3` pass）案件：(1) 将 Lead 日志替换为损坏 zstd，断言 `checkPev` 不抛错、同时报告 Lead 日志不可读 AND `candidates/C1/pev/c/iter-1 validation_verdict is fail, not pass`；(2) 健康 4-lane 案件下，Lead 篡改扫描与子会话查找整次 `checkPev` 只执行 1 次（篡改任意一条 lane 的 `VALIDATE.md` 仍能准确检出）。

## 红绿证据

- 先红: `node --test --test-name-pattern="checkPev isolates unreadable Lead log without hiding failing lanes and scans Lead and child sessions once per run" tests/lib/evidence/session-log-cost.spec.mjs` -> FAIL (`Error: bad zstd framing` at `gates/pev.mjs::checkLeadValidateTampering`)
- 后绿: 同一命令 -> pass (1/1); evidence/trajectory/PEV/session-link/module-surface 套件 93/93 pass
- 变异: `pnpm backlog:prove-red BUG-394-pev-gate-crashes-on-unreadable-lead-log-and-repeats-scans-per-lane`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -207,56 +207,34 @@ function toolInputText(input) {
   return JSON.stringify(input);
 }
 
-function mutatingValidateToolCall(event) {
+function toolCallMutatesValidate(event, validateRel) {
   if (event?.type !== 'tool/call') return null;
   const data = event.data ?? {};
   const msg = data.message ?? {};
   const name = String(msg.name ?? data.name ?? '').trim();
   const lower = name.toLowerCase();
   const payload = toolInputText(msg.input ?? msg.arguments ?? data.arguments ?? data.input).replaceAll('\\', '/');
-  if (!payload.includes('VALIDATE.md')) return null;
-  if (WRITE_TOOLS.has(lower) || /^(write|edit|patch|replace)/.test(lower)) return { tool: name || 'write', payload };
-  if (SHELL_TOOLS.has(lower) && SHELL_MUTATE.test(payload)) return { tool: name || 'bash', payload };
+  if (!payload.includes(validateRel)) return null;
+  if (WRITE_TOOLS.has(lower) || /^(write|edit|patch|replace)/.test(lower)) return name || 'write';
+  if (SHELL_TOOLS.has(lower) && SHELL_MUTATE.test(payload)) return name || 'bash';
   return null;
 }
 
-/** Load child sessions and Lead VALIDATE.md tampering calls once per checkPev run. */
-function loadLeadPevEvidence(runDir, state, cache) {
-  if (cache.loaded) return cache;
-  cache.loaded = true;
-  cache.children = childSessionsForRun(runDir, state.session_id);
+function checkLeadValidateTampering(state, rel, errors) {
   const lookup = describeSessionLookup(state.session_id);
-  if (!lookup.log) return cache;
-  try {
-    forEachSessionEvent(lookup.log, (event) => {
-      const match = mutatingValidateToolCall(event);
-      if (match) cache.mutatingCalls.push(match);
-    });
-  } catch (error) {
-    cache.logError = error?.message ?? String(error);
-  }
-  return cache;
-}
-
-function checkLeadValidateTampering(cache, rel, errors) {
-  if (cache.logError) {
-    if (!cache.logErrorReported) {
-      cache.logErrorReported = true;
-      errors.push(`lead session log unreadable: ${cache.logError}`);
-    }
-    return;
-  }
+  if (!lookup.log) return;
   const validateRel = `${rel}/VALIDATE.md`.replaceAll('\\', '/');
   let matchedTool = null;
-  for (const call of cache.mutatingCalls) {
-    if (call.payload.includes(validateRel)) matchedTool = call.tool;
-  }
+  forEachSessionEvent(lookup.log, (event) => {
+    const tool = toolCallMutatesValidate(event, validateRel);
+    if (tool) matchedTool = tool;
+  });
   if (matchedTool) {
     errors.push(`${rel}: Lead session directly modified VALIDATE.md (${matchedTool})`);
   }
 }
 
-function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, leadCache }) {
+function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes }) {
   const validatedBy = headerValue(validate, 'validated_by');
   if (!validatedBy) {
     errors.push(`${rel}: VALIDATE.md missing validated_by`);
@@ -269,18 +247,18 @@ function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, l
   } else if (!state?.session_id) {
     notes.push('validator child evidence unavailable: no linked session');
   } else {
-    const evidence = loadLeadPevEvidence(runDir, state, leadCache);
-    const validators = evidence.children.filter((child) => child.agentPreset === 'validator');
+    const children = childSessionsForRun(runDir, state.session_id);
+    const validators = children.filter((child) => child.agentPreset === 'validator');
     if (validators.some((child) => child.unavailable)) errors.push(`${rel}: validator child session unavailable`);
     if (validators.length === 0) errors.push(`${rel}: no validator child session for this run`);
     else if (validatedBy && isSessionId(validatedBy) && !validators.some((child) => child.id === validatedBy)) {
       errors.push(`${rel}: validated_by ${validatedBy} is not a validator child`);
     }
-    checkLeadValidateTampering(evidence, rel, errors);
+    checkLeadValidateTampering(state, rel, errors);
   }
 }
 
-function checkPevEvidence({ rel, iterDir, runDir, state, errors, notes, leadCache }) {
+function checkPevEvidence({ rel, iterDir, runDir, state, errors, notes }) {
   const files = caseFiles(runDir);
   const planFile = path.join(iterDir, 'PLAN.md');
   const validateFile = path.join(iterDir, 'VALIDATE.md');
@@ -290,7 +268,7 @@ function checkPevEvidence({ rel, iterDir, runDir, state, errors, notes, leadCach
   const validate = files.read(validateFile);
   const { verdict, findingIds } = checkValidateEvidence(validate, hookIds, rel, errors);
   checkDispositions(files.read(dispositionFile), findingIds, verdict, rel, errors);
-  checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, leadCache });
+  checkValidatorEvidence(validate, { state, runDir, rel, errors, notes });
 }
 
 function checkAttempts(valid, rel, errors) {
@@ -351,7 +329,6 @@ export function checkPev(runDir) {
   let inspected = 0;
   let candidateLanes = 0;
   const inspectedMembers = new Set();
-  const leadCache = { loaded: false, children: [], mutatingCalls: [], logError: null, logErrorReported: false };
   for (const lane of lanes) {
     if (!files.exists(lane.dir)) continue;
     if (lane.kind === 'candidate') inspectedMembers.add(lane.candidate);
@@ -374,7 +351,7 @@ export function checkPev(runDir) {
     for (const file of LANE_FILES) {
       if (!files.exists(path.join(iterDir, file))) errors.push(`missing ${lane.rel}/${newest}/${file}`);
     }
-    checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, errors, notes, leadCache });
+    checkPevEvidence({ rel: `${lane.rel}/${newest}`, iterDir, runDir, state, errors, notes });
     const validate = path.join(iterDir, 'VALIDATE.md');
     if (files.exists(validate)) {
       const verdict = readVerdict(files.read(validate));
```

## 修复关联

- 修复 change：`session-bounded-read-and-hotpath`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/pev.mjs`
- 回归测试：`tests/lib/evidence/session-log-cost.spec.mjs`
- 关联开放卡：`_backlog/bugs/BUG-345-trace-child-discovery-scans-workspace-bucket.md`
- 删掉了哪份事实副本或调用者义务：`checkPev` 通过 `loadLeadPevEvidence` 在单次运行内仅扫描一次子会话与 Lead 日志，并对损坏 Lead 日志做局部报错隔离而不中断后续 lane 评估。
