# Design

## Context

`checkPanel` now reads `panel/PANEL.md` and requires four report labels; the
`simulate` skill only says "preserving dissent" and the scaffold has no
`PANEL.md`. A semantic unlabelled report is refused without the author being
told the format.

## Goals / Non-Goals

Goals: make the label format a stated authoring contract, keep the machine check,
and keep the empty/placeholder refusal. Non-goals: semantic natural-language
parsing, changing verdict fields, or a second gate.

## Decisions

1. **Explicit labels are the contract.** `## Consensus`, `## Dissent`,
   `## Conditions`, `## Unanswered` are the four sections; the spec names them and
   the skill/scaffold show them. The gate's existing parser already reads them.
2. **The scaffold makes the shape visible.** A new run's `panel/PANEL.md` starts
   as the four headings with placeholder content; the Lead must fill it before
   the panel gate. Placeholders still fail, so an untouched scaffold is never a
   pass.
3. **Keep the gate, not a prose checker.** A label parser is deterministic and
   pairs with the authoring contract; trying to parse arbitrary prose would turn
   the gate into a judgment call.

## Alternatives

- **Accept any semantic report** (lost): reliable natural-language classification
  is not a deterministic gate; the gate would stop being testable.
- **Remove the content check and rely on review** (lost): an empty PANEL.md would
  pass again, which was the original defect.
- **Only change the skill and not the spec** (lost): the spec would still imply a
  free format and the next author would repeat the mismatch.

## Risks / Trade-offs

- An existing report without labels is refused by the gate; it was already
  refused since 2026-11-14, but now the author has a contract to fix it.
- A scaffold PANEL.md with placeholders fails until filled; that is the intent.

## Migration Plan

No data migration. New runs get the scaffold; an existing report can be renamed
to the four headings without changing its verdicts.
