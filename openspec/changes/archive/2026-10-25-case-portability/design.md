# Design

## Context

`bsim init` writes a case whose entry is `bin/bsim`, a shell script with an
absolute path to the pack CLI. `state.json` carries `created_with` as a string
but no machine-checkable identity. `advance --to closed` and `publish` both
write `accepted_working_view`. The DSH session log lives under `$DSH_HOME`,
outside the case, by design.

The pack is a DSH bundle installed in a profile or linked from a checkout. Its
executable surface is `package.json`, `cordis.patch.yml`, `presets/`,
`workspace/`, `src/`, and `scripts/`.

## Goals / Non-Goals

- Goal: a case can be moved and opened with a compatible pack; an incompatible
  pack is refused before a write.
- Goal: the case contains no absolute path that points at the creating machine.
- Goal: closed and published are distinguishable in state, compass, and gates.
- Non-goal: making a case runnable without any pack (that would copy code).
- Non-goal: porting the raw DSH session log; execution evidence stays local.
- Non-goal: multi-tenant identity or a shared Web service.

## Decisions

- **v10 identity is additive and required for new runs.** `RUN_SCHEMA_VERSION`
  becomes 10. `newState()` takes `agentPack` and writes
  `agent_pack: {name, version, digest}`; `validateState()` requires it for v10.
  A v9 state without the field remains valid and is reported as `unpinned`.
- **The digest covers the agent/CLI surface.** `packIdentity()` hashes the
  sorted relative paths and bytes of `package.json`, `cordis.patch.yml`,
  `presets/`, `workspace/`, `src/`, and `scripts/`, excluding `node_modules`,
  `.tgz`, and generated output. A doc-only README change does not invalidate a
  case; a preset, skill, template, gate, or CLI change does.
- **The gate is separate from the preflight.** `bsim check --gate pack` is the
  auditable gate. `advance`, `decide`, `publish`, `rerun`, `brief --write`, and
  `calc` call the same compatibility helper before writing. `status`, `list`,
  `index`, `check`, `trace`, `session`, and `feedback` remain readable.
- **`bin/bsim` is a resolver, not a pointer.** It tries `BSIM_PACK`, then a
  `bsim` executable on `PATH`, then `<case>/../../packages/bizsim-pack` for a
  repository case. It fails with the install/`BSIM_PACK` instruction. It never
  writes the pack's absolute path into the case.
- **`BSIM_CASES` is the data-root override.** `bsim list/index` use an explicit
  positional root, then `BSIM_CASES`, then `./runs`. `init` still takes an
  explicit run directory; the bootstrap sets the data root in the environment.
- **`closed_unpublished` is a status, not a boolean.** The status enum gains
  `closed_unpublished`; `advance --to closed` writes it, `publish` writes
  `accepted_working_view`. A published run is terminal; a second `publish`
  fails without a state change. A v9 closed+accepted run remains accepted.
- **Publish logs are relative.** The PASS detail names `deliverables/FINAL.md`,
  not the absolute path. The session log remains the authority for the present
  event; the case log stays portable.
- **Trace is local-only.** `TRACE.md` is derived and non-authoritative. A missing
  session log produces an actionable "local execution evidence" message; it is
  never treated as an empty pass and the raw log is never copied in.

## Alternatives

- **Copy the CLI or a tarball into the case.** Loses because it duplicates the
  publish unit, makes security fixes stale, and creates a second code authority.
- **Use a `published` boolean instead of a status.** Loses because the compass,
  filters, and current UI read status; a boolean would be a second lifecycle
  field that agents can ignore.
- **Keep `created_with` only.** Loses because a string is not a digest and cannot
  distinguish a rebuilt 0.1.0 from the original; the failure is silent drift.
- **Bump the schema and migrate v9 runs.** Loses because the repo's contract is
  no migration; a v9 run is current for its own gates and unpinned for this one.

## Risks / Trade-offs

- [Digest cost on every status] → Hash only the small pack surface; cache is
  avoided because a stale cache would defeat the check.
- [A moved case with no pack cannot run] → The resolver names `BSIM_PACK` and the
  install command; read-only inspection still works with any compatible pack.
- [`closed_unpublished` breaks consumers that assume closed=accepted] → The
  compass and labels are updated in the same change; v9 accepted runs are not
  rewritten.
- [Session log absent after handoff] → This is the declared boundary; FINAL,
  decisions, and checks remain readable and publish cannot be re-proven.
- [A v10 run on a dirty pack has a different digest] → That is the intended
  signal; `status` shows both versions/digests and the write fails with the
  install instruction.

## Migration Plan

No state migration. New runs use v10. Existing v9 runs stay valid and are
reported as unpinned; their `closed` runs with `accepted_working_view` are not
rewritten. A user who wants the new pin starts a new case.
