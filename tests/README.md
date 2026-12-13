# tests — keyless

`node:test` only. No model and no browser; the CLI suites spawn `bsim` as a
child process with a temp workspace and one `runs/case-<slug>` run bundle.

| Dir | Role |
|---|---|
| `lib/` | the source map's six lib groups (`run/`, `gates/`, `case/`, `delivery/`, `evidence/`, `method/`) plus the two carriers still under lib (`host/`, `cockpit/`) |
| `hitl/` | the two HITL suites (`hitl`, `egress`): they prove `src/hitl` |
| `evidence/` | the recorded-turn baseline (`recorded-turn.spec.mjs`): a keyless projection of one real Lead turn from `snapshots/session/lead-short/` |
| `contracts/` | product contracts: specs, docs↔code tables, module surfaces, authority text |
| `checks/` | repository policy tests for the gates, operate tools, and show probes; subject-grouped in the [family map](checks/README.md) |
| `cli/` | end-to-end `bsim` sequences (including init → closed); `surface.e2e.mjs` holds the command/flag surface |
| `entry/` | one real tarball install into a temp profile; the low-level install gate is `pack-install` in `pnpm verify` |
| `installation/` | install *logic* against a fake host: home resolution, profile patch, and setup/doctor boundaries; the real tarball entry lives in `entry/` |
| `helpers/` | shared run builder, fixtures, CLI runner ([helpers/README](helpers/README.md)); `snapshot-replay.ts` boots the real host and replays one committed session fixture keylessly |
| `fixtures/bp/` | sample BP for keyless runs |
| `fixtures/brief/` | the v9 brief corpus: valid, hollow, and circular documents ([brief/README](fixtures/brief/README.md)) |
| `fixtures/consistency-known-bad/` | portable 3-case workspace fixture (`case-clean`, `case-superseded`, `case-bad`) proving `probes/e2e/consistency.ts` flags bad cases (`failing: 1`, `exit 1`) |
| `fixtures/page/` | sanitized session log/cache for the real DSH page probe ([page/README](fixtures/page/README.md)) |
| `fixtures/session/` | synthetic session-log fixtures that exercise the keyless trace **reader** only (`lead-l1.v4.jsonl`); recorded-session replay input lives in `snapshots/session/`, not here |
| `fixtures/grammar/` | one valid document per artifact and one invalid document per grammar rule, each declaring `<!-- expect: Gnn -->` |
| `fixtures/ingest/` | compact (<150 KiB) real-producer golden corpus (`bp-zh-en-chrome.pdf` from headless Chrome `printToPDF`, `bp-rich.docx`, `bp-deck.pptx`) for `lib/run/ingest.spec.ts` ([ingest/README](fixtures/ingest/README.md)) |
| `fixtures/legacy-homes/` | portable legacy v7 run, schema-1 `setup.json`, stale dead-PID lock residue, and pre-upgrade viewer session fixtures ([legacy-homes/README](fixtures/legacy-homes/README.md)) |

## Test types

| Type | Directory | Runner | Needs |
|---|---|---|---|
| library behavior | `lib/` | `pnpm test` | none for most; the suites listed under "Suites that drive the CLI" in [tests/lib/README.md](lib/README.md) spawn `bsim` and need a temp workspace |
| recorded turn | `evidence/` | `pnpm test` | a tracked fixture only; it projects `snapshots/session/lead-short/session.v4.jsonl` and calls no model |
| contract | `contracts/` | `pnpm test` | none |
| CLI | `cli/` | `pnpm test` | a temp workspace + run; these test the command surface itself, not a library rule |
| installation logic | `installation/` | `pnpm test` | temp `DSH_HOME`; a fake `dsh`, not a real install |
| policy | `checks/` | `pnpm test` | temp repo fixtures; one family per subject group |
| live probe | `../probes/` | manual / scheduled | Chrome and/or a model; **not** part of `pnpm test` |
| real DOM | `../probes/e2e/dom-replay.ts` | `pnpm test:page` | Chrome only; no DSH/model |
| real DSH page | `../probes/e2e/dsh-page.ts` | `pnpm test:page:dsh` | npm dsh (tested on rc.5) + Chrome; no model; green on 2026-11-03 (renders the case document in a real host; CI runs it on dispatch only) |
| model-visible surface | `../snapshots/surface/assembled.json` | `pnpm verify` (`pack-install`) | temp `DSH_HOME` + real tarball + `--dump-config`; no model; re-record with `tsx checks/release/profile-smoke.ts --record-surface` |

