# Tasks

## 1. Red first (in-process spec lane)

- [ ] 1.1 `tests/lib/cockpit/cockpit-blocked.spec.mjs`: a candidates-route H2 is not offered at `reviewed`, where the writer refuses it (BUG-353)
- [ ] 1.2 same file: a superseded run projects no answerable hitl and no block request (BUG-337)
- [ ] 1.3 same file: a recorded `block_disposition` clears the pending block request (BUG-355)
- [ ] 1.4 `tests/lib/cockpit/consistency-oracle.spec.mjs` (new): the oracle accepts exactly what the writer accepts (BUG-354); register it in `checks/test/suite-census.json`
- [ ] 1.5 run each case on the unfixed tree and record the observed failure in every card's `先红`

## 2. One predicate in the ledger

- [ ] 2.1 `ledger.mjs`: export `decisionRejection(runDir, state, type, option)` holding closed → superseded → blocked → `DECISION_PHASES` → `assertDispositionPhase`
- [ ] 2.2 `appendDecision` throws `decisionRejection(...)`; no gate order changes, no message changes
- [ ] 2.3 `appendDecision` closes the pending `human_decision` FEEDBACK row when it records a `block_disposition`, inside the same `withLock` hold

## 3. The projection asks it

- [ ] 3.1 `projection.mjs::pendingHitl`: a type is offerable when some `DECISION_OPTIONS[type]` passes the predicate; delete the hand-written phase ladder and the `status === 'blocked'` special case (keep the `hitl.blocked` presentation and its retry-cap wording)
- [ ] 3.2 `projection.mjs::refusal()`: report only requests the ledger has not resolved
- [ ] 3.3 boundary: finalize-route H2 at `reviewed` still offered; `research_approve` still never offered

## 4. The oracle asks it

- [ ] 4.1 `probes/e2e/consistency.mjs`: import `decisionRejection`; delete `hitlIsTerminal` and the legacy "not answerable" branch
- [ ] 4.2 `pnpm probe:consistency -- --workspace <runtime/explore/c1-2026-12-02/ws>` reports the legacy run consistent and the superseded run inconsistent

## 5. Sighting

- [ ] 5.1 Real entry: a human opens `/bizsim/projection?run=<candidates-route run at reviewed>` and `bsim status <resumed block>`; record both readings
- [ ] 5.2 Falsifier: restore the phase ladder in `pendingHitl`; the three named cases go red; restore it

## Delivery Record

- 外部行为: the projection offers only decisions the state writer accepts; a recorded block disposition closes its own request; the consistency probe agrees with the writer.
- 影响面: `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `probes/e2e/consistency.mjs`, three card files, this change's delta.
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol drift (reader/writer disagreement), persistence (an extra FEEDBACK row), CLI exit text
- 选层理由: the lowest lane that sees the class is the in-process spec lane — it imports `pendingHitl`/`appendDecision` directly; a browser journey would only re-observe the same payload through a slower door.
- 台阶: 3 (in-process over the real bundle) per `docs/engineering/testing.md`
- 实际跑了什么: (filled at landing)
- 证据坐标: (filled at landing)
- 先红检查: (filled at landing — one line per card)
- 未执行的检查: none

## Deviation Register

- none: no deviation from the planned scope.
