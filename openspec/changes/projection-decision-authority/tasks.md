# Tasks

## 1. Red first (in-process spec lane)

- [x] 1.1 `tests/lib/cockpit/cockpit-blocked.spec.mjs`: a candidates-route H2 is not offered at `reviewed`, where the writer refuses it (BUG-353)
- [x] 1.2 same file: a superseded run projects no answerable hitl and no block request (BUG-337)
- [x] 1.3 same file: a recorded `block_disposition` clears the pending block request (BUG-355)
- [x] 1.4 `tests/lib/cockpit/consistency-oracle.spec.mjs` (new): the oracle accepts exactly what the writer accepts (BUG-354); register it in `checks/test/suite-census.json`
- [x] 1.5 run each case on the unfixed tree and record the observed failure in every card's `先红`

## 2. One predicate in the ledger

- [x] 2.1 `ledger.mjs`: export `decisionRejection(runDir, state, type, option)` holding closed → superseded → blocked → `DECISION_PHASES` → `assertDispositionPhase`
- [x] 2.2 `appendDecision` throws `decisionRejection(...)`; no gate order changes, no message changes
- [x] 2.3 `appendDecision` closes the pending `human_decision` FEEDBACK row when it records a `block_disposition`, inside the same `withLock` hold

## 3. The projection asks it

- [x] 3.1 `projection.mjs::pendingHitl`: a type is offerable when some `DECISION_OPTIONS[type]` passes the predicate; the hand-written phase ladder is deleted. The `hitl.blocked` presentation stays as an explicit exception and the delta spec names it
- [x] 3.2 `projection.mjs::refusal()`: report only requests the ledger has not resolved
- [x] 3.3 boundary: finalize-route H2 at `reviewed` still offered; `research_approve` still never offered

## 4. The oracle asks it

- [x] 4.1 `probes/e2e/consistency.mjs`: import `decisionRejection` and flag a refused offer; delete the legacy "not answerable" branch (`hitlIsTerminal` stays for the blocked invariant)
- [x] 4.2 `pnpm probe:consistency -- --workspace <runtime/explore/c1-2026-12-02/ws>` reports the legacy run consistent and the superseded run inconsistent

## 5. Sighting

- [x] 5.1 Real entry: a human opens `/bizsim/projection?run=<candidates-route run at reviewed>` and `bsim status <resumed block>`; record both readings
- [x] 5.2 Falsifier: restore the phase ladder in `pendingHitl`; the three named cases go red; restore it

## Delivery Record

- 外部行为: the projection offers only decisions the state writer accepts; a recorded block disposition closes its own request; the consistency probe agrees with the writer.
- 影响面: `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/cockpit-blocked.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/contracts/module-surface.spec.mjs`, `tests/lib/README.md`, `checks/quality/complexity-budget.json`, `checks/test/suite-census.json`, `checks/mutants/baseline.json`, the four bug cards and this change's delta.
- 验收面: L1
- 证据等级: deterministic test
- 失败类: protocol drift (reader/writer disagreement), persistence (an extra FEEDBACK row), CLI exit text
- 选层理由: the lowest lane that sees the class is the in-process spec lane — it imports `pendingHitl`/`appendDecision` directly; a browser journey would only re-observe the same payload through a slower door.
- 台阶: 3 (in-process over the real bundle) per `docs/engineering/testing.md`
- 实际跑了什么:
  - `node --test tests/lib/cockpit/*.spec.mjs tests/lib/cockpit/*.e2e.mjs` → 126 pass / 0 fail
  - `node --test tests/cli/commands.spec.mjs tests/lib/run/*.spec.mjs tests/lib/method/*.spec.mjs` → 146 pass / 0 fail
  - `pnpm backlog:prove-red BUG-353|337|355|354` → 四张卡各自 RED 后 GREEN
  - `pnpm verify:fast` → PASS（21 gates）
  - `node probes/e2e/consistency.mjs --workspace runtime/explore/c1-2026-12-02/ws` → 12/12（修前 11/12）
- 证据坐标: `tests/lib/cockpit/cockpit-blocked.spec.mjs`（3 例）、`tests/lib/cockpit/consistency-oracle.spec.mjs`（2 例）、四张卡的 `## 红绿证据` + 反向补丁
- 先红检查:
  - BUG-353 `error: 'projection offered candidate_disposition that the writer refuses'`
  - BUG-337 `assert.equal(pendingHitl(...), null)` → actual `frame_run` at intake
  - BUG-355 `assert.equal(pendingBlockRequest(...), null)` → actual `'blocked: demo'`
  - BUG-354 `oracle passed a decision the writer refuses: []` 与 `oracle wrongfully rejected an acceptable legacy ask`
- 未执行的检查:
  - `tests/checks/release/artifact-manifest.test.mjs` 仍红：artifact 记录停在 `da6c411e`，早于本卡。在 `dd4f9bc7`（本 change 之前）的 worktree 里复跑同样红，属既有发布记录漂移，不在本卡范围；需要一次 `pnpm export-dist` 由发布动作处理。

## Deviation Register

- none: no deviation from the planned scope.
