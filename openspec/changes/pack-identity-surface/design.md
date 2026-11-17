# Design

## Context

`packIdentity` feeds `bsim status/check/advance` (the case's recorded identity) and the
`pack-install` identity guard. Its `digestOf` walks `SURFACE`/`BEHAVIOR_SURFACE`/
`ASSETS_SURFACE` roots with a local `collect()`, which hashes every file it meets.

After the artifact stopped shipping `src/client/**` (except the bundle), the installed
copy lacks 19 files the source tree has. `profile-smoke` compares the two identities and
correctly refuses: the same release cannot have two identities.

## Goals / Non-Goals

- Goal: the identity describes the installed surface, so source and installed copy agree
  while a build input the artifact excludes is invisible to it.
- Goal: the behavior/assets split, the surface roots, and the case-facing digest selection
  stay as they are.
- Non-goal: change `files`, the artifact gate, or the case schema.
- Non-goal: recompute or migrate identities recorded in existing cases; a case keeps the
  identity it recorded, and the comparison is to the running pack.

## Decisions

1. **Derive the shipped set from `package.json#files` in order.** `!` entries remove,
   later entries re-include (the manifest's `!src/client/**` then `src/client/client.js`
   is the case that needs the order), and the manifest itself is always present.
2. **Filter inside `digestOf`.** `collect()` still enumerates the surface roots; the
   digest keeps only the intersection with the shipped set. The roots stay the declaration
   of *where* to look; `files` is the declaration of *what ships*.
3. **One lookup per identity call.** `packIdentity` computes the set once and passes it
   to the three digests, so a call hashes a consistent snapshot.
4. **The delta states it.** The distribution requirement now says the digests cover the
   artifact's files and adds the excluded-build-input scenario.

## Alternatives

- **Special-case `src/client/**` in `collect`.** Rejected: it duplicates the manifest rule
  and would drift again at the next exclusion.
- **Hash the tarball.** Rejected: `packIdentity` runs inside an installed pack (no
  tarball) and on a checkout (no build); the manifest's declaration is the shared source.
- **Keep the checkout-wide digest and relax the install guard.** Rejected: the guard is
  what makes "the tarball composes as the same pack" a gate.

## Risks / Trade-offs

- A file both excluded and needed at runtime would now be invisible to the identity; the
  artifact gate (BUG-106/107) and `pack-install` are the detectors for that.
- `fs.globSync` is used for the manifest patterns; it skips dot-named files (the two
  shipped `.gitkeep` templates are therefore outside the digest on both sides, so the
  source and installed identities still agree, and a needed dot-named file would be a
  deliberate follow-up). A pattern it cannot expand contributes
  nothing, which fails closed for *inclusion* (a shipped file would be missing from the
  digest only if the pattern matched it in npm but not here — both use the same glob
  semantics).
- The digest of this version changes relative to the pre-change definition; no case is
  re-keyed, and a case created on this release records the new value.

## Migration Plan

No migration. Land the regression red, filter the digest, re-cut the artifact (the pack
code ships), run the full gate (`pack-install` is the acceptance), and archive.
