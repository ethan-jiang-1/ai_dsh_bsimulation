# Surface contract — judge, show, operate

> Read when: you are adding a maintenance entry, deciding where one lives, or you
> need to know whether a command can change the repo or only reports on it.

**Term note.** A *maintenance surface*（维护面）is one entry you run by hand, named
after the one thing it mainly produces. It is **not** the acceptance face
(`验收面`, L0–L4) of [evaluation.md](evaluation.md), and not the client surface or
the model-visible surface (D29, D130). Those are different words for different
objects; this page never means those.

A directory name is not evidence of a surface, and a name that sounds like a gate
does not make one. This page is the evidence; where a name and the exception table
disagree, **the table wins**.

## Two layers

| Layer | Where | Rule |
|---|---|---|
| **oracle** | `tests/` | the `pnpm test` runner discovers it, assigns a lane, and runs it. Not a surface: judge the runner, not the process count. |
| **entry** | `dev/`, `checks/`, `probes/` | you start the command, process, or browser yourself. Only these are surfaces. |

## Three surfaces

| Surface | The product that decides it |
|---|---|
| **judge** | a verdict — it can go red, and a hook, CI, or an acceptance lets or refuses a change on it |
| **show** | evidence — a screenshot, summary, report, or export; red means "come look", it does not block a change |
| **operate** | persistent state — an environment, the repo, a release artifact, a generated file |

`operate` has two modes. **run** starts or reuses a process, and a failure only
means "it did not start": `dev/gui.sh` is reuse-first. **act** makes a durable
change that can stop halfway and then needs a converge or repair step:
`pnpm backlog:move`, `dist-refresh`.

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

## Directory names

Nothing moved and nothing was renamed to install this contract.

- `dev/` stays `dev/` — it is the operate surface, and a local name does not
  change the judgment.
- `checks/` stays `checks/` and is declared **mixed**: it is not "judge plus a few
  exceptions", because the exceptions are most of it. That is a declared state, not
  a defect to hide.
- `probes/` stays `probes/` and is declared **show**, with one judge-by-CI exception.

**Why the rename lost.** `dev/` cannot become `tools/dev/` without a migration.
`checks/gates/root.mjs` lists `dev/env.sh` as a required file;
`checks/gates/dev-isolation.mjs` scans the `dev` `probes` `checks` trees for a
global home or port; `dev/env.sh` writes `core.hooksPath dev/hooks` into the local
git config, so an old clone would stop running hooks **silently**;
`tests/checks/fresh-start.test.mjs` copies the script into a fixture. A declaration
buys the same clarity without that migration, so the taxonomy lands here as a
contract first and a move only if it is ever worth the migration.

## This repo's groups

| Group | Surface | Note |
|---|---|---|
| [`checks/verify/`](../checks/verify/) | judge | aggregate L0 entry, typecheck, coverage, openspec bridge |
| [`checks/gates/`](../checks/gates/) | judge | the registered gates and their helpers |
| [`checks/quality/`](../checks/quality/) | judge | the per-file coverage checker; the JSON files beside it are data |
| [`checks/mutants/`](../checks/mutants/) | judge | the fourteen-defect kill-rate baseline |
| [`checks/audit/`](../checks/audit/) | **show** | read-only reports; `runs`/`archive` exit 1 only under `--strict` |
| [`checks/backlog/`](../checks/backlog/) | **operate** | creates and rewrites cards |
| [`checks/openspec/`](../checks/openspec/) | **operate** | scaffolds, archives, and indexes changes |
| [`checks/build/`](../checks/build/) | **operate** | generates the client bundle |
| [`checks/evidence/`](../checks/evidence/) | **operate** | records or compares the surface; `--record` writes |
| [`checks/release/`](../checks/release/) | **mixed** | verdict half: `artifact`, `install`, `profile-smoke`, `preflight`, `single-writer`, `home-canary-smoke`, `tag-smoke`, `upgrade-smoke`, `windows-canary`; operate half in the table below |
| [`checks/test/`](../checks/test/) | not a surface | runner, lane grammar, census support |
| [`checks/report/`](../checks/report/) | not a surface | JUnit reporter |
| `checks/terms.mjs` | not a surface | the term registry the `terms` gate reads |
| [`dev/`](../dev/README.md) | **operate** (run + act) | `gui.sh`/`headless.sh` are run; `vendor-build.sh` and the hooks install are act; `env.sh` is configuration |
| [`probes/`](../probes/README.md) | **show** | live observation; one CI exception |

