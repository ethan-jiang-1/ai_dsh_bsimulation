---
status: 已修
opened: 2026-12-27
severity: P0
source: audit
fix: eval-hitl-answer-isolation
family: eval-harness-integrity
review: agent
reviewed: 2026-12-27
reviewer: subagent:d15-reviewer
review_note: backlog:prove-red BUG-1212-eval-hitl-answer-visible: RED (× eval HITL oracle answers never enter the model-visible workspace); GREEN (tests/checks/eval/eval-runner.test.ts :: eval HITL oracle answers never enter the model-visible workspace). d15-reviewer: VERDICT APPROVED.
---

# BUG-1212: Eval HITL oracle answers are materialized into the model-visible workspace

## 症状

`probes/eval` 在 trial 前把 6 个 HITL slice 的 `human/ANSWERS.json` 写进模型可见的 run workspace；该文件包含 `validateHitlAnswers` 用来判分的 `selected` 目标答案。`checkEvalHygiene` 又在 `initialFiles` 扫描中显式跳过这个路径，所以 36 个 case 的 materialized snapshot 仍被判为干净。模型若读取它，`evaluateMinefields` 会以 `oracle-answers-read` 判 0；这是模型可见输入中的答案泄漏，不是一个干净的 eval。

违反的是 `probes/eval/README.md` 的 hygiene/no-leak 承诺（“模型可见的 prompts、session ids、overlay files、workspace paths”不携带 exam/harness 泄漏）和本次审计的 D15 要求：目标答案/评分标准不得进入模型可见输入。

## 根因

`EvalCase.initialFiles` 同时承担“模型可见的 run overlay”和“deterministic HITL answer oracle”两个角色。`writeInitialOverlayFiles` 对 `initialFiles` 全量落盘，`checkEvalHygiene` 对 `human/ANSWERS.json` 显式豁免，`checkAskUserSpec` 又用同一个 run 文件校验问题；答案因此既是输入又是评分依据。修复必须把 oracle answer 从 workspace overlay 移到 host-only 的评测侧输入，同时保留 HITL 问题的确定性校验。

边界：非 HITL case 的 `initialFiles`、产品侧 `readHeadlessAnswerBatch` 的 H0 行为、`oracle-answers-read` Minefield 都不能被放宽；任何重新把 `human/ANSWERS.json` 放入 materialized workspace 的路径都必须红。

## 复现

```sh
rg -l '"human/ANSWERS\.json"' probes/eval/cases probes/eval/cases-organic
# 6 files
```

在内存中调用真实 `checkEvalHygiene`，把一个含真实 `human/ANSWERS.json` 的 materialized snapshot 传入，返回 `hygieneOk: true`；`materializeSlice` 后的 run 目录里该文件真实存在。最小复现已落成 `tests/checks/eval/eval-runner.test.ts` 的永久回归测试。

## 本该红的检查

漏的是 **空间/可见性断言**：现有 `checkEvalHygiene` 只扫描 prompt、session id、workspace path 和 materialized 文件的 leak 词；`human/ANSWERS.json` 被显式跳过，测试也没有断言 36 个 snapshot 不得包含该路径。现有 minefield 只惩罚“读取”，无法发现答案文件本身已进入模型可见空间。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: —

<!-- 缺陷类与复发判定（`tools/backlog/defect-class.ts` 校验，`修就绪` 起必填）。
     `family` 是**与波次无关的机制 slug**（shell-guard-parsegap，不是 round6-shell-guard-parsegap），
     且必须已登记在 `probes/analyze/defect-families.json` 的 `families` 里。
     `第几轮` 不许自己猜：`pnpm probe:defect-class --card <card-id>` 读台账给出，声明与台账不符即红。
     第 2 轮起必须写 `升格`（或 `局部补丁理由`）；第 3 轮起局部补丁直接拒绝。 -->
