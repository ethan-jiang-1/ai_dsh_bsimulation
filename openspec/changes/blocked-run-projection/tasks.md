# Tasks

## 1. Stop offering a decision a blocked run cannot take

- [x] 1.1 Red test first: `tests/lib/cockpit/cockpit-blocked.spec.mjs` asserts a blocked
  run projects `hitl.type = 'blocked'` with a non-empty refusal, while an unblocked run at
  the same phase keeps its own pending decision (`.spec.mjs`, lib lane)
- [x] 1.2 `pendingHitl` returns the blocked checkpoint before the phase-derived branches
- [x] 1.3 `refusal()` carries the resume reason, so the brief names why it cannot be answered
- [x] 1.4 Journey radar: J2 (已阻塞 tag) and J4 (blocked next step, no answer control) go
  green against a fixture whose candidate route is genuinely retry-exhausted
- [x] 1.5 Docs: none — the copy and the CLI wording already shipped; no decision row needed

## 2. Sighting

- [x] 2.1 Real entry: the BizSim tab's Decision view on a blocked case — before: 下一步:
  待你决定：采纳决定 with answer controls; after: 已阻塞，待人工复核 in the brief and the
  已阻塞 tag on the Cases card
- [x] 2.2 Falsifier: `git stash push packages/bizsim-pack/src/cockpit/projection.mjs`;
  the regression goes red (`blocked run offered hitl.type=frame_run`); restore and re-run

## Delivery Record

- 外部行为: a terminally blocked run is shown as blocked and cannot be answered in the
  cockpit; the same direction the CLI already enforced
- 影响面: `openspec/changes/blocked-run-projection/`, `_backlog/bugs/BUG-333-blocked-run-presented-as-answerable.md`,
  `tests/lib/README.md`, `checks/test/suite-census.json`
  (the implementation and its regression landed in commit `c44bdff3`)
- 验收面: L0
- 证据等级: deterministic test
- 失败类: the projection reader is shared by the card and the brief, so a wrong precedence
  would mislabel every run at that phase; no schema, persistence, or loader risk
- 选层理由: the contract is "what may this run be asked", which the in-process projection
  answers directly; the browser journey is the confirming rung above it
- 台阶: n/a (no pack behavior change beyond the projection)
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test
  tests/lib/cockpit/cockpit-blocked.spec.mjs` (2/2);
  `node probes/e2e/consistency.mjs --workspace runtime/default-bsim-workspace` (8/8 agree);
  `node probes/e2e/journey.mjs --only J2,J4` (both pass); `pnpm verify:fast`;
  `pnpm backlog:prove-red BUG-333-blocked-run-presented-as-answerable`
- 证据坐标: `tests/lib/cockpit/cockpit-blocked.spec.mjs :: a terminally blocked run
  projects a blocked hitl and refuses answer controls`
- 先红检查: without the status branch the projection offers `frame_run` (intake) or
  `candidate_disposition` (validated) for a blocked run — the regression reads exactly that
- 未执行的检查: no human-signed-in walkthrough (L4) — the copy is pre-existing and the
  rendered result is covered by the journey radar

## Deviation Register

- none: the runtime host had to be restarted to pick up the changed module; that is a dev
  step, not a product deviation
