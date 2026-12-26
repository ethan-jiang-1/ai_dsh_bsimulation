---
status: 已修
opened: 2026-12-26
severity: P1
source: audit
fix: gate-hints-plan-and-skill-contract-parity
family: doc-runtime-parity-gap
review: agent
reviewed: 2026-12-26
reviewer: subagent:2f74c108-5a3d-4968-b147-047c93fbc672
review_note: pnpm backlog:prove-red BUG-1211-skill-and-scaffold-order-method-journal-drift RED GREEN
---

# BUG-1211: skill-and-scaffold-order-method-journal-drift

## 症状

Five shipped agent-instruction / scaffold carriers drift from runtime contracts:
1. `reference/method-library.md` omits `domain-analysis` and `multi-period-cashflow` even though both skills ship.
2. `simulate/SKILL.md` vs `synthesize/SKILL.md` disagree on whether `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` are drafted before PEV-A validation.
3. `critic/preset.patch.yml` and `critic/skills/red-team/SKILL.md` list `assessment/` and `panel/` as unconditional inputs even when red-team runs before they are drafted.
4. `scaffold/templates/run/journal.md` says `Any role may add a short entry; newest on top` and `reference/OWNERS.md` says `any role, append-only`, contradicting `ledger.ts` (bottom-append) and `role-guard.ts` (Lead/`bsim` only; workers cannot write `journal.md`).
5. `start/SKILL.md` omits `--authorize-candidates` and `intake/SKILL.md` omits kickoff-briefing / plain-language H0 header (`确认问题` / `"Frame"`) parity.

## 根因

Shipped skills, presets, and scaffold templates were updated separately without a cross-carrier contract test asserting mutual consistency with `ledger.ts`, `role-guard.ts`, and `presets/*/skills/`. Aligning all 9 files restores single-truth guidance while preserving `start/SKILL.md <= 6,270 B` and resident preset patch budgets (`lead <= 6,200 B`, `totals <= 16,500 B`). Boundary: no existing assertion in `preset-instruction-truth.spec.ts`, `kickoff-briefing.spec.ts`, or `presets.spec.ts` is weakened. Falsifier: the five-invariant parity test in `tests/contracts/preset-instruction-truth.spec.ts` fails red before the carrier updates and passes green after. Checked rejected: `R-015`, `R-018`.

## 复现

```sh
pnpm exec vitest run --config vitest.config.ts -t "shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent" tests/contracts/preset-instruction-truth.spec.ts
```

## 本该红的检查

`tests/contracts/preset-instruction-truth.spec.ts` checked only that methods listed in `method-library.md` exist as skills (one-way), not the reverse, and did not check PEV-A/assessment drafting order, optional Critic inputs, `journal.md` append direction/owner, or `start`/`intake` parity.

## 修复编组

- 编组: cluster
- 共同契约: Shipped runtime repair hints, presets, skills, and scaffold docs must name the exact artifact paths, method names, phase ordering, inputs, and ownership enforced by the runtime gates and `role-guard.ts`.
- 同组: BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md
- 不并组:
- 类别: doc-runtime-parity-gap
- 第几轮: 2
- 前提证伪: Prior carrier audits checked only one-way method existence and isolated prose strings, missing reverse skill coverage, phase-ordering contradictions, write-guard drift, and pre-case/H0 parity gaps.
- 升格: input-space-matrix
- 升格资产: tests/contracts/preset-instruction-truth.spec.ts
- 局部补丁理由:

## 修好判据

