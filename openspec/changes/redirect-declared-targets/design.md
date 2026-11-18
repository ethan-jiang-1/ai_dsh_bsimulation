# Design

## Context

`redirectTargetErrors` validates a target by kind and, when the basenames differ, by a
`retired|replaced` note plus a `pnpm <script>` that reaches the successor. When the
basenames match, it returns green without asking which file moved. The basename is a
coincidence, not the product.

## Goals / Non-Goals

- Goal: a same-basename row names exactly the current product, declared in the gate input.
- Goal: keep the directory-row group rule and the renamed-row script rule.
- Non-goal: validate a renamed row against the map (its script is the proof).
- Non-goal: change the ledger's rows or `RETIRED_PREFIXES`.

## Decisions

1. **A declared target map for same-basename rows.** `RETIRED_TARGETS` lists the seven
   file rows that keep their name; the same-basename branch requires `target` to equal its
   entry. This follows the module's existing pattern: the gate holds a mirrored input
   (`RETIRED_PREFIXES`) and the ledger must agree.
2. **A missing entry is an error, not a pass.** A same-basename row without a declared
   target fails with "add it to RETIRED_TARGETS"; the map cannot silently lag a new row.
3. **The fixture builds rows from the map.** Its synthetic `moved/…` targets remain for
   directory rows and the renamed row; same-basename file rows use the declared target,
   and `tools/release/` joins the fixture's declared groups so the tree stays valid.

## Alternatives

- **Compare file contents or inode.** Rejected: the moved file evolves; a rename is a
  declaration, not byte identity.
- **Require the parent leaf to match.** Rejected: `probes/<e2e>/acceptance-setup.mjs` →
  `tools/dev/acceptance-setup.mjs` is a real row that changes the leaf.
- **Extend the ledger with a third column.** Rejected: the row is `retired → current`; the
  declaration belongs with the gate input that already mirrors the retired side.

## Risks / Trade-offs

- The map duplicates seven target strings in code; the existing bidirectional check keeps
  the retired side in agreement, and the same-basename regression pins the target side.
- A new same-basename move needs both the ledger row and a map entry; the missing-entry
  error makes that explicit.

## Migration Plan

No migration. Land the regression red, add the map and the branch, run the checks lane,
and archive with the card.
