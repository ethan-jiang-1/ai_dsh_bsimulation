# Proposal: research-thread-depth

## Why

A research thread is three levels (`_backlog/research/<thread>/<material>.md`), and
the title page is the thread's authority list. The shape gate currently reads
only the thread root: `materialsOf` lists root `.md` files and ignores every
subdirectory, so a nested material is neither validated nor rejected. The shelf
index is checked one way only ("a thread on disk must be named"), so an index
row can point at a thread that no longer exists. The source card
`2026-11-14-research-thread-closed-depth` asks for the DSH depth discipline:
every extra level needs a closed set and a validator, or files become invisible
to the walk.

## 可观察断言

- 入口: `pnpm openspec:check` (the maintainer/agent structural gate; not a test file)
- 看到: adding `analysis/raw.md` under a thread, or an index row for a missing thread, makes the command fail and name the path and the rule.
- 反例: add `analysis/raw.md` under the live research thread; `pnpm openspec:check` must fail; remove it and the command returns green.

## What Changes

- `checkResearchShape` walks each thread tree: only `candidates/`, `diagrams/`, and `ux/` are valid subdirectories; any other directory fails.
- Markdown outside `candidates/` is a material only at the thread root; an `.md` under an asset group fails, and `candidates/` drafts are not materials and carry no frontmatter requirement.
- `diagrams/` and `ux/` are flat asset groups with at least two non-hidden files; a single-file group fails.
- The shelf index and the directory are checked two ways: every thread is named, and every named thread exists.
- `_backlog/research/README.md` documents the closed set, and `docs/decisions.md` records the durable rule.
- 明确不做：do not add a notes layer, do not move `_backlog/research`, do not change product behavior, and do not open the C/A cards from the research.

## Capabilities

### New Capabilities

- none: this is a development shape gate, not a product capability.

### Modified Capabilities

- none: skip_specs change; no observable product behavior changes.

## Impact

- Owner files: `checks/gates/research.mjs`, `tests/checks/research-shape.test.mjs`, `_backlog/research/README.md`, `docs/decisions.md`.
- Compatibility: no product behavior and no data migration; the 51 archived threads and the one live thread have no nested directories today; the legacy title-page fallback is unchanged.
- Acceptance: the new negative tests go red before the implementation and green after it; `node --test tests/checks/research-shape.test.mjs` and `pnpm openspec:check` pass; `pnpm verify:fast` reports no new failure.

## Decomposition

- source_issue: `2026-11-14-research-thread-closed-depth`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one tooling seam: the research shape gate, its tests, and the shelf README; it lands independently and crosses no capability.
- not_split_because: the closed set, the reverse index, and the README wording are three sides of one shape contract; splitting them would let the gate and the docs drift.
- landing_order: research-thread-depth

## Change Focus

- primary owner: `checks/gates/research.mjs`
- seam: gate
- bounded question: Does the research thread tree have a closed depth and a two-way index?
- adjacent contracts: `_backlog/research/README.md`, `tests/checks/research-shape.test.mjs`
- evidence seam: `tests/checks/research-shape.test.mjs`
- not in scope: the C/A cards from `2026-11-13-notes-discipline-borrow`; product behavior
- triggered policies: none: shape-only gate, no policy admission change

## Approval

- none: a development shape gate; no protected surface.

## Routing

- class: contract
- single home: `checks/gates/research.mjs`
- discovery entry: `_backlog/research/README.md` and `pnpm openspec:check`
- earliest capture layer: `pnpm openspec:check` (pre-commit `verify:fast`)
