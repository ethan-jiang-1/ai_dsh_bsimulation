# Surface redirects — where a retired path went

> Read when: an archived change or card names a path that no longer exists and you
> need the current one. This page is a lookup table, not a rule; the rule is
> [surfaces](../engineering/surfaces.md).

The frozen layer is not rewritten. An archived change and an archived
intent card record what was true on the day they landed, and `snapshots/` is
recorded evidence — a session log that quotes an old layout stays
as it was recorded. So a historical reference to a moved path is **correct
history and a dead end at the same time**. This table is the bridge: read the old
path, look it up, open the new one.

Scope is the 2026-11-16 surface migration, the follow-up placements it
exposed on 2026-11-17, and the archived-change date prefix (an archived card
keeps naming `openspec/changes/<id>/`; the directory moved under `archive/`). Older drift (the `.test.mjs` →
`.spec.mjs` lane rename, the `tests/lib/core/` flattening, and earlier retired
tooling) predates it and is out of scope here; those references are historical
source paths, which the link gate already exempts.

## Redirects

| Retired path | Current path |
|---|---|
| `dev/` | `tools/dev/` |
| `checks/audit/` | `probes/analyze/` |
| `checks/backlog/` | `tools/backlog/` |
| `checks/openspec/` | `tools/openspec/` |
| `checks/build/` | `tools/build/` |
| `checks/evidence/` | `tools/evidence/` |
| `checks/gates/ledger-routing.mjs` | `checks/gates/rejected.ts` (replaced; run `pnpm verify:fast`) |
| `checks/types/` | `checks/verify/` (retired client/host TS bridges; run `pnpm typecheck`) |
| `checks/test/whole-client.vitest.config.ts` | `checks/test/run-whole-client.ts` (replaced; run `pnpm test:client:whole`) |
| `checks/release/export-dist.mjs` | `tools/release/export-dist.ts` (replaced; run `pnpm export-dist`) |
| `checks/release/market-index.mjs` | `tools/release/market-index.ts` (replaced; run `pnpm market:index`) |
| `checks/release/manual-facts.mjs` | `tools/release/manual-facts.ts` (replaced; run `pnpm export-dist`) |
| `probes/cdp/` | `probes/e2e/` |
| `probes/session/preset-mount-probe.mjs` | `probes/e2e/dsh-page.ts` (replaced; run `pnpm test:page:dsh`) |
| `checks/gates/archive-status.mjs` | `checks/gates/archive-status.ts` |
| `probes/analyze/archive.mjs` | `probes/analyze/archive.ts` |
| `probes/analyze/dev-incident.mjs` | `probes/analyze/dev-incident.ts` |
| `probes/analyze/escape-rate.mjs` | `probes/analyze/escape-rate.ts` |
| `probes/analyze/rejected.mjs` | `probes/analyze/rejected.ts` |
| `probes/analyze/trajectory.mjs` | `probes/analyze/trajectory.ts` |
| `probes/e2e/cdp-harness.mjs` | `probes/e2e/cdp-harness.ts` |
| `probes/e2e/cockpit-shot.mjs` | `probes/e2e/cockpit-shot.ts` |
| `probes/e2e/consistency.mjs` | `probes/e2e/consistency.ts` |
| `probes/e2e/decision-signedin.mjs` | `probes/e2e/decision-signedin.ts` |
| `probes/e2e/dom-replay.mjs` | `probes/e2e/dom-replay.ts` |
| `probes/e2e/dsh-page.mjs` | `probes/e2e/dsh-page.ts` |
| `probes/e2e/inspector-dump.mjs` | `probes/e2e/inspector-dump.ts` |
| `probes/e2e/journey.mjs` | `probes/e2e/journey.ts` |
| `probes/e2e/page-replay.mjs` | `probes/e2e/page-replay.ts` |
| `probes/e2e/preflight.mjs` | `probes/e2e/preflight.ts` |
| `probes/e2e/report.mjs` | `probes/e2e/report.ts` |
| `probes/e2e/session.mjs` | `probes/e2e/session.ts` |
| `tools/dev/acceptance-setup.mjs` | `tools/dev/acceptance-setup.ts` |
| `tools/dev/lib/dev-instance.mjs` | `tools/dev/lib/dev-instance.ts` |
| `tools/dev/runtime-clean.mjs` | `tools/dev/runtime-clean.ts` |
| `tools/backlog/card.mjs` | `tools/backlog/card.ts` |
| `tools/backlog/move.mjs` | `tools/backlog/move.ts` |
| `tools/backlog/new.mjs` | `tools/backlog/new.ts` |
| `tools/backlog/prove-red.mjs` | `tools/backlog/prove-red.ts` |
| `tools/openspec/archive-change.mjs` | `tools/openspec/archive-change.ts` |
| `tools/openspec/archive-index.mjs` | `tools/openspec/archive-index.ts` |
| `tools/openspec/map-guard.mjs` | `tools/openspec/map-guard.ts` |
| `tools/openspec/new-change.mjs` | `tools/openspec/new-change.ts` |
| `tools/build/client.mjs` | `tools/build/client.ts` |
| `tools/release/export-dist.mjs` | `tools/release/export-dist.ts` |
| `tools/release/handoff.mjs` | `tools/release/handoff.ts` |
| `tools/release/manual-facts.mjs` | `tools/release/manual-facts.ts` |
| `tools/release/market-index.mjs` | `tools/release/market-index.ts` |
| `tools/evidence/project-session.mjs` | `tools/evidence/project-session.ts` |
| `tools/evidence/surface.mjs` | `tools/evidence/surface.ts` |
| `checks/gates/baseline-guard.mjs` | `checks/gates/baseline-guard.ts` |
| `checks/gates/language-discipline.mjs` | `checks/gates/language-discipline.ts` |
| `checks/gates/root.mjs` | `checks/gates/root.ts` |
| `checks/gates/verify-plugin-entry-exports.mjs` | `checks/gates/verify-plugin-entry-exports.ts` |
| `checks/release/boot-page.mjs` | `checks/release/boot-page.ts` |
| `checks/release/handoff.mjs` | `checks/release/handoff.ts` |
| `checks/release/single-writer.mjs` | `checks/release/single-writer.ts` |
| `checks/release/tag-archive.mjs` | `checks/release/tag-archive.ts` |
| `checks/release/tag-artifact.mjs` | `checks/release/tag-artifact.ts` |
| `checks/release/tag-manifest.mjs` | `checks/release/tag-manifest.ts` |
| `checks/gates/complexity.mjs` | `checks/gates/complexity.ts` |
| `checks/gates/dev-isolation.mjs` | `checks/gates/dev-isolation.ts` |
| `checks/gates/dev-parity.mjs` | `checks/gates/dev-parity.ts` |
| `checks/gates/doc-maps.mjs` | `checks/gates/doc-maps.ts` |
| `checks/gates/docs-links.mjs` | `checks/gates/docs-links.ts` |
| `checks/gates/document-only.mjs` | `checks/gates/document-only.ts` |
| `checks/gates/host-boundary.mjs` | `checks/gates/host-boundary.ts` |
| `checks/gates/hygiene.mjs` | `checks/gates/hygiene.ts` |
| `checks/gates/index.mjs` | `checks/gates/index.ts` |
| `checks/gates/lib.mjs` | `checks/gates/lib.ts` |
| `checks/gates/openspec.mjs` | `checks/gates/openspec.ts` |
| `checks/gates/pack.mjs` | `checks/gates/pack.ts` |
| `checks/gates/process.mjs` | `checks/gates/process.ts` |
| `checks/gates/product-files.mjs` | `checks/gates/product-files.ts` |
| `checks/gates/readme-limitations.mjs` | `checks/gates/readme-limitations.ts` |
| `checks/gates/rejected.mjs` | `checks/gates/rejected.ts` |
| `checks/gates/release.mjs` | `checks/gates/release.ts` |
| `checks/gates/research.mjs` | `checks/gates/research.ts` |
| `checks/gates/static-shapes.mjs` | `checks/gates/static-shapes.ts` |
| `checks/gates/surface.mjs` | `checks/gates/surface.ts` |
| `checks/gates/terms.mjs` | `checks/gates/terms.ts` |
| `checks/gates/vendor.mjs` | `checks/gates/vendor.ts` |
| `checks/gates/verify-client-domain-graph.mjs` | `checks/gates/verify-client-domain-graph.ts` |
| `checks/gates/verify-no-unknown-casts.mjs` | `checks/gates/verify-no-unknown-casts.ts` |
| `checks/gates/workspace.mjs` | `checks/gates/workspace.ts` |
| `checks/mutants/run.mjs` | `checks/mutants/run.ts` |
| `checks/quality/baseline-guard.mjs` | `checks/quality/baseline-guard.ts` |
| `checks/quality/coverage-gate.mjs` | `checks/quality/coverage-gate.ts` |
| `checks/release/artifact-manifest.mjs` | `checks/release/artifact-manifest.ts` |
| `checks/release/artifact.mjs` | `checks/release/artifact.ts` |
| `checks/release/home-canary-smoke.mjs` | `checks/release/home-canary-smoke.ts` |
| `checks/release/install.mjs` | `checks/release/install.ts` |
| `checks/release/preflight.mjs` | `checks/release/preflight.ts` |
| `checks/release/profile-smoke.mjs` | `checks/release/profile-smoke.ts` |
| `checks/release/smoke-run.mjs` | `checks/release/smoke-run.ts` |
| `checks/release/tag-smoke.mjs` | `checks/release/tag-smoke.ts` |
| `checks/release/upgrade-smoke.mjs` | `checks/release/upgrade-smoke.ts` |
| `checks/release/windows-canary.mjs` | `checks/release/windows-canary.ts` |
| `checks/report/junit.mjs` | `checks/report/junit.ts` |
| `checks/terms.mjs` | `checks/terms.ts` |
| `checks/test/census.mjs` | `checks/test/lanes.ts` (retired; run `pnpm test`) |
| `checks/test/census.ts` | `checks/test/lanes.ts` (retired; run `pnpm test`) |
| `checks/test/suite-census.json` | `checks/test/lanes.ts` (retired; run `pnpm test`) |
| `checks/quality/plugin-entry-exports.baseline.json` | `checks/gates/verify-plugin-entry-exports.ts` (retired; run `pnpm verify:fast`) |
| `checks/quality/client-domain-graph.baseline.json` | `checks/gates/verify-client-domain-graph.ts` (retired; run `pnpm verify:fast`) |
| `checks/quality/mjs-legacy-baseline.json` | `checks/gates/language-discipline.ts` (retired; run `pnpm verify:fast`) |
| `checks/test/home.mjs` | `checks/test/home.ts` |
| `checks/test/lanes.mjs` | `checks/test/lanes.ts` |
| `checks/test/preload.mjs` | `checks/test/preload.ts` |
| `checks/test/run-whole-client.mjs` | `checks/test/run-whole-client.ts` |
| `checks/test/run.mjs` | `checks/test/run.ts` |
| `checks/verify/coverage.mjs` | `checks/verify/coverage.ts` |
| `checks/verify/openspec.mjs` | `checks/verify/openspec.ts` |
| `checks/verify/typecheck.mjs` | `checks/verify/typecheck.ts` |
| `checks/verify/verify.mjs` | `checks/verify/verify.ts` |
| `probes/eval/run.mjs` | `probes/eval/run.ts` |
| `probes/eval/stats.mjs` | `probes/eval/stats.ts` |
| `probes/session/follow-probe.mjs` | `probes/session/follow-probe.ts` |
| `probes/session/lead-turn-probe.mjs` | `probes/session/lead-turn-probe.ts` |
| `probes/session/session-trace-probe.mjs` | `probes/session/session-trace-probe.ts` |

