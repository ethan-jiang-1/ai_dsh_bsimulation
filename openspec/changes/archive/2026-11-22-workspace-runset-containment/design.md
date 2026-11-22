# Design

## Context

`assertWorkspace` canonicalizes the workspace root and refuses a run set, a run
bundle, the pack root, and the DSH home. It never looks at the `runs` child. All
consumers then join `workspace + 'runs'` themselves:

- `workspaceOfInput` / `resolveTarget` return `runSet: path.join(root, 'runs')`;
- `ensureRunsDir` (`bsim init`, `bsim adopt`, the new-case route) mkdirs and
  writes there;
- `runSettingsPath` (`GET/POST /bizsim/run-settings`) joins and writes;
- `readWorkspace` (`POST /bizsim/cases`) readdirs and lists.

A `runs` symlink therefore reaches the link target for every entry, including a
link to a protected root, and the protected-root refusal cannot see it because
it only checks the workspace root. The fact "the run set is a real directory
inside the workspace" has fourteen copies and no owner.

## Goals / Non-Goals

Goals: one resolver answers the run-set path; every consumer uses it; a symlink
or non-directory `runs` is refused before the first write or read, naming the
link and its target; an absent `runs` remains legal; ordinary workspaces are
byte-for-byte unchanged; the cases read route refuses instead of listing through
the link.

Non-goals: canonicalizing a symlinked `runs` and continuing (a second layout);
changing the case-internal read path (BUG-192/198); changing the client's generic
HTTP failure copy; a Windows symlink-privilege branch.

## Decisions

1. **One resolver.** `runSetDir(workspace)` returns `<workspace>/runs` after a
   single `lstat`: missing → the path (the caller may create it); directory →
   the path; symlink → throw `code: 'symlink-runs'`, naming the link and the
   canonical target; any other file type → throw `code: 'runs-not-directory'`.
   `runSetDir` never creates anything.
2. **Refuse, do not canonicalize.** A symlinked `runs` — even one pointing inside
   the workspace — is refused. One rule, no exception: the canonical target
   would become a second layout the state writer, archive, and backup tools do
   not share. The message names the target so the user can move the real
   directory in.
3. **Validate before the predicates.** `assertWorkspace` and `workspaceOfInput`
   call `runSetDir` before `refuseRunSet`, because `refuseRunSet`'s
   `qualifiesAsWorkspace` readdirs the `runs` child; validating first keeps even
   the predicate from following the link.
4. **`ensureRunsDir` mkdirs the resolved path only**, after `runSetDir`; it can no
   longer create through a link. `runSettingsPath` joins the resolved path, so a
   new caller cannot bypass the rule by calling it directly.
5. **The cases route refuses a posted workspace** whose `runs` is refused: 400
   `{ error, code }` (the message names the path), no rows read through the link. `readCases` throws the
   typed refusal; the route catches it. A posted run directory keeps the existing
   `legacyRun` row; only project workspaces are validated.
6. **No client change.** The Cases page already renders a failed refresh with a
   retry (`cases.error`); the message will be the HTTP status rather than the
   refusal text. That is a known limit of this fix, not a contract change.

## Alternatives

- **Canonicalize and continue** (lost): silently maps a second layout onto the
  first; `bsim archive`/`export`/backup would see the link while the data lives
  elsewhere, which is the bug.
- **Per-consumer checks** (lost): that is the current mechanism; the next entry
  would forget again.
- **Refuse only links that escape the workspace** (lost): an inside link still
  splits the one layout, and the rule becomes conditional on a race-prone realpath
  comparison; the product has no consumer that needs it.
- **Return a per-path error row from `readCases`** (lost): the client drops
  non-workspace rows, so the refusal would be invisible; a 400 is fail-closed and
  visible.

## Risks / Trade-offs

- One broken workspace fails the whole cases list (400 + retry). Fail-closed is
  the product's posture for a broken layout; the fix is to move the real
  directory in, which the message names.
- TOCTOU between `lstat` and `mkdir`/write: the product is single-writer and the
  window is a local, deliberate act; a link created after the check is the same
  class as a hand-edited case, not a new boundary.
- Test fixtures need symlink creation; the suite already uses symlinks
  (`tests/cli/commands.spec.mjs`, `tests/cli/adopt.e2e.mjs`), so no new platform
  assumption is introduced.
- The ancestor-discovery walk validates every ancestor's `runs` before it
  qualifies it, so a symlinked or non-directory `runs` on a directory that is not
  a workspace makes the walk refuse and names that ancestor, instead of silently
  resolving an outer workspace. Deliberate fail-closed; the message names the
  exact path a user must fix.
- `bsim doctor` joins `<root>/runs` once in its broken-run-set fallback: the owner
  refuses that path by design, and the `run-set` check has to name its shape
  rather than collapse into a workspace failure. That one spelling is the
  diagnostic, not a second resolver.

## Migration Plan

None for data. A workspace with a symlinked `runs` stops working with an
actionable refusal; the user moves the real directory under the workspace (or
points the workspace at the real parent) and continues. No state file changes.

## Open Questions

none: the refusal shape and the read-route status are decided here; surfacing
the refusal text in the Cases page would be a separate client change.