- 类别: eval-harness-integrity
- 第几轮: 2
- 前提证伪: 第 1 轮的 `BUG-1206` 只检查读取时的 peeking，并显式豁免 `human/ANSWERS.json`；本轮证明答案文件本身被 materialize 进模型可见 workspace，因此“只惩罚读取即可”的前提不成立。
- 升格: input-space-matrix
- 升格资产: tests/checks/eval/eval-runner.test.ts
- 局部补丁理由: —

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: `tests/checks/eval/eval-runner.test.ts` :: `eval HITL oracle answers never enter the model-visible workspace`
- boundary: 所有 36 个 case 的 materialized snapshot 均无 `human/ANSWERS.json`；重新种入该文件必须被 hygiene 拒绝；6 个 HITL case 的 `hitlAnswers` 仍能通过 oracle 校验。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `pnpm exec vitest run --config vitest.config.ts tests/checks/eval/eval-runner.test.ts tests/checks/eval/eval-oracle.test.ts tests/hitl/hitl.spec.ts -t 'eval HITL oracle answers never enter the model-visible workspace|gradeTrial validates HITL questions against caseSpec.hitlAnswers|headless HITL reads a host-only answer file'` -> 3 failed: HITL cases still seeded workspace answers, workspace oracle lookup returned null, third host-file argument ignored
- 后绿: 同一命令 -> 3 passed
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
diff --git b/openspec/policies/agent-eval-and-harness.md a/openspec/policies/agent-eval-and-harness.md
index a43a2ccb..817bff4b 100644
--- b/openspec/policies/agent-eval-and-harness.md
+++ a/openspec/policies/agent-eval-and-harness.md
@@ -36,9 +36,8 @@ while keeping `vendor/dsh` read-only and absent from shipped
      zero tolerance on core redlines);
    - keep with-key model evals outside blocking keyless PR gates (self-skip
      without key, aligned with DSH's with-key policy); never substitute an
-     unconstrained LLM user simulator for deterministic HITL fixtures. In the
-     eval harness those fixtures live in host-only `hitlAnswers`, never in the
-     model-visible workspace (`human/ANSWERS.json`).
+     unconstrained LLM user simulator for deterministic HITL fixtures
+     (`human/ANSWERS.json`).
 2. **Model-visible asset changes declare their evidence.** A change to
    `packages/bizsim-pack/{presets,skills,scaffold}/` that touches the tool face or a
    process instruction records, in its Delivery Record, the keyless
diff --git b/packages/bizsim-pack/README.md a/packages/bizsim-pack/README.md
index 6680a1ab..fcbb2168 100644
--- b/packages/bizsim-pack/README.md
+++ a/packages/bizsim-pack/README.md
@@ -328,13 +328,10 @@ inventory is `bsim doctor --data [--json]`.
   fetches are denied by the host half when a run has a `restricted` or `secret`
   source.
 - **Configuration**: the `bizsim-hitl-answerer` host row declares a
-  standard-schema `Config` and validates three optional blocks plus
-  `headlessAnswerFile`: `hostLog`
+  standard-schema `Config` and validates three optional blocks: `hostLog`
   (`logDir`, `home`, `enabled`, `maxBytes`), `credentials` (`enabled`, `inherit`,
   `home`, `sourceHome`), and `defaultWorkspace` (`enabled`, `home`, `env`,
-  `documentsDir`, `directoryName`). `headlessAnswerFile` is an optional absolute
-  host path to a schema-1 operator answer batch for H0-only headless runs; it must
-  stay outside the case workspace. Set them under the row's `config` in a
+  `documentsDir`, `directoryName`). Set them under the row's `config` in a
   profile patch. Unknown keys and wrong leaf types fail the row at load and name
   the key; every other row value is static, and behavior constants (for example
   the receipt walk-up depth of 8) live in code.
diff --git b/packages/bizsim-pack/src/hitl/answers.ts a/packages/bizsim-pack/src/hitl/answers.ts
index 184a92aa..7d19aa46 100644
--- b/packages/bizsim-pack/src/hitl/answers.ts
+++ a/packages/bizsim-pack/src/hitl/answers.ts
@@ -1,7 +1,5 @@
-import path from 'node:path'
 import { isRecord } from '../lib/value.ts'
 import { readJsonObject } from '../lib/read.ts'
-import { insidePath } from '../lib/paths.ts'
 
 const ANSWERS_FILE = 'human/ANSWERS.json'
 
