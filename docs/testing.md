# Testing policy

> Read when: you are choosing the evidence for a change, adding a suite, or
> deciding whether a green run proves anything.

Green means "the product was proven", not "the tests I wrote passed". Four rules
keep it meaningful; a test that cannot fail on its target regression is
decoration, not evidence.

## Lanes: the suffix declares the cost and the entry

| Lane | Suffix / path | Command | What it may do | Budget |
|---|---|---|---|---|
| spec | `*.spec.mjs` | `pnpm test:spec` | in-process; no child process | milliseconds |
| e2e | `*.e2e.mjs` | `pnpm test:e2e` | spawn the product or a script | seconds |
| entry | `*.entry.mjs` | `pnpm test:entry` | real browser, host, or tarball | one per seam |
| checks | `tests/checks/**/*.test.mjs` | `pnpm test:checks` | exercise the repository gates and maintenance tools; subject-grouped | seconds |

This is a CHARTER invariant (§11). The suffixes mirror DSH's vocabulary (`.spec`, `.e2e`, `.test` for its
`node --test` policy suites) and do not overlap: the name alone selects the
lane, without a runner. Future evidence keeps the same shape — `*.snapshot.mjs`
for recorded replay, `*.expected.e2e.mjs` for owner-local expected output,
`*.perf.mjs` / `*.stress.mjs` / `*.bench.mjs` for diagnostics that never enter a
required lane. They are reserved names, not lanes, until the assets exist.

This table is the SSOT. `openspec/schemas/bizsim/schema.yaml` and the tasks
template project it into the landing contract, and
`tests/checks/test/lane-ssot.test.mjs` fails if the three disagree.

The assembled surface is recorded from a clean tarball install
(`node checks/release/profile-smoke.mjs --record-surface`) and checked by the
`pack-install` gate; its diff is reviewed, never auto-accepted. A recorded
replay turn needs a signed-in model and is carried by `recorded-turn-baseline`.

`pnpm test` runs every lane. The runner (`checks/test/run.mjs`) is the only
entry: it discovers the tree, assigns each suite to exactly one lane, and refuses
an orphan, a lane with no owner, or a spec suite that spawns. Rename the
file — do not silence the runner. An empty lane is a visible state and must name
its owner. The entry lane has one tarball install; the client browser entry stays
in the dispatch-only `dom-smoke`/`dsh-page` probes.

