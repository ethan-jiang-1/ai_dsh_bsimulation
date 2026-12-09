# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-675 | manual uninstall without `--home` | CLI exits 2 | `docs-truth.spec.ts` :: the manual uninstall command carries the required home |
| BUG-676 | tarball lacks CHANGELOG | promised notes absent | :: the pack tarball ships the changelog the release doc promises |
| BUG-677 | doc says no `lib/` build | artifact is lib-based | :: the publish contract describes the shipped lib artifact |
| BUG-678 | README denies its own artifact | contradiction | :: the pack README states one artifact form |
| BUG-679 | 25 vs 28 rows | undercount | :: the publish contract counts every disabled row |
| BUG-680 | 0.5.5 as last tag | wrong version history | :: the status section names the real last tagged release |
| BUG-681 | doctor check without workspace | exit 1 | :: the documented doctor check passes on a setup install |
| BUG-682 | digest/calc without run dir | exit 2 | :: the playbook digest and calc commands carry the run directory |
| BUG-683 | bare `pnpm pack` | root tarball | :: the release docs pack from the pack directory |
| BUG-684 | retired link | dead reference | :: the pack README links only existing documents |
| BUG-685 | contract hides the profile write | contradictory claim | :: the distribution contract records the legacy-rows profile write |
| BUG-686 | "BizSim Cockpit" label | UI never renders it | :: the install signs name the labels the client renders |

## Context

- Checked rejected: `R-001` (no vendor edits).
- Owners: the shipped docs and the pack manifest; the `docs-truth` suite pins them.
- Constraint: the docs gate only checks links/length, so printed commands drifted
  with the TS migration and the 0.2.2 upgrade without any red check.

## Goals / Non-Goals

- Goals: every printed command/value is executable or matches the artifact; one
  suite keeps it true.
- Non-Goals: runtime behavior, prose rewriting outside these facts.

## Decisions

- **Fix the doc, not the product, where the CLI rule is deliberate.** `uninstall`
  requires an explicit home by design; the manual now prints it.
- **Ship the CHANGELOG** rather than weakening the release promise.
- **One docs-truth suite** reads the exact strings and recomputes the row count
  from `cordis.patch.yml`, so the count cannot drift again.

## Alternatives

- Dropping the CHANGELOG promise: rejected (the handoff reader needs it offline).
- Relaxing `uninstall` to default a home: rejected (a destructive command must be
  explicit about its target).
- Promote to openspec/rejected/: no (local doc-truth decisions)

## Risks / Trade-offs

- **The docs-truth suite pins strings**, so future edits must update the test; that
  is the point (the drift it catches is the bug).
