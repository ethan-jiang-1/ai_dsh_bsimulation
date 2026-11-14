# Proposal: brief-write-integrity

## Why

`bsim brief --write` rewrites `assessment/ASSESSMENT.md` and then
`deliverables/FINAL.md`, and only then the DECISION.json digest. A failure on the
second file leaves the assessment changed and the other two stale
([`BUG-070`](../../../_backlog/bugs/BUG-070-brief-write-partial.md)). It also
reads and writes through a symlinked target, so a case-internal symlink can
rewrite a file outside the bundle
([`BUG-071`](../../../_backlog/bugs/BUG-071-brief-write-symlink.md)).

Both are one write-path contract: the three documents are one commit, and a
target must be a regular file inside the case.

## 可观察断言

- 入口: `bsim brief <run> --write` with `deliverables/FINAL.md` read-only, or with `assessment/ASSESSMENT.md` a symlink to an outside file.
- 看到: the command exits non-zero before changing ASSESSMENT or DECISION.json, and the outside file is untouched; a normal run still writes all three.
- 反例: remove the preflight or the temp/rename commit; the two new tests go red.

## What Changes

- `writeBrief` preflights ASSESSMENT, FINAL (when present), and DECISION.json: each must exist, be a regular file, have no symlinked component inside the case, and be writable.
- The three writes go through same-directory temp files and are renamed together; a failed commit restores the previous documents and writes no new digest.
- 明确不做：changing the renderer, the brief schema, or the region markers; no new CLI flag.

## Capabilities

### New Capabilities

- none: `decision-brief` owns the authored brief and its renderer.

### Modified Capabilities

- `decision-brief`: the brief writer commits all documents or none, and refuses a symlinked target.

## Impact

- Owner files: `src/lib/brief-render.mjs`, `tests/cli/commands.spec.mjs`.
- Compatibility: a normal write is unchanged; a partial/followed-symlink write now fails closed.
- Acceptance: two red-first tests; `pnpm test`, `pnpm verify:fast`, `prove-red` for BUG-070/071.

## Decomposition

- source_issue: `BUG-070-brief-write-partial`
- change_count: 1
- this_change: none
- carried_issues: `BUG-071-brief-write-symlink`
- why_this_many: one write path and one commit boundary.
- not_split_because: the symlink check and the atomic commit are the same preflight/transaction.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `decision-brief` renderer write path
- seam: state
- bounded question: What does `--write` leave when one target cannot be written?
- adjacent contracts: brief region markers, brief digest, case bundle self-containment.
- evidence seam: CLI spec with a read-only FINAL and a symlinked ASSESSMENT.
- not in scope: the renderer output, new flags, copying symlinks.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `writeBrief` in `src/lib/brief-render.mjs`
- discovery entry: `bsim brief --write`
- earliest capture layer: the writer preflight