The discovered suite set is tracked in `checks/test/suite-census.json` with a
path, lane, and static `test(` count per suite (a `.test(` method call or a
fixture string also counts; it is a drift detector, not the run's case count); a matching tree keeps `--list`
unchanged, and a missing, moved, new, or case-count-changed suite fails until
`pnpm test:census` records the deliberate change.

A suite that starts a child process is an `e2e` suite even when it lives under
`tests/lib/`. The directory names the subject; the suffix names the evidence.
The reverse is part of the grammar: an `.e2e.mjs` suite that never starts one is
a misdeclaration.
`pnpm test` runs every lane; DSH's `pnpm test` runs its unit tier only, so
`pnpm test:spec` is the closer analogue there.

Measured 2026-11-17 on the grouped test tree: `pnpm test` = 172 files (checks 49 /
spec 75 / e2e 47 / entry 1), 1382 tests, 0 skipped, 40.1s. Re-measured
2026-11-25 at `15730e23` (warm store, `DSH_BIN` set): 194 files, 0 skipped,
91–144s across two runs — the entry lane's tarball install plus the e2e CLI
suites dominate, while the cheap lane stays ~15s. The entry lane needs
`DSH_BIN="$(type -P dsh)"` on a tree without a vendored Web build, otherwise it
compiles the vendored CLI from source and stalls. These are cost figures, not a
gate; the live census is `pnpm test:census` and the
clean-clone baseline is in [evaluation](evaluation.md#clean-clone-baseline).

Context cost (the bytes a preset shows the model) lives in
`snapshots/surface/assembled.json` → `sizes`: the five patches total 16,685 B
(Lead 6,836), the skill catalog is 1,693 B, and skill bodies are 28,041 B and
load on demand. A persona or description edit moves those numbers in the same
reviewed diff; there is no second ledger to keep.

## Which evidence for which change

The left column is what you changed, not which file you edited. One change can
cross rows; give each row its own evidence.

| Change | Minimum evidence | Assembly / entry evidence | Anti-pattern |
|---|---|---|---|
| pure logic / state machine | spec: boundaries, malformed input, exact limits | none | spawn `bsim` to test a function |
| a gate's predicate | spec + one negative case per rejection path | `bsim check` on a real run bundle | testing only the accepting input; an empty input passes |
| CLI command surface | e2e: exit code, stderr, file effects in a temp workspace | one real command through the tarball or entry lane | importing the handler and skipping the exit code |
| client UI (`src/client/**`) | contract (`accepted-contract consistency`) | real browser entry: four tabs, settings label, one error state | asserting effects through a fake React runtime |
| preset / skill / scaffold (model-visible) | structure contract (YAML, description, inject) | assembled surface snapshot (`snapshots/surface/`) + human diff review | a regex over the prompt text |
| pack / install / release | `pack-artifact` (identity, digest, version) | `pack-install`: real tarball → real profile → doctor | testing install logic and claiming an install |
| a document grammar rule | a corpus document under `tests/fixtures/grammar/` (spec lane) | the rule id it must produce | a regex over raw gate text |
| docs / templates / process | doc gates (`docs-links`, `doc-maps`, `terms`, `doc-contract`) | shape gate (`openspec:check`) | running the full suite for one sentence |
| the tests / harness themselves | their own suite + one red-capable guard | none | changing the preload without proving it runs |

## Four rules

1. **Real entry.** Take the evidence from the shape that ships: the tarball, the
   real Loader, the real browser. A hand-mounted fixture proves the contract,
   not the entry — label it `accepted-contract consistency`.
2. **Verify the world.** Assert the file, the log, the durable state; a keyword
   on the agent's own report lets a cheating agent pass.
3. **Prove it red.** For a bug fix, apply the card's reverse patch and watch
   its named test fail (`pnpm backlog:prove-red <card>`); restore and watch it
   pass. A past red run is not reproducible, and a green test that was never red
   is decoration, not evidence.
4. **Visible skip.** A skipped case is a hole, not a pass. The runner fails a
   required lane when a case is skipped; an empty lane names its owner.

## Class graduation and the exploratory exit

A change graduates a defect class only when it deletes the duplicated fact or
per-entry obligation that produced it — the check is `删掉了哪份事实副本或调用者
义务` (which second copy, or which hand-remembered duty, did the diff remove and
hand to one owner). A test that widens the corpus without deleting the copy is
exploration, not graduation.

Exploration ends at the class boundary, not at a card count or a timebox: when
the same mechanism has already yielded a sibling in the same class, stop probing,
name the copy/obligation, and open one carrier (issue → OpenSpec change) that
removes it. The closeout is the archived change plus its wiring mutant in
`checks/mutants/run.mjs`; no new standing ledger or gate is added.

## Kill-rate baseline

`pnpm test:mutants` injects seventeen canonical defects — fence-blind heading and
table, header case, header scope, duplicate heading, table width, second table,
run-set root, sibling prefix, non-transactional write, panel fence-blind report,
cross-workspace receipt, unchecked symlink segment, skipped transaction
rollback, valueless flag coercion, a dropped `shippedFiles` `./` prefix, and an
inline-code comment marker that reopens G21 — runs the narrowest gate/CLI suite
that should notice each, and restores the file with `git checkout`. It refuses a
dirty tree and runs at pre-push and `release:smoke`, not on every commit.

A survivor is a hole in the assets, not a product verdict: add a document under
`tests/fixtures/grammar/` or a case to the suite it names. The current seventeen
are all killed; the first baseline run was 7/10.

A selected mutant whose `suite` is missing or not a regular file is a
configuration error: the runner exits 2 before applying a mutation and writes no
report or `KILLED` row.

The `suite` must also be a `.spec.mjs` / `.e2e.mjs` suite in a known lane; a
README, JSON, or source module is a configuration error. `--only` needs a known
mutant id: a missing value or an unknown id exits 2 without running a mutation.

## Commands

```sh
pnpm test:spec      # the cheap lane while iterating
pnpm test:e2e       # the suites that spawn the product
pnpm test           # all lanes, one process
pnpm test:mutants   # the seventeen-defect kill-rate baseline (clean tree; pre-push/release)
pnpm test:coverage  # all lanes + the floor in checks/test/run.mjs
pnpm verify         # structure, pack, install, docs
```

## See also

- Run mechanics, the hermetic home, and the coverage scope: [tests/README](../tests/README.md)
- The five acceptance faces and evidence classes: [evaluation](evaluation.md)
- Which test proves which requirement: [spec-trace](spec-trace.md)
