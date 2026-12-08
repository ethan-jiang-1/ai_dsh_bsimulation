---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-skills-and-pevc-template-alignment
family: none
review: agent
reviewed: 2026-12-04
reviewer: agent
review_note: Batch C (BUG-497, 512, 513, seam: skill) presets.spec.mjs + carrier-consistency.spec.mjs 29/29 PASS; backlog:prove-red RED->GREEN 3/3 verified; verify:fast PASS.
---

# BUG-497: presets/lead/skills/candidate/SKILL.md orders advance --to candidates before decide --type candidate_selection which fails gate

## 症状

`packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` 的 Route 步骤指示先执行 `bsim advance <run> --to candidates`，然后再执行 `bsim decide <run> --type candidate_selection --option select --candidates <ids>`。但 `bsim advance --to candidates` 已把 `state.phase` 推进到 `candidates`，紧接着执行 `bsim decide --type candidate_selection` 会直接报错失败：`candidate_selection is recorded at reviewed (current: candidates)`。

## 根因

`presets/lead/skills/candidate/SKILL.md` 的步骤顺序与 `DECISION_PHASES.candidate_selection`（`packages/bizsim-pack/src/lib/decisions.mjs` 规定仅允许在 `reviewed` 记录 `candidate_selection`）直接冲突，导致遵循技能指导运行的 Lead 必败。

- Boundary：门禁规则本身（`candidate_selection` 必须在 `reviewed` 确认方案，再推进 `candidates`）不变，技能文本必须先 `decide --type candidate_selection` 再 `advance --to candidates`。
- Falsification：若 `candidate/SKILL.md` 指示的命令顺序能通过真实 `bsim decide` 与 `bsim advance` 执行而不被 `decisionRejection` 拒绝，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { decisionRejection } from "./packages/bizsim-pack/src/lib/decisions.mjs";
console.log(decisionRejection(null, { phase: "candidates", status: "draft_by_agent", run_type: "decision_review" }, "candidate_selection", "select"));
'
```

实测输出：`candidate_selection is recorded at reviewed (current: candidates)`。

## 本该红的检查

`tests/` 仅按正确顺序（先 `decide` 再 `advance`）跑流程测试，未按 `presets/lead/skills/candidate/SKILL.md` 文档中的步骤顺序执行并校验。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Lead/Validator skill workflows and PEV-C templates align with `decisions.mjs`, `ledger.mjs`, `gates/plan.mjs`, and `gates/pev.mjs`.
- 同组: BUG-497-candidate-skill-orders-advance-before-candidate-selection, BUG-512-pevc-templates-and-skills-omit-comparison-round-and-readiness-summary, BUG-513-deliver-skill-omits-candidate-flag-and-cites-missing-step-2b
- 不并组: none (final Batch C cluster; BUG-477..518 all resolved)

## 修好判据

- 永久回归: tests/contracts/presets.spec.mjs :: candidate skill orders candidate_selection decide at reviewed before advance to candidates
- 边界保持绿色: `DECISION_PHASES.candidate_selection` (`reviewed`) and aggregate PEV-C comparison gates stay unchanged.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="candidate skill orders candidate_selection decide at reviewed before advance to candidates" tests/contracts/presets.spec.mjs` -> failed (`Route` ordered `advance --to candidates` before `decide --type candidate_selection`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-497-candidate-skill-orders-advance-before-candidate-selection`

```diff
--- a/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
+++ b/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
@@ -43,8 +43,8 @@
 
 - After `bsim check <run> --gate plan` passes and the H1 `review_route` is
-  `candidates`, record the H1 set at `reviewed` first with
-  `bsim decide <run> --type candidate_selection --option select --candidates <ids>`,
-  then `bsim advance <run> --to candidates` enters the comparison. Each member
-  needs a passing `bsim check --gate pev` lane in the current comparison round.
+  `candidates`, `bsim advance <run> --to candidates` enters the comparison.
+- Record the H1 set with `bsim decide --type candidate_selection --option select
+  --candidates <ids>`; each member needs a passing `bsim check --gate pev` lane in
+  the current comparison round.
 - When every member passes, `bsim advance <run> --to validated`; H2 then records
   the disposition in `deliver`.
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-skills-and-pevc-template-alignment/`
- `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` (`## Route`)
- `packages/bizsim-pack/src/lib/decisions.mjs` (`DECISION_PHASES`)
- `tests/contracts/presets.spec.mjs`
