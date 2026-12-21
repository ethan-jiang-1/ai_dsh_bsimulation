# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate/command arrays); no new rejected route.

## Goals / Non-Goals

- Goal: a seeded sequence asset over the real phase graph plus two named command sequences, each step re-deriving CURRENT/compass/projection/gate lists from authored state.
- Non-Goal: no runtime change, no full state-machine enumeration, no new gate/registry, only the two named sequences this round.

## Decisions

- Enumerate paths from `PHASES` / `TRANSITIONS` / `RUN_TYPES` (not a hand-written phase list) and pick with a seeded mulberry32 PRNG so a failing seed replays.
- Sequences are real commands (`rerun`, `publishRun`, `appendDecision`) on disk; after each step `assertDerivedViewsAgree` re-reads state and compares `CURRENT.md` to `deriveCompass(runDir, state)`, projection state/gates to state, `nextGate(state).gates` to `phaseGates`, and the structure gate's Gate line to a fresh derivation.
- The refused publish may append its `logs/checks.md` audit row by design; state, revision, and every other file must be unchanged.
- Seeds vary run type, schema version (8 vs 12), and blocked/superseded terminal branches.

## Alternatives

- Add one more literal assertion to 839/840: rejected; those are the per-bug regressions this asset generalises.
- Fully enumerate the state machine: out of scope; a seeded sample covers the named sequences and the derived-view invariant.
- Promote to openspec/rejected/: no (test-asset local rule; no durable rejected route)

## Risks / Trade-offs

- The two sequences cover the receipt and research-approval invalidations; guard/accept/preset families are still future seeds.
- The seeded walk uses simple paths of the transition table (two) and varies run type/schema/terminal by seed; it is not exhaustive.

## Migration Plan

- none
