# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/human-control.test.mjs`: a filled frame + `frame_run confirm`
  passes `frame`; a placeholder frame or no row fails; a `basis_authorize approve`
  with the current digest passes `authorize`; a stale digest/no row fails; a
  `review_route` row passes `review`; a missing/stop row fails.
- [x] 1.2 `tests/cli/lifecycle.test.mjs`: `advance --to framed` without a frame
  fails; `advance --to simulated` without authorization fails; a `candidates`
  target on a non-decision_review fails; an unknown option fails without a row.

## 2. Implementation

- [x] 2.1 `ledger.mjs`: add `basis_authorize`, finite options, phase rules,
  `--digest` note, and `latestDecision`/`decisionNoteValue` helpers.
- [x] 2.2 `gates/frame.mjs`, `gates/authorize.mjs`, `gates/review.mjs`.
- [x] 2.3 `check.mjs`: register the three gates, `min_schema: 3`, add them to the
  phase sets, and set the current version to v3.
- [x] 2.4 `lifecycle.mjs`: target checks for `closed`/`candidates` and the
  `decision_review` candidates rule.
- [x] 2.5 `frame/GOAL.md` template, `RUN.md` link, structure conditional.
- [x] 2.6 Skills: intake (frame + frame_run), basis (authorize), synthesize/deliver
  (review route).
- [x] 2.7 `bsim digest` (read-only) so the human can bind the current digest.

## 3. Docs

- [x] 3.1 `docs/design/50`, `docs/guides/61`, `workspace/AGENTS.md`,
  `workspace/NODES.md`, `docs/decisions.md` (D21).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: v3 runs require a filled `frame/GOAL.md` + `frame_run confirm` before
  `framed`; `basis_authorize approve --digest` before `simulated`; a
  `review_route` before `closed`/`candidates`; unknown options/wrong phases write
  no row; `bsim digest` prints the current Basis digest.
- 影响面: `ledger.mjs`, new frame/authorize/review gates, `check.mjs`,
  `lifecycle.mjs`, `state.mjs` (v3), the run template/skills/NODES, docs. The
  v0–v2 runs skip the new gates; no migration.
- 实际跑了什么: `pnpm test` — 232 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; the new human-control tests cover each gate and
  option.
- 未执行的检查: no real Web/model session; no live-run migration; the frame's
  prose quality is a human H0 review, not a keyless check.

## Deviation Register

- Added `bsim digest` as the product surface for the authorization digest. The
  issue named `--digest` but not how the human obtains it; the command is
  read-only and keeps the single-writer rule.
- The target-specific route check lives in `advance` (with an audit row), while a
  `review` gate checks presence/non-stop. A dedicated gate would need the target
  as a parameter; this keeps the gate interface unchanged.
- The frame gate checks presence/ids/placeholders, not prose quality; H0 is a
  human review, as the card states.
