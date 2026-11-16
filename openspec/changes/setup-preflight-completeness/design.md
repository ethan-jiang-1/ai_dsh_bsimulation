# Design

## Context

Doctor computes two installed-deployment facts that setup does not:
`pack-dependency` from the profile manifest and `skill-root` from every preset's
`skills/**`. Setup checks the manifest, identity, bundle list, and CLI file, then
writes the record. A profile missing either fact gets a setup success followed by
a doctor failure.

## Goals / Non-Goals

Goals: setup refuses the two broken layers before writing and names the missing
fact. Non-goals: changing doctor's check IDs, levels, or messages; installing the
pack; changing the CLI or home preflight.

## Decisions

1. **Move `skillRootCheck` to `env.mjs`.** The profile directory and its presets
   tree are deployment facts shared by both commands. Exporting one helper keeps
   the two from drifting; doctor imports it instead of keeping a private copy.
2. **Check the profile dependency in setup.** Read the profile manifest once,
   require `dsh-bizsim-pack` in `dependencies` (own property), and fail with the
   missing entry before writing.
3. **Call the shared skill check after the CLI check.** The error names the empty
   preset root via the helper's detail and tells the user to reinstall.
4. **Leave doctor read-only.** The existing `skill-root` and `pack-dependency`
   checks remain the post-condition for a deployment that breaks after setup.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-085 | pack layer has no `presets/<role>/skills/**` | setup writes; doctor `FAIL skill-root` | `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer with no preset skills` |
| BUG-086 | profile bundles has the pack but `dependencies` omits it | setup writes; doctor `FAIL pack-dependency` | `tests/cli/setup.e2e.mjs` :: `setup refuses a pack that is not a profile dependency` |

## Alternatives

- **Duplicate the doctor check in setup** (lost): the two copies are how the
  commands disagree; one helper is the point.
- **Call doctor from setup** (lost): setup would shell out to the product it is
  validating, and doctor reads a record setup has not written yet.
- **Only check `presets/` exists** (lost): a role with an empty `skills/` still
  mounts no procedures; the shared helper checks each role.

## Risks / Trade-offs

- A profile that installs the pack without a dependency but relies on a hoisted
  node_modules is refused; doctor already refuses it, so setup now matches.
- Extracting `skillRootCheck` changes an import in doctor only; its messages and
  check IDs stay byte-compatible.

## Migration Plan

No data migration. A deployment already recorded with either gap keeps its
record; doctor reports it and rerunning setup refuses until repaired.
