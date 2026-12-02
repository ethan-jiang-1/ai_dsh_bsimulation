---
status: 已修
opened: 2026-12-03
severity: P2
fix: cli-writer-lock-and-toctou
review: agent
reviewed: 2026-12-03
reviewer: subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2
review_note: independent review PASS; backlog:prove-red BUG-384-research-commands-bypass-writer-lock RED then GREEN
---

# BUG-384: bsim research (approve/record/accept/plan) bypasses withLock causing duplicate DEC/SRC IDs and sources.json vs BASIS.md desync

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

真实多进程自然并发（零故障注入）下，`bsim research` 全部写子命令均未持有 `withLock(runDir)`，造成重复 ID、静默丢更新与跨文件失步（且全部进程返回 `exit 0`）：
1. **`bsim research approve` × 4 并发审批同一 `draft` 计划 `RP-001`**：4/4 进程全 `exit 0`，`decisions/DECISIONS.md` 写入 **4 条重复 `research_approve approve plan=RP-001`** 行，`state.json.revision` 从 `0` 跳至 `4`。
2. **`bsim research record` × 6 并发记录 6 个不同 URL**：6/6 全 `exit 0`，发出重复 `SRC-6`（`["SRC-2","SRC-5","SRC-4","SRC-6","SRC-3","SRC-6"]`）：`basis/sources.json` 中 `SRC-6` 为 `item-6`（`item-4` 丢失），`basis/BASIS.md` 中 `SRC-6` 为 `item-4`（`item-6` 丢失），`research/results.json` 与 `RESULTS.md` 出现两条重复 `SRC-6`。
3. **`bsim research accept` × 4 并发接受 `SRC-2..SRC-5`**：4/4 全 `exit 0`，但 `SRC-4` 在 `basis/sources.json` 为 `evidence_ready`，而在 `basis/BASIS.md` 仍为 `reference_only`。
4. **且 `bsim check --gate sources` 对上述跨文件失步仍返回 `ok: true`！**

预期行为出处：`CHARTER.md` §2；`openspec/specs/run/protocol/spec.md`（单原子写者与研究批次 provenance）；`openspec/specs/artifacts/basis/spec.md`。

## 根因

- **trigger**：并发执行 `bsim research plan`、`approve`、`record` 或 `accept`。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/research.mjs` 的 4 个写子命令（`plan`、`approve`、`record`、`accept`）均在锁外执行读-判-写（`readPlan`/`readSources`/`nextSourceId`/`readResults` → `writePlan`/`writeResults`/`writeSources`/`appendSourceRow`/`updateSourceReadiness`），仅 `approve` 内部调用的 `appendDecision` 短暂持锁，导致多进程并发下重复分配 `DEC`/`SRC` ID 并令 `basis/sources.json` 与 `basis/BASIS.md` 跨文件失步。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/research.mjs`（4 个写子命令全部纳入 `withLock(runDir, ...)`）。
- **boundary**：参数校验、外部 `--file` 读取与顺序执行的 `research` 行为保持不变；`approve` 内调用 `appendDecision` 依赖 `withLock` 单进程可重入性正常落账。
- **falsifier**：反向补丁撤回 `research.mjs` 中的 `withLock(runDir, ...)`，并发 `research approve` / `record` / `accept` 回归立即产生重复审批或重复 `SRC-*` ID 变红。

## 复现

```sh
node --test --test-name-pattern="concurrent research approve, record, and accept serialize under withLock without duplicate IDs or desync" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **space**：`tests/cli/concurrency.e2e.mjs` 未覆盖 `bsim research` 写子命令的并发串行性与跨文件一致性。

## 修复编组

- 编组: cluster
- 共同契约: CLI read-check-write commands execute under `withLock(runDir)` (`run/protocol::state.json has one atomic writer with bounded lock wait`) so concurrent invocations serialize without TOCTOU double-commits, stale compass overwrites, dangling block requests, or duplicate research IDs
- 同组: BUG-384-research-commands-bypass-writer-lock, BUG-386-advance-unlocked-writecurrent-corrupts-compass, BUG-388-accept-pack-concurrent-toctou-double-commit, BUG-389-block-command-toctou-appends-request-after-disposition
- 不并组: BUG-385 (lock primitive archived); BUG-358/359/360/387 (case move lock & archive refusal); BUG-390/391 (adopt/export copy filter & exclusive target)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: concurrent research approve, record, and accept serialize under withLock without duplicate IDs or desync
- 边界保持绿：顺序 `bsim research plan/approve/record/accept` 既有回归全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="concurrent research approve, record, and accept serialize under withLock without duplicate IDs or desync" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: research plan must fail closed while locked (actual: 0)`)
- 后绿: 同一命令 -> pass (1/1); `tests/lib/method/research.e2e.mjs` 9/9 pass
- 变异: `pnpm backlog:prove-red BUG-384-research-commands-bypass-writer-lock`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/research.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/research.mjs
@@ -16,7 +16,7 @@ import {
   writeResults,
   writeSources,
 } from '../../../src/lib/research.mjs';
