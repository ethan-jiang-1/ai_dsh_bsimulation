# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`), the docs-fast `pnpm verify:fast` (skips `pack-artifact`/`pack-install`), the fast `pnpm typecheck` entry, and the per-file `pnpm coverage:gate` |
| `gates/` | root, terms, vendor, pack, workspace, process, dev-isolation, dev-parity, hygiene, host-boundary, static-shapes, complexity, docs-links, release, openspec, plus the two `pack` sub-gates (`pack-artifact`, `pack-install`). `pnpm verify` prints the count; this page never states it |
| `quality/` | budget and baseline data the gates read (`complexity-budget.json`, `coverage-baseline.json`); the coverage checker reads the lcov from `test:coverage` |
| `release/` | pack artifact/install gates (`pack-artifact`, `pack-install`) plus release smoke, tag, upgrade, and canary scripts |
| [`audit/`](audit/README.md) | run-bundle audit (`runs.mjs`), backlog report (`backlog.mjs`), archived-change closeout (`archive.mjs`) |
| `backlog/` | `pnpm backlog:new` scaffold, `pnpm backlog:move` state transitions, frontmatter/card model, templates |
| `openspec/` | change scaffolder (`pnpm openspec:new`), archive wrapper (`pnpm openspec:archive`), and archive index (`pnpm openspec:index`) |
| `verify/openspec.mjs` | the bridge gate alone (`pnpm openspec:check`) |

The keyless suite stops at L0. L1 (page + real turn) lives in
`probes/e2e/session.mjs`; L2's keyless install half is `pnpm run release:smoke`
and the real model turn is a controlled observation, not a repository gate.
See [docs/evaluation.md](../docs/evaluation.md).

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

`static-shapes` is a lax `tsc --checkJs` over the shipped `.mjs`/`.js`:
`--strict false --noImplicitAny false`, no client, no vendor. It catches an
unknown property or a call-site option, not every type error; runtime validators
stay the authority. `pnpm typecheck` runs the same check without the other gates.

`complexity` counts each function's own-body decisions (nested functions are
separate) against `max` in `checks/quality/complexity-budget.json`. The
allowlist there is the debt register: an entry may not grow, may not name a
missing function, and must be removed once the function is under the budget.

`test:coverage` writes `runtime/reports/test/lcov.info`; `posttest:coverage` runs
`pnpm coverage:gate`. That gate enforces a new-file floor (lines/functions 90,
branches 85), treats a product file with no lcov record as 0%, fails a stale
baseline entry, and enforces the total branch floor in
`checks/quality/coverage-baseline.json`. A per-file drop against its baseline is
printed as an advisory: identical runs moved some files by more than 1pp, so the
per-file comparison is not a hard gate yet. `--update` rewrites the baseline as
an explicit, reviewable change.

`pnpm verify` writes `runtime/reports/verify/<ISO>.json` and `latest.json`;
`pnpm test` writes `runtime/reports/test/junit.xml` through
`checks/report/junit.mjs`, which attributes each case to its test file. Both
are local evidence, not tracked artifacts. A fast verify records
`skipped: ["pack-artifact", "pack-install"]` in the report and prints `SKIP`.

Local gates are tiered: the pre-commit hook runs `verify:fast` for a
docs/intent/archive-only commit and the full `verify` + `test` for code, tests,
or config; `pre-push` runs the full pair; CI runs verify, test, and coverage.
The real tarball install has one owner: `pack-install` in `pnpm verify`.
`tests/checks/install-gate.test.mjs` reuses a fresh verify report for the same
staged tree and only runs the smoke when no fresh report exists.

The OpenSpec CLI is a pinned devDependency: `pnpm install` provides
`node_modules/.bin/openspec`, and the gate prefers it over a global install.

The `openspec` gate also owns the live `_backlog` shape: frontmatter status per
track, the `待落地`/`修就绪` guards, the terminal review record, and the
card/change archive agreement. The state machine is
[`_backlog/AGENTS.md`](../_backlog/AGENTS.md); the change lifecycle is
[`openspec/AGENTS.md`](../openspec/AGENTS.md). The process gate enforces both
manuals' presence/anchors and the doc budgets.

The structural gates have negative tests in
`tests/checks/repo-gates.test.mjs`; the process gate has a two-way test for the
Step 2 capability table. The `hygiene` gate rejects tracked local runtime,
build, evidence, and home-path content (see
[docs/guides/64-repo-hygiene.md](../docs/guides/64-repo-hygiene.md)). The
`release` gate keeps the root and pack versions equal and every version-like
tag aligned with both (see
[docs/guides/65-release.md](../docs/guides/65-release.md)). The `openspec` gate runs
`openspec schema validate bizsim`, `openspec validate --all --strict`, and the
change/card shape checks in `checks/gates/openspec.mjs`; its negative tests live
in `tests/checks/openspec-flow.test.mjs`, and the archive-index checker has its
own tests in `tests/checks/archive-index.test.mjs`. Only a version mismatch is a
warning; a missing CLI, a red schema, a red validate, or a malformed change/card
is an error.
