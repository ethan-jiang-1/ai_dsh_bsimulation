---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-run-protocol-and-gate-enforcement
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:580c1447-ce9e-4cde-a1c7-5d504f7cf053
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit beb244a4)
---

# BUG-542: candidate/SKILL.md deadlocks PEV-C retry at candidates phase and orders plan gate before selection

## 症状

在 `decision_review` 比较集（comparison-set）流程中存在两处真实运行阻塞：
1. **PEV-C 重试死锁**：案件在 `reviewed` 阶段执行 `bsim decide --type candidate_selection --option select --candidates C1,C2` 并推进到 `candidates` 阶段后，若成员在 PEV-C 失败且责任人修订 `PLAN.md`，`candidate/SKILL.md` 指示按原集重确认以推进 `comparison_round`，但 `bsim decide` 拒绝在 `candidates` 阶段记录 `candidate_selection`（`candidate_selection is recorded at reviewed (current: candidates)`），`bsim advance --to reviewed` 因 `PHASE_GATES.reviewed` 含 `pev` 失败而被拒，`bsim rerun` 亦拒绝 `candidates` 阶段，导致整条重试回路死锁。
2. **先验顺序错置**：`candidate/SKILL.md` 第 4 步要求在尚未执行第 5 步 `candidate_selection` 之前就运行 `bsim check <run> --gate plan`，导致 `plan` 门禁直接以 `plan gate needs an active candidate; select one first` 失败。

## 根因

`DECISION_PHASES.candidate_selection`（`packages/bizsim-pack/src/lib/decisions.mjs`）仅允许 `['reviewed']`，未包含 `candidates`；`rerun.mjs` 仅允许 `simulated|reviewed|validated`；且 `candidate/SKILL.md` 把全案候选 `plan` 门禁检查放在 `candidate_selection` 之前。

- Boundary：`decision_review` 的首次 `candidate_selection` 仍应在 `reviewed` 确认后方可进入 `candidates`；仅允许比较集重试重确认在 `candidates`（或合法重跑回退）下解死锁。
- Falsification：若进入 `candidates` 且成员 `PLAN.md` 修订后，按 `candidate/SKILL.md` 执行 `candidate_selection --option select` 能够推进 `comparison_round` 且第 4/5 步门禁顺序自洽，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "bug542-"));
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => spawnSync("node", [cli, ...args], { encoding: "utf8" });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const w = path.join(root, "w"); fs.mkdirSync(w);
run(["init", "--workspace", w, "--slug", "c2", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Q?"]);
const r = path.join(w, "runs/case-c2");
const st = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st.phase = "reviewed"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st, null, 2));
fs.mkdirSync(path.join(r, "candidates/C1"), { recursive: true });
fs.writeFileSync(path.join(r, "candidates/C1/PLAN.md"), "# C1\n");
console.log("pre-select plan:", run(["check", r, "--gate", "plan"]).stdout.trim());
run(["decide", r, "--type", "candidate_selection", "--option", "select", "--candidates", "C1"]);
const st2 = JSON.parse(fs.readFileSync(path.join(r, "state.json"), "utf8"));
st2.phase = "candidates"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(st2, null, 2));
console.log("reconfirm at candidates:", run(["decide", r, "--type", "candidate_selection", "--option", "select", "--candidates", "C1"]).stderr.trim());
console.log("rerun at candidates:", run(["rerun", r, "--reason", "retry"]).stderr.trim());
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：
- `pre-select plan: FAIL plan` (`plan gate needs an active candidate; select one first`)
- `reconfirm at candidates: bsim: candidate_selection is recorded at reviewed (current: candidates)`
- `rerun at candidates: bsim: rerun is allowed at simulated|reviewed|validated (current: candidates)`

## 本该红的检查

`tests/lib/gates/comparison-round.e2e.mjs` 对比较集重试重确认仅在 `reviewed` 阶段调用 `appendDecision`，未在真实 `candidates` 阶段验证 CLI 重确认与 `candidate/SKILL.md` 第 4/5 步顺序。

## 修复编组

