# checks — development gates

| Dir | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`), the fast `pnpm verify:fast` (skips `pack-artifact`/`pack-install`), the fast `pnpm typecheck` entry, and the `pnpm coverage:gate` |
| `gates/` | root, terms, vendor, pack, workspace, process, dev-isolation, dev-parity, hygiene, host-boundary, static-shapes, document-only, complexity, docs-links, release, openspec, plus the two `pack` sub-gates (`pack-artifact`, `pack-install`). `pnpm verify` prints the count; this page never states it |
| `quality/` | budget and baseline data the gates read (`complexity-budget.json`, `coverage-baseline.json`); the coverage checker reads the lcov from `test:coverage` |
| `release/` | pack artifact/install gates (`pack-artifact`, `pack-install`) plus release smoke, tag, upgrade, and canary scripts |
| [`audit/`](audit/README.md) | run-bundle audit (`runs.mjs`), backlog report (`backlog.mjs`), archived-change closeout (`archive.mjs`) |
| `backlog/` | `pnpm backlog:new` scaffold, `pnpm backlog:move` state transitions, frontmatter/card model, templates |
| `openspec/` | change scaffolder (`pnpm openspec:new`), archive wrapper (`pnpm openspec:archive`), and archive index (`pnpm openspec:index`) |
| `verify/openspec.mjs` | the bridge gate alone (`pnpm openspec:check`) |

The keyless suite stops at L0. L1 (page + real turn) lives in
`probes/e2e/session.mjs`; L2's keyless install half is `profile-smoke.mjs` (the
first half of `pnpm run release:smoke`) and the real model turn is a controlled
observation, not a repository gate.
See [docs/evaluation.md](../docs/evaluation.md).

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

A gate also separates `missing` / `empty` / `present`: only `present` may be
green, an empty input is a failure whose message names what it looked for, and a
changed predicate ships a fixture that proves it can go red. `static-shapes`
fails an empty product file list for this reason.

`static-shapes` is a lax `tsc --checkJs` over the shipped `.mjs`/`.js`:
`--strict false --noImplicitAny false --noUnusedLocals --noUnusedParameters`,
no client, no vendor. It catches an unknown property, a call-site option, or an
unused local/parameter, not every type error; runtime validators stay the authority. `pnpm typecheck` runs the same check without the other gates.

`complexity` counts each function's own-body decisions (nested functions are
separate) against `max` in `checks/quality/complexity-budget.json`. The
allowlist there is the debt register: an entry may not grow, may not name a
missing function, and must be removed once the function is under the budget.

`test:coverage` writes `runtime/reports/test/lcov.info`; `posttest:coverage` runs
`pnpm coverage:gate`. The baseline (`checks/quality/coverage-baseline.json`,
format 3) is a per-file ledger of **uncovered lines**: each product file records
the maximum it may have (observed + a 2-line allowance), and the total branch
floor is 85.5. A file that exceeds its ledger fails naming the lines; a file
missing from the ledger with uncovered lines is a reviewed gap (`--update`
records it); a stale path or an exemption without a reason and a removal
condition fails. `test:coverage:client` writes `lcov-client.info` and
`posttest:coverage:client` runs the same gate for the 18 client modules (5-line
allowance, total client branch floor 66). Percentages are printed, not gated:
identical runs moved branch percentages by 1–12pp while line sets moved by two
lines.

`pnpm verify` writes `runtime/reports/verify/<ISO>.json` and `latest.json`;
`pnpm test` writes `runtime/reports/test/junit.xml` through
`checks/report/junit.mjs`, which attributes each case to its test file. Both
are local evidence, not tracked artifacts. Verify reports keep every failure
and the latest ten successes. A fast verify records
`skipped: ["pack-artifact", "pack-install"]` in the report and prints `SKIP`.

Local gates are tiered: the pre-commit hook runs `verify:fast`; pre-push runs
`verify` + `test` + `test:mutants`; CI runs `verify` + `test:coverage`. The real
tarball install has one owner, `pack-install` in `pnpm verify`; the test suite
does not re-run it.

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
