# Proposal: import-case-identity

## Why

`bsim export` deliberately leaves the DSH session log out of the package (the
manifest lists `session-log` as excluded), but `bsim import` wrote the source
`state.json` back byte for byte — including `session_id`
([BUG-221](../../../_backlog/bugs/BUG-221-import-keeps-foreign-session.md)). In the
importing home that pointer resolves to nothing: the Cases card says "linked", the
trace gate fails with `session log not found for session-…` naming a session the home
never had, and opening the case starts a viewer for a run it cannot see.
`bsim migrate-case` already settles the same question: it clears `session_id` and
records `migrated_from`. Import had no identity step at all.

## 可观察断言

- 入口: `bsim export <case> --out <tar>` then `bsim import <tar> <new-dir>` for a case
  whose `state.session_id` names a session in another home.
- 看到: the imported case's `session_id` is null, `migrated_from` names the source run
  and session, and `bsim check --gate trace` reports the actionable "not linked"
  reason instead of a missing log for a foreign session.
- 反例: delete the identity rewrite in `importCase`; the named regression
  `import clears a foreign session pointer` goes red and the imported state still
  carries the source session.

## What Changes

- `importCase` rewrites the imported `state.json`: `session_id: null` and a
  `migrated_from` row (source run id, schema, pack digest, session id, time), the
  same shape `migrate-case` writes. Every other file is written byte for byte.
- `run-protocol`'s import requirement gains the identity clause and its scenarios.
- 明确不做：no session rebinding, no new flag, no change to the manifest or the
  hash verification, no change to `migrate-case`.

## Capabilities

### New Capabilities

- none: `run-protocol` owns import.

### Modified Capabilities

- `run-protocol`: an imported case carries no session pointer its home cannot resolve.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-export.mjs`,
  `tests/lib/case/case-export.spec.mjs`, `tests/cli/export.e2e.mjs`.
- Compatibility: a case without a session imports unchanged apart from the
  `migrated_from` row; the manifest/hash checks and the tar format are untouched; a
  same-home import also clears the pointer (the case is a new identity in this home
  and can be linked again with `bsim session`).
- Acceptance: the two named regressions red then green; the roundtrip, hash, and
  non-empty-target cases stay green.

## Decomposition

- source_issue: `BUG-221-import-keeps-foreign-session`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — an imported case is a new identity in this home —
  in one owner (`importCase`).
- not_split_because: the clear and the migration record are one write of one state
  file.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/case-export.mjs` (`importCase` identity step)
- seam: state
- bounded question: may an imported case keep a session pointer its home cannot resolve?
- adjacent contracts: `migrate-case`'s copy-forward identity, the trace gate's
  "not linked" reason, and the Cases `linked` badge.
- evidence seam: the real `bsim import` and `bsim check --gate trace`.
- not in scope: session rebinding, the session log format, and the export manifest.
- triggered policies: `docs/guides/64-repo-hygiene.md` (a bundle travels between homes).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/case-export.mjs` (`importCase`)
- discovery entry: `bsim import`
- earliest capture layer: the state write inside the staging directory