## Exceptions

The rows below are the answer when a path's directory implies a different surface,
or when a path looks like an entry but is not one.

| Path / group | Surface | Why |
|---|---|---|
| `checks/audit/runs.mjs` | show | read-only run-bundle report; exits 1 only under `--strict` |
| `checks/audit/backlog.mjs` | show | read-only backlog intake report; **never** exits 1 |
| `checks/audit/archive.mjs` | show | read-only archived-change report; exits 1 only under `--strict` |
| `checks/backlog/*` | operate | creates, moves, and rewrites cards |
| `checks/openspec/*` | operate | change scaffolding, archiving, and the archive index |
| `checks/build/*` | operate | generates the client bundle |
| `checks/evidence/*` | operate | records or compares the surface (`--record` writes to disk) |
| `checks/release/export-dist`, `dist-refresh`, `dist-cleanup`, `market-index`, `tag-archive`, `tag-artifact`, `tag-manifest`, `manual-facts`, `artifact-manifest` | operate | produce or refresh `_dist/` and the tag artifacts |
| `checks/release/dirty-guard` | not a surface | a guard function consumed by `export-dist` |
| `checks/release/smoke-run` | not a surface | the shared child-process runner |
| `checks/test/*` | not a surface | runner plus lane and census support |
| `checks/report/junit.mjs` | not a surface | JUnit reporter |
| `checks/terms.mjs` | not a surface | data read by the `terms` gate |
| `checks/quality/*.json` | not a surface | budget and baseline data |
| `probes/e2e/dom-replay.mjs` | **judge** (CI exception) | the `dom-smoke` job in `.github/workflows/release-canary.yml` runs it on a pull request or a manual dispatch, and [evaluation.md](evaluation.md) names it as one of the two entries that may claim `deterministic test` for a `ui` seam |
| `probes/e2e/acceptance-setup`, `preflight`, `report` | not a surface | helpers and fixtures that prepare and report a probe |
| `probes/session/session-log.mjs` | not a surface | a re-export; the implementation lives in the pack |
| `dev/env.sh`, `dev/overlays/*` | not a surface | a sourced environment and a profile patch, not an entry |

## Adding an entry

Put it in the directory whose surface matches its product, and it is covered by
that group's row above. If it breaks its group's surface, add one exception row
with the failure class in the reason — that row, not the directory, is what a
reader trusts. A new entry that fits no group is evidence the group table is wrong,
not that the entry is exceptional.

## Known imperfection

No gate enforces a declaration. `docs-links` and `doc-maps` prove that this page
and the three READMEs exist and resolve; nothing proves that a new entry was
classified honestly. A wrong surface is a review miss, not a red gate — which is
why the exception table carries a reason rather than a count.

`checks/` is mixed and stays mixed until a split pays for itself. The split is
deferred behind an observable trigger, not forgotten: see `T-026` in
[`_backlog/triggers.md`](../_backlog/triggers.md). Naming a surface must never be
used to claim the tree is tidy — say "declared mixed" and stop there.

## See also

- Where each fact lives: [00-index](00-index.md)
- The gate catalogue and its tiers: [checks/README](../checks/README.md)
- The probe charter: [probes/README](../probes/README.md)
- The dev environment and its isolation contract: [dev/README](../dev/README.md)
- Which evidence proves which change: [testing.md](testing.md)
- What "done" means, and the acceptance faces: [evaluation.md](evaluation.md)
- The decision row: [decisions.md](decisions.md) (`D140`)
