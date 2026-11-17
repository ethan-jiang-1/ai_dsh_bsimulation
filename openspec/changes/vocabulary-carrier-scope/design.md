# Design

## Context

`checks/terms.mjs::markdownFiles` answers "which Markdown is a live carrier?" with
`LIVE_FILES` + `LIVE_DIRS` plus a `_dist` special case. The list predates the pack's
`presets/` tree: `packages/bizsim-pack/package.json#files` ships `presets/**`,
`scaffold/**`, `scripts/**`, `src/**`, `CHANGELOG.md`, and the preset skills are exactly
the instructions a shipped agent reads. A retired term there was invisible (measured:
appending `产品型插件` to a preset SKILL.md left the gate green).

The previous landing established the rule for the other gates: membership is the class of
live members, discovered by rule ([gate-scope-structure](../archive/2026-11-17-gate-scope-structure/design.md)).
The class here already has a declaration — the pack's `files` field — so the repair is to
read it rather than to add another list.

## Goals / Non-Goals

- Goal: every packaged Markdown tree is scanned because it ships, including a tree added
  after this change.
- Goal: the contract set (docs, OpenSpec specs/policies, root manuals, pack README, the
  install manual) keeps its verdict; history and working notes stay out.
- Non-goal: scan `_backlog` (history/intent), `probes`, `tests`, `checks` (working
  evidence), or archives. Those are not readers' carriers.
- Non-goal: change the retired-term list or the `docs/decisions.md` frozen exemption.
- Non-goal: validate `package.json`; `pack` owns that. `terms` degrades to the contract
  set when `files` is missing, and still runs.

## Decisions

1. **Derive packaged carriers from `package.json#files`.** Each entry is a tree or a
   file (`presets/**`, `scaffold/**`, `CHANGELOG.md`); the walk reads `.md` under it.
   A new shipped tree is scanned by construction.
2. **Keep the contract set as a rule, not as a file list.** `docs/**`,
   `openspec/specs/**`, `openspec/policies/**`, the five root manuals, the pack README
   and `_dist/*.md` remain explicit roots: they are the current-contract surface, and
   they do not ship through `files`.
3. **Exclusions stay exemptions, not inclusions.** `_backlog` and archives are skipped
   because they are history; `docs/decisions.md` is frozen because its rows are dated
   records. Both are named.
4. **A missing `files` is not a crash.** If `package.json` is absent or `files` is not an
   array, the packaged walk is empty and the contract set still runs; the `pack` gate
   reports the malformed manifest. A gate returns data, never a raw fs exception
   (CHARTER §3).

## Alternatives

- **Add `presets/**` to `LIVE_DIRS`.** Rejected: it fixes today's tree and repeats the
  omission for the next shipped directory; the class is already declared in `files`.
- **Scan every Markdown except a blocklist** (the `docs-links` rule). Rejected here:
  vocabulary enforcement on `_backlog` and test prose would flag historical/working text
  that is not a reader's carrier; that is a different policy, not this bug.
- **Read the packed tarball.** Rejected: heavy, and the gate runs on the working tree
  before a build.

## Risks / Trade-offs

- A shipped tree that is *not* in `files` (a packaging mistake) is not scanned; that is a
  pack-gate problem, and the contract set still covers docs/specs. The rule follows the
  declaration of what ships.
- `src/**` and `scripts/**` contain little Markdown; scanning them costs nothing and
  closes the same hole for a future `src/**/README.md`.
- The vocabulary now reaches preset instructions; a false positive there is a real
  contract failure (a shipped skill literally tells an agent a retired term), so the
  prompt is to fix the skill, not to exempt it.

## Migration Plan

No migration. Land the regression red, the `files`-derived walk green, re-record the
census if the case count changes, and archive with the card.
