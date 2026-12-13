# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Context

<!-- Current owners, constraints, and touched DSH plugin plane(s):
     deterministic software plane | model-visible agent plane | both
     Run `pnpm openspec:rejected --domain <domain>` before authoring. -->
- Checked rejected: repo (R-050 red-first + prove-red, R-053 path-scoped push proof, R-054 DSH-native replay); none forbids an additional path-scoped lane. R-049 asks one change per contract family: this is one.
<!-- Optional when intentionally reopening an active rejected route (move to ## Superseded before archiving):
- Supersedes: R-NNN
-->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-767 | a `scaffold/templates/**` edit lands without re-projecting the recorded oracle | `pnpm test` red at a clean HEAD; `pnpm verify` green | `tests/evidence/snapshot-scenarios.e2e.ts :: lead-bsim-init: replays keylessly and satisfies its manifest` |

## Context (owners)

Plane: deterministic software plane. The generator is
`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`; the
committed copy is
`snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OPERATIONS.md`.
The scenario normalizes both sides with DSH's typed-token redaction and compares
the whole tree, so *any* scaffold template can invalidate it.

`tools/dev/pre-push.ts` `selectPrePushPlan` is the single owner of "which local
proof runs on push"; `RELEASE_PATHS` / `PACK_PATH` / `TEST_PATH` / `CHECK_PATH` /
`DOC_PATH` already partition the tree. The pack lane deliberately excludes the
evidence scenarios because most pack edits cannot move an oracle.

## Goals / Non-Goals

- Goal: the red resolves by re-deriving the oracle, not by loosening the assert.
- Goal: the next scaffold edit goes red locally, at the cheapest lane that sees it.
- Non-goal: auto-regenerating oracles (an oracle is reviewed evidence).
- Non-goal: adding the evidence lane to every pack push (`test:spec` already
  covers most of the pack; 59 e2e suites per push is a different bug).

## Decisions

- **Re-project from the generator, not from the failure text.** The expected
  file is the byte copy `bsim init` lands, so the fix is `cp` from
  `scaffold/templates/`, not a hand-edit of the paragraph. Hand-editing would
  make the oracle agree with the failure rather than with the generator.
- **Route on `packages/bizsim-pack/scaffold/`, not on the pack root.** Only the
  scaffold shell is copied into case trees; `src/**` edits cannot move an oracle.
  This keeps the ordinary pack lane at `<60s` (R-053) while giving the one
  path family that can invalidate an oracle a lane that observes it.
- **A dedicated `test:evidence` script instead of `test:e2e`.** `test:e2e` is the
  whole 59-suite e2e lane; the oracle class lives in `tests/evidence` (6 files,
  ~15s). The script is the same command the card's reproduction used, so the
  proof and the reproduction are one thing.
- 明确不做：no `verify` gate change. A gate that re-derives an oracle would have
  to boot the replay driver inside `verify`, which is a different cost class.

## Alternatives

- Add the evidence suite to `verify` (`checks/gates/`): rejected locally — it
  boots a real Loader + Web RPC turn, so it belongs to the test lane, not the
  gate matrix. It would also make `verify:fast` unusable.
- Add `test:e2e` to the pack lane: rejected — 59 suites for a `src/` typo.
- Auto-regenerate the oracle in the push hook: rejected — an oracle that
  rewrites itself on failure is no longer an oracle.
- Promote to openspec/rejected/: no (local-only; the reasoning is one change's and no other landing would repeat it)

## Risks / Trade-offs

- A scaffold edit now pays ~15s more on push. Accepted: it is the only path
  family whose committed proof is a byte copy.
- If `test:evidence` fails for an unrelated scenario, a scaffold author sees a
  failure they did not cause. Accepted: that is the same information CI would
  have produced later.
- The oracle stays a manual re-projection: a maintainer can still commit a
  scaffold edit and skip the push hook (`--no-verify`). The lane makes the norm
  cheap; it does not make skipping impossible.

## Migration Plan

none: no run, profile, or spec identity moves; the changed file is evidence.

## Open Questions

none