A directory row covers everything under it: `checks/openspec/new-change.mjs` is
`tools/openspec/new-change.ts`, and `dev/hooks/pre-commit` is
`tools/dev/hooks/pre-commit`. The `checks/release/` rows are per file because that
directory still exists — only its act half moved.

## How this stays true

A row is a **move**, not a wish. A directory row must point at a directory the
[surface contract](../engineering/surfaces.md) declares as a **group** (or a directory under
one): `tools/dev/` is a product, `tools/` is only a face root. A file row must point at
a file that keeps the retired name; a file row that changes the name is a
**replacement**, and it must say so (`retired` or `replaced`) and name the command that
does the work now — `pnpm <script>` must exist in `package.json` and, through its
`node <entry>` command and static relative imports, actually reach the target. That is
the status-audit case: the CLI was retired and its predicate became a library the
`openspec` gate imports, so the row names `pnpm openspec:check` instead of a module with
no CLI. The gate proves kind, name, group, and reach — not byte identity: a reviewer
confirms a move's content.

The `surface` gate holds the same retired-prefix list as a gate input, plus a declared target for every file row that keeps its basename (`RETIRED_TARGETS`), and checks
that every row's retired path is really gone, every row's current product is here
(kind and name, or a declared replacement with a live command), and every backticked
file or directory token in the frozen layer that names a retired path is covered by a
row. The two lists must agree in both directions, so a future move cannot quietly
skip the ledger. Adding a move means adding a row here **and** a prefix there, in the
same diff.

