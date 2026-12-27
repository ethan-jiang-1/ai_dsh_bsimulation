# checks — the judge surface

> 面：judge。**装**：会红、且有人（hook / CI / 验收）据此放行或退回的裁决入口——注册门禁与其谓词、聚合 verify、覆盖率与变异基线、release 裁决半。**不装**：只出报表不裁决的分析器（→ `probes/analyze/`）、任何写盘动作（脚手架 / 生成器 / 发布 act，→ `tools/`）、产品源码与 case 数据。管道件（`test/` runner、`report/` reporter）与数据（`terms.ts`、`quality/*.json`）跟消费者住，不算面。规则与例外 = [surfaces](../docs/engineering/surfaces.md)。

| Dir / file | Role |
|---|---|
| `verify/` | aggregate L0 entry (`pnpm verify`), the commit gate `pnpm verify:commit`, the fast `pnpm verify:fast` (skips `pack-artifact`/`pack-install`), the fast `pnpm typecheck` entry, `pnpm coverage:gate`, the Oxlint runner (`run-oxlint.ts` invoked by `pnpm lint` / `pnpm lint:staged`), and the bridge alone in `verify/openspec.ts` (`pnpm openspec:check`). Every run ends with an `evidence:` line naming which of the four bottom lines (static/type, loader mount, page behavior, clean-profile pack; CHARTER §3, [evaluation](../docs/engineering/evaluation.md)) this lane actually exercised — `✅` proven, `➖` skipped by the lane, `❌` ran and failed |
| `gates/` | registered gates (`GATE_LIST`): root, terms, vendor, pack, pack-artifact, pack-install, surface-source, workspace, process, dev-isolation, dev-parity, hygiene, host-boundary, static-shapes, node-next-types, export-jsdoc, complexity, baseline-guard, language-discipline, dup, lint, verify-no-unknown-casts, verify-plugin-entry-exports, verify-client-domain-graph, docs-links, readme-limitations, doc-maps, surface, rejected, document-only, release, openspec. Registry and order: `checks/gates/index.ts`; helpers: `index.ts`, `lib.ts`, `product-files.ts`, `research.ts`, `archive-status.ts`, `ts-ast.ts`. `pack-artifact`/`pack-install` are implemented in `release/` |
| `quality/` | the gate data (`complexity-budget.json`, `coverage-baseline.json`, `document-debt.baseline.json`, `lint-ruleset.baseline.json`, `gate-red-proofs.json`), the per-file coverage checker (`coverage-gate.ts`), the baseline anti-relaxation predicate/CLI (`baseline-guard.ts`), the Oxlint severity ledger predicate (`lint-ruleset.ts`), and the gate → red-proof predicate (`gate-red-proofs.ts`); the coverage entry is `verify/coverage.ts` |
| `release/` | the verdict half of the release machinery: `pack-artifact` (`artifact.ts`), `pack-install` (`install.ts`), `profile-smoke.ts`, `preflight.ts`, `single-writer.ts`, `home-canary-smoke.ts`, `tag-smoke.ts`, `upgrade-smoke.ts`, `windows-canary.ts`, the tag-verdict modules, `tag-archive.ts` (the git-ref reader the tag smoke uses), `handoff.ts` (the handoff identity verdict the `tools/release/handoff.ts` printer composes: tarball four-tuple plus the page-evidence record), `status.ts` (the generated README/release status block), `page-evidence.ts` (the real-page evidence verdict `pnpm handoff` and `release:preflight` consume), `boot-page.ts` (the served-document assertion the clean-profile smoke makes), `boot-workspace.ts` (the cockpit-route assertion that proves the installed host row is ACTIVE), and the recorded `artifact-manifest.json`. The operate half (export/refresh/cleanup/market/manual-facts/handoff) lives in [`tools/release/`](../tools/release/) |
| `test/` | `pnpm test` runner (`run.ts`), lane grammar (`lanes.ts`), the checked docs-lane runner (`run-docs.ts` + `docs-suites.ts`), hermetic-home preload (`preload.ts`), and the temp-home guard (`home.ts`); a pipeline piece, not a surface |
| `mutants/` | `pnpm test:mutants` — the recorded kill-rate baseline (`baseline.json`: run commit, pack digest, every defect); `--list` prints the live set |
| `report/` | `junit.ts`, the JUnit reporter that attributes each case to its test file; a pipeline piece, not a surface |
| `terms.ts` | the retired/registered term registry the `terms` gate reads |