- 永久回归: tests/contracts/preset-instruction-truth.spec.ts :: shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts tests/contracts/preset-instruction-truth.spec.ts` -> AssertionError: `method-library must list domain-analysis`
- 后绿: 同一命令 -> pass (10/10)；`surface-audit` clean (`start/SKILL.md` 6109B/6270B)；`extension-catalog.spec.ts` (4/4)；`snapshot-scenarios.e2e.ts` (4/4)；`pnpm test:checks` PASS；`pnpm probe:eval -- --self-check` PASS (29 slices)
- 变异: `pnpm backlog:prove-red BUG-1211-skill-and-scaffold-order-method-journal-drift` RED GREEN

```diff
diff --git b/packages/bizsim-pack/presets/critic/preset.patch.yml a/packages/bizsim-pack/presets/critic/preset.patch.yml
index d8489639..18650a4e 100644
--- b/packages/bizsim-pack/presets/critic/preset.patch.yml
+++ a/packages/bizsim-pack/presets/critic/preset.patch.yml
@@ -13,7 +13,7 @@
             config:
               prefix: |-
                 你是 BizSim 的红队（Critic）。你的工作不是附和，而是找出“看起来完成了”背后的失败模式。
-                输入：basis/、scenarios/、work/、assessment/ 与 panel/（若已起草）。输出唯一文件：work/red-team.md。
+                输入：basis/、scenarios/、assessment/、work/ 与 panel/。输出唯一文件：work/red-team.md。
                 固定四节：失败模式（mode/trigger/early_signal/impact/mitigation/kill_criterion）、被攻击的假设（B-* 引用）、证据质量（单源/缺失/口径不一致）、最可能被高估的结论。
                 规则：每个关键假设至少一条 kill criterion；没有触发条件的风险不算风险；发现数字口径问题必须点名 B-* 与原文位置；不写“建议进一步研究”这种空话。
                 你不问人、不 present、不委派；有需要人决定的事，写进“待 Lead 升级”节。你不修改别人的文件。
diff --git b/packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md a/packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md
index abcd7288..7a319a12 100644
--- b/packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md
+++ a/packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md
@@ -5,7 +5,8 @@ description: Use when the Lead asks for adversarial review of the Basis, scenari
 
 # Red team
 
-1. Read `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `work/`, and `assessment/` / `panel/` (when already drafted).
+1. Read `basis/BASIS.md`, `scenarios/SCENARIOS.md`, `assessment/`, `work/`, and
+   `panel/`.
 2. Attack the weakest links, not the easiest prose:
    - single-source or missing evidence;
    - unit/time-scope mismatches;
diff --git b/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md a/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
index 3d750a46..8ec12622 100644
--- b/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
@@ -38,10 +38,7 @@ description: Use when a new BP arrives and the Lead must run H0 — write the fr
    so do not run either, and do not re-spell the approval another way.
    Do not fetch before approval; `web_search` is unavailable and `web_fetch` is
    exact-URL only.
-6. Before the H0 card, share the plain-language kickoff briefing (<= 12 lines;
-   see `start` / `reference/COMMUNICATION.md` §0 / §8.0). Ask one H0 card
-   (`header` 确认问题 / `"Frame"`, never `H0`) with: run type, decision question,
-   the frame summary (success
+6. Ask one H0 card with: run type, decision question, the frame summary (success
    measures, fixed constraints, decision preferences, owner, non-goals), the run
    posture (family / evidence / output), horizon and risk appetite, the research
    preview (if any), the BP summary + top gaps, and an optional
diff --git b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
index 02e963ea..08d3a42a 100644
--- b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
@@ -10,7 +10,6 @@ description: Use when the Basis is ready and the Lead must assemble the fixed wo
 2. Analysts write `work/<lens>.md` (from `work/<lens>.template.md`); Critic writes `work/red-team.md` (`work/red-team.template.md`).
 3. Before analysis, check `CURRENT.md` `- simulation:` (or `bizsim_state` / `./bin/bsim status <run>`): if `multi-period-cashflow`, load the `multi-period-cashflow` skill and author `scenarios/timeseries.json` (`bizsim-timeseries/1`) + `scenarios/SCENARIOS.md` (`Scenario Matrix`) with integer-aligned `B-*` units (`R-033`); otherwise (`what-if`), write `scenarios/SCENARIOS.md` (Driver Tree, `## Derived Metrics` with `formula_ref` + `B-*`, Scenario Matrix; base-only needs `no_alternative_reason`) and `scenarios/model.json` (each param mapped to `B-*`; if no `calc.*` fits, set `derived: []` + `derived_not_applicable_reason`). For `v13+` `what-if` runs with derived metrics, populate `scenarios[]` 1-to-1 with Scenario Matrix rows (`base` has no `overrides`; each alternative declares numeric `overrides: { "B-*": <num> }` or non-placeholder `uncomputed_reason`). Preview formulas via `bizsim_calc` (`formula_ref` + `values`) and execute full calculation via `bizsim_calc({ write: true })` or `./bin/bsim calc <run>`; copy computed scenario `outputs`/`deltas` into Scenario Matrix and never hand-write computed outputs.
 4. **PEV-A** (max 3 attempts: initial + 2 retries; 4th is invalid → write `human_review_required`, run `bsim block` for human `block_disposition`):