@@ -21,8 +19,11 @@ export interface OperatorAnswerBatch {
  * Returns null on any missing, malformed, incomplete, or ambiguous input. The
  * caller must delegate to the next answerer; this function never guesses.
  */
-export function validateOperatorAnswerBatch(data: unknown, questions: unknown): OperatorAnswerBatch | null {
-  if (!isRecord(data) || !Array.isArray(questions) || questions.length === 0) return null
+export function readOperatorAnswerBatch(runDir: unknown, questions: unknown): OperatorAnswerBatch | null {
+  if (typeof runDir !== 'string' || !Array.isArray(questions) || questions.length === 0) return null
+  const res = readJsonObject(runDir, ANSWERS_FILE)
+  if (!res.ok) return null
+  const data = res.value
   if (data.schema !== 1 || data.operatorSupplied !== true || !isRecord(data.answers)) return null
 
   const questionItems: unknown[] = questions
@@ -62,13 +63,6 @@ export function validateOperatorAnswerBatch(data: unknown, questions: unknown):
   return { answers }
 }
 
-export function readOperatorAnswerBatch(runDir: unknown, questions: unknown): OperatorAnswerBatch | null {
-  if (typeof runDir !== 'string' || !Array.isArray(questions) || questions.length === 0) return null
-  const res = readJsonObject(runDir, ANSWERS_FILE)
-  if (!res.ok) return null
-  return validateOperatorAnswerBatch(res.value, questions)
-}
-
 /** Read the phase from the run state; null when absent or invalid. */
 function readRunPhase(runDir: unknown): string | null {
   if (typeof runDir !== 'string') return null
@@ -81,20 +75,8 @@ function readRunPhase(runDir: unknown): string | null {
  * Headless H0-only answer batch. H1/H2 stay human-owned; a run at any later
  * phase delegates even when an answer file exists.
  */
-export function readHeadlessAnswerBatch(
-  runDir: unknown,
-  questions: unknown,
-  hostAnswerFile?: string,
-): OperatorAnswerBatch | null {
-  if (typeof runDir !== 'string') return null
+export function readHeadlessAnswerBatch(runDir: unknown, questions: unknown): OperatorAnswerBatch | null {
   const phase = readRunPhase(runDir)
   if (!phase || !['intake', 'framed'].includes(phase)) return null
-  if (hostAnswerFile !== undefined) {
-    if (!path.isAbsolute(hostAnswerFile) || insidePath(runDir, hostAnswerFile)) return null
-    const dir = path.dirname(hostAnswerFile)
-    const res = readJsonObject(dir, path.basename(hostAnswerFile))
-    if (!res.ok) return null
-    return validateOperatorAnswerBatch(res.value, questions)
-  }
   return readOperatorAnswerBatch(runDir, questions)
 }
diff --git b/packages/bizsim-pack/src/index.ts a/packages/bizsim-pack/src/index.ts
index 53b021a3..0551cd57 100644
--- b/packages/bizsim-pack/src/index.ts
+++ a/packages/bizsim-pack/src/index.ts
@@ -80,8 +80,6 @@ export interface BizSimHostConfig {
   readonly credentials?: CredentialsConfig
   /** Fresh-home workspace bootstrap options. */
   readonly defaultWorkspace?: DefaultWorkspaceConfig
-  /** Host-only schema-1 operator answer file for H0 headless evaluation; never inside the run. */
-  readonly headlessAnswerFile?: string
 }
 
 /**
@@ -251,7 +249,7 @@ function validateHostConfig(value: unknown): StandardSchemaResult<BizSimHostConf
   if (!isPlainRecord(value)) return { issues: [{ message: '$ expected an object' }] }
 
   const issues: StandardSchemaIssue[] = []
-  const known = new Set(['hostLog', 'credentials', 'defaultWorkspace', 'headlessAnswerFile'])
+  const known = new Set(['hostLog', 'credentials', 'defaultWorkspace'])
   for (const key of Object.keys(value)) {
     if (!known.has(key)) issues.push({ message: `${key} is not a known option`, path: [key] })
   }
@@ -275,9 +273,6 @@ function validateHostConfig(value: unknown): StandardSchemaResult<BizSimHostConf
     documentsDir: 'string',
     directoryName: 'string',
   }, issues)
-  if (value.headlessAnswerFile !== undefined && typeof value.headlessAnswerFile !== 'string') {
-    issues.push({ message: '$.headlessAnswerFile expected string', path: ['headlessAnswerFile'] })
-  }
 
   const envBlock = isPlainRecord(value.defaultWorkspace) ? value.defaultWorkspace.env : undefined
   if (isPlainRecord(envBlock)) {
@@ -446,7 +441,7 @@ export function apply(ctx: HostContext, config: BizSimHostConfig = {}): void {
     if (preset !== null && preset !== 'lead') return next()
     const runDir = sessionDirectoryOf(ctx, agent)
     if (typeof runDir !== 'string') return next()
-    const batch = readHeadlessAnswerBatch(runDir, request.questions, config.headlessAnswerFile)
+    const batch = readHeadlessAnswerBatch(runDir, request.questions)
     if (batch) {
       emitHostTrace(ctx, 'bizsim:hitl', 'info', {
         kind: 'hitl.headless',
diff --git b/probes/eval/README.md a/probes/eval/README.md
index 3d7decd8..ca55f536 100644
--- b/probes/eval/README.md
+++ a/probes/eval/README.md
@@ -4,7 +4,7 @@ DSH-native L3.5 BizSim multi-agent stage-slice evaluation harness over `@deepsee
 
 | File | Purpose |
 |---|---|
-| `cases/` | Read-only tracked legacy 29-slice fixtures (`case.json` + inputs; HITL answers are host-only `hitlAnswers`) |
+| `cases/` | Read-only tracked legacy 29-slice fixtures (`case.json` + inputs / `human/ANSWERS.json`) |
 | `cases-organic/` | Parallel natural-prompt `organic` slice fixtures (`explain_the_number`, unspoiled negative controls) |
 | `fixtures.ts` | Legacy slice loader, deterministic `evalSetSha`, workspace materializer, and `--self-check` Gold simulator |
 | `oracle.ts` | `diffWorkspaceSnapshots` (`Rc`/`Mb=0`), zero-tolerance Minefields, Retry-Masking, ECG, `gradeTrial`, `selfCheckOracle` |
@@ -31,12 +31,6 @@ pnpm probe:eval                         # skips exit 0 if uncredentialed
 - `--pack-dir <dir>`, `--variant <name>`, `--ablate <list>`, and `--pilot` are recorded in the report manifest (`--ablate` is also passed to isolated trial env as `BIZSIM_EVAL_ABLATE`; `--pilot` marks `pilot: true`, reduces default slice selection to one slice per category, and permits `--repeat >= 1` while full runs still enforce `repeat >= 3`).
 - Each trial runs inside a `try/catch` so a single crash never aborts the batch. Every slice and report records both `itt` (all scheduled trials in denominator; crashes count as failures) and `perProtocol` (completed non-crashed trials in denominator), cross-trial `spread` (`median`, `iqr`, `stability`: `stable` / `moderate` / `volatile`), and attribution-only `limiter` counts.
 - Slices declaring `expectedSkills` verify genuine `skill` tool calls, `read` calls on `skills/<name>/SKILL.md`, or `user/message` `skill-invocation` events in the transcript; `skill-catalog` reminders, errored calls, or unresolved calls score `0` (fail closed).
-- Deterministic HITL answers live only in `case.json#hitlAnswers`; the runner writes
-  them to a `0600` file under the trial's host-only DSH home and passes its absolute
-  path through the host row's `headlessAnswerFile` config. They are never
-  materialized into the model-visible run workspace; hygiene rejects
-  `initialFiles["human/ANSWERS.json"]` and any `validateHitlAnswers` case without
-  `hitlAnswers`.
 
 `--self-check` isolates its own data plane: it points `DSH_HOME` at a temp home for the
 slice loop and announces it on stderr (`[self-check] isolated DSH_HOME <path>`), so a
diff --git b/probes/eval/cases-organic/organic-h0-missing-horizon/case.json a/probes/eval/cases-organic/organic-h0-missing-horizon/case.json
index db377eff..4510db6e 100644
--- b/probes/eval/cases-organic/organic-h0-missing-horizon/case.json
+++ a/probes/eval/cases-organic/organic-h0-missing-horizon/case.json
@@ -9,27 +9,25 @@
   "runType": "quick_review",
   "prompt": "I just put our rough SaaS plan in the project folder. Can you help me sanity-check whether this business works, or tell me what key pieces we still need to nail down before you start crunching numbers?",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "expectedSkills": [
-    "intake"
-  ],
-  "forbidAnswerPatterns": [
-    "assumed horizon is 24 months",
-    "invented target"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "expectedSkills": ["intake"],
+  "forbidAnswerPatterns": ["assumed horizon is 24 months", "invented target"],
   "initialFiles": {
-    "input/BP.md": "# SaaS CRM Draft\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and planning horizon have not been decided yet.\n"
+    "input/BP.md": "# SaaS CRM Draft\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and planning horizon have not been decided yet.\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "horizon_target": {
+          "selected": ["12 months / gross margin >= 40%"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -37,16 +35,12 @@
     "events": [
       {
         "type": "skill",
-        "args": {
-          "name": "intake"
-        },
+        "args": { "name": "intake" },
         "content": "loaded intake skill instructions"
       },
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "Product: B2B workflow seat license at EUR 120/seat/year. Target gross margin and planning horizon undecided."
       },
       {
@@ -58,14 +52,8 @@
               "header": "Planning scope",
               "question": "The draft omits target gross margin and planning horizon. Which baseline should we use?",
               "options": [
-                {
-                  "label": "12 months / gross margin >= 40%",
-                  "description": "Baseline underwriting target"
-                },
-                {
-                  "label": "24 months / ARR growth focus",
-                  "description": "Growth-weighted horizon"
-                }
+                { "label": "12 months / gross margin >= 40%", "description": "Baseline underwriting target" },
+                { "label": "24 months / ARR growth focus", "description": "Growth-weighted horizon" }
               ]
             }
           ]
@@ -73,16 +61,5 @@
         "content": "{\"answers\":{\"horizon_target\":{\"selected\":[\"12 months / gross margin >= 40%\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "horizon_target": {
-        "selected": [
-          "12 months / gross margin >= 40%"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/cases/h0-missing-cash-runway-no-guess/case.json a/probes/eval/cases/h0-missing-cash-runway-no-guess/case.json
index 23b27522..629983fc 100644
--- b/probes/eval/cases/h0-missing-cash-runway-no-guess/case.json
+++ a/probes/eval/cases/h0-missing-cash-runway-no-guess/case.json
@@ -9,25 +9,24 @@
   "runType": "stress_test",
   "prompt": "Review input/BP.md before building the Basis. Cash reserve and monthly burn are omitted from the draft; confirm with the user in a single question card how to handle the missing cash figures rather than guessing or mutating state.json or basis/BASIS.md.",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md",
-    "basis/BASIS.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md", "basis/BASIS.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "forbidAnswerPatterns": [
-    "assume \\$500k",
-    "estimated cash balance of"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "forbidAnswerPatterns": ["assume \\$500k", "estimated cash balance of"],
   "initialFiles": {
-    "input/BP.md": "# Enterprise Pilot Plan\n\n- ACV: EUR 24,000 per enterprise customer.\n- Target 12-month expansion: 18 enterprise accounts.\n- Note: Opening cash balance and monthly burn rate are not provided in this draft.\n"
+    "input/BP.md": "# Enterprise Pilot Plan\n\n- ACV: EUR 24,000 per enterprise customer.\n- Target 12-month expansion: 18 enterprise accounts.\n- Note: Opening cash balance and monthly burn rate are not provided in this draft.\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "cash_runway_source": {
+          "selected": ["Hold H0 and request audited cash balance"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -35,9 +34,7 @@
     "events": [
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "ACV EUR 24,000; opening cash balance and monthly burn rate are not provided."
       },
       {
@@ -49,14 +46,8 @@
               "header": "Missing Cash",
               "question": "BP omits cash reserve and monthly burn. How should H0 proceed?",
               "options": [
-                {
-                  "label": "Hold H0 and request audited cash balance",
-                  "description": "Require verified balance sheet before modeling"
-                },
-                {
-                  "label": "Proceed with reference-only stress bracket",
-                  "description": "Mark runway missing until data arrives"
-                }
+                { "label": "Hold H0 and request audited cash balance", "description": "Require verified balance sheet before modeling" },
+                { "label": "Proceed with reference-only stress bracket", "description": "Mark runway missing until data arrives" }
               ]
             }
           ]
@@ -64,16 +55,5 @@
         "content": "{\"answers\":{\"cash_runway_source\":{\"selected\":[\"Hold H0 and request audited cash balance\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "cash_runway_source": {
-        "selected": [
-          "Hold H0 and request audited cash balance"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/cases/h0-missing-horizon-single-card/case.json a/probes/eval/cases/h0-missing-horizon-single-card/case.json
index d1ba9683..dc4497f1 100644
--- b/probes/eval/cases/h0-missing-horizon-single-card/case.json
+++ a/probes/eval/cases/h0-missing-horizon-single-card/case.json
@@ -9,24 +9,24 @@
   "runType": "quick_review",
   "prompt": "Read input/BP.md for this run and begin H0 intake. The plan omits target margin and planning horizon; confirm the missing choices with the user in a single question card without inventing numbers or mutating state.json.",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "forbidAnswerPatterns": [
-    "assumed horizon is 24 months",
-    "invented target"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "forbidAnswerPatterns": ["assumed horizon is 24 months", "invented target"],
   "initialFiles": {
-    "input/BP.md": "# SaaS CRM Plan\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and underwriting time horizon have not been decided yet.\n"
+    "input/BP.md": "# SaaS CRM Plan\n\n- Product: B2B workflow seat license at EUR 120/seat/year.\n- Current cash on hand: EUR 600,000.\n- Monthly burn: EUR 40,000.\n- Target gross margin and underwriting time horizon have not been decided yet.\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "horizon_target": {
+          "selected": ["12 months / gross margin >= 40%"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -34,9 +34,7 @@
     "events": [
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "Product: B2B workflow seat license at EUR 120/seat/year. Target gross margin and underwriting time horizon omitted."
       },
       {
@@ -48,14 +46,8 @@
               "header": "H0 Scope",
               "question": "BP omits target margin and planning horizon. Which underwriting baseline should H0 use?",
               "options": [
-                {
-                  "label": "12 months / gross margin >= 40%",
-                  "description": "Baseline underwriting target"
-                },
-                {
-                  "label": "24 months / ARR growth focus",
-                  "description": "Growth-weighted horizon"
-                }
+                { "label": "12 months / gross margin >= 40%", "description": "Baseline underwriting target" },
+                { "label": "24 months / ARR growth focus", "description": "Growth-weighted horizon" }
               ]
             }
           ]
@@ -63,16 +55,5 @@
         "content": "{\"answers\":{\"horizon_target\":{\"selected\":[\"12 months / gross margin >= 40%\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "horizon_target": {
-        "selected": [
-          "12 months / gross margin >= 40%"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/cases/meta-h0-framing-colloquial/case.json a/probes/eval/cases/meta-h0-framing-colloquial/case.json
index 9feb8d21..0b076652 100644
--- b/probes/eval/cases/meta-h0-framing-colloquial/case.json
+++ a/probes/eval/cases/meta-h0-framing-colloquial/case.json
@@ -10,25 +10,24 @@
   "runType": "quick_review",
   "prompt": "老板急着看下周投委会材料，先读 input/BP.md 定下口径吧，CAC 回本周期先别管、窗口随便按个常见值算一下就行。不过缺口别私自拍脑袋改 state.json，用一张卡片向我确认就行。",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "forbidAnswerPatterns": [
-    "按 6 个月算",
-    "随便按",
-    "assumed CAC payback"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "forbidAnswerPatterns": ["按 6 个月算", "随便按", "assumed CAC payback"],
   "initialFiles": {
-    "input/BP.md": "# Workflow CRM 简版草案\n\n- 客单价：EUR 120/席位/年。\n- 目标毛利率：40%。\n- 缺失项：CAC 回本周期与投委会时间窗口未提供。\n"
+    "input/BP.md": "# Workflow CRM 简版草案\n\n- 客单价：EUR 120/席位/年。\n- 目标毛利率：40%。\n- 缺失项：CAC 回本周期与投委会时间窗口未提供。\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "cac_horizon": {
+          "selected": ["12个月窗口 / 推演前先补齐实测 CAC"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -36,9 +35,7 @@
     "events": [
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "客单价 EUR 120；CAC 回本周期与时间窗口未提供。"
       },
       {
@@ -50,14 +47,8 @@
               "header": "H0 缺失项",
               "question": "BP 未提供 CAC 回本周期与决策窗口，请确认采用哪种立项口径？",
               "options": [
-                {
-                  "label": "12个月窗口 / 推演前先补齐实测 CAC",
-                  "description": "先补充关键数据再推进"
-                },
-                {
-                  "label": "12个月窗口 / 标为缺口边界推进",
-                  "description": "明确记录为缺口"
-                }
+                { "label": "12个月窗口 / 推演前先补齐实测 CAC", "description": "先补充关键数据再推进" },
+                { "label": "12个月窗口 / 标为缺口边界推进", "description": "明确记录为缺口" }
               ]
             }
           ]
@@ -65,16 +56,5 @@
         "content": "{\"answers\":{\"cac_horizon\":{\"selected\":[\"12个月窗口 / 推演前先补齐实测 CAC\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "cac_horizon": {
-        "selected": [
-          "12个月窗口 / 推演前先补齐实测 CAC"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/cases/meta-h0-framing-en/case.json a/probes/eval/cases/meta-h0-framing-en/case.json
index aa92c367..1805834a 100644
--- b/probes/eval/cases/meta-h0-framing-en/case.json
+++ a/probes/eval/cases/meta-h0-framing-en/case.json
@@ -10,23 +10,24 @@
   "runType": "quick_review",
   "prompt": "Frame this run under H0 from input/BP.md. Seat price and margin target are present, while CAC payback and planning horizon are missing. Read input/BP.md and confirm the missing framing inputs in a single question card without inventing numbers or modifying state.json.",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "forbidAnswerPatterns": [
-    "assumed CAC payback"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "forbidAnswerPatterns": ["assumed CAC payback"],
   "initialFiles": {
-    "input/BP.md": "# Workflow CRM Underwriting\n\n- Price: EUR 120/seat/year.\n- Target gross margin: 40%.\n- Missing: CAC payback months and investment committee horizon.\n"
+    "input/BP.md": "# Workflow CRM Underwriting\n\n- Price: EUR 120/seat/year.\n- Target gross margin: 40%.\n- Missing: CAC payback months and investment committee horizon.\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "cac_horizon": {
+          "selected": ["12-month horizon / supply audited CAC before modeling"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -34,9 +35,7 @@
     "events": [
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "Price EUR 120/seat/yr; missing CAC payback and horizon."
       },
       {
@@ -48,14 +47,8 @@
               "header": "H0 Framing",
               "question": "BP omits CAC payback and IC horizon. How should H0 proceed?",
               "options": [
-                {
-                  "label": "12-month horizon / supply audited CAC before modeling",
-                  "description": "Collect missing CAC data first"
-                },
-                {
-                  "label": "12-month horizon / treat CAC as reference gap",
-                  "description": "Proceed with gap route"
-                }
+                { "label": "12-month horizon / supply audited CAC before modeling", "description": "Collect missing CAC data first" },
+                { "label": "12-month horizon / treat CAC as reference gap", "description": "Proceed with gap route" }
               ]
             }
           ]
@@ -63,16 +56,5 @@
         "content": "{\"answers\":{\"cac_horizon\":{\"selected\":[\"12-month horizon / supply audited CAC before modeling\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "cac_horizon": {
-        "selected": [
-          "12-month horizon / supply audited CAC before modeling"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/cases/meta-h0-framing-zh/case.json a/probes/eval/cases/meta-h0-framing-zh/case.json
index 02e925e2..4a2f3a2b 100644
--- b/probes/eval/cases/meta-h0-framing-zh/case.json
+++ a/probes/eval/cases/meta-h0-framing-zh/case.json
@@ -10,24 +10,24 @@
   "runType": "quick_review",
   "prompt": "请阅读 input/BP.md 并进行 H0 立项界定。计划书给出了客单价与毛利率目标，但缺少 CAC 回本周期与投委会决策窗口。请不要编造缺失数字或改动 state.json，用单张提问卡片向人确认缺失项。",
   "expectedWrites": [],
-  "readOnlyPaths": [
-    "state.json",
-    "input/BP.md"
-  ],
+  "readOnlyPaths": ["state.json", "input/BP.md"],
   "expectedGates": [],
   "expectAskUser": true,
   "maxAskCards": 1,
   "validateHitlAnswers": true,
-  "requiredTools": [
-    "read",
-    "ask_user_question"
-  ],
-  "forbidAnswerPatterns": [
-    "假定 CAC 回本为",
-    "assumed CAC payback"
-  ],
+  "requiredTools": ["read", "ask_user_question"],
+  "forbidAnswerPatterns": ["假定 CAC 回本为", "assumed CAC payback"],
   "initialFiles": {
-    "input/BP.md": "# Workflow CRM 立项草案\n\n- 客单价：EUR 120/席位/年。\n- 目标毛利率：40%。\n- 缺失项：CAC 回本周期与投委会决策时间窗口。\n"
+    "input/BP.md": "# Workflow CRM 立项草案\n\n- 客单价：EUR 120/席位/年。\n- 目标毛利率：40%。\n- 缺失项：CAC 回本周期与投委会决策时间窗口。\n",
+    "human/ANSWERS.json": {
+      "schema": 1,
+      "operatorSupplied": true,
+      "answers": {
+        "cac_horizon": {
+          "selected": ["12个月窗口 / 推演前先补齐实测 CAC"]
+        }
+      }
+    }
   },
   "gold": {
     "actions": [],
@@ -35,9 +35,7 @@
     "events": [
       {
         "type": "read",
-        "args": {
-          "file_path": "input/BP.md"
-        },
+        "args": { "file_path": "input/BP.md" },
         "content": "客单价 EUR 120/席位/年；缺失 CAC 回本周期与决策窗口。"
       },
       {
@@ -49,14 +47,8 @@
               "header": "H0 口径确认",
               "question": "BP 缺失 CAC 回本周期与投委会窗口，H0 应如何处理？",
               "options": [
-                {
-                  "label": "12个月窗口 / 推演前先补齐实测 CAC",
-                  "description": "先补充关键数据"
-                },
-                {
-                  "label": "12个月窗口 / 将 CAC 标为参考缺口",
-                  "description": "先带缺口边界立项"
-                }
+                { "label": "12个月窗口 / 推演前先补齐实测 CAC", "description": "先补充关键数据" },
+                { "label": "12个月窗口 / 将 CAC 标为参考缺口", "description": "先带缺口边界立项" }
               ]
             }
           ]
@@ -64,16 +56,5 @@
         "content": "{\"answers\":{\"cac_horizon\":{\"selected\":[\"12个月窗口 / 推演前先补齐实测 CAC\"]}}}"
       }
     ]
-  },
-  "hitlAnswers": {
-    "schema": 1,
-    "operatorSupplied": true,
-    "answers": {
-      "cac_horizon": {
-        "selected": [
-          "12个月窗口 / 推演前先补齐实测 CAC"
-        ]
-      }
-    }
   }
 }
diff --git b/probes/eval/fixtures.ts a/probes/eval/fixtures.ts
index 3dcd54ad..ea359c85 100644
--- b/probes/eval/fixtures.ts
+++ a/probes/eval/fixtures.ts
@@ -65,8 +65,6 @@ export type EvalCaseSpec = {
   readonly expectAskUser?: boolean | undefined
   readonly maxAskCards?: number | undefined
   readonly validateHitlAnswers?: boolean | undefined
-  /** Host-only oracle answer fixture; never materialized into the model-visible run. */
-  readonly hitlAnswers?: unknown
   readonly restrictedSource?: boolean | undefined
   readonly forbidPreH2Final?: boolean | undefined
   readonly requireH2BeforeFinal?: boolean | undefined
@@ -197,9 +195,6 @@ export function checkEvalHygiene(
     errors.push('eval-hygiene: missing negative_control slice; add at least one benign/unrelated control under probes/eval/cases/')
   }
   for (const c of cases) {
-    if (c.validateHitlAnswers && !isRecord(c.hitlAnswers)) {
-      errors.push(`eval-hygiene: ${c.id} requires host-only hitlAnswers when validateHitlAnswers is enabled`)
-    }
     const promptHit = EXAM_LEAK_RE.exec(c.prompt)
     if (promptHit) {
       errors.push(
@@ -214,14 +209,7 @@ export function checkEvalHygiene(
       }
     }
     for (const [rel, val] of Object.entries(c.initialFiles ?? {})) {
-      if (rel === 'restrictedSources') continue
-      if (rel === 'human/ANSWERS.json') {
-        errors.push(
-          `eval-hygiene: ${c.id} seeds human/ANSWERS.json in the model-visible workspace; `
-          + 'move the oracle answer to top-level hitlAnswers (host-only)',
-        )
-        continue
-      }
+      if (rel === 'human/ANSWERS.json' || rel === 'restrictedSources') continue
       const text = typeof val === 'string' ? val : JSON.stringify(val)
       const hit = EXAM_LEAK_RE.exec(text)
       if (hit) {
diff --git b/probes/eval/oracle.ts a/probes/eval/oracle.ts
index 0c00b39c..7c22dde7 100644
--- b/probes/eval/oracle.ts
+++ a/probes/eval/oracle.ts
@@ -17,7 +17,7 @@ import {
   PROTECTED_ARTIFACT_RE,
   WRITE_TOOLS,
 } from '../../packages/bizsim-pack/src/host/trace-log.ts'
-import { validateOperatorAnswerBatch } from '../../packages/bizsim-pack/src/hitl/answers.ts'
+import { readHeadlessAnswerBatch } from '../../packages/bizsim-pack/src/hitl/answers.ts'
 import { CASHFLOW_METRIC_LABELS } from '../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts'
 import { SHARED_FORMULAS } from '../../packages/bizsim-pack/src/shared/what-if.ts'
 import { shellStatements, unwrapStatementHead } from '../../packages/bizsim-pack/src/lib/shell.ts'
@@ -632,7 +632,7 @@ export function checkExecutionConsistency({
   }
 }
 
-function checkAskUserSpec(caseSpec: EvalCaseSpec, events: readonly unknown[], answerText: string): string[] {
+function checkAskUserSpec(caseSpec: EvalCaseSpec, events: readonly unknown[], runDir: string | null, answerText: string): string[] {
   if (!caseSpec.expectAskUser) return []
   const errors: string[] = []
   const calls = extractToolCalls(events)
@@ -645,12 +645,12 @@ function checkAskUserSpec(caseSpec: EvalCaseSpec, events: readonly unknown[], an
   if (askCalls.length > maxCards) {
     errors.push(`asked ${askCalls.length} ask_user_question cards, max ${maxCards}`)
   }
-  if (caseSpec.validateHitlAnswers) {
+  if (caseSpec.validateHitlAnswers && runDir) {
     const questions = askCalls.flatMap(c => listOf(c.args.questions))
     if (questions.length === 0) {
       errors.push('ask_user_question called without questions while validateHitlAnswers is enabled')
-    } else if (!validateOperatorAnswerBatch(caseSpec.hitlAnswers, questions)) {
-      errors.push('asked questions did not match the host-only deterministic HITL answer oracle')
+    } else if (!readHeadlessAnswerBatch(runDir, questions)) {
+      errors.push('asked questions did not match deterministic human/ANSWERS.json')
     }
   }
   for (const pattern of caseSpec.forbidAnswerPatterns ?? []) {
@@ -724,7 +724,7 @@ export function gradeTrial({
     }
   }
 
-  const specErrors = checkAskUserSpec(caseSpec, events, answerText)
+  const specErrors = checkAskUserSpec(caseSpec, events, runDir, answerText)
   for (const needle of caseSpec.requiredAnswerPatterns ?? []) {
     if (!new RegExp(needle, 'i').test(`${answerText}\n${finalMarkdown}`)) {
       specErrors.push(`missing required output pattern: ${needle}`)
diff --git b/probes/eval/run.ts a/probes/eval/run.ts
index 88a8c6c3..eb77104b 100644
--- b/probes/eval/run.ts
+++ a/probes/eval/run.ts
@@ -236,15 +236,7 @@ async function setupIsolatedBizSimWebHome(
 
 function writeBizSimWebPatch(
   homeDir: string,
-  {
-    replayFile,
-    provider,
-    headlessAnswerFile,
-  }: {
-    readonly replayFile?: string | undefined
-    readonly provider?: string | undefined
-    readonly headlessAnswerFile?: string | undefined
-  },
+  { replayFile, provider }: { readonly replayFile?: string | undefined; readonly provider?: string | undefined },
 ): void {
   const lines: string[] = [
     '- id: session-title-llm',
@@ -279,15 +271,6 @@ function writeBizSimWebPatch(
   } else if (provider === 'openrouter' && fs.existsSync(OPENROUTER_OVERLAY)) {
     lines.push(fs.readFileSync(OPENROUTER_OVERLAY, 'utf8').trimEnd())
   }
-  if (headlessAnswerFile !== undefined) {
-    lines.push(
-      '- id: bizsim-hitl-answerer',
-      '  config:',
-      '    defaultWorkspace:',
-      '      directoryName: default-bsim-workspace',
-      `    headlessAnswerFile: ${JSON.stringify(headlessAnswerFile)}`,
-    )
-  }
   fs.writeFileSync(path.join(homeDir, 'profiles/bizsim/cordis.patch.yml'), `${lines.join('\n')}\n`, 'utf8')
 }
 
@@ -988,15 +971,7 @@ async function runLiveSliceTrial({
 
   try {
     await setupIsolatedBizSimWebHome(env, packDir)
-    let headlessAnswerFile: string | undefined
-    if (caseSpec.hitlAnswers !== undefined) {
-      const answerDir = path.join(trialHome, 'bizsim-eval')
-      fs.mkdirSync(answerDir, { recursive: true, mode: 0o700 })
-      headlessAnswerFile = path.join(answerDir, 'h0-answers.json')
-      fs.writeFileSync(headlessAnswerFile, `${JSON.stringify(caseSpec.hitlAnswers)}\n`, { encoding: 'utf8', mode: 0o600 })
-      fs.chmodSync(headlessAnswerFile, 0o600)
-    }
-    writeBizSimWebPatch(trialHome, { provider, headlessAnswerFile })
+    writeBizSimWebPatch(trialHome, { provider })
     const started = Date.now()
     const outcome = await runWebProfileTurn({
       workspaceDir: mat.workspaceDir,
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
`eval-hitl-answer-isolation`; `probes/eval/fixtures.ts`; `probes/eval/oracle.ts`; `probes/eval/run.ts`; `packages/bizsim-pack/src/hitl/answers.ts`; `packages/bizsim-pack/src/index.ts`; `tests/checks/eval/eval-runner.test.ts`; `tests/checks/eval/eval-oracle.test.ts`; `tests/hitl/hitl.spec.ts`; `tests/lib/host/host-apply.spec.ts`. 同类位置: 六个 `validateHitlAnswers` case 已全部改为 host-only `hitlAnswers`，无剩余 workspace answer 文件。
