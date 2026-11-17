# Design

## Context

The run manual is the model's instruction set for a case. `bsim init` copies
`scaffold/templates/run/` (README, reference, templates) into the case, and
`scaffold/AGENTS.md` is the router the model reads first. The manual was written while
the only case was a checkout case, so three of its references describe the repository:
a `_backlog` card plus red test for behavior-changing feedback, `_backlog/methods/` for a
missing method, `docs/design/50-run-state.md` as the gate authority, and a
`BSIM_PACK → PATH → repo copy` resolver order.

A user case has: `state.json`, `human/FEEDBACK.md`, `journal.md`, `logs/checks.md`,
`reference/`, `bin/bsim`, and the installed pack. It has no `_backlog`, no tests, no
`docs/design`, and no checkout. The citable case-local facts already exist; the manual
just does not name them.

## Goals / Non-Goals

- Goal: every reference in the model-visible manuals resolves inside the case or the
  installed pack.
- Goal: the same questions stay answered (where feedback goes, what owns the gate table,
  which resolver branches exist).
- Non-goal: change the feedback rules, the gate set, or the case layout.
- Non-goal: change the resolver code or the branch order itself (BUG-112/113/114 land
  separately); this change only stops the manual from advertising a branch a user cannot
  have.
- Non-goal: copy `docs/design/50-run-state.md` into `reference/` (a second copy of a
  contract drifts; `state.json` and `bsim check` are the runtime authority).

## Decisions

1. **Feedback lands where the case can see it.** `human/FEEDBACK.md` (written by
   `bsim feedback`) plus the journal is the feedback path; the manual says a
   behavior-changing item is recorded there, and removes the "card + red test" step.
2. **A missing method is a recorded gap, not a repository file.** The method library
   points at the skills in the installed pack; a gap goes to `human/FEEDBACK.md` (and the
   journal), so the next iteration or the operator can see it.
3. **The gate table's authority is code plus state.** The manual names the installed
   pack's `check.mjs` (what `bsim check` runs) and `state.json`; the printed table stays a
   summary. No repository design doc is needed to run a gate.
4. **The branch list is the installed surface.** `BSIM_PACK` → the pack installed in a
   profile under `DSH_HOME` → `bsim` on `PATH`. The repository-copy branch is not part of
   a user's runtime; when the code drops it (BUG-112), the manual already matches.
5. **Three doc-contract regressions, one per rule.** They read the model-visible manuals
   (`scaffold/AGENTS.md`, `scaffold/templates/run/README.md`,
   `scaffold/templates/run/reference/*.md`) and reject: a `_backlog`/red-test
   instruction, a repository-only path root (`docs/`, `tests/`, `checks/`, `tools/`,
   `openspec/`, `_backlog/`, `vendor/`), and a repository-copy branch word.

## Alternatives

- **Point the manual at the repository URL** (like the packed README's development
  links). Rejected: the model would fetch a browser URL instead of a case-local file; the
  run must be self-contained and offline.
- **Copy the design doc into `reference/`** so the citation resolves. Rejected: the pack
  would carry a second copy of the gate contract; the runtime authority is `check.mjs`.
- **Leave the repo-copy branch documented until the code removes it.** Rejected: the
  manual is what the model follows; documenting a branch that cannot exist in a user
  project invites a wrong lookup. The code change lands in the same batch.

## Risks / Trade-offs

- A model that wants "a card for this" now records feedback instead; the operator reads
  `human/FEEDBACK.md`, which is the existing surface. The journal and `feedback` command
  already carry it.
- The branch list now names the installed-profile branch, which the resolver code gains in
  BUG-112; until that lands, the code has one extra fallback but the listed branches all
  work. The manual never advertises the fallback again.
- Three tests over scaffold text can be brittle if the manual is restructured; they match
  path roots and a branch word, not exact sentences.

## Migration Plan

No migration. Land the three regressions red, rewrite the four passages, re-cut the pack
artifact (the scaffold text ships), and archive with the cards.
