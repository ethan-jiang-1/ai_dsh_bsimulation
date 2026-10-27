# Design

## Context

`bsim list` skips dot directories and `_*` directories. A case is a directory
whose basename is the product identity; `state.run_id` is the init slug. The
case may have a `.bsim.lock` during a write. There is no archive command.

## Goals / Non-Goals

- Goal: archive is a reversible move, not a delete.
- Goal: restore is deterministic and refuses to overwrite.
- Goal: purge is explicit, id-matched, audited, and never touches session logs.
- Non-goal: automatic retention, a timer, or a status field.
- Non-goal: archiving a case while a `bsim` writer holds `.bsim.lock`.

## Decisions

- **Hidden sibling directory.** `<case-root>/.archive/<basename>__<utc>/` keeps
  the case under the same root, preserves relative `bin/bsim` and receipt
  paths, and is already skipped by `list`/`index`. A case-local `.archived`
  marker would make `status` ambiguous and change the case itself.
- **Sidecar identity.** `<basename>__<utc>.json` next to the archived directory:
  `{schema:1, original_basename, run_id, archived_at}`. It lets restore return
  to the original name even if `state.run_id` differs. It is outside the case,
  so the archived case is untouched.
- **Archive refuses a live lock.** If `.bsim.lock` exists, refuse with a
  "another bsim process" message. A stale lock is a user decision; archive does
  not steal it.
- **Audit before/after.** Append `archive` to `logs/checks.md` before the move
  (the row travels with the case); on failure, the row remains a FAIL-like
  trail. `restore` appends a `restore` row after the move. `purge` appends to
  `.archive/_audit.jsonl` because the case (and its log) is removed.
- **Purge identity.** Require the archived path to be directly under a `.archive`
  directory, `state.run_id === --id`, and `--yes`. This prevents
  `purge <normal-case>` or a typo from removing the wrong directory.
- **No session log.** Archive/restore/purge never read or delete
  `$DSH_HOME/sessions`.
- **No status field.** The active/archived distinction is the directory, not
  `state.status`; a second status axis would leak into compass/gates.
- **No retention.** `history/` and `logs/` stay user-controlled; `prune` is a
  later issue. The data card states the manual policy.

## Alternatives

- **`state.status = archived` + keep the directory.** Rejected: every gate,
  compass, and list would need a new status; the case would still be in the
  active root.
- **Delete directly with `rm`.** Rejected: no restore, no audit, no
  confirmation.
- **Move to a user global archive.** Rejected: it loses the case-root boundary
  and makes cross-device moves/renames more complex.
- **Use `present`/receipt for archive.** Rejected: archive is a lifecycle
  operation, not a FINAL declaration.

## Risks / Trade-offs

- [A case directory is renamed before archive] → Sidecar stores the current
  basename, restore returns that name; `state.run_id` remains the identity.
- [The archive root is on another filesystem] → `rename` fails; the command
  fails without a partial move. A future `--copy` could handle cross-device.
- [Purge deletes evidence] → `--id` + `--yes` + audit row; no session log; the
  data card says purge is irreversible.
- [A user archives a busy case] → `.bsim.lock` refusal.
- [Archive directory collision] → UTC timestamp plus a numeric suffix.

## Migration Plan

No existing case changes. `.archive` is new and ignored by list/index. The
`ARCHIVE.json` sidecar is schema 1; a future format can be rejected.
