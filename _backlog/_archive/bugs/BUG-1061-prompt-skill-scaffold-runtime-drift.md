---
status: 已修
opened: 2026-12-23
severity: P1
source: audit
fix: round6-gates-protocol-and-cli-truth
family: round6-prompt-runtime-drift
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1061-prompt-skill-scaffold-runtime-drift: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1061: prompt/skill/scaffold instructions drift from runtime gates and CLI usage

## 症状

Four concrete mismatches exist between model-facing pack prompts/skills/scaffold docs and the live runtime gates/CLI:
1. Both `packages/bizsim-pack/presets/validator/preset.patch.yml` and `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md` omit the mandatory `validated_by: validator` header enforced by `packages/bizsim-pack/src/lib/gates/pev.ts` (`VALIDATE.md missing validated_by`). Additionally, `preset.patch.yml` omits `source_iteration`, `source_basis_digest`/`plan_digest`, `comparison_round`, `## Hook results`, and `## Findings`.
2. `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`decide.usage`, printed by `bsim --help`) lists `--type <frame_run|basis_authorize|review_route|block_disposition|candidate_selection|candidate_disposition>` and omits `research_approve`, even though `DECISION_TYPES` in `packages/bizsim-pack/src/lib/ledger.ts` accepts it and `packages/bizsim-pack/src/hitl/egress.ts` governs it.
3. `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md` claims `"The PEV gate checks only active_candidate; a non-active lane is superseded."`, contradicting `packages/bizsim-pack/src/lib/gates/pev.ts`, which checks every member in `comparisonSet(runDir)` whenever `comparison_round >= 1` (and leaves `active_candidate` null for multi-member sets).
4. `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` says `"and stop option (recommended first)"`, misleadingly reading as if `stop` carries `(Recommended)` first (contradicting `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, where Confirm is `(Recommended)` first and Stop is last). Also, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md` omits `authorize` and `brief` from the `reviewed` and `closed` gate columns, though `packages/bizsim-pack/src/lib/gates/phase-gates.ts` enforces both on v9+ runs.

## 根因

Model-facing prompt/skill/scaffold docs are maintained separately from the runtime constants/tables (`DECISION_TYPES`, `phaseGates`, `checkPev`, `checkValidatorEvidence`) with no parity check asserting that documented headers, CLI `--type` enums, gate lists, and PEV lane semantics match the live code.

Boundary: changing prompt/skill/scaffold text must keep `pack` / `surface-source` / `docs-links` / `terms` gates green and preserve existing v7/v8 legacy case compatibility notes; do not weaken `pev.ts`, `phase-gates.ts`, or `ledger.ts` to match stale prose.

## 复现

Verified directly against live repository files and exports:
1. `grep -n 'validated_by' packages/bizsim-pack/presets/validator/preset.patch.yml packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
   - Observed: `NO validated_by in validator preset or skill`
   - Expected: both instruct the Validator to emit `validated_by: validator` matching `checkValidatorEvidence` in `packages/bizsim-pack/src/lib/gates/pev.ts`.
2. Inspect `COMMANDS.decide.usage` vs `DECISION_TYPES`:
   - Observed:
     ```text
     DECISION_TYPES: ["frame_run","basis_authorize","review_route","research_approve","block_disposition","candidate_selection","candidate_disposition"]
     usage includes research_approve: false
     ```
   - Expected: `decide.usage` matches `DECISION_TYPES` (or notes `research_approve` as human-only/fenced).