The fake hooks runtime (`helpers/client-hooks.ts`) is a data-flow harness, not a
renderer: its tests are `accepted-contract consistency`, not the `ui` seam's
deterministic proof. The real-entry proof is `probes/e2e/dom-replay.ts`.

## Lanes

Every suite declares its lane by suffix; the table lives in
[docs/engineering/testing.md](../docs/engineering/testing.md). The short version:

| Suffix / path | Lane | Command | What it may do |
|---|---|---|---|
| `*.spec.mjs` | spec | `pnpm test:spec` | in-process; no child process |
| `*.e2e.mjs` | e2e | `pnpm test:e2e` | spawn the product or a script |
| `*.entry.mjs` | entry | `pnpm test:entry` | real browser, host, or tarball |
| `tests/checks/**/*.test.ts` | checks | `pnpm test:checks` | exercise the repository gates and maintenance tools |

The cheapest lane that can falsify the claim wins. A spec suite that starts
spawning is a misdeclaration: the runner refuses to run it — rename the file to
`*.e2e.mjs`. The suffixes mirror DSH's `.spec` / `.e2e` / `.test` vocabulary and do
not overlap, so the name alone selects the lane.
`entry` has one tarball install; the client browser entry runs in CI via
`dom-smoke` (`probes/e2e/dom-replay.ts`, while `dsh-page` is dispatch-only), so `pnpm test` stays browser-free.

## Find the suite

Load the one row that matches the change; each row is a directory or a small
set of files, not a mandate to read every test.

| Concern | Start here |
|---|---|
| run state, phases, decisions, settings | `lib/run/` |
| gates and artifact shape | `lib/gates/` |
| Basis, sources, scenarios, research | `lib/gates/sources.spec.ts`, `lib/gates/scenario.spec.ts`, `lib/method/calc.spec.ts`, `lib/method/research.e2e.ts`, `hitl/egress.spec.ts` |
| case identity, portability, export | `lib/case/`, `cli/export.e2e.ts` |
| trace and session log | `lib/evidence/` |
| recorded-turn baseline | `evidence/recorded-turn.spec.ts` |
| pack, publish, FINAL readiness | `lib/delivery/` |
| cockpit | `lib/cockpit/`, `contracts/cockpit-*.spec.ts` |
| bilingual UI / locale regression | `pnpm test:bilingual` (locale metadata vs dictionaries, tab/form copy, presets/reference, pack, init language) |
| CLI surface and lifecycle | `cli/surface.e2e.ts`, `cli/lifecycle.e2e.ts`, `cli/runs.e2e.ts` |
| setup, doctor, clean | `cli/setup.e2e.ts`, `cli/setup-data.e2e.ts`, `installation/setup-doctor-boundaries.e2e.ts` |
| policy tests (gates, tools, analyzers) | `tests/checks/**/*.test.ts`, grouped by family |
| install and release artifact | `installation/` (install logic) and `entry/` (real tarball); the real install gate is `pack-install` |
| docs / specs / traceability | `contracts/doc-*.spec.ts`, `contracts/spec-trace.spec.ts`, `contracts/module-surface.spec.ts` |

Run:

```sh
pnpm test            # every lane, one process; works from any cwd
pnpm test:spec       # the cheap lane (milliseconds per file)
pnpm test:e2e        # the suites that spawn the product
pnpm test:bilingual  # fast zh/en regression: dictionaries, tab/form copy, presets, pack, case creation
pnpm test:coverage   # same suite; total branch floor and per-file ledger in checks/quality/coverage-baseline.json
```

Both commands write a JUnit report to `runtime/reports/test/junit.xml` (local,
gitignored); `pnpm verify` writes `runtime/reports/verify/<ISO>.json`.

The JUnit reporter is `checks/report/junit.ts`, not Node's built-in one, for
one reason: attribution. A case carries `classname="<test file>"` and each
file is its own `<testsuite>`, so a red run answers "which file do I open?"
without grepping the suite. Node's built-in reporter stamps every case
`classname="test"`.

