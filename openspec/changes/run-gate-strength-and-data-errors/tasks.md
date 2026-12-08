# Tasks

## 1. Shared plumbing

- [x] 1.1 Extract `phaseGates`/`GATE_MIN_SCHEMA`/`gateApplies` into `gates/phase-gates.ts`
- [x] 1.2 `caseFiles.read` names a wrong file kind; `evaluateGate` reports it as data
- [x] 1.3 `isPlaceholderBlock` in `lib/document.ts`

## 2. Gate strength

- [x] 2.1 `structure`: compare the `- Gate:` line with `phaseGates` (BUG-655)
- [x] 2.2 `assessment`/`frame`/`basis`: placeholder blocks (BUG-656/657/658)
- [x] 2.3 `plan`: reject sketch at validated/closed (BUG-659)
- [x] 2.4 `panel`: strong_oppose needs an H1 option (BUG-660)
- [x] 2.5 `scenario`: placeholder cells + resolve driver B-* ids (BUG-661/662)
- [x] 2.6 `sources`: compare all six fields across views (BUG-663)
- [x] 2.7 `record`: reject duplicated identity rows (BUG-664)
- [x] 2.8 `final`: unknown disposition option fails closed (BUG-666)
- [x] 2.9 trajectory: `unreadable-session` smell (BUG-667)
- [x] 2.10 Red: `tests/lib/gates/gate-strength.spec.ts` (13 tests)

## 3. Fixture consistency

- [x] 3.1 `writeBasis` keeps one row; scenario fixtures cite only declared ids
- [x] 3.2 Update the two expectations that encoded the raw `EISDIR` message

## Delivery Record

- 外部行为: placeholder prose, weakened compass lines, phantom basis ids, disagreeing views, duplicate identity rows, unknown H2 options, sketch plans at validated, unbacked strong_oppose verdicts, directory artifacts and unread sessions all go red with data messages.
- 影响面: `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/gates/phase-gates.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/frame.ts`, `packages/bizsim-pack/src/lib/gates/basis.ts`, `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/scenario.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/record.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/lib/gates/gate-strength.spec.ts`, `tests/lib/gates/scenario.spec.ts`, `tests/lib/evidence/trace.spec.ts`, `checks/test/suite-census.json`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate drift (a bad run passes), persistence (digest over a placeholder), protocol (a wrong verdict vocabulary)
- 选层理由: the gate is the lowest seam that sees the artifact; a CLI-level test would add a process without adding a shape the in-process gate does not already see.
- 台阶: 2 (in-process gate over real fixtures)
- 实际跑了什么: `pnpm typecheck`; `pnpm lint`; `pnpm test:spec` (1326 pass); `pnpm test:census`; per-card `pnpm backlog:prove-red`
- 证据坐标: `tests/lib/gates/gate-strength.spec.ts` (13 tests); each card's `## 红绿证据`
- 先红检查: reverse-applying the source diff makes the named test fail (each card's diff)
- 未执行的检查: `pnpm test:client:whole` (no client change); `pnpm test:mutants` (no mutant baseline entry covers these gates)

## Deviation Register

- none: one change, every card carries its own RED/GREEN; the fixture updates are
  part of making the contract true, not a relaxed assertion.