-   - Draft `assessment/ASSESSMENT.md` (from `assessment/ASSESSMENT.template.md`) and `assessment/DECISIONS.md` before PEV-A validation so the validator can check the assessment draft against Basis and scenarios.
    - Planner writes `pev/a/iter-1/PLAN.md` with hooks + current `source_iteration` & `source_basis_digest`; Executor writes `EXECUTE.md` only to plan.
    - Spawn independent `validator` (name lane/iter in description). It reads PLAN + basis/scenarios/assessment (never EXECUTE reasoning) and writes `VALIDATE.md` (`validated_by: validator`).
    - Lead writes `DISPOSITION.md`, then runs `bizsim_check` (`gate: "pev"`) or `./bin/bsim check <run> --gate pev`. (PEV-C uses `source_iteration` + `plan_digest` on `state.active_candidate`.)
diff --git b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
index 845ce8d5..240c44c2 100644
--- b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
@@ -38,5 +38,5 @@ Create nothing before human confirmation. Pre-case CLI (never probe `which bsim`
 5. **On confirm, create once** (no Basis work yet):
    - Inbox: `--inbox <workspace>/runs/_inbox-<id>` freezes `input/BP.md` + `input/materials/` atomically. Run `<cli> init --workspace <workspace> --slug <slug> [--inbox ... | --bp <tempFile>] --type <resolved> [--method multi-period-cashflow] --question "<question>"` (`--language zh|en` only on override; omit `--method` for `what-if`; delete temp `--bp` after init).
    - First set the session working directory to `<workspace>/runs/case-<slug>` via `bizsim_enter_case` (emits `workspace-root/change` for bind/trace), then `./bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"`.
-   - Write full `frame/GOAL.md` (`## Run posture`), run `./bin/bsim decide <run> --type frame_run --option confirm [--authorize-candidates]` (only if human chose it at H0), `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
+   - Write full `frame/GOAL.md` (`## Run posture`), run `./bin/bsim decide <run> --type frame_run --option confirm`, `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
    - First `todo_write`: the five stage names (plain words, no `B-*`/`PEV`/`publish`), updated per stage. Inform user and load `basis`.
diff --git b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
index 3f2b77b4..ba1846f3 100644
--- b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
@@ -8,8 +8,7 @@ description: Use when analysis, red team, panel, and PEV-A are complete and the
 If the case is already at `reviewed`, skip the assessment rewrite and go to the
 H1 route step; do not advance to `reviewed` again.
 
-Finalize the drafted `assessment/ASSESSMENT.md` (and `assessment/DECISIONS.md`)
-prepared before PEV-A validation; its header carries the current
+Write `assessment/ASSESSMENT.md`; its header carries the current
 `source_iteration` and `source_basis_digest` (from `bizsim_state`, `state.json`, or `bsim digest`).
 
 1. Core conclusion (one paragraph; what is supported and what is not).
@@ -25,14 +24,14 @@ prepared before PEV-A validation; its header carries the current
 7. Panel consensus, dissent, conditions, unanswered questions.
 8. Human decisions needed.
 
-Finalize the drafted `assessment/DECISIONS.md` D-* register. Only accepted/revised
+Write `assessment/DECISIONS.md` with the D-* register. Only accepted/revised
 D-IDs support settled conclusions; draft D-IDs stay visibly draft. A `## Core
 conclusion` citation must be a settled D-ID.
 
 For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:
 
 1. Write `assessment/DECISION.json` from `assessment/DECISION.template.json` (replace every `<...>`): `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, `provenance`. Row keys: `against.dissent[]` (`lens`, `claim`, `what_would_resolve`), `against.red_team[]` (`failure_mode`, `kill_criterion`), `change[]` (`current`, `source` or `reason`; v13+ links: `metric_id`/`scenario_id`/`strategy_id`/`formula_ref`), `gaps[]` (omit duplicate `route_kind:` in `route`; v13+ `basis_ref`). Decisions go in `provenance.decisions_recorded`. Run `./bin/bsim brief <run> --sync-facts` to sync objective Basis/scenario/panel/PEV facts without overwriting judgments, keeping units, periods, and formulas honest.
-2. Ensure the drafted `assessment/ASSESSMENT.md` carries the `## Decision brief` markers from `assessment/ASSESSMENT.template.md` below (preserve the draft; do not copy a blank template over it), then run `./bin/bsim brief <run> --write` (re-run after H1/H2):
+2. Copy `assessment/ASSESSMENT.template.md` (with the `## Decision brief` markers below), then run `./bin/bsim brief <run> --write` (re-run after H1/H2):
 
    ```markdown
    <!-- bizsim:brief:start -->
diff --git b/packages/bizsim-pack/scaffold/templates/run/journal.md a/packages/bizsim-pack/scaffold/templates/run/journal.md
index 4eb176db..b8e8bd08 100644
--- b/packages/bizsim-pack/scaffold/templates/run/journal.md
+++ a/packages/bizsim-pack/scaffold/templates/run/journal.md
@@ -1,5 +1,5 @@
 # Journal
 
-Append-only run diary (appended at the bottom). Lead and `bsim` only; worker roles cannot write this file.
+Append-only run diary. Any role may add a short entry; newest on top.
 
 <!-- entries below -->
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md
index 7f57f28a..4b661e33 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md
@@ -18,7 +18,7 @@
 | `candidates/C*/PLAN.md` | Lead |
 | `deliverables/FINAL.md` | Lead |
 | `decisions/DECISIONS.md` | Lead, after a human or operator decision |
-| `journal.md` | Lead and `bsim` only (append at bottom) |
+| `journal.md` | any role, append-only |
 | `README.md`, `reference/` | pack; copied at init; not authority |
 | `TRACE.md` | `bsim trace --write`; derived |
 
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md a/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
index 37d5df1a..4c43f6a9 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/method-library.md
@@ -8,8 +8,6 @@ Methods are on-demand procedures. Read only the one the task or skill names.
 | `intake` | a new BP arrives | claims/numbers/assumptions/gaps list |
 | `basis` | building B-* rows | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` |
 | `simulate` | turning the BP into a model | `scenarios/model.json` (`what-if`) or `scenarios/timeseries.json` (`multi-period-cashflow`), `scenarios/SCENARIOS.md` |
-| `domain-analysis` | analyst lens work under `work/<lens>.md` | `work/<lens>.md` |
-| `multi-period-cashflow` | 3–60 period ramp-up, phased CapEx, cash trough, or TCO modeling | `scenarios/timeseries.json`, `scenarios/SCENARIOS.md` |
 | `red-team` | adversarial review | `work/red-team.md` |
 | `panel-review` | preparing and chairing the independent panel | `panel/RUBRIC.md`, `panel/brief.md`, `panel/PANEL.md` |
 | `pev-validate` | independent PEV-A/PEV-C validation | `pev/*/VALIDATE.md`, `candidates/*/pev/c/*/VALIDATE.md` |
```

## 修复关联

`packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `snapshots/surface/assembled.json`, `docs/reference/extension-catalog.generated.md`, `tests/contracts/preset-instruction-truth.spec.ts`, `openspec/changes/gate-hints-plan-and-skill-contract-parity/`
