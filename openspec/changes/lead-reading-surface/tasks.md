# Tasks

## 1. Reading boundary

- [x] 1.1 Red test first: `tests/contracts/lead-reading-surface.spec.ts` (.spec lane) fails on the unchanged carriers — `the manual must place the installed pack's code outside the reading surface`
- [x] 1.2 Case manual step 3 bounds reads to the case (inside the 60-line / 500-word entry budget); `reference/PHASES.md` names the pack code directories and the gate's `check` message as the field statement
- [x] 1.3 No Lead skill points at the pack implementation; the `start` skill still executes `cli.mjs` from the pack path (boundary asserted in the same suite)

## 2. Brief schema instance

- [x] 2.1 Red test first: `tests/contracts/template-skill-gate-conformance.spec.ts` fails on the unchanged tree — `assessment/DECISION.template.json must ship`, and the skill-alignment test fails on the missing pointer
- [x] 2.2 Ship `assessment/DECISION.template.json`; point `synthesize/SKILL.md` and `reference/OPERATIONS.md` at it; `tests/lib/run/on-demand.e2e.ts` asserts `init` copies it
- [x] 2.3 The conformance test proves the template against the real validator (unfilled refused, filled accepted for three run types, enum lists equal the gate's printed sets, real `runGate('brief')` passes)

## 3. Records

- [x] 3.1 Suite census, `tests/contracts/README.md`, the `lead-bsim-init` workspace oracle, the assembled-surface snapshot, and the 0.6.1 changelog entry

## 4. Sighting

- [x] 4.1 Real entry: a mechanical filler fills the shipped template, `bsim check --gate brief` reports zero field errors, `bsim brief --write` renders it, `bsim check --gate brief` prints `PASS brief` on the real coffee case; the unfilled copy is refused with 63 placeholder messages
- [x] 4.2 Falsifier: restore the manual's old step 3 → `lead-reading-surface.spec.ts` red; delete the PHASES rule → red; drop `call.owner` from the template, narrow the `recommendation` list, or remove the skill pointer → the conformance test red; each restored to green

## Delivery Record

- 外部行为: 已绑定案件的 Lead 在每一回合看到案件手册第 3 步「只读技能点名的内容，不读安装包的代码」；`reference/PHASES.md` 写明包的 `lib/`、`src/`、`scripts/` 是门的实现，字段契约由技能、`*.template.*` 或门的 `check` 提示陈述；每个新案随附 `assessment/DECISION.template.json`，`synthesize` 技能指向它。门禁规则与提示文字不变。
- 影响面: `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/CHANGELOG.md`, `tests/contracts/lead-reading-surface.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts`, `tests/lib/run/on-demand.e2e.ts`, `tests/contracts/README.md`, `checks/test/suite-census.json`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/AGENTS.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/PHASES.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/assessment/DECISION.template.json`, `snapshots/surface/assembled.json`, `openspec/triggers.md`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`, `checks/mutants/baseline.json`, `_backlog/bugs/BUG-710-lead-reads-cli-source-for-decision-json.md`, `openspec/changes/lead-reading-surface/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt / rule drift
- 选层理由: the defect is in shipped prose and a shipped template that a model reads; a keyless `.spec` suite over those files, driving the real `validateBrief` and `runGate`, is the lowest rung that sees a missing boundary, a missing template, or a template that drifted from its gate. The cheaper rung (no test) is blind to all three; the higher rung (live `probe:trajectory`, n≥3) needs a signed-in model and was not run.
- 台阶: 1
- 实际跑了什么: 在落定后的树上（`c8c9d419` 重新切割 artifact，`f083edca` 重录 mutants 基线）: `pnpm verify` 全量 PASS（含 pack-artifact、pack-install）; `pnpm test` 全量 PASS（282 个文件 / 2665 例）; `pnpm test:coverage` + `pnpm posttest:coverage` PASS; `pnpm typecheck`、`pnpm lint` PASS; `openspec validate --all --strict` PASS; `pnpm test:mutants --record-baseline` PASS; `pnpm backlog:prove-red BUG-710-lead-reads-cli-source-for-decision-json` RED→GREEN; 单点变异（手册改回原句、删 PHASES 规则、模板去掉 `call.owner`、`recommendation` 清单改窄、删技能指针）各自红后还原转绿; 真实 CLI 目击（机械填满的模板 → `brief --write` → `check --gate brief` 为 `PASS brief`，未填的原样拷贝被 63 条占位符拒绝）。 评审修复（`cfaedd71`、`2093eb76`）重新落定（`3295f169` 重切 artifact，`e86e741a` 重录 mutants 基线）后重跑：`pnpm verify` 全量 PASS、`pnpm test` 全量 PASS（282 / 2665）、`pnpm test:coverage` + `pnpm posttest:coverage` PASS、`pnpm backlog:prove-red` RED→GREEN。
- 证据坐标: `tests/contracts/lead-reading-surface.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts` (the DECISION template test and the skill-alignment test), `tests/lib/run/on-demand.e2e.ts`, `tests/contracts/doc-contract.spec.ts` (entry budget, gate list), `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/presets.spec.ts`
- 先红检查: on the unchanged tree `lead-reading-surface.spec.ts` failed with `the manual must place the installed pack's code outside the reading surface`; the conformance suite failed with `assessment/DECISION.template.json must ship`, `synthesize/SKILL.md must point the Lead at the shipped DECISION template`, and `on-demand.e2e.ts` with `assessment/DECISION.template.json must be present`
- 未执行的检查: live `probe:trajectory` n≥3 under the fixed carriers (needs a signed-in model) — whether a model obeys the boundary is uncollected; real-browser observation n/a (no client change)

## Deviation Register

- 2026-12-09 | The `lead-bsim-init` workspace oracle was edited by hand (`AGENTS.md`, `reference/PHASES.md`, `reference/OPERATIONS.md`, the new template): refresh never rewrites `workspace.expected/`, and the oracle must carry what `bsim init` now copies. The diff is exactly the carrier change above.
- 2026-12-09 | The manual's reading rule is one terse sentence and does not list the pack directories: the manual has a 60-line / 500-word entry budget (it sat at 60 / 496) and the budget is not a fix's to move; `reference/PHASES.md` carries the directory list and the "where a field is stated" sentence.
- 2026-12-09 | The DECISION template test was added to `tests/contracts/template-skill-gate-conformance.spec.ts` instead of a new suite: that suite's one subject is already "shipped templates instantiate and pass real gates".
- 2026-12-09 | Independent review (subagent `bug710-reviewer`, verdict pass-with-fixes, no CRITICAL) found and this change fixed: (M1) the template taught the H2 `candidate_disposition` options for `ask.options[].protocol_option`, but the brief is first written while H1 `review_route` is pending and the cockpit drops options outside the pending set — the template now teaches `review_route`, and the test compares every checkpoint-option placeholder with `DECISION_OPTIONS` and discovers enum placeholders instead of hand-listing them (7 of 10 were covered before); (M2) the card and this design overstated the mechanism — the resident persona already states the general read confinement and it was ignored 59 times, so the fix is a more specific restatement and its effect is the uncollected live falsifier; wording corrected in both. Minors addressed: the `reversibility` and `as_of` hints carry their conditions; conditional-branch probes prove each hinted condition is a real gate rule; the PHASES sentence no longer claims every gate's message states every field; reproduction B carries its exact input; the contract citation for the template half is stated with its caveat; "open an issue" wording replaced by the triggers actually registered (T-034..T-036); the persona byte claim corrected (77 B free); the skill guard now catches any pack code path, not three literal tokens.
- 2026-12-09 | The version stays `0.6.1` (untagged); the artifact record and the mutants baseline are re-settled in the landing commits because shipped pack files moved.