Local gates are tiered: every commit runs `lint:staged` + `pnpm verify:commit`;
`pre-push` runs fast path-scoped proof (`verify --strict-warnings` + `test:spec`
+ `test:client:whole` for pack changes; `pnpm verify:ci` for the full matrix); CI
runs `verify` + `test:coverage` + `test:coverage:client` + `test:mutants` + `dom-smoke`. The real tarball install is `pack-install` in
`pnpm verify`; the test suite does not re-run it.

**Hermetic home.** `pnpm test` (and `test:coverage` / `test:bilingual`) preloads
`checks/test/preload.ts`, so every test file gets its own empty temp `DSH_HOME`
marked by `BSIM_TEST_HOME`; `tests/checks/test/test-home.test.ts` fails when a test
process sees the developer's global `~/.dsh`. A test that needs session logs
passes a home explicitly with `withHome` — never the developer's home. Running
`node --test` directly with `DSH_HOME=~/.dsh` is refused on purpose; use an
isolated home or the `pnpm test` entry.

Every file resolves fixtures from `tests/helpers/paths.ts`, never from
`process.cwd()`. A new suite must keep that property.

The discovered set is tracked in `checks/test/suite-census.json` by path, lane,
and static `test(` count (a `.test(` method call or a fixture string also counts;
it is a drift detector, not the run's case count); after an intentional add,
move, or case change run `pnpm test:census`, then commit the JSON with the suite.

A new suite must also declare a lane. `checks/test/run.ts` discovers
`tests/**` and assigns each file by suffix (or by `tests/checks/`); a file that
matches no lane, or a unit-lane file that spawns, fails before the run.
`tests/checks/test/suite-discovery.test.ts` holds the pure grammar and the live
tree check, so a suite written, reviewed, and never run is caught.

**What the floor measures, and what it does not.** `pnpm test:coverage` scopes
instrumentation to `packages/bizsim-pack/**` and excludes `src/client/**` — the
shipped host and CLI; `posttest:coverage` runs the per-file ledger. The client
half is measured by `pnpm test:coverage:client` (`src/client/**`,
`lcov-client.info`), and `posttest:coverage:client` runs the same gate against
it. Generated artifacts under `packages/bizsim-pack/lib/` (`lib/client.js`, `lib/index.js`, `lib/bsim-cli.js`) are **not**
instrumented; its modules are. The printed percentages are context, not the
gate: each file records how many uncovered lines it may have (observed + a
2-line allowance; 5 for the client), and the total branch floor is 82 host (re-derived for the single runner; 85.5 under the retired dual runner) /
66 client. A reviewed `ignore` list may name a dead line V8 attributes
inconsistently (with a reason and a removal condition); the rest of the count
still applies. The corrupt-zstd test in `lib/evidence/trace.spec.ts` covers the
other side of that flake by executing the catch instead of ignoring it. Repo tooling (`checks/`, `probes/`) is measured by its own tests, not
by this floor. The client contracts are pinned by
`tests/contracts/client-modules.spec.ts`, the cockpit document tests, and the
real-browser entry.
Keep the `--test-coverage-include` scope in place; without it the same run counts
the test corpus and reports a comfortable number that means nothing
(`tests/checks/test/coverage-scope.test.ts` fails if the scope is dropped).

Branch coverage is the binding constraint: the reported branch number sits a
fraction of a point above the floor declared in `checks/quality/coverage-baseline.json`, so a change that
drops a branch is expected to add a test, not to lower the floor. Neither number
is restated here — `pnpm test:coverage` prints both.

The per-group map for `lib/`: [tests/lib/README.md](lib/README.md).

Which test proves which requirement: [docs/reference/spec-trace.md](../docs/reference/spec-trace.md)
(kept 1:1 with `openspec/specs/` by `contracts/spec-trace.spec.ts`). Recorded-session
replay input lives at [snapshots/session](../snapshots/session/); the synthetic
reader fixture under `fixtures/session/` is not replay input.

Coverage excludes generated `bsim-data-*` temporary fixture trees; they are copies, not source.
