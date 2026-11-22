# Proposal: case-read-containment-residuals

## Why

`case-read-containment` bound every case-document read to `caseFiles`, but four
owners still bypass it:

- `lib/pack.mjs`'s appendices read `basis/basis.json`, `basis/sources.json`,
  `panel/verdicts/*.json`, and `pev/*/iter-*/VALIDATE.md` with bare `fs`
  ([BUG-199](../../../_backlog/bugs/BUG-199-pack-evidence-follows-symlink.md));
- `lib/present-receipt.mjs` reads `logs/present.jsonl` bare
  ([BUG-200](../../../_backlog/bugs/BUG-200-escaped-present-receipt.md));
- `host/workspace.mjs`'s `sessionOwnerOf` reads `state.json` bare
  ([BUG-201](../../../_backlog/bugs/BUG-201-session-owner-follows-state-symlink.md));
- `lib/manual.mjs`'s drift check folds a containment failure into `missing`
  ([BUG-204](../../../_backlog/bugs/BUG-204-manual-drift-folds-containment.md)).

A symlink resolving outside the case is followed by the first three and
misreported by the fourth. `checks/gates/document-only.mjs`'s `raw case read`
rule only named the three owners fixed earlier, so none of these could fail a
gate.

## 可观察断言

- 入口: `bsim pack` / `bsim publish` / `POST /bizsim/session/enter` / the run
  status line.
- 看到: a case whose `basis/basis.json`, `logs/present.jsonl`, `state.json`, or
  `AGENTS.md` is a symlink resolving outside fails naming `G18` (or, for the
  manual warning, says unreadable) and never reads the outside bytes.
- 反例: restore the bare reads; the four named regressions go red and the outer
  content is counted, returned, trusted, or reported as missing.

## What Changes

- The four owners read through `caseFiles`/`readState`; a `GrammarError` is
  surfaced instead of being folded into "not provided"/"missing".
- `renderDecisionPack` fails `G18` on an escaping appendix symlink; missing or
  malformed appendices still degrade as before.
- `readPresentReceipts` refuses an escaping receipt file; a missing file is still
  `[]`; `findReceiptContainmentError` returns the file-level error.
- `sessionOwnerOf` uses `readState`, so an escaping state symlink is a read
  failure, not an owner.
- `manualDrift` gains an `unreadable` channel; `describeManualDrift` names it
  instead of "missing".
- `checks/gates/document-only.mjs`'s `raw case read` rule adds `lib/pack.mjs` and
  `lib/present-receipt.mjs` (both become pure case readers).
- 明确不做：no new route, no change to the G17/G18 rules, no widening of the
  missing-file behavior, no pack rendering change for readable cases.

## Capabilities

### New Capabilities

- none: the rule already exists.

### Modified Capabilities

- `run-gates`: the one-reader rule now names the four remaining owners and their
  failure modes.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack.mjs`,
  `packages/bizsim-pack/src/lib/present-receipt.mjs`,
  `packages/bizsim-pack/src/lib/manual.mjs`,
  `packages/bizsim-pack/src/host/workspace.mjs`,
  `packages/bizsim-pack/src/lib/publish.mjs`,
  `checks/gates/document-only.mjs`,
  `tests/lib/delivery/pack.e2e.mjs`,
  `tests/lib/evidence/present-receipt.spec.mjs`,
  `tests/lib/host/host-workspace.spec.mjs`,
  `tests/lib/run/run.spec.mjs`,
  `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: readable cases render identically; missing documents stay
  missing; malformed JSON still degrades to "not provided"; the spec-trace row
  for the requirement is unchanged (no new requirement).
- Acceptance: the four named regressions red then green; escaping symlinks never
  contribute outside content; the static rule covers the two pure readers.

## Decomposition

- source_issue: `BUG-199-pack-evidence-follows-symlink`
- change_count: 1
- this_change: none
- carried_issues: `BUG-200-escaped-present-receipt`,
  `BUG-201-session-owner-follows-state-symlink`,
  `BUG-204-manual-drift-folds-containment`
- why_this_many: one rule (a case-document read goes through the one containment
  reader) applied by four owners.
- not_split_because: the four are the same collapse at four sites; splitting
  them would leave the rule half-enforced and the guard blind.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/pack.mjs` (the largest surface), with the other three owners
- seam: protocol
- bounded question: when a case-document read escapes, what does each consumer
  say, and who may hide it?
- adjacent contracts: the G17/G18 rules; the pack's "missing/malformed degrades"
  behavior; the receipt/publish gate; the host owner check; the manual warning.
- evidence seam: the real pack render, receipt read, host owner, and drift
  warning.
- not in scope: the run-bundle predicate (BUG-202), the bootstrap write
  (BUG-203), the probe/gate attribution (BUG-205/206).
- triggered policies: `CHARTER.md` (one reader; no second copy of a containment
  decision)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/read.mjs` (`caseFiles`) and `lib/state.mjs` (`readState`)
- discovery entry: pack, publish, session enter, status
- earliest capture layer: the case reader
