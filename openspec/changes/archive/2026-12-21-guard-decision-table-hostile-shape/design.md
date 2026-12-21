# Design

## Context

- Checked rejected: `openspec/rejected/repo.md` R-049 (one change, not per file), R-052 (public-seam proof), R-053 (no baseline relaxation), R-057 (no hardcoded gate/command arrays); no new rejected route.

## Goals / Non-Goals

- Goal: make the new-guard contract explicit in the design template and bug-fix review, and add one shared hostile-artifact matrix over the public `runGate` entry for brief / final / PEV / all.
- Non-Goal: no runtime change, no BUG-857 / BUG-858 fix, no new gate framework.

## Decisions

- The design template carries the six-cell `Guard Decision Table` (缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后重试) plus a governance-guard table for symlink and unreadable input; bug-fix Step 6 says fill it first and Step 8 makes the reviewer falsify every cell in round one.
- The matrix calls `runGate` (the public entry, which turns thrown gate errors into data) for `brief`, `final`, `pev`, and `all`, feeding one bad artifact to all four. It first asserts the seeded reviewed case passes brief / final / PEV, then asserts the gates that consume the artifact return `{ok:false, errors}` naming the artifact, and that all four stay total (no throw, no host path).
- Artifact rows: state.json hostile shapes (missing excluded for now) plus DECISION.json / DECISIONS.md / FINAL.md / ASSESSMENT.md shapes. The excluded state.json missing row is BUG-857 and the direct-`checkBrief` directory throw is BUG-858; the spec comment references BUG-857.
- `tests/lib/README.md` suite list and `docs/engineering/testing.md` map the new asset.

## Alternatives

- Call checkBrief / checkFinal / checkPev directly in the matrix: would expose BUG-858's direct `checkBrief` throw; the public seam this round is `runGate`, the direct-call gap is on BUG-858.
- Fix BUG-857 / BUG-858 inside this change: needs a runtime change and spec conformance; this issue's AC4 is templates/tests only.
- Promote to openspec/rejected/: no (test/doc local rule; no durable rejected route)

## Risks / Trade-offs

- The matrix covers the `runGate` seam only, not direct `check*` calls; BUG-858 records that gap.
- The state.json missing row is excluded while BUG-857 is open; the comment in the matrix names the bug.

## Migration Plan

- none
