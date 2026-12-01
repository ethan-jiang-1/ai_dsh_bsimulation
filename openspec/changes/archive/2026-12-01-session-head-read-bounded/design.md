# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-335 | `bsim trace` / `check --gate pev` where `state.session_id` is not in `$DSH_HOME` | every candidate log is read whole and every unrelated session is fully summarized: 1m58s on a 4.3 GB home | `tests/lib/evidence/session-log-cost.spec.mjs :: a candidate log is read from its head, not to its end` |

## Context

BUG-335's first fix bounded the *decompression* (`META_HEAD_BYTES`) but left
`fs.readFileSync` in front of it, and it left a second consumer untouched:
`findWorkspaceSessions` in `trace.mjs` summarizes every session in the home to read a
field (`cwd`) that sits in the first event. A CPU profile of the 2-minute run put 90%
of the samples under `feed` / `zlib processChunkSync` / `buffer slice`, reached through
`traceFacts -> childSessionsForRun -> findWorkspaceSessions -> summarizeSessionLog`.

Touched plane: deterministic software plane (the pack's session-log reader).

## Goals / Non-Goals

- Goal: the cost of a lookup is bounded by what the answer needs (a header), not by the
  size of the store or of any one transcript.
- Goal: byte-for-byte identical listings and projections for every existing caller.
- Non-goal: bounding the number of candidates — that silently drops children and is a
  product decision recorded as an issue.
- Non-goal: changing `summarizeSessionLog` (it legitimately reads the whole log).

## Decisions

- **Read the head, not the file.** `readHeadBytes` uses `open`/`read` with a fixed
  ceiling, so a 4 MB transcript costs 256 KiB to the listing and 1 MiB to the header
  reader (which starts larger because a header frame can carry a long record). Both the listing reader and
  `readSessionHeader` go through `readHeadFrames`, which stops decompressing at the
  first enough events / the first `session` event.
- **Grow only for a first frame that does not fit.** A frame larger than the starting
  cap is a real shape (a header can carry a long record), so the read quadruples up to
  8 MiB before the candidate is called unreadable; the cap is a byte ceiling, and the
  alternative — silently dropping the session — is worse than paying for one fat frame.
- **Tolerate a truncated tail in the head reader only.** `scanFrames` gains
  `allowTruncated`, which keeps the frames that are complete and stops. Every other
  caller keeps the strict default, so "this file is not valid zstd" stays a hard answer
  for whole-file reads.
- **Header before summary in the workspace scan.** The header answers the only question
  the scan asks (`cwd`); logs that do not match are skipped before a full parse, and
  matched logs still get `summarizeSessionLog` so `label`/`workingDirectory`/`summary`
  are unchanged.
- **No output change for readable logs.** The returned objects carry the same fields and
  `summary` is still present for matched sessions. One boundary moves: a log whose
  header is readable but whose body is corrupt can now surface as `unavailable` where a
  whole-file read called it invisible, which is exactly what `childSessionsForRun`
  documents ("readable header with an unreadable body").

## Alternatives

- **Bound the candidate list** — the symptom would drop but children would silently go
  missing; that is the issue, not this change.
- **Cache summaries on disk** — a new artifact with its own invalidation problem, for a
  cost that a header read removes.
- **Have trace skip the child scan entirely** — changes what the projection reports.

## Risks / Trade-offs

- A log whose first frame is larger than the listing start cap pays one larger read
  (up to 8 MiB) instead of being dropped; the boundary test pins that path.
- `allowTruncated` could hide a corrupt tail in the head reader; the head reader never
  claims to validate the file, and `forEachSessionEvent` (whole file, strict) is still
  the validity oracle.
- The header prefilter trusts `cwd` from the first event; a log whose `cwd` is rewritten
  later (working-directory events) still passes the same final check as before.

## Migration Plan

none: no persisted state changes.

## Open Questions

none
