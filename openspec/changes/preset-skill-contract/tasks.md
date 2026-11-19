# Tasks

## 1. Red tests

- [x] 1.1 `tests/contracts/doc-contract.spec.mjs` :: `the human checkpoint card contract agrees across carriers`
- [x] 1.2 `tests/lib/gates/artifact-gates.spec.mjs` :: `the panel brief template exists and the skill names its required labels`
- [x] 1.3 `tests/lib/gates/artifact-gates.spec.mjs` :: `a fresh case can write the ASSESSMENT brief region from the shipped scaffold`
- [x] 1.4 `tests/lib/gates/artifact-gates.spec.mjs` :: `the basis skill names every section and column the gate requires`
- [x] 1.5 `tests/contracts/doc-contract.spec.mjs` :: `the candidate route skills name their advance and gate`

## 2. Implementation

- [x] 2.1 preset/synthesize/OPERATIONS: one card per checkpoint
- [x] 2.2 `panel/brief.template.md` + simulate skill labels
- [x] 2.3 synthesize: the literal ASSESSMENT region markers
- [x] 2.4 basis: the Readiness Summary section and columns
- [x] 2.5 candidate: the route advances and the pev gate
- [x] 2.6 surface snapshot + spec-trace rows

## 3. Sighting

- [x] 3.1 Real entry: the shipped carriers are the files `init` copies and the gates read
- [x] 3.2 Falsifier: restore any one carrier; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-177/178/179/180/181
- [x] 4.3 `pnpm test:spec`, `pnpm test:e2e`, `pnpm export-dist` re-cut, `pnpm verify:fast`
- [x] 4.4 `skip_specs`: no `src/**` change; the carriers describe existing requirements

## Delivery Record

- 外部行为: the shipped preset, skills, and scaffold state one card per checkpoint (H1 records `review_route`, H2 asks `candidate_disposition` on its own card), ship `panel/brief.template.md` and name its labels, carry the literal ASSESSMENT brief-region markers, name the basis gate's `## Readiness Summary` and columns, and name the candidate route's both advances and the `pev` gate.
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md`, `tests/contracts/doc-contract.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/brief.e2e.mjs`, `snapshots/surface/assembled.json`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the five tests run by name before the carriers changed (all red) and after (all green); `pnpm test:spec` (77 files), `pnpm test:e2e` (47 files), `pnpm test:census` (175 suites); `pnpm surface:record`; `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-177/178/179/180/181.
- 证据坐标: `tests/contracts/doc-contract.spec.mjs` :: `the human checkpoint card contract agrees across carriers`, `the candidate route skills name their advance and gate`; `tests/lib/gates/artifact-gates.spec.mjs` :: `the panel brief template exists and the skill names its required labels`, `a fresh case can write the ASSESSMENT brief region from the shipped scaffold`, `the basis skill names every section and column the gate requires`.
- 先红检查: before the edit three carriers merged H1/H2, the brief template was absent, the skill had no region markers, the basis skill omitted the Readiness Summary, and the candidate skill named no advance.
- 未执行的检查: full `pnpm verify` at the branch close. `skip_specs`: only `presets/**`, `scaffold/**`, tests, and records changed; no `src/**` behavior.

## Review and corrections

The independent review found the simulate skill named only the pack-relative template path (absent in a case), OPERATIONS had dropped the no-`(Recommended)` clause, and the init test did not assert the template is copied. All fixed: the skill names both the run-local copy and its pack source, the clause is restored, and the init allowlist asserts `panel/brief.template.md`.

## Deviation Register

- deviation: the ASSESSMENT brief region ships as literal markers in the synthesize skill,
  not as a scaffold template, because a fresh run must not pre-create
  `assessment/ASSESSMENT.md`. The panel brief ships as `brief.template.md` for the same
  reason (the `.template.md` convention is already copied inertly).
