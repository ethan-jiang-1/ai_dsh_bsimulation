# Surface contract — judge, show, operate

> Read when: you are adding a maintenance entry, deciding where one lives, or you
> need to know whether a command can change the repo or only reports on it.

**Term note.** A *maintenance surface*（维护面）is one entry you run by hand, named
after the one thing it mainly produces. It is **not** the acceptance face
(`验收面`, L0–L4) of [evaluation](evaluation.md), and not the client surface or
the model-visible surface ([R-037](../../openspec/rejected/cockpit.md#r-037), [agent/orchestration](../../openspec/specs/agent/orchestration/spec.md)). Those are different words for different
objects; this page never means those.

## Two layers

| Layer | Where | Rule |
|---|---|---|
| **oracle** | `tests/` | the `pnpm test` runner discovers it, assigns a lane, and runs it. Not a surface: judge the runner, not the process count. |
| **entry** | `checks/`, `probes/`, `tools/` | you start the command, process, browser, or profile yourself. Only these are surfaces. |

`tests/helpers` is the shared fixture layer: an entry may import a fixture, never
a suite or the runner.

Faces are products, not module boundaries. A face may import another face's
**library**; it must not import `checks/gates/index.ts` (the registered gate aggregate),
`checks/verify/*`, a test suite, or the test runner. The policy test
`tests/checks/gates/dependency-direction.test.ts` enforces this.

## Three surfaces, one per directory

| Surface | Directory | The product that decides it |
|---|---|---|
| **judge** | `checks/` | a verdict — it can go red, and a hook, CI, or an acceptance lets or refuses a change on it |
| **show** | `probes/` | evidence — a screenshot, summary, report, or export; red means "come look", it does not block a change |
| **operate** | `tools/` | persistent state — an environment, the repo tree, a release artifact, a generated file |

`operate` has two modes. **run** starts or reuses a process, and a failure only
means "it did not start": `tools/dev/gui.sh` is reuse-first. **act** makes a
durable change that can stop halfway and then needs a converge or repair step:
`pnpm backlog:move`, `dist-refresh`.

The three names are the same in every repo that shares this taxonomy. A fourth
directory is not a fourth surface: `tests/` is the layer above, and `tools/dev/` is a
group **inside** `tools/`, not a top-level peer.

## Root positioning

A face name alone is not a position. Each root says what it **holds**, what it
**must not hold**, and where the refused thing goes instead. This table and the
first screen of each root's README are the same statement in two places, and the
`surface` gate fails when they disagree — a position that lives only in a
conversation evaporates the next time a repo is read by someone new.

The README carries it as `> 面：<face>` plus `装：` and `不装：` within the first
screen, and links this page. Both markers are required: a root that says only what
it refuses has not said where a new entry belongs. The invariant is indexed as
CHARTER §13; the detector is `pnpm verify` (`surface`).

| Root | Face | Holds | Must not hold | Exceptions |
|---|---|---|---|---|
| `checks/` | judge | verdict entries: the registered gates and their predicates, the aggregate `verify`, the coverage and mutation baselines, the release verdict half | an analyzer that only prints (→ `probes/analyze/`); anything that writes state — scaffolders, generators, release actions (→ `tools/`); product source and case data | pipeline `test/` and `report/`; `terms.ts`, `quality/*.json`, `release/artifact-manifest.json` are data, not entries |
| `probes/` | show | evidence entries: live composition and session probes (`e2e/`, `session/`) plus read-only analyzers over repository artifacts (`analyze/`) | a verdict that blocks a change (→ `checks/`); any write to disk (→ `tools/`); a suite the `pnpm test` runner schedules (→ `tests/`) | `e2e/dom-replay.ts` is judge because CI consumes it; helpers and the `session-log` re-export are not surfaces |
| `tools/` | operate | persistent-state entries: the dev environment (`tools/dev/`, run), card and change scaffolders, the client generator, the surface recorder, the release act half | a read-only verdict (→ `checks/`); a report or screenshot (→ `probes/`); an oracle suite (→ `tests/`) | `tools/dev/env.sh` is sourced configuration, not an entry; `tools/release/dirty-guard.ts` is a guard function |

`tests/` is the oracle layer, not a fourth face: the runner schedules it and it
serves all three. Sourced configuration (`tools/dev/env.sh`, the overlays) is not
a face either — it has no product and no failure verdict.

## Two axes that decide first

- **lifecycle** — marked spent or retired: not a surface (archive candidate), out of the count.
- **pipeline** — lib, driver, fixture, runner, reporter, index generator, pure
  query, support: not a surface; it lives with its consumer.

## The judgment, in order

1. Spent? Then it is not a surface.
2. Pipeline piece? Then it is not a surface; it follows its consumer.
3. What is the main product? Verdict → judge. Evidence → show. Persistent state →
   operate, and a started process marks `run`.
4. Mixed piece: take the terminal product. Dual-mode (`--write`/`--check`): take
   the main product. **Being called by a judge does not change the surface** —
   note the dependency in the consumer's header instead.
5. Still tied: product, then failure semantics, then name.

"Failure means re-run" is true of every entry, so it decides nothing. "The product
is a verdict, evidence, or world state" is exclusive and decidable — that is why
it outranks the other two.

## Groups

One verb per directory is the promise; this table is where it is kept. Every
direct group of a face root is classified here, and a group whose face differs
from its root's must be `非面` **and** carry an exception row below. The `surface`
gate reads the tree and this table together: a new group with no row is red, a row
naming a group that no longer exists is red, and an operate group inside
`checks/` is red. Internal group names are this repo's own business; the three
root names are not.

| Group | Face |
|---|---|
| `checks/verify/` | judge |
| `checks/gates/` | judge |
| `checks/quality/` | judge |
| `checks/mutants/` | judge |
| `checks/release/` | judge |
| `checks/test/` | 非面 |
| `checks/report/` | 非面 |
| `probes/e2e/` | show |
| `probes/session/` | show |
| `probes/analyze/` | show |
| `probes/eval/` | show |
| `tools/dev/` | operate |
| `tools/backlog/` | operate |
| `tools/openspec/` | operate |
| `tools/build/` | operate |
| `tools/evidence/` | operate |
| `tools/release/` | operate |
| `tools/lib/` | 非面 |

## Adding an entry

Put it in the directory whose surface matches its product; the directory default
covers it and there is nothing to register. A library, helper or data file also
needs nothing — it is not an entry. If an **entry's** product disagrees with the
directory, add one row to the exception table below **with the failure class in
the reason** — that row, not the directory, is what a reader trusts. A new entry
that fits no group is evidence the group table is wrong, not that the entry is
exceptional.

There is no per-entry declaration. The mechanism is a directory default, one
classification row per **group**, and a short exception list — not a row per file,
which would be a copy of the tree that goes stale. The group table says what verb a
group is; each root's README says what its groups do; the redirect ledger maps old
paths to new ones. Three different facts, one owner each.

## Moving an entry

A move is a rename plus every reference class touching it. Land it as one
commit, `git mv`, rename-only where possible, and update these in the same diff:

1. imports (static and dynamic), and every `dirname/..`/`ROOT` whose depth moved;
2. `package.json` scripts and shell entry points;
3. Markdown links and backticked paths — `docs-links` fails a dead path and a
   glob that matches no file (a directory is not a match);
4. the agent manuals: `AGENTS.md`, `_backlog/AGENTS.md`, `openspec/AGENTS.md`,
   `scaffold/AGENTS.md`, `docs/README.md`;
5. the test census and the family map for a suite move;
6. the redirect ledger and `RETIRED_PREFIXES` for a face-root move; remove both
   when a file returns to its old path;
7. the exception table only if the entry's product changed, not its path.

Never move:

- `packages/bizsim-pack/**` — it invalidates the artifact record and the
  assembled model-visible surface; that is a release change, not a move;
- the recorded evidence — `snapshots/`, the OpenSpec change archive, and the
  archived intent cards under `_backlog` — is history; a stale path there stays
  as recorded, it is not a carrier. A synthetic fixture that only exercises a
  reader (not a recording) is not evidence and moves with its `tests/` owner
  under the ordinary rename rule;
- `runs/**` or `runtime/**` — local state.

After the move, run `pnpm verify:fast` and the moved file's lane. `git diff -M`
must show a rename, the redirect warning count must not grow, and the pack and
snapshot hashes must not change.

## Exceptions

An **entry** is a file whose first line is a `#!` shebang: the thing you start.
Only an entry can be a surface. A library, helper, fixture, config or data file
is not a surface and needs no row — its group already says what it is.

The table has two kinds of row:

- a **group row** for a `非面` group (`checks/test/*`, `checks/report/*`): it
  covers every entry in that group;
- an **entry row** for a file entry whose product is not its group's face.

Every row must resolve: a file row names an existing entry, a glob row matches
at least one file. A row that names a library is red, not documentation. That is
what keeps the table from becoming a second copy of the tree.

| Path | Surface | Why |
|---|---|---|
| `probes/e2e/dom-replay.ts` | **judge** (CI exception) | the `client-and-mutants` job in `.github/workflows/release-canary.yml` runs it on every code push, pull request, or manual dispatch, and [evaluation.md](evaluation.md) names it as one of the two entries that may claim `deterministic test` for a `ui` seam |
| `checks/test/*` | not a surface | the `pnpm test` runner, lane grammar, preload, census — a pipeline that lives with the judge it serves |
| `checks/report/*` | not a surface | the JUnit reporter |
| `tools/dev/env.sh` | not a surface | a sourced environment: it has a shebang, but it is never started as an entry |
| `tools/lib/*` | not a surface | shared implementation the operate scripts import (flag reader, error message, JSON reader); it is never started as an entry |

One row is cross-surface on purpose: `dom-replay` is consumed by CI. The other
cross-surface relationship is a write, not a row: `tools/release/export-dist.ts`
writes the record the `release` gate reads. Anything else that needs a
cross-surface explanation is a signal to re-read the judgment, not to add a row.

## Where the retired paths went

The frozen layer still names the pre-move paths, and it is not rewritten.
[surface-redirects](../reference/surface-redirects.md) is the lookup table from a retired path
to its current one; the `surface` gate keeps its rows resolving and its coverage
complete for this migration. When archived items rotate out of the hot working-tree
window into Git history, their historical redirect tokens remain sealed in
`openspec/changes/archive/ledger.json` and the backlog archive cold ledger so
`surface` coverage stays intact without re-scanning pruned files.

## One disagreement with the handoff, settled by product

The handoff's group table lists `tag-artifact`, `tag-manifest`, and
`artifact-manifest` under the operate half of `release/`. On disk all three are
**pure predicates**: they export `*Problems` functions, take their inputs from the
caller, and never write a file. Their product is a verdict, so they are judge and
they stay in `checks/release/`. `tag-archive.ts` is the same case — a pure read
that returns the pack subtree at a tag — so it returned to `checks/release/` on
2026-11-17 and the redirect ledger no longer lists it. The handoff classified them by name; its own
judgment order puts product ahead of name, so this is the rule applied, not an
exception to it. `artifact-manifest.ts` does contain `packDriftedPastCommit`,
which shells out to `git diff`/`status` — read-only queries, not writes.

What *is* data is `artifact-manifest.json`, the recorded cut. An operate tool
(`tools/release/export-dist.ts`) writes it and the `release` gate reads it; that
one-way dependency is registered in the exception table above.

## What the migration cost

The tree was converged from `checks/` + `probes/` + `dev/` to `checks/` +
`probes/` + `tools/` on 2026-11-16. The moves are mechanical; the traps are not,
and they are recorded here so the next repo pays once:

- **Gate inputs are paths, not imports.** `checks/gates/root.ts` lists a required
  file, `checks/gates/dev-isolation.ts` scans a directory list, `checks/gates/doc-maps.ts`
  holds the README map, and `checks/gates/docs-links.ts` holds the scan roots.
  A move that updates the tree but not these four leaves gates that **pass by
  scanning nothing** — worse than a red one. `dev-isolation` did exactly that
  before its roots were fixed.
- **Depth is baked into every script and link.** A `dirname/..` repo-root
  computation, the `core.hooksPath` value, and every `../` Markdown link are
  relative to a directory that moved. Check them by depth, not by grep.
- **The local git config remembers the old hooks path.** An old clone keeps
  `core.hooksPath` pointing at a directory that no longer exists and then silently
  runs no hooks. `tools/dev/env.sh` rewrites it on every source, so re-source once
  after pulling this change.
- **The pack's artifact record pins the pack tree at release/handoff.** At
  release/handoff boundaries (`--strict-release`, `pnpm handoff`, or tagged
  cuts), any edit under `packages/bizsim-pack/` (including its README)
  invalidates the recorded digest until `pnpm export-dist` re-cuts it. Daily
  pack development runs `build:pack`, `pack-artifact`, and `pack-install`
  without forcing per-commit tarball re-cuts.
- **Archive and snapshot references are frozen.** An archived change and an
  archived intent card are history, and `snapshots/` is recorded evidence: a
  recorded session that quotes an old layout stays as it was recorded. Only live
  carriers are held to the current tree.

## See also

- Where each fact lives: [README](../README.md)
- The gate catalogue and its tiers: [checks/README](../../checks/README.md)
- The probe charter: [probes/README](../../probes/README.md)
- The operate surface: [tools/README](../../tools/README.md)
- The dev environment and its isolation contract: [tools/dev/README](../../tools/dev/README.md)
- Which evidence proves which change: [testing](testing.md)
- What "done" means, and the acceptance faces: [evaluation](evaluation.md)
- The retired-path lookup table: [surface-redirects](../reference/surface-redirects.md)
- The rejected mixed-surface guardrail: [R-051](../../openspec/rejected/repo.md#r-051)
