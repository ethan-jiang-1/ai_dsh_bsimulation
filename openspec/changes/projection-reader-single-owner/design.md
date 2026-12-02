# Design: projection-reader-single-owner

## Context

The cockpit has three read-only projections (`projection.mjs`, `process.mjs`, `cases.mjs`) plus the client grouping helper (`packages/bizsim-pack/src/client/cases.mjs`) and the consistency probe (`probes/e2e/consistency.mjs`). Seven bugs (`BUG-369`, `BUG-370`, `BUG-371`, `BUG-373`, `BUG-374`, `BUG-375`, `BUG-377`) arose where readers re-derived partial copies of writer/gate rules instead of sharing one owner.

## Goals / Non-Goals

- **Goals:**
  - Close all 7 F1 reader/projection & consistency-oracle gaps through single-owner predicates.
  - Keep `zh` + `en` client dictionaries synchronized and rebuild `packages/bizsim-pack/client/client.js`.
  - Prove `consistency.mjs` catches all 6 bad-projection classes with non-self-proving known-bad fixtures.
- **Non-Goals:**
  - Changing HTTP route error handling or symlink traversal (`Cluster C3`).
  - Changing client polling/cache invalidation (`Cluster C7`).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-369` | `review_route=stop` at `reviewed` | Writer (`quick_review`) accepts H2; projection offers `candidate_disposition` alongside `review_route: stop` refusal | `tests/lib/cockpit/cockpit-blocked.spec.mjs :: review_route=stop refuses candidate_disposition in both writer and projection` |
| `BUG-370` | `retryExhausted` at `phase=candidates` | `ask.hitl = null`; process shows `candidatesDone` & `exception: gate` | `tests/lib/cockpit/cockpit-blocked.spec.mjs :: retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception` |
| `BUG-371` | `pev/a iter-2 pass + C1/pev/c iter-1 fail`, or set `A1=fail, B1=pass, C1=pass` | Projection & process report PEV `pass` while `checkPev` fails | `tests/lib/cockpit/cockpit-process.spec.mjs :: PEV projection and process report fail when candidate pev/c fails behind higher pev/a iter or earlier set member fails` |
| `BUG-373` | `status=superseded` run | Process marks current phase `current/active`; Cases groups under `active` | `tests/lib/cockpit/cockpit-process.spec.mjs :: superseded runs project superseded process stage and group under closed instead of active` |
| `BUG-374` | `frame_run=revise`, `basis_authorize=revise`, or stale `basis_digest` | `ask.hitl = null` hides required human confirmation | `tests/lib/cockpit/cockpit-blocked.spec.mjs :: frame_run revise, basis_authorize revise, and stale basis_digest keep pending HITL visible` |
| `BUG-375` | Running `consistency.mjs` on bad projections for the above classes | Probe reports agree / exit 0 | `tests/lib/cockpit/consistency-oracle.spec.mjs :: the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL` |
| `BUG-377` | Corrupt/truncated `panel/verdicts/*.json` | `reliability.panel` reports `seats: 1, state: 'ok'`; step `panel` reports `'ran'` | `tests/lib/cockpit/cockpit-process.spec.mjs :: corrupt panel verdict JSON degrades reliability.panel and process step instead of reporting ok/ran` |

1. **`decisions.mjs::dispositionPhaseRejection` (`BUG-369`)**: Reject `candidate_disposition` whenever `route === 'stop'` across all `run_type`s so both writer (`appendDecision`) and all readers (`pendingHitl`, `navigation.mjs`) agree automatically.
2. **`projection.mjs::pendingHitl` (`BUG-370`, `BUG-374`)**:
   - Include `phase === 'candidates'` in the `exhausted` guard (`phase === 'reviewed' || phase === 'candidates' || phase === 'validated'`).
   - Replace `!latestDecision(...)` in `due(type)` with gate-aligned satisfaction: `frame_run` is still due when `option === 'revise'`; `basis_authorize` is still due when `option === 'revise'` or when `option === 'approve'` has a `basis_digest` that disagrees with current `basisDigest(runDir)`; `candidate_selection` is still due when `option === 'revise'`.
3. **Single-owner PEV selector `projection.mjs::selectLatestPevLane` (`BUG-371`)**:
   - Inspect each active lane's newest numeric iteration independently.
   - Apply fail-first aggregation (candidate `c` non-`pass` > assessment `a` non-`pass`), and when all lanes pass prefer candidate `c` lanes over earlier `pev/a` lanes.
   - Reuse `selectLatestPevLane` from both `projection.mjs::latestValidation` and `process.mjs::readPev`.
4. **Single-owner panel stats (`BUG-377`)**:
   - `panelStats` counts only validly parsed verdict JSONs (`seats`) alongside `invalid` count, and is computed once in `buildProjection` and passed into both `reliability` and `processEvidence` (`ok`/`ran` only when `seats > 0`, `unreadable` when `seats === 0 && invalid > 0`, `missing` otherwise).
5. **`process.mjs`, `cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, bilingual dictionaries (`BUG-370`, `BUG-373`)**:
   - `phaseStates`: mark current phase `'superseded'` when `state.status === 'superseded'`; `stageOf`: return `'superseded'` for `phase.state === 'superseded'`.
   - `summaryOf`: return `{ key: 'candidatesBlocked' }` when `phase.id === 'candidates' && phase.state === 'blocked'`.
   - `exceptionOf`: check `(state.status === 'blocked' || exhausted) && phase.state === 'blocked'` -> `{ key: 'blocked' }`.
   - `cockpit/cases.mjs`: emit `status: state?.status ?? null` on each case row (`null` on `emptyCase`).
   - `packages/bizsim-pack/src/client/cases.mjs::groupCases`: route `row.phase === 'closed' || row.status === 'superseded'` to `groups.closed`.
   - Add `'process.stage.superseded'` and `'process.summary.candidatesBlocked'` to both `dictionaries-zh.mjs` and `dictionaries-en.mjs` and rebuild `packages/bizsim-pack/client/client.js`.
6. **`probes/e2e/consistency.mjs` (`BUG-375`)**:
   - Extend `oracleProblems(runDir, state, projection, processDetail = null)` and pass `buildProcessDetail(runDir, state)` in `judge(runDir)` so the probe independently verifies: `review_route: stop` vs `hitl`, `retryExhausted` at `reviewed|candidates|validated`, PEV `pass` vs active lane `VALIDATE.md` verdicts, `reliability.panel.state === 'ok'` vs valid seats, `superseded` process stages, and due `revise`/stale-digest HITL.

## Alternatives

- **Running full `checkPev(runDir)` inside `projection.mjs`:** Rejected because `checkPev` inspects session logs and `PLAN.md` headers (expensive and coupled to `DSH_HOME`), whereas `selectLatestPevLane` stays pure, bounded, and strictly read-only over `VALIDATE.md` while eliminating both cross-lane and multi-candidate false-pass bugs.

## Risks / Trade-offs

- Adding `status` to `cockpit/cases.mjs` rows is strictly additive; verified against `cockpit-client.spec.mjs` and `cockpit-documents.spec.mjs`.
- Rebuilding `packages/bizsim-pack/client/client.js` via `pnpm build:client` keeps the shipped bundle 100% in sync with `src/client/`.
