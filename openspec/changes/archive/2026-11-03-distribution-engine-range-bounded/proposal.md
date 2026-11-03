# Proposal: distribution-engine-range-bounded

## Why

The normative spec says the opposite of the shipped artifact. `distribution`'s
publish requirement ordered `engines.dsh` to be floor-only and ordered the pack
gate to **reject** an upper bound; two of its scenarios assert that behaviour.
The manifest, `checks/gates/pack.mjs`, two tests, and decision D98 all require a
bounded tested range (`>=0.2.1-rc.2 <0.3.0`).

Per [docs/00-index.md](../../../../docs/00-index.md) the spec outranks the design
docs, so a fresh agent that follows precedence deletes the ceiling and turns
`pnpm verify` red — or reverts D98 to make the tree agree with the authority.
Nothing caught it because `openspec:check` validates shape and "an archived
REMOVED requirement does not survive", not "an amended decision reached the main
spec", and the requirement's proof cell pointed at a profile/port test.

## What Changes

- `openspec/specs/distribution/spec.md` states a **bounded tested range**: the
  floor includes the pinned host, the upper bound stops untested host minors, the
  pack gate fails a range that omits either end, and the range string is the same
  in the manifest, the requirement, and `67-dsh-pack-conformance.md`.
- Two new scenarios replace the inverted pair: "A bounded range admits the tested
  host" and "A range without an upper bound is refused", plus "The spec and the
  manifest cannot disagree".
- A new test reads the literal range out of the requirement and compares it with
  `packages/bizsim-pack/package.json#engines.dsh`, so authority drift is red.
- `docs/spec-trace.md`'s row names the real proof
  (`tag-manifest.test.mjs :: a package bin or an unbounded engine range fails`)
  and the new coupling test.
- 明确不做：不改 D98 的取值、不改 manifest 的实际范围、不加新的 gate 文件、不动
  `deployment`/`host-boundary` 的引擎语义。

## Capabilities

### New Capabilities

- none: `distribution` already owns the pack's publish and compatibility contract.

### Modified Capabilities

- `distribution`: the publish requirement's engine-range clause and its scenarios
  move from floor-only to a bounded tested range.

## Impact

- Owner files: `openspec/specs/distribution/spec.md` (written by archive),
  `docs/spec-trace.md`, new `tests/checks/engine-range-authority.test.mjs`.
- Compatibility: no runtime behaviour changes. The shipped range is unchanged;
  only the authority text, one proof row, and one test are added.
- Acceptance: the requirement and the manifest carry the same literal range; the
  pack gate still fails a range without an upper bound; `pnpm openspec:check`,
  `pnpm verify`, `pnpm test` green after archive.

## Decomposition

- source_issue: `2026-11-03-distribution-spec-engine-range-inverted`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one requirement in one capability, plus the proof that keeps it
  from drifting; a second change would split an indivisible authority statement.
- not_split_because: the spec text, its scenarios, the coupling test and the trace
  row are the same statement in four carriers; landing any subset leaves the tree
  self-contradictory.
- landing_order: distribution-engine-range-bounded

## Change Focus

- primary owner: `openspec/specs/distribution/spec.md`
- seam: distribution
- bounded question: which way does the host-compatibility declaration point, and
  what keeps the authority and the artifact from disagreeing again?
- adjacent contracts: `deployment` (install refuses before writing),
  `host-boundary` (the pack stays a guest of the host)
- evidence seam: `tests/checks/engine-range-authority.test.mjs` (spec ↔ manifest),
  `tests/checks/tag-manifest.test.mjs` (an unbounded range fails)
- not in scope: the value of the range itself; D98 stays as written
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/distribution/spec.md`
- discovery entry: `docs/00-index.md` → `guides/67-dsh-pack-conformance.md`
- earliest capture layer: the `pack` gate's engine-range check