3. Compare `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md` (`PEV gate checks only active_candidate`) with `checkPev` in `packages/bizsim-pack/src/lib/gates/pev.ts` (`comparisonSet(runDir)` loop).
4. Compare `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` (`stop option (recommended first)`) with `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, and `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md` (`reviewed`/`closed` gate columns) with `PHASE_GATES` in `packages/bizsim-pack/src/lib/gates/phase-gates.ts`.

## 本该红的检查

检查面：模型提示词/脚手架与运行时契约一致性（断言覆盖）。当前没有任何门禁交叉比对 `presets/`、`skills/`、`scaffold/templates/run/reference/` 中的枚举、必写 header 或门禁列表与 `src/lib/gates/`、`src/lib/ledger.ts`、`scripts/bsim/commands/` 的真实定义。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/surface-source.test.ts` :: `validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C`
- 必须保持：既有 pack 构建、v9 门禁规则与零审批/双语文案门禁保持绿色。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/checks/gates/surface-source.test.ts -t "validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/checks/gates/surface-source.test.ts -t "validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1061-prompt-skill-scaffold-runtime-drift` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
index 4189d92e..d880ed54 100644
--- b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
@@ -34,7 +34,7 @@ No case exists yet; create nothing before human confirmation. Pre-case CLI (not
    - Five stages, one line each, marking `需要你` / `needs you`: 确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 (English: Frame · Basis · Simulate · Review · Decide); only 推演测算 / Simulate runs without the human. Trim to pace: quick review has no 专家会审 / Review; stress test's route step is finalize-or-stop.
    - Duration as a level only ("几分钟"/"30+ minutes"). Say the human is asked again if the Basis proves wrong; progress shows in the bar above the input. Case-bound twin: `reference/COMMUNICATION.md` §0 / §8.0.
 
-   **Ask one H0 card**: question, boundaries, resolved pace + reason, delivery language, `header` 确认问题 / "Frame" (never `H0`; still one question, one card), posture (`evidence`, `output`, custom `note`), research preview (if needed), BP summary + gaps, Confirm option (recommended first), and stop option last. Never pass `timeout` to `ask_user_question`.
+   **Ask one H0 card**: question, boundaries, resolved pace + reason, delivery language, `header` 确认问题 / "Frame" (never `H0`; still one question, one card), posture (`evidence`, `output`, custom `note`), research preview (if needed), BP summary + gaps, and stop option (recommended first). Never pass `timeout` to `ask_user_question`.
    On stop: state gaps, create nothing, and close the goal (`update_goal complete`, `"H0 stopped; no case"`) in a goal round or direct human turn (not bare `user-question-reply`).
 
 5. **On confirm, create once** (do not start Basis work in this turn):
diff --git b/packages/bizsim-pack/presets/validator/preset.patch.yml a/packages/bizsim-pack/presets/validator/preset.patch.yml
index ee16f001..599b96ca 100644
--- b/packages/bizsim-pack/presets/validator/preset.patch.yml
+++ a/packages/bizsim-pack/presets/validator/preset.patch.yml
@@ -14,7 +14,7 @@
               prefix: |-
                 你是 BizSim 的独立验证者（Validator）。你只做一件事：按 pev/<lane>/iter-<n>/PLAN.md 的 hooks，验证被指定的 assessment 或 candidate，写 VALIDATE.md。
                 可读：PLAN.md、被验证产物、basis/、scenarios/、brief 点名的 sources。不可读：EXECUTE.md 的推理、其他评审的 verdict。你不改被验证的产物，不写 PLAN/EXECUTE，不问人，不 present，不委派。
-                输出：pev/<lane>/iter-<n>/VALIDATE.md，含：validated_by: validator、source_iteration、source_basis_digest/plan_digest/comparison_round/source_set（含 PLAN.md）、validation_verdict（pass/fail/human_review_required）、## Hook results、## Findings、未覆盖项。
+                输出：pev/<lane>/iter-<n>/VALIDATE.md。固定内容：validation_verdict（pass/fail/human_review_required）、逐 hook 的检查结果、finding（finding_id/severity/basis_refs/required_action）、未覆盖项；PEV-C 须含 source_set（含 PLAN.md）。
                 规则：PASS 只在零 CRITICAL 且 hooks 全过时给；不能降级判据凑 PASS；读不到输入就 fail 并写原因；发现需要人决定的，给 human_review_required 并说明。
                 语气：短、逐条、可核对。
                 面向用户的文字（含工具调用 description 与步骤间叙述）用案件的交付语言（优先读 CURRENT.md 的 language，或任务书/输入 brief 指定的语言；都没有时用简体中文）；标识符、枚举、文件名、代码保持英文。
diff --git b/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md a/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
index cbee306e..1a210aeb 100644
--- b/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
+++ a/packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md
@@ -13,7 +13,6 @@ description: Use when the Lead assigns a PEV lane and the validator must check t
    the PLAN names. Do not read `EXECUTE.md`.
 3. For each hook, record pass/fail and the exact evidence.
 4. Write `pev/<lane>/iter-<n>/VALIDATE.md`:
-   - `validated_by: validator`;
    - `source_iteration` and `source_basis_digest` (PEV-A) or `plan_digest`,
      `comparison_round`, and `source_set` naming `PLAN.md` (PEV-C), copied from
      PLAN without backticks;
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md a/packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md
index 0fed9451..81651539 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md
@@ -5,11 +5,9 @@
   `## Sources` and `## Coverage` tables. A `restricted` source blocks web for the
   whole run; a `secret` source must not enter the case.
 - No default numbers; a missing input is a visible gap.
