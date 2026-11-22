# Tasks

## 1. Lock the contained read

- [ ] 1.1 Red: `tests/lib/gates/artifact-gates.spec.mjs` :: `the final gate refuses a FINAL outside the case`
- [ ] 1.2 Red: `tests/lib/gates/artifact-gates.spec.mjs` :: `a brief symlink outside the case fails G18`
- [ ] 1.3 Red: `a basis symlink outside the case fails G18`, plus the internal-symlink, `..`-escape, and
  missing-document boundaries
- [ ] 1.4 Red: `tests/lib/cockpit/cockpit.e2e.mjs` :: `process and brief agree with the final route on a symlinked FINAL`
- [ ] 1.5 Red: `tests/lib/cockpit/cockpit.e2e.mjs` :: `projection does not render a symlinked brief outside the case`
- [ ] 1.6 Implement `caseFiles(runDir)` and `finalFile(runDir)` in `lib/read.mjs`; remove the raw exports

## 2. Sweep the case-read owners

- [ ] 2.1 Migrate `lib/gates/*.mjs` to `caseFiles` (no bare `fs` case reads)
- [ ] 2.2 Migrate `cockpit/projection.mjs` and `cockpit/process.mjs`; degrade a contained-out
  document instead of throwing; `isRunDir` stays containment-aware
- [ ] 2.3 Migrate the transitive readers: `state`, `brief-core`, `brief-readiness`, `brief-render`,
  `posture`, `navigation`, `ledger`, `decisions`, `digest`, `check`, `trace`
- [ ] 2.4 Migrate `manual`, `publish`, and `hitl/{answers,egress}` (publish/via `finalFile`)
- [ ] 2.5 Point the FINAL route and the final gate at `finalFile`; keep the route's codes
- [ ] 2.6 Extend `checks/gates/document-only.mjs` with the bare-case-read rule
- [ ] 2.7 Update `docs/spec-trace.md` (two ADDED requirements, one row each) and
  `checks/test/suite-census.json`

## 3. Sighting

- [ ] 3.1 Real entry: `bsim check` on a case whose `deliverables/` is a symlink out fails naming
  `G18`; `/bizsim/final` answers 400; `buildProjection` reports FINAL absent; the process summary
  reports pending; an ordinary case is unchanged
- [ ] 3.2 Falsifier: restore a bare read for FINAL (or delete the `finalFile` symlink refusal);
  the named final-gate case goes red and the gate PASSes the outside file

## Delivery Record

- 外部行为: a case document that resolves outside the case fails its read with G17/G18: the gate fails naming the rule, the projection reports FINAL absent and names the read failure, the process summary reports closedPending, publish refuses, and the route keeps its 400. Ordinary cases, missing documents, and case-internal symlinks keep their behavior.
- 影响面: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/brief.mjs`, `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/record.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/lib/gates/trace.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/lib/state.mjs`, `packages/bizsim-pack/src/lib/brief-core.mjs`, `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/lib/brief-render.mjs`, `packages/bizsim-pack/src/lib/posture.mjs`, `packages/bizsim-pack/src/lib/navigation.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/digest.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, `checks/gates/document-only.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `docs/spec-trace.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and both cards' `prove-red` recorded after the fix
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs` :: `the final gate refuses a FINAL outside the case`
- 先红检查: `bsim check --gate final` PASSes a FINAL held outside the case and `bsim check --gate brief` PASSes an outside brief
- 未执行的检查: J9/J17 page observation (controlled observation; the route/projection/process are covered deterministically)

## Deviation Register

- none: no deviation
