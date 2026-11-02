# Design

## Context

The repo grew a second and third description of the same delivery facts. The
install triplet appears in five carriers with different ordering; the manual is a
template literal with four gated rows and a dead `market-index.json` step; eight
live pages describe a finished directory rename as pending; the archive is seven
times the size of the live corpus and six live pages cite it as the reason for a
current behavior. The gate suite checks structure well and facts weakly: no test
can go red when a manual section disappears or a retired taxonomy comes back
(the terms gate added in change 1 covers words, not sections).

## Goals / Non-Goals

- One home per fact: a fact module feeds the manual and the docs' short statements.
- The data card is the only data taxonomy.
- The live corpus stops citing the archive as authority; the archive keeps its
  reading surface (`STATUS.md`, `INDEX.md`, title pages, cited files).
- Non-goals: rewriting run behavior, deleting the decision ledger, changing the
  vendor pin, adding a second fact store.

## Decisions

1. **The generator is the single writer for the manual.** `export-dist.mjs` keeps
   the prose template but every fact (version, tarball, digest, baseline, profile,
   port, CLI path, uninstall order) is rendered from `manual-facts.mjs`. The
   Discover step is emitted only when `market-index.json` exists; otherwise the
   manual says the index appears with the first published release.
2. **A manual-shape test, not a prose review.** The test reads the generated
   manual and asserts the ten section headings and the absence of `.bin/bsim`;
   it would have caught the missing verification/configuration/security sections.
3. **The data card is checked structurally.** A doc-contract test asserts the ten
   column names on every card table and the absence of the retired taxonomy.
   Prose quality stays a review concern.
4. **History is pruned by citation, not by date.** Keep every archived file that
   a live carrier cites (33), the 13 changes `STATUS.md` marks load-bearing, and
   the research title pages and shelf index; remove the uncited bodies. Git keeps
   the deleted content; `docs/decisions.md` keeps the decisions.
5. **A live page cites a decision or a spec, not a card.** The new check fails a
   live page that names `_backlog/_archive` or `openspec/changes/archive` as the
   reason for current behavior, while allowing a history-labelled evidence link.
6. **Keep the rc.2 pin and say so.** The 26 corpus is verified on rc.3; this repo
   pins rc.2 until a separate protected vendor change. Every 26-derived statement
   names the corpus baseline; no page claims rc.3 behavior.

## Alternatives

- **Delete the whole archive.** Rejected: 33 backlog files and 13 changes carry
  current evidence or boundaries; deleting them would break `spec-trace` and
  `STATUS.md` claims.
- **Keep the archive and rely on the "history" label.** Rejected: it is already
  labelled and still cited as authority six times; a label is not a detector.
- **Generate the manual from 68.** Rejected: 68 is a contract page for humans;
  the manual has install-specific rows (digest, tarball) that belong to release
  facts, not the contract.

## Risks / Trade-offs

- Pruning archive bodies removes readable history from the working tree. The
  citations and decisions stay; `git log` is the deep history. The archive README
  says how to recover a body.
- A manual-shape test can be satisfied by empty sections. The test checks
  headings and the fact rows, not prose; the review still owns quality.
- Moving the Discover step behind the index file means the first published
  release must regenerate the manual; the release checklist already runs
  `export-dist`.

## Migration Plan

1. Land the fact module + manual-shape and data-card tests (red on the current
   manual and card).
2. Sweep the drift facts and the archive-as-authority citations; keep a list of
   every deletion.
3. Prune the uncited archive bodies; update `STATUS.md`, `INDEX.md`, the research
   shelf index and the research title pages.
4. Regenerate the manual and run the full gate suite.
