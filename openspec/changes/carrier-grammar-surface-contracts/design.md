# Design

## Context

HEAD `50a8749` shipped two copies of the pack-surface walk and a grammar parser whose
fence/comment/inline-code precedence was never exercised as a combination. The
`_backlog` audit (R2/R5/R6/R7) named three concrete live defects and one missing
wiring-negative-control; this change lands the single owners and the contracts that
lock them.

## Goals / Non-Goals

- Goals: one `shippedFiles` owner shared by `packIdentity` and `terms`; one grammar scan
  with correct comment/fence/inline-code precedence; one machine-derived contract that
  proves every phase is reachable from a shipped skill and every template heading matches
  its gate; `M1`/`M2` repaired and `M16`/`M17` wiring mutants.
- Non-Goals: no new repo gate or ledger, no third-party markdown parser, no JSON
  dual-write of case documents, no CLI or cockpit work (changes 1/3 and 3/3).

## Decisions

- **One owner in the product.** `shippedFiles` lives in
  `packages/bizsim-pack/src/lib/pack-id.mjs` and `checks/terms.mjs` imports it. The check
  is a consumer, not a second author. This matches the direction already used for
  `value.mjs` (`isRecord`/`stableStringify`).
- **Adopt the more correct copy.** The unified walk normalises `./`, expands a bare
  directory entry to `dir/**`, skips `node_modules`/`.git`/`.DS_Store`/`*.tgz`, and
  applies ordered `!` entries, then asserts equality against `pnpm pack --dry-run --json`.
- **Combined structure scan.** `scanFences` and `scanComments` become thin wrappers over
  one `scanStructure` pass, so a fence marker inside a comment is invisible and an inline
  backtick span hides `<!--`/`-->`. The two exported signatures stay, preserving
  `brief-render.mjs`'s `readRegion`.
- **Machine-derived carrier contract.** Gate modules export their already-existing section
  constants (`final.mjs` `V9_FINAL_SECTIONS`, `plan.mjs` `TABLES`, `frame.mjs` sections,
  `panel.mjs` `PANEL_REPORTS`, `basis.mjs` `REQUIRED_COLUMNS`), and one contract test reads
  `PHASES`/`TRANSITIONS` plus those constants to check every shipped skill/template.

## Alternatives

- Keep `shippedFiles` duplicated and add a parity test only: rejected — a parity test that
  reads two copies still lets a third consumer drift, and the two copies already diverged.
- Parse comments by regex after fence scan: rejected — the mutual precedence (fence hides
  `<!--`, comment hides ``` ``` ```) cannot be expressed as two independent passes.
- A CommonMark dependency: rejected — the product already owns G1–G21 and a dependency is
  out of policy (no third-party schema/state/markdown library).

## Risks / Trade-offs

- The combined scan touches the most-read function in the product; mitigated by the
  combinatorial suite plus the full gate corpus (`grammar-corpus.spec.mjs`) and the two
  repaired mutants.
- Exporting gate constants slightly widens each module's API; it is a read-only export of
  an existing list, and the contract test is the only consumer.

## Migration Plan

No state migration. The shared `shippedFiles` is behaviour-preserving for the current
manifest (already `**`/negation-only), and the template heading change only affects new
scaffolds; existing cases are untouched.
