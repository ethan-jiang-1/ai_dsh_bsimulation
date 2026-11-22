# Design

## Context

Import verifies a tar, then writes every manifest entry into a staging directory and
renames it. `state.json` is one of those entries, written verbatim. Export excludes the
session log but not the pointer to it, so the pointer travels without the thing it
names. In the importing home that is a dangling identity: the cockpit reads
`state.session_id` for its `linked` badge, and the trace gate looks the session up.

`migrate-case` (run-protocol: "A case migrates by copy-forward") already decided the
shape: new `run_id`, cleared `session_id`, a `migrated_from` row with the source run,
schema, pack digest, session id, and time.

## Goals / Non-Goals

- Goal: the imported case is honest about its identity in the importing home.
- Non-goal: rebinding a session, preserving a same-home link automatically, or
  touching the manifest/hash contract.

## Decisions

1. **Clear unconditionally, migrate the pointer.** The source session id is preserved
   inside `migrated_from`, not as `state.session_id`. Checking whether the importing
   home happens to resolve it would make the same import behave differently by
   environment and would keep a link the command cannot verify; `migrate-case` does
   not do that either. A case that wants a session runs `bsim session`.
2. **Rewrite only `state.json`.** Every other manifest entry is written from the tar
   exactly as verified; the state entry is replaced with the identity-cleared object
   after its hash has been checked. The manifest still describes the archive, not the
   imported tree.
3. **The record is the migrate shape.** `migrated_from: { run_id, schema, digest,
   session_id, at }` — same keys as `migrate-case`, so a reader does not learn two
   dialects. No absolute machine path is added.
4. **No `logs/migration.json`.** Migrate writes it because its source is a live case
   directory. Import's source is an archive, and the state row already names it; a
   second record would be a second copy of one fact.

## Alternatives

- **Keep a resolvable session.** Import would need the importing home's session
  directory and a policy for "resolvable now, deleted later"; the pointer would still
  be unverified at write time.
- **Clear only when the home cannot resolve it.** Same import, different result by
  environment; the test would need a DSH_HOME fixture in the CLI lane.
- **Leave it and fix the gates.** The cockpit would still show `linked` for a case
  whose session does not exist here; that is the symptom.

## Risks / Trade-offs

- A same-home import loses a resolvable link. The case is a new identity by
  definition; `bsim session` re-links it, and the trace gate's message says so.
- The imported `state.json` differs from the archive's by design; the manifest still
  hashes the archive copy, which import verifies before writing. A re-export computes
  fresh hashes, so no downstream check breaks.
- Re-importing an already migrated case overwrites its earlier `migrated_from` row
  (the state schema holds one). The new row names the immediate source; the older
  chain is not preserved. Accepted: a chain would need a new state shape, which is a
  decision, not this fix.

## Migration Plan

none: existing imported cases keep whatever pointer they already have; there is no
retroactive rewrite.

## Open Questions

none.
