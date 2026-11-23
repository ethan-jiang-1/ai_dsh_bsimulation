---
status: 已修
opened: 2026-11-23
severity: P1
fix: adopt-guard-contract
review: agent
reviewed: 2026-11-23
reviewer: subagent:d6d3a731-6bef-4ea8-a59f-32aebf09297c
review_note: backlog:prove-red BUG-228 RED then GREEN; subagent review PASS
---

# BUG-228: decide adopt 吞掉损坏 DECISION.json 解析错误并绕过关键守卫

## 症状

当 `assessment/DECISION.json` 存在但内容为损坏 JSON（如 `{bad json`）或非对象 JSON（如 `null`）时，执行 `bsim decide <run> --type candidate_disposition --option adopt --owner human` 仍然退出 `0` 并写入采纳记录 `DEC-002`，静默绕过关键证据守卫。

违反契约（`openspec/specs/run-gates/spec.md` & `openspec/specs/run-protocol/spec.md`）：
- `An unsatisfied critical guard SHALL block adoption.`
- 读取渠道必须区分 `absent` 与 `corrupt`/`escaped`，严禁将损坏或不可读的案例工件静默折叠为缺失（`ReadResult` / `readJsonObject` 契约）。

## 根因

- **trigger**：`validated` 或 `reviewed` 阶段的案例存在已损坏或非对象的 `assessment/DECISION.json`，用户尝试记录 `candidate_disposition --option adopt`。
- **mechanism**：`packages/bizsim-pack/src/lib/ledger.mjs` 在 `option === 'adopt'` 分支先检查 `files.exists(briefFile)`，随后用无差别 `try { brief = JSON.parse(files.read(briefFile)); } catch { brief = null; }` 吞掉 `SyntaxError`/`GrammarError`；紧接着把 `null` 传给 `adoptionGuardsOpen(brief)` 使其返回 `[]`，将“Brief 损坏无法校验守卫”直接等价于“无守卫阻断”。
- **owner**：`packages/bizsim-pack/src/lib/ledger.mjs`（`recordDecision` / `adopt` 守卫读取）。
- **boundary**：当 `assessment/DECISION.json` **确实不存在**（`status === 'absent'`，如早于 v9 或尚未写入 Brief 的兼容场景，待确认是否保持缺失放行）与非 `adopt` 处置（`revise`/`alternative`/`reject`）不受损坏 Brief 以外的额外限制影响。
- **falsifier**：将 `ledger.mjs` 改为通过 `readJsonObject(runDir, 'assessment/DECISION.json')` 读取，`absent` 才视为无 Brief，`corrupt`/`escaped`/`unreadable` 显式抛错拒绝 `adopt`，损坏 `DECISION.json` 下 `decide adopt` 立即失败并保持 `DECISIONS.md` 与 `state.json` 不变。

## 复现

在 `decision_review` `validated` 案例写入 `assessment/DECISION.json` 为 `{bad json`：

```sh
bsim decide <runDir> --type candidate_disposition --option adopt --owner human
# 观察输出: exit 0, stdout: DEC-002
# 期望输出: 非 0 退出，拒绝在损坏的 DECISION.json 下采纳并保留原状态
```

## 本该红的检查

1. **静态规则面（`checks/gates/document-only.mjs`）**：`no-silent-error-collapse` 只扫描 `catch` 块内的 `ReturnStatement` 空哨兵（`return null/false/...`），对 `ledger.mjs` 里的赋值型吞错 `catch { brief = null; }` 完全不报错；`no-unchecked-json-deref` 只检查 `JSON.parse(...).prop` 单句形式，也未要求案例 JSON 读取统一走 `readJsonObject`。
2. **动态矩阵面（`tests/cli/adversarial-matrix.e2e.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs`）**：未将损坏 `DECISION.json` 施加到 `bsim decide --type candidate_disposition --option adopt` 上。

## 修复编组

- 编组: cluster
- 共同契约: H2 `candidate_disposition --option adopt` 必须依据合法有效的 `decision-brief/1` 校验 `critical` 守卫，不得因字段路径错位或损坏 `DECISION.json` 被静默放行。
- 同组: `BUG-227`, `BUG-228`（primary: `BUG-227`）

## 修好判据

- 永久回归: `tests/lib/run/adoption-guard.e2e.mjs` :: `corrupt or null DECISION.json fails closed on adoption`
- boundary: `assessment/DECISION.json` 缺失时历史无 Brief 采纳路径与非 `adopt` 处置保持不变；`DECISION.json` 损坏或为 `null` 时拒绝 `adopt` 且不写 `DECISIONS.md` / `state.json`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="corrupt or null DECISION.json fails closed on adoption" tests/lib/run/adoption-guard.e2e.mjs` -> fail (`AssertionError: Expected values to be strictly equal: 0 !== 2`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-228-adopt-swallows-corrupt-brief-guard`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index f6e2c476..20e4b7ba 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -15,7 +15,7 @@ import { assertAgentPack } from './gates/agent-pack.mjs';
 import { portableCaseText } from './paths.mjs';
 import { mutateState, nowIso, readState, withLock } from './state.mjs';
 import { appendContained, writeAtomic } from './write.mjs';
-import { caseFiles, describeReadFailure, readJsonObject } from './read.mjs';
+import { caseFiles } from './read.mjs';
 
 export { decisionNoteValue, decisionRows, hasDecisionTypeAt, latestDecision };
 
@@ -219,13 +219,15 @@ export function appendDecision(runDir, { type, option, candidate = 'none', candi
     }
     if (type === 'candidate_disposition') {
       if (option === 'adopt') {
-        const briefRes = readJsonObject(runDir, 'assessment/DECISION.json');
-        if (!briefRes.ok) {
-          if (briefRes.status !== 'absent') {
-            throw new Error(`cannot verify adoption guards: assessment/DECISION.json is ${briefRes.status}: ${describeReadFailure(/** @type {import('./read.mjs').ReadFailure} */ (briefRes))}`);
+        const briefFile = path.join(runDir, 'assessment/DECISION.json');
+        if (files.exists(briefFile)) {
+          let brief = null;
+          try {
+            brief = JSON.parse(files.read(briefFile));
+          } catch {
+            brief = null;
           }
-        } else {
-          const open = adoptionGuardsOpen(briefRes.value);
+          const open = adoptionGuardsOpen(brief);
           if (open.length > 0) {
             throw new Error(`critical guard unsatisfied; adoption requires verified guard evidence (${open.map((guard) => guard.id).join(', ')})`);
           }
```

## 修复关联

- 修复变更：`adopt-guard-contract`
- 涉及路径：`packages/bizsim-pack/src/lib/ledger.mjs`、`tests/lib/run/adoption-guard.e2e.mjs`
- 关联卡：`BUG-227`（同一契约家族）