Coverage asks the tree's history, not only its disk: a backticked path under a face
root that was once tracked and is now gone needs a row, which lets the scan catch a
path no prefix names. A token that was **never** tracked is an example — a probe
fixture or a wrong-target sample quoted in a frozen card — so it is not a retired
path and needs no row. Paths retired before the current history are listed in the
gate as out of scope; they are history this ledger does not own.

A row no frozen document references produces a warning, not a failure — the move
still happened, it is just not quoted in history. Prose and Markdown links in the
frozen layer are out of scope: that layer is history, not a live carrier.

## Retired document ledgers

- `docs/reference/decisions.md` and `docs/reference/decision-homes.md` were retired in favor of the four-quadrant OpenSpec single authority: positive contracts live in `openspec/specs/`, rejected routes and forbidden seams live in [openspec/rejected/](../../openspec/rejected/README.md) (`R-001..R-NNN`), deferred scope lives in [openspec/triggers.md](../../openspec/triggers.md), and cross-cutting invariants live in [CHARTER.md](../../CHARTER.md) + `openspec/policies/`. Resurrecting either file fails the `rejected` gate (`checks/gates/rejected.ts`).

## See also

- The rule and the positioning: [surfaces](../engineering/surfaces.md)
- Why the frozen layer is exempt from the link gate: [checks/README](../../checks/README.md)
- Where each fact lives: [README](../README.md)
