# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-787 | `logs/checks.md` is a directory (audit append), or any G19/G20 sink is a directory/symlink | the failed append prints the host absolute path, the temp name, and `EISDIR`/`EACCES` | `tests/cli/commands-errors.spec.ts :: a failed audit append names the artifact, not the host path` |

## Context

- Checked rejected: run (R-024 routes every case write through `src/lib/write.ts`; this repair stays inside it), run (R-026 keeps `bsim check`'s failure row as one append under lock; unchanged), run (R-025 bans untyped reads, not named write failures). None forbids this repair.
- Plane: deterministic software plane. Owners: `write.ts` (G17-G20 channel), `paths.ts` (containment walker), `read.ts` (the reader's sentence), `value.ts` (value helpers with no fs policy before this change).

## Goals / Non-Goals

- Goal: one identity for a failed case write — run-relative artifact + bounded class — at every write surface (atomic, append, transaction, and the containment refusal that precedes them).
- Non-goal: changing what a write accepts, the audit row format, the rule ids, or the read-path `ReadResult` vocabulary.

## Decisions

- **One classifier, two sentences.** `value.fsFailureCategoryOf(error)` maps an errno to `directory | permission | symlink | space | missing | unknown`; the reader renders `"<rel>: is a directory, not a regular file"` (unchanged) and the writer renders `"cannot <verb> <rel>: <class>"`. The table was duplicated in `read.ts` (twice) before this change; deleting those copies is the graduation this repair owes.
- **A caller's error keeps its sentence.** `failureClauseOf` returns the message only when the error carries no `code`. An injected rename hook or a refused mode is a programming error, not the host talking; the two existing tests that assert `disk full` / `injected rename failure` stay green.
- **The walker renders the run-relative path.** `G18` names `logs/checks.md`, not `/private/var/...`, and keeps the link target (`-> /etc/hosts`) because that is artifact data, not the host's case path.
- **The rotation, the run lock, and the purge audit sink are the same rendering.** `rotateRunIterationDirs` (a `mkdir`/`rename` failure), `withLock` (the `.bsim.lock.tmp-*` open), and `case-ops.appendAuditRecord` (`.archive/_audit.jsonl`) each rendered the host path and the errno; the review found them, and they now name the artifact and the class through the same `fsFailureClauseOf`.
- **`writeTransaction` names the entry that broke.** The commit loop tracks the current plan, so `G20` says which of the four artifacts failed and the rollback clause names each restored entry.
- 明确不做：no new gate; no spec delta (the cited requirement already forbids raw errno); no change to success-path messages; the `case-ops` directory-move message (`... the case stays at <abs>`) is a different owner and stays.

## Alternatives

- Keep `errorMessageOf` and strip absolute paths with a regex: excluded — it keeps the errno names and turns every future message shape into a patch target.
- Render only the basename (today's `append failed for checks.md`): excluded — `plan.json`/`RESEARCH_PLAN.md` collide across directories, so the artifact is not identified.
- Promote to openspec/rejected/: no (local repair; R-024 already owns the one case I/O channel)

## Risks / Trade-offs

- `read.ts`'s sentences are byte-identical for the codes `read(2)` produces; `EROFS` now classifies as permission instead of surfacing raw (unreachable for `read(2)` in practice), and the category→word ternary still exists in both read call sites — the errno table graduated, the wording did not.
- Operators lose the kernel's exact text. The class plus the artifact is enough to act on, and `bsim doctor`/the report keep the environment details; a raw path was never actionable for a case-relative write.
- Three test assertions pinned the old wording (`/append failed/`, `/EACCES/`). They assert the rollback and the rule id, not the host path, so they move to the class sentence in the same commit.

## Migration Plan

none: no artifact format or stored identity moves.

## Open Questions

none