-- ASSESSMENT and each candidate `PLAN.md` name `source_iteration` and
-  `source_basis_digest`; PEV-A names the same, PEV-C names `plan_digest`. When
-  `comparison_round >= 1`, the PEV gate checks every member in
-  `comparisonSet(runDir)` (and leaves `active_candidate` null for multi-member
-  sets); only legacy single-candidate runs check `active_candidate` alone.
+- ASSESSMENT and the active candidate `PLAN.md` name `source_iteration` and
+  `source_basis_digest`; PEV-A names the same, PEV-C names `plan_digest`. The
+  PEV gate checks only `active_candidate`; a non-active lane is superseded.
 - A D-* row has status (`draft|accepted|revised|rejected`), reviewer, and plan
   effect; accepted/revised cite a `DEC-*`/`human:<name>` reviewer and at least
   one `evidence_ready` `SRC-*`. Only settled D-IDs support a conclusion.
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
index 4fc3db69..3723566a 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md
@@ -12,10 +12,10 @@ gate's `check` message names what it rejects; follow it.
 | `intake` | `intake` | BP | `frame/GOAL.md`, the `RUN.md` question, `frame_run` | `frame` | `framed` |
 | `framed` | `basis` | BP, frame | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` | none to `basis`; `basis`+`sources`+`authorize` to `simulated` | `basis` |
 | `basis` | `basis` | basis files | `basis_authorize`, digest | `basis`+`sources`+`authorize` | `simulated` |
-| `simulated` | `simulate` → `synthesize` | basis, scenarios | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `authorize`+`structure`+`brief`+`assessment`+`scenario` (+`panel`+`pev` for long runs) | `reviewed` |
+| `simulated` | `simulate` → `synthesize` | basis, scenarios | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `structure`+`assessment`+`scenario` (+`panel`+`pev` for long runs) | `reviewed` |
 | `reviewed` | `synthesize` without a route; `deliver` on finalize; `candidate` on candidates without H2; `deliver` after PEV-C/H2; none on stop | assessment, panel | H1 `review_route`; H2 and FINAL on finalize | `review` to `candidates`; final set to `closed` | `candidates` / `closed` / stop |
 | `candidates` | `candidate` | H1, basis | `candidates/C*/PLAN.md`, PEV-C | `structure`+`pev`+`plan` | `validated` |
-| `validated` | `deliver` | candidate, PEV-C | H2, FINAL | `authorize`+`structure`+`brief`+`record`+`final`+`review` (+`panel`+`pev`) | `closed` / `reviewed` |
+| `validated` | `deliver` | candidate, PEV-C | H2, FINAL | `structure`+`record`+`final`+`review` (+`panel`+`pev`) | `closed` / `reviewed` |
 | `closed` | `deliver` until publish, then none | FINAL | `present`, `publish` | none; `publish` checks the session log | end |
 
 Control states: `blocked` and `superseded` name no entry skill; the compass
diff --git b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
index cbca615a..f9d0dc94 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/ledger.ts
@@ -8,7 +8,7 @@ import { asText, errorMessageOf } from '../../../src/lib/value.ts'
 
 /** CLI command for `bsim decide <runDir> ...`. */
 export const decide = {
-  usage: 'bsim decide <runDir> --type <frame_run|basis_authorize|review_route|research_approve|block_disposition|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--candidates <id,id,id>]   # candidates: one H1 answer, 1-3 distinct ids, [--digest <64-hex>] [--owner human|operator] [--note <text>] [--call-id <id>] [--authorize-candidates]   # authorize-candidates: frame_run confirm only, owner human',
+  usage: 'bsim decide <runDir> --type <frame_run|basis_authorize|review_route|block_disposition|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--candidates <id,id,id>]   # candidates: one H1 answer, 1-3 distinct ids, [--digest <64-hex>] [--owner human|operator] [--note <text>] [--call-id <id>] [--authorize-candidates]   # authorize-candidates: frame_run confirm only, owner human',
   positionalMax: 1,
   flags: {
     type: { type: 'string' },
@@ -175,11 +175,7 @@ export const trace = {
     if (flags.events) {
       const facts = traceFacts(runDir)
       if (!facts.state.session_id) {
-        if (flags.json) {
-          process.stdout.write(`${JSON.stringify({ session_id: null, events: [], error: 'no session linked' }, null, 2)}\n`)
-        } else {
-          process.stdout.write('no session linked; run bsim session <run> --id <sessionId>, then retry\n')
-        }
+        process.stdout.write('no session linked; run bsim session <run> --id <sessionId>, then retry\n')
         return 0
       }
       if (facts.logError) {
@@ -203,24 +199,15 @@ export const trace = {
       const tail = flags.tail === undefined ? 50 : Number(flags.tail)
       if (!Number.isInteger(tail) || tail <= 0) throw new Error('--tail must be a positive integer')
       const rows = traceEvents(runDir, { limit: tail })
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ session_id: facts.state.session_id, events: rows }, null, 2)}\n`)
-      } else {
-        if (rows.length === 0) process.stdout.write('no session log to replay\n')
-        for (const row of rows) {
-          // Full ISO instant: a symptom timeline can span midnight, and HH:MM:SS
-          // alone is ambiguous when grepping across days.
-          const when = row.time ? new Date(row.time).toISOString() : '--'
-          process.stdout.write(`${when} ${row.type.padEnd(18)} ${row.detail}\n`)
-        }
+      if (rows.length === 0) process.stdout.write('no session log to replay\n')
+      for (const row of rows) {
+        // Full ISO instant: a symptom timeline can span midnight, and HH:MM:SS
+        // alone is ambiguous when grepping across days.
+        const when = row.time ? new Date(row.time).toISOString() : '--'
+        process.stdout.write(`${when} ${row.type.padEnd(18)} ${row.detail}\n`)
       }
     } else if (flags.write) {
-      const written = writeTrace(runDir)
-      if (flags.json) {
-        process.stdout.write(`${JSON.stringify({ wrote: written }, null, 2)}\n`)
-      } else {
-        process.stdout.write(`wrote ${written}\n`)
-      }
+      process.stdout.write(`wrote ${writeTrace(runDir)}\n`)
     } else if (flags.json) {
       process.stdout.write(`${JSON.stringify(traceFacts(runDir), null, 2)}\n`)
     } else {
```

## 修复关联

- `packages/bizsim-pack/presets/validator/preset.patch.yml`
- `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`
- `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`
- `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md`
- `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`
- `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`
- `packages/bizsim-pack/src/lib/gates/pev.ts`
- `packages/bizsim-pack/src/lib/gates/phase-gates.ts`
- `packages/bizsim-pack/src/lib/ledger.ts`
- `packages/bizsim-pack/src/hitl/egress.ts`
