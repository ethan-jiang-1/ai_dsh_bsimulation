# Proposal: vocabulary-carrier-scope

## Why

The terminology gate states its contract in one line — "A live carrier may not
reintroduce these words" — and then decides "live carrier" with a hand list:
`docs`, `openspec/specs`, `openspec/policies`, five root manuals, the pack's
README/CHANGELOG/`scaffold/AGENTS.md`, and `_dist/*.md`.

The pack ships more Markdown than that. Its `package.json#files` declares
`presets/**`, `scaffold/**`, `scripts/**`, `src/**`, `CHANGELOG.md`: the preset skills
are the instructions a shipped agent actually reads. None of them were scanned. Measured:
appending a retired term (`产品型插件`) to
`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` left `checkTerms` at
`{ ok: true, errors: [] }`.

This is the same rule the previous two landings applied to the other gates — a gate's
membership is the class of live members, discovered by rule, not a list that can omit
one ([BUG-099/100/102](../../../openspec/changes/archive/2026-11-17-gate-scope-structure/proposal.md)).
Here the class is "Markdown that ships to a reader or states current contract", and the
mechanism that keeps it honest is the pack's own `files` field: a new shipped tree is
scanned because it ships, not because someone remembered the list.

Card: [`BUG-105`](../../../_backlog/bugs/BUG-105-terms-preset-carriers.md).

## 可观察断言

- 入口: `pnpm verify` (`terms`).
- 看到: a retired term in a shipped preset skill turns the gate red with the file and
  term; a new directory added to the pack's `files` is scanned without editing
  `terms.mjs`; docs, OpenSpec specs/policies, the root manuals, the pack README, and
  the install manual keep their current verdicts.
- 反例: delete the `files`-derived walk; the named regression goes red.

## What Changes

- `checks/terms.mjs` derives its packaged carriers from
  `packages/bizsim-pack/package.json#files` (each entry's tree, `.md` only) instead of
  naming preset/scaffold paths by hand; the live docs/OpenSpec/root/`_dist` set stays.
- A missing or unreadable `files` field falls back to the contract set (docs etc.) and
  the gate still runs; the pack gate owns package.json validity.
- Tests: a preset skill with a retired term is red; a new `files` entry is scanned;
  `_backlog`/`probes`/`tests`/`checks` and `docs/decisions.md` stay out.
- 明确不做：broadening the vocabulary to working notes/history (`_backlog`, archives),
  adding new retired terms, or moving the register out of `docs/CONTEXT.md`.

## Capabilities

### New Capabilities

- none: repository tooling; no product capability changes.

### Modified Capabilities

- none: the rule already exists; this makes the implementation judge the carriers that
  ship (`skip_specs`: gate, tests).

## Impact

- Owner files: `checks/terms.mjs`, `tests/checks/gates/terms.test.mjs`,
  `checks/test/suite-census.json`.
- Compatibility: every currently scanned carrier keeps its verdict (the shipped set is a
  superset of the preset paths that were missing); `_backlog`, `probes`, `tests`,
  `checks` and `docs/decisions.md` keep their exemption.
- Acceptance: the named regression red before the change and green after;
  `pnpm test:checks`, `pnpm verify:fast`, and `prove-red` for the card.

## Decomposition

- source_issue: `BUG-105-terms-preset-carriers`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one carrier rule in one owner.
- not_split_because: the `files`-derived walk and the existing docs set are one membership rule; splitting them would leave two answers to "what is a live carrier" in one gate.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `markdownFiles` in `checks/terms.mjs`
- seam: gate
- bounded question: Which Markdown does the terminology gate judge when the pack ships more than the list names?
- adjacent contracts: the pack's `files` field, the docs/OpenSpec contract set, the archive/history exemption.
- evidence seam: `tests/checks/gates/terms.test.mjs` fixture with a preset skill and a new `files` entry.
- not in scope: scanning `_backlog`/archives, changing the retired-term list, or reading the pack's shipped tarball.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `markdownFiles` in `checks/terms.mjs`
- discovery entry: `pnpm verify` (`terms`) and `pnpm test:checks`
- earliest capture layer: the packaged-carrier discovery