The keyless suite stops at L0. L1 (page + real turn) lives in
`probes/e2e/session.ts`; L2's keyless install half is `profile-smoke.ts` (the
first half of `pnpm run release:smoke`) and the real model turn is a controlled
observation, not a repository gate.
See [docs/engineering/evaluation.md](../docs/engineering/evaluation.md).

A gate must be able to go red. If a new gate has never caught a violation, it is
decorative. Reports list only checks actually run.

`static-shapes` scans the shipped product and client surface for inline escape hatches (`packages/bizsim-pack/src`, `packages/bizsim-pack/client`); the other source roots are out of scope because their fixtures embed the forbidden directives on purpose (the gate's own probe suite is one), so scanning them would be a false-positive machine rather than a control.

A gate keeps two ledgers beside its data: `checks/quality/lint-ruleset.baseline.json` records every
Oxlint rule at its level, so lowering one rule from `error` to `off` is a reviewable diff instead of
a quieter tree; `checks/quality/gate-red-proofs.json` names, for every `GATE_LIST` entry, one test that
fails when the gate stops judging. Both are enumerated from their source (`.oxlintrc.json`, `GATE_LIST`)
and compared in both directions, so neither can drift into a hand-maintained second list.

A gate also separates `missing` / `empty` / `present`: only `present` may be
green, an empty input is a failure whose message names what it looked for, and a
changed predicate ships a fixture that proves it can go red. `static-shapes`
fails an empty product file list for this reason.

`static-shapes` checks shipped `.mjs`/`.js`/`.ts`/`.tsx` modules (excluding the
generated `lib/client.js` bundle and vendor): a single `--strictNullChecks` pass over
the closed-set `.mjs` exceptions plus `tsc -b packages/bizsim-pack` and `tsc --noEmit -p tsconfig.scripts.json`.
Runtime validators stay the authority; `pnpm typecheck` runs this check without the other gates.

`node-next-types` (`checks/gates/verify-node-next-types.ts`) verifies that
`packages/bizsim-pack/lib/types/` declarations exist, contain zero extensionless relative specifiers,
and compile cleanly inside an external ESM project with `module: NodeNext` and `moduleResolution: NodeNext`.
`export-jsdoc` (`checks/gates/verify-export-jsdoc.ts`) enforces JSDoc descriptions on exported
declarations plus `@param` / `@returns` tags on exported functions reachable from `package.json#exports`.

`dup` (`checks/gates/dup.ts`) runs `jscpd` across the same targets and `.jscpd.json` thresholds as `pnpm dup`, keeping `CHARTER.md` §15 aligned with `pnpm verify`.

`lint` runs the same Oxlint wrapper as `pnpm lint` over the same seven roots.
It exists because the command used to be the only consumer: a lint error could
sit on the tree while every gate stayed green. The gate spawns
`checks/verify/run-oxlint.ts`, so the command and the gate cannot disagree; a
failing file is named with its rule and line.

`language-discipline` locks the closed-set `.mjs`/`.sh` exceptions directly in
`checks/gates/language-discipline.ts` (`PERMANENT_JS_EXCEPTIONS`, `PERMANENT_SH_EXCEPTIONS`):
a new `.mjs` or shell file, any revived legacy list, and recreating the retired
baseline JSON are all red.
`verify-no-unknown-casts` enforces zero `as unknown` / `<unknown>` assertions across
tracked source and test files (with zero-tolerance, no debt JSON).
`verify-plugin-entry-exports` enforces strict Loader-only exports (`name`/`inject`/`Config`/`apply`, zero `export default`, zero debt).
`verify-client-domain-graph` strictly blocks cross-domain client imports and cycles (zero debt).

`complexity` counts each function's own-body decisions (nested functions are
separate) against `max` in `checks/quality/complexity-budget.json`. The
allowlist there is the debt register: an entry may not grow, may not name a
missing function, and must be removed once the function is under the budget.
Every entry also carries a reason, a `human:<name>` owner and approver, and an
expiry date; an expired or unapproved entry is red.

