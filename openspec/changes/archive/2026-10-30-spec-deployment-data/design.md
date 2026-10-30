# Design

## Context

D65 made the bundle a polite profile guest; D67 moved the default case root to `<home>/../BizSim/cases`; D71 made case-root discovery explicit root → `BSIM_CASES` → setup record → `./runs`. The specs still carry the pre-D67 default, a three-step resolver, an explicit-home sentence that contradicts the precedence requirement, and a `0.1.0` tarball example. `distribution` also restates doctor readiness, which `deployment` already owns.

## Goals / Non-Goals

- Goal: one owner for home resolution, one owner for case-root discovery, and one owner for doctor readiness.
- Goal: the default case-root scenario matches D67 and the code.
- Non-goal: change setup/doctor behavior, migrate a case root, or add a requirement.

## Decisions

- The precedence requirement `Setup resolves the host home and validates data roots` owns home resolution; the isolated-profile requirement points to it and keeps only the global-home refusal.
- `Case data stays outside the pack` keeps the outside-pack and reinstall rules, drops the resolver sentence, and leaves discovery to `Case-root discovery consults the setup record`.
- The setup-default scenario names `<home>/../BizSim/cases`.
- The tarball example uses `<version>` so a release bump does not stale the spec.
- `distribution` keeps explicit install/uninstall and drops the doctor scenarios; `deployment` owns doctor readiness and the duplicate-layer check.

## Alternatives

- Change the code to match the old spec: rejected — it would regress D67/D71 and the live doctor.
- Keep the duplicates and add a "see also": rejected — two owners still drift and the next reader cannot tell which sentence wins.
- Move the resolver into `distribution`: rejected — the case data plane is a deployment concern, not an install concern.

## Risks / Trade-offs

- Cross-referencing a requirement title can drift if that title is renamed; the spec-trace and the link-like title keep it visible, and the title is stable in this change.
- Removing the doctor scenarios from `distribution` loses local examples; `deployment` already carries the same cases, so the proof set is unchanged.

## Migration Plan

1. Write the two delta specs with four MODIFIED requirement blocks.
2. Confirm the spec-trace rows still name the same requirements and proofs.
3. Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; archive with the issue linked.