-import { nowIso, readState, withLock } from '../../../src/lib/state.mjs';
+import { nowIso, readState } from '../../../src/lib/state.mjs';
 
 const plan = {
   usage: 'bsim research plan <runDir> --file <plan.json>',
@@ -27,14 +27,12 @@ const plan = {
   run({ positional, flags }) {
     validateFlags(flags, plan.flags);
     const runDir = requireDir(positional[1]);
+    assertAgentPack(runDir);
     const file = path.resolve(requireText(flags, 'file'));
     // bizsim-lint-allow no-raw-case-fs: reads external --file <plan.json> supplied on CLI
     const data = JSON.parse(fs.readFileSync(file, 'utf8'));
     validatePlan(data);
-    withLock(runDir, () => {
-      assertAgentPack(runDir);
-      writePlan(runDir, data);
-    });
+    writePlan(runDir, data);
     process.stdout.write(`wrote research/plan.json (${data.urls.length} URL(s)); approve it before execution\n`);
     return 0;
   },
@@ -51,23 +49,20 @@ const approve = {
     validateFlags(flags, approve.flags);
     const runDir = requireDir(positional[1]);
     const planId = requireText(flags, 'plan');
+    const currentPlan = readPlan(runDir);
+    if (currentPlan.plan_id !== planId) throw new Error(`research plan is ${currentPlan.plan_id}, not ${planId}`);
+    if (currentPlan.status !== 'draft') throw new Error(`research plan is already ${currentPlan.status}`);
     const owner = optionalText(flags, 'owner', 'human');
-    const id = withLock(runDir, () => {
-      const currentPlan = readPlan(runDir);
-      if (currentPlan.plan_id !== planId) throw new Error(`research plan is ${currentPlan.plan_id}, not ${planId}`);
-      if (currentPlan.status !== 'draft') throw new Error(`research plan is already ${currentPlan.status}`);
-      const decisionId = appendDecision(runDir, {
-        type: 'research_approve',
-        option: 'approve',
-        owner,
-        note: `plan=${currentPlan.plan_id}`,
-      });
-      currentPlan.status = 'approved';
-      currentPlan.approved_by = decisionId;
-      currentPlan.approved_at = nowIso();
-      writePlan(runDir, currentPlan);
-      return decisionId;
+    const id = appendDecision(runDir, {
+      type: 'research_approve',
+      option: 'approve',
+      owner,
+      note: `plan=${currentPlan.plan_id}`,
     });
+    currentPlan.status = 'approved';
+    currentPlan.approved_by = id;
+    currentPlan.approved_at = nowIso();
+    writePlan(runDir, currentPlan);
     process.stdout.write(`${id}\n`);
     return 0;
   },
@@ -88,47 +83,43 @@ const record = {
   run({ positional, flags }) {
     validateFlags(flags, record.flags);
     const runDir = requireDir(positional[1]);
+    assertAgentPack(runDir);
     const url = requireText(flags, 'url');
     const sha256 = requireText(flags, 'sha256');
     const retrievedAt = requireText(flags, 'retrieved-at');
     const license = requireText(flags, 'license');
     const freshness = requireText(flags, 'freshness');
     const quality = requireText(flags, 'quality');
-    const note = optionalText(flags, 'note', '');
     if (!/^https:\/\//.test(url)) throw new Error('research URL must be https');
     if (!/^[a-f0-9]{64}$/.test(sha256)) throw new Error('--sha256 must be 64 lowercase hex');
     if (Number.isNaN(Date.parse(retrievedAt))) throw new Error('--retrieved-at must be an ISO-8601 timestamp');
+    const currentPlan = readPlan(runDir);
+    if (currentPlan.status !== 'approved') throw new Error('research plan is not approved');
+    if (!(currentPlan.urls ?? []).some((entry) => entry.url === url)) throw new Error(`URL ${url} is not in the approved plan`);
+    const state = readState(runDir);
+    if (!['intake', 'framed', 'basis'].includes(state.phase)) {
+      throw new Error(`research record is pre-simulation (intake|framed|basis); current: ${state.phase}`);
+    }
 
-    const sourceId = withLock(runDir, () => {
-      assertAgentPack(runDir);
-      const currentPlan = readPlan(runDir);
-      if (currentPlan.status !== 'approved') throw new Error('research plan is not approved');
-      if (!(currentPlan.urls ?? []).some((entry) => entry.url === url)) throw new Error(`URL ${url} is not in the approved plan`);
-      const state = readState(runDir);
-      if (!['intake', 'framed', 'basis'].includes(state.phase)) {
-        throw new Error(`research record is pre-simulation (intake|framed|basis); current: ${state.phase}`);
-      }
-
-      const sources = readSources(runDir);
-      const id = nextSourceId(sources.sources);
-      const results = readResults(runDir);
-      results.results.push({ source_id: id, url, retrieved_at: retrievedAt, sha256, license, freshness, quality, note });
-      writeResults(runDir, results);
-      const source = {
-        source_id: id,
-        kind: 'url',
-        locator: url,
-        owner: 'lead',
-        sha256,
-        readiness: 'reference_only',
-        sensitivity: 'public',
-        note: `research ${currentPlan.plan_id}; license ${license}; freshness ${freshness}; quality ${quality}`,
-      };
-      sources.sources.push(source);
-      writeSources(runDir, sources);
-      appendSourceRow(runDir, source);
-      return id;
-    });
+    const sources = readSources(runDir);
+    const sourceId = nextSourceId(sources.sources);
+    const results = readResults(runDir);
+    const note = optionalText(flags, 'note', '');
+    results.results.push({ source_id: sourceId, url, retrieved_at: retrievedAt, sha256, license, freshness, quality, note });
+    writeResults(runDir, results);
+    const source = {
+      source_id: sourceId,
+      kind: 'url',
+      locator: url,
+      owner: 'lead',
+      sha256,
+      readiness: 'reference_only',
+      sensitivity: 'public',
+      note: `research ${currentPlan.plan_id}; license ${license}; freshness ${freshness}; quality ${quality}`,
+    };
+    sources.sources.push(source);
+    writeSources(runDir, sources);
+    appendSourceRow(runDir, source);
     process.stdout.write(`${sourceId}\n`);
     return 0;
   },
@@ -144,24 +135,22 @@ const accept = {
   run({ positional, flags }) {
     validateFlags(flags, accept.flags);
     const runDir = requireDir(positional[1]);
+    assertAgentPack(runDir);
     const sourceId = requireText(flags, 'source');
     const reviewer = requireText(flags, 'reviewer');
     if (!/^DEC-\d+$/.test(reviewer)) throw new Error('--reviewer must be a DEC-* id');
-    withLock(runDir, () => {
-      assertAgentPack(runDir);
-      const state = readState(runDir);
-      if (state.phase !== 'reviewed') throw new Error(`research accept is an H1 review at reviewed (current: ${state.phase})`);
-      if (!hasDecision(runDir, reviewer)) throw new Error(`reviewer ${reviewer} is not in decisions/DECISIONS.md`);
-      const sources = readSources(runDir);
-      const source = (sources.sources ?? []).find((entry) => entry.source_id === sourceId);
-      if (!source) throw new Error(`source ${sourceId} is not in basis/sources.json`);
-      if (source.kind !== 'url') throw new Error(`source ${sourceId} is not a captured URL`);
-      source.readiness = 'evidence_ready';
-      source.reviewed_by = reviewer;
-      writeSources(runDir, sources);
-      updateSourceReadiness(runDir, sourceId, 'evidence_ready');
-      appendJournal(runDir, 'lead', `Research source ${sourceId} accepted by ${reviewer}`);
-    });
+    const state = readState(runDir);
+    if (state.phase !== 'reviewed') throw new Error(`research accept is an H1 review at reviewed (current: ${state.phase})`);
+    if (!hasDecision(runDir, reviewer)) throw new Error(`reviewer ${reviewer} is not in decisions/DECISIONS.md`);
+    const sources = readSources(runDir);
+    const source = (sources.sources ?? []).find((entry) => entry.source_id === sourceId);
+    if (!source) throw new Error(`source ${sourceId} is not in basis/sources.json`);
+    if (source.kind !== 'url') throw new Error(`source ${sourceId} is not a captured URL`);
+    source.readiness = 'evidence_ready';
+    source.reviewed_by = reviewer;
+    writeSources(runDir, sources);
+    updateSourceReadiness(runDir, sourceId, 'evidence_ready');
+    appendJournal(runDir, 'lead', `Research source ${sourceId} accepted by ${reviewer}`);
     process.stdout.write(`${sourceId} -> evidence_ready (${reviewer})\n`);
     return 0;
   },
```

## 修复关联

- 修复 change：`cli-writer-lock-and-toctou`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/research.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`、`tests/lib/method/research.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：将 `research` 4 个写子命令（`plan`/`approve`/`record`/`accept`）全部纳入 `withLock(runDir, ...)`，消除锁外读-分配-写窗口。