`surface` keeps the maintenance-surface promise equal to the tree: each face root
(`checks/` judge, `probes/` show, `tools/` operate) must state the same position in
its README first screen and in the contract's `## Root positioning` table, including
what it holds (`装：`) and what it refuses (`不装：`); every direct group must be
classified in `## Groups` with its root's verb, or be `非面` with an exception row;
and every [surface-redirects](../docs/reference/surface-redirects.md) row must lead from a path
that is gone to one that exists. The retired-prefix list is a gate input in
`checks/gates/surface.ts` and must agree with the ledger both ways.

The gate also reads the frozen layer: a backticked file or directory token under a
face root that is gone from disk must be covered by a row, unless it is named in
the gate's out-of-scope list of older drift. That scan is judged against the disk,
not against the retired-prefix list, so it can catch a path no prefix names —
otherwise it would only restate the list agreement. Prose and Markdown links in the
frozen layer are history and out of scope. A row with no frozen reference is a
**warning**, not a failure: a moved file no archived document happens to name is
still a real move. A missing or empty input fails, including an absent frozen root,
so the gate cannot pass by scanning nothing. Negative tests:
`tests/checks/gates/surface.test.ts`.

`surface-source` is the cheap half of `pack-install`: the recorded
`snapshots/surface/assembled.json` pack half (presets, skill catalog, client
inject list, prompt byte ledger) must match the working tree, and the comparison
is `surfaceDiff` from `tools/evidence/surface.ts` — the same function the release
smoke and `tests/contracts/surface.spec.ts` use. It also runs the pure surface
byte-ceiling and KV-Cache prefix checks (`surfaceBudgetAndPrefixProblems`) reused
by `probes/analyze/surface-audit.ts`, avoiding a separate gate. A preset edit
without a re-record or an unbudgeted/cache-busting surface file fails
`pnpm verify:fast` in seconds; the composition half stays with `pack-install`.
Negative test: `tests/checks/gates/surface-source.test.ts`.

`doc-maps` keeps the hand-written directory maps equal to the tree: every direct
child of a mapped directory must be named in its README (a backticked token or a
link), every named directory must resolve, and `checks/README.md` must name every
registered gate. The map list is `MAPS` in `checks/gates/doc-maps.ts`: the four
maintenance roots, their mapped groups, `tests/`, `tests/checks/`,
`tests/contracts/`, `tests/helpers/`, `tests/lib/`, `snapshots/`, and the pack's
`scripts/bsim/` and `src/client/`. A missing map or an empty child set fails; the red fixture lives
in `tests/checks/gates/repo-gates.test.ts`.

