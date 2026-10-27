# Design

## Context

`packIdentity()` hashes one sorted surface: `package.json`,
`cordis.patch.yml`, `presets/`, `workspace/`, `src/`, and `scripts/`. The same
digest is recorded in `state.agent_pack` and `setup.json#pack`, and
`assertAgentPack` refuses every state write when the case and the running pack
differ. `RUN_SCHEMA_VERSION` is 10; gates are selected by `GATE_MIN_SCHEMA`, so
a newer pack already supports older schemas. `RUN_RECORD.md` is write-once.

## Goals / Non-Goals

- Goal: a behavior-compatible release can continue an in-flight case after an
  explicit, auditable acceptance.
- Goal: a schema-incompatible release fails closed with an actionable message.
- Goal: a fork to a new pack creates a new case and leaves the old one intact.
- Non-goal: automatic in-place schema migration; the old case is never rewritten.
- Non-goal: multi-version installation in one profile; the accept marker is the
  supported path.
- Non-goal: weakening the pack gate for a case whose schema the pack does not
  support.

## Decisions

- **Two digests, one full digest.** `packIdentity()` keeps `digest` exactly as
  today (so `setup.json` and old cases keep their identity) and adds
  `behaviorDigest` (no `workspace/`) and `assetsDigest` (`workspace/` only). A
  case writes both new fields when it is created; a case without them compares
  the full digest, preserving D59's behavior.
- **Compatibility is schema-first.** `SUPPORTED_SCHEMA_MIN = 7` and the maximum
  is `RUN_SCHEMA_VERSION`. A state with an integer schema outside that range is
  unsupported even if the digest happens to match. A legacy state without a
  schema stays on the existing unpinned path.
- **The accept marker is state.** `bsim accept-pack <case>` writes
  `state.pack_accept = { digest, behavior_digest, assets_digest, version, at,
  previous_digest, schema }` through `mutateState` and appends a check-log row.
  `compareAgentPack` returns `accepted` when the marker matches the current
  identity; `assertAgentPack` allows `accepted`, refuses `drift` with the
  accept instruction, and refuses `unsupported` with the schema range.
- **Migrate is copy-forward.** `bsim migrate-case <old> <new>` requires a
  supported old schema, a missing/empty new directory, and the current pack. It
  copies the tree without `state.json`, `RUN.md`, `RUN_RECORD.md`,
  `CURRENT.md`, `.bsim.lock`, and temp files, then writes a new identity:
  `run_id` = new basename, `created_at` = now, `session_id = null`,
  `agent_pack` = current, `pack_accept = null`, `migrated_from` = old run/pack/
  session/schema. `RUN.md`, `RUN_RECORD.md`, `CURRENT.md`, and a `migrate`
  check-log row are written. The old tree is only read.
- **The record carries what it can.** New `RUN_RECORD.md` rows include
  `agent_pack_behavior_digest` and `agent_pack_assets_digest`; the record gate
  checks them only when the state carries them. Old records remain valid.
- **`status` names the state.** It prints `match`, `accepted drift`, or `drift`
  and names `bsim accept-pack`; it remains read-only.
- **No in-place migration.** A schema change is a new case; `migrate-case` is
  the only supported move, and it never edits the source.

## Alternatives

- **Keep the full digest pin and document multi-version installs.** Rejected:
  one profile cannot host both versions without a second install path; the
  product would still freeze every case on a skill change.
- **Bump `run_schema_version` to 11 and require the new fields.** Rejected:
  it marks every existing v10 case as legacy for a purely additive identity
  field and adds a schema wave without a behavior change.
- **Auto-accept a same-schema digest change.** Rejected: it hides the code
  change; the accept command makes the choice explicit and auditable.
- **In-place migration.** Rejected: it rewrites authorized evidence and breaks
  the "no migration rewrites an existing run" contract.

## Risks / Trade-offs

- [An accepted pack later changes behavior] → The accept marker is per case and
  records the accepted identity; a later change needs a new acceptance.
- [A user accepts without reading the diff] → The command prints both
  identities and appends a check-log row; the data card names the risk.
- [A migrated case has no session] → That is deliberate: the old session's cwd
  is the old directory, so linking it would be a false claim. The user links a
  new session.
- [The behavior digest misses an asset that changes behavior] → Assets are
  manual/template snapshots copied into the case; the drift warning covers them,
  and the full digest remains in `setup.json` and old records.
- [A pack drops an old schema] → `SUPPORTED_SCHEMA_MIN` is raised in the same
  change that drops it; old cases fail closed with the range named.

## Migration Plan

No state rewrite. Existing cases retain their full digest and current behavior.
New cases record behavior/assets. A case that hits a drift uses
`bsim accept-pack`; a case that needs a new schema uses `bsim migrate-case` to a
new directory. The old case stays readable and unchanged.