- 编组: cluster (fix-run-protocol-and-gate-enforcement)
- 共同契约: `bsim` 运行协议与门禁执行层（`lifecycle.mjs`, `agent-pack.mjs`, `check.mjs`, `gates/pev.mjs`, `gates/final.mjs`, `ledger.mjs`, `decisions.mjs`）必须按声明契约严格失败闭合，消除门禁绕过与状态死锁。
- 同组: BUG-528-advance-schema-downgrade-bypass, BUG-522-pev-tamper-shell-bypass-ln-and-node-flags, BUG-530-ledger-cell-backslash-pipe-corrupts-g11, BUG-532-final-gate-skips-missing-or-malformed-brief-digest, BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/gates/comparison-round.e2e.mjs :: candidate_selection retry reconfirmation succeeds at candidates phase and candidate skill orders selection before plan gate
- Boundary: initial unconfirmed candidate_selection and revise/build_alternatives remain restricted to reviewed phase

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="candidate_selection retry reconfirmation succeeds at candidates phase and candidate skill orders selection before plan gate" tests/lib/gates/comparison-round.e2e.mjs` -> AssertionError: candidate/SKILL.md order and candidates-phase reconfirmation failure
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
@@ -18,13 +18,12 @@ description: Use when the H1 route is candidates and the Lead must build or revi
 3. Fill every required table cell with a concrete value; no `TBD`, `TODO`,
    `as needed`, `pending`, `-`, or `n/a`. Use `unknown — owner: ...; route: ...`
    only when a real validation owner and route exist.
-4. The H1 answer records the complete comparison set in one command before running
-   the aggregate `plan` gate; never split it across answers or change its
-   membership afterwards:
+4. Run `./bin/bsim check <run> --gate plan`; fix the named section/row.
+5. The H1 answer records the complete comparison set in one command; never
+   split it across answers or change its membership afterwards:
    `./bin/bsim decide <run> --type candidate_selection --option select --candidates <id,id,id>`
    (1-3 distinct existing candidate ids; baseline/no-action is recorded outside
    this set and never counts toward the cap).
-5. Run `./bin/bsim check <run> --gate plan`; fix the named section/row.
 6. Write the PEV-C lane for a set member and have the validator name `PLAN.md`
    in `VALIDATE.md` with the current `plan_digest`, `comparison_round`, and
    `validated_by: validator`. Then
@@ -42,14 +41,10 @@ description: Use when the H1 route is candidates and the Lead must build or revi
 
 ## Route
 
-- After the H1 `review_route` is `candidates`, record the H1 set at `reviewed`
-  first with
+- After `bsim check <run> --gate plan` passes and the H1 `review_route` is
+  `candidates`, record the H1 set at `reviewed` first with
   `bsim decide <run> --type candidate_selection --option select --candidates <ids>`,
-  run `bsim check <run> --gate plan`, and then `bsim advance <run> --to candidates`
-  enters the comparison. Each member needs a passing `bsim check --gate pev`
-  lane in the current comparison round; if a member fails PEV-C and revises
-  `PLAN.md`, reconfirm the unchanged set at `candidates` with
-  `bsim decide <run> --type candidate_selection --option select --candidates <ids>`
-  to advance `comparison_round`.
+  then `bsim advance <run> --to candidates` enters the comparison. Each member
+  needs a passing `bsim check --gate pev` lane in the current comparison round.
 - When every member passes, `bsim advance <run> --to validated`; H2 then records
   the disposition in `deliver`.
--- a/packages/bizsim-pack/src/lib/decisions.mjs
+++ b/packages/bizsim-pack/src/lib/decisions.mjs
@@ -155,7 +155,7 @@ export const DECISION_PHASES = {
   basis_authorize: ['basis'],
   review_route: ['reviewed'],
   research_approve: ['intake', 'framed', 'basis'],
-  candidate_selection: ['reviewed', 'candidates'],
+  candidate_selection: ['reviewed'],
   candidate_disposition: ['reviewed', 'validated'],
 };
 
@@ -205,13 +205,5 @@ export function decisionRejection(runDir, state, type, option, options = {}) {
   if (allowed && !allowed.includes(state.phase)) {
     return `${type} is recorded at ${allowed.join(' or ')} (current: ${state.phase})`;
   }
-  if (type === 'candidate_selection' && state.phase === 'candidates') {
-    if (option !== 'select') {
-      return 'candidate_selection at candidates only allows option select to reconfirm the comparison set';
-    }
-    if (runDir && !comparisonSet(runDir)) {
-      return 'no confirmed comparison set to reconfirm at candidates';
-    }
-  }
   return dispositionPhaseRejection(runDir, state, type, options.route);
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-run-protocol-and-gate-enforcement/proposal.md`
- `packages/bizsim-pack/src/lib/decisions.mjs` (`DECISION_PHASES`, `decisionRejection`)
- `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`
- `tests/lib/gates/comparison-round.e2e.mjs`