`root` keeps the repository root a closed set: it parses the
`## Root layout registry` table in [repo-hygiene](../docs/engineering/repo-hygiene.md#root-layout-registry),
compares it both ways with the top-level entries of `git ls-files`, rejects an
untracked root entry that is neither registered nor ignored, and refuses a row
whose `Decision` is not `human:<YYYY-MM-DD>`. A new top-level file or directory
is a human decision, never an agent's placement; the gate records that decision
but cannot prove who supplied it, so a green gate is never a human decision.
Package-script paths and the retired notes layer are checked in the same gate.

A ledger entry may carry a reviewed `ignore` (`lines`, `reason`, `remove`): a
line V8 attributes to a dead `if` body in some runs and not others would
otherwise flip the count at the boundary. It is not a budget — every other
uncovered line still counts against `maxUncovered`, and an ignored line that
becomes covered is harmless. `workspace.ts` uses it for the unreachable
create-branch root guard; the reason and removal condition live in the JSON.

`test:coverage` writes `runtime/reports/test/lcov.info`; `posttest:coverage` runs
`pnpm coverage:gate`. The baseline (`checks/quality/coverage-baseline.json`,
format 3) is a per-file ledger of **uncovered lines**: each product file records
the maximum it may have (observed + a 2-line allowance), and the total branch
floor is 82 (re-derived for the single Vitest + child-V8 instrument; it was 85.5 under the retired dual runner). A file that exceeds its ledger fails naming the lines; a file
missing from the ledger with uncovered lines is a reviewed gap (`--update`
records it); a stale path or an exemption without a reason and a removal
condition fails. `test:coverage:client` writes `lcov-client.info` and
`posttest:coverage:client` runs the same gate for the client modules under `src/client/` (5-line
allowance, total client branch floor 66). Percentages are printed, not gated:
identical runs moved branch percentages by 1–12pp while line sets moved by two
lines.

`pnpm verify` writes `runtime/reports/verify/<ISO>.json` and `latest.json`;
`pnpm test` writes `runtime/reports/test/junit.xml` through
`checks/report/junit.ts`, which attributes each case to its test file. Both
are local evidence, not tracked artifacts. Verify reports keep every failure
and the latest ten successes. A fast verify records
`skipped: ["pack-artifact", "pack-install"]` in the report and prints `SKIP`.

Local gates are tiered: the pre-commit hook runs `lint:staged` + `verify:commit`; pre-push runs fast path-scoped local proof (`pnpm verify:ci` for local full matrix); CI runs path-routed `keyless` (`verify:fast --strict-warnings` + `test:docs` on docs-only; `verify --strict-warnings` + `test` on code; `test:coverage` is disabled in CI) + parallel `client-and-mutants` (`dom-replay.ts` + `test:client:whole` + `test:mutants`). The full
tarball install gate has one owner, `pack-install` in `pnpm verify`; the test
suite's own entry lane is described in [tests/README](../tests/README.md).

The OpenSpec CLI is a pinned devDependency: `pnpm install` provides
`node_modules/.bin/openspec`, and the gate prefers it over a global install.

The `openspec` gate also owns the live `_backlog` shape: frontmatter status per
track, the `待落地`/`修就绪` guards, the terminal review record, and the
card/change archive agreement. The state machine is
[`_backlog/AGENTS.md`](../_backlog/AGENTS.md); the change lifecycle is
[`openspec/AGENTS.md`](../openspec/AGENTS.md). The process gate enforces both
manuals' presence/anchors and the doc budgets.

The structural gates have negative tests in
`tests/checks/gates/repo-gates.test.ts`; the process gate has a two-way test for the
Step 2 capability table. The `hygiene` gate rejects tracked local runtime,
build, evidence, and home-path content (see
[docs/engineering/repo-hygiene.md](../docs/engineering/repo-hygiene.md)). The
`release` gate keeps the root and pack versions equal and every version-like
tag aligned with both (see
[docs/distribution/release.md](../docs/distribution/release.md)). The `openspec` gate runs
`openspec schema validate bizsim`, `openspec validate --all --strict`, and the
change/card shape checks in `checks/gates/openspec.ts`; its negative tests live
in `tests/checks/gates/openspec-flow.test.ts`, and the archive-index checker has its
own tests in `tests/checks/openspec/archive-index.test.ts`. Only a version mismatch is a
warning; a missing CLI, a red schema, a red validate, or a malformed change/card
is an error.
