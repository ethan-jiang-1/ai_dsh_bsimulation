# checks — the judge surface

> 面：judge。每一项的主要产物都是裁决：会红，且 hook / CI / 验收据此放行或退回。管道件（`test/` 的 runner、`report/` 的 reporter、`terms.mjs` 的数据）跟消费者住，不算面。规则与例外 = [surface-contract](../docs/surface-contract.md)。

| Dir / file | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`), the fast `pnpm verify:fast` (skips `pack-artifact`/`pack-install`), the fast `pnpm typecheck` entry, `pnpm coverage:gate`, and the bridge alone in `verify/openspec.mjs` (`pnpm openspec:check`) |
| `gates/` | 20 registered gates: root, terms, vendor, pack, pack-artifact, pack-install, workspace, process, dev-isolation, dev-parity, hygiene, host-boundary, static-shapes, complexity, docs-links, ledger-routing, doc-maps, document-only, release, openspec. Registry and order: `checks/gates/index.mjs`; helpers: `index.mjs`, `lib.mjs`, `product-files.mjs`, `research.mjs`. `pack-artifact`/`pack-install` are implemented in `release/` |
| `quality/` | the gate data (`complexity-budget.json`, `coverage-baseline.json`) and the per-file coverage checker (`coverage-gate.mjs`); the entry is `verify/coverage.mjs` |
| `release/` | the verdict half of the release machinery: `pack-artifact` (`artifact.mjs`), `pack-install` (`install.mjs`), `profile-smoke.mjs`, `preflight.mjs`, `single-writer.mjs`, `home-canary-smoke.mjs`, `tag-smoke.mjs`, `upgrade-smoke.mjs`, `windows-canary.mjs`, the tag-verdict modules, and the recorded `artifact-manifest.json`. The operate half (export/refresh/cleanup/market/manual-facts/tag-archive) lives in [`tools/release/`](../tools/release/) |
| `test/` | `pnpm test` runner (`run.mjs`), lane grammar (`lanes.mjs`), hermetic-home preload (`preload.mjs`), and the temp-home guard (`home.mjs`); a pipeline piece, not a surface |
| `mutants/` | `pnpm test:mutants` — the fourteen-defect kill-rate baseline |
| `report/` | `junit.mjs`, the JUnit reporter that attributes each case to its test file; a pipeline piece, not a surface |
| `terms.mjs` | the retired/registered term registry the `terms` gate reads |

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
`--strict false --noImplicitAny false --noUnusedLocals --noUnusedParameters`.
It includes the host, CLI, and client modules; it excludes the generated
`client.js` bundle and vendor. It catches an unknown property, a call-site option, or an
unused local/parameter, not every type error; runtime validators stay the authority. `pnpm typecheck` runs the same check without the other gates.

`complexity` counts each function's own-body decisions (nested functions are
separate) against `max` in `checks/quality/complexity-budget.json`. The
allowlist there is the debt register: an entry may not grow, may not name a
missing function, and must be removed once the function is under the budget.

`doc-maps` keeps the hand-written directory maps equal to the tree: every direct
child of `checks/`, `tools/`, `tools/dev/`, `probes/`, `probes/analyze/`, `tests/`,
`tests/helpers/`, `snapshots/`, `snapshots/session/`,
`packages/bizsim-pack/scripts/bsim/`, and
`packages/bizsim-pack/src/client/` must be named in its README (a backticked
token or a link), every named directory must resolve, and `checks/README.md` must
name every registered gate. A missing map or an empty child set fails; the map
list is `MAPS` in `checks/gates/doc-maps.mjs`, and the red fixture lives in
`tests/checks/repo-gates.test.mjs`.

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
