# Design

## Context

`checkChangeShape` already reads the six Delivery Record fields and (since
`closeout-evidence-gate`) refuses a record that names its own checked task as
unrun. It cannot tell a change that edited three gates from a change that only
moved cards: both have a filled record and checked tasks.

## Goals / Non-Goals

**Goals.** A definition a fresh agent can repeat from the root `AGENTS.md`; one
mechanical check that a landed change touched a system path; an explicit,
recorded escape for a genuinely bookkeeping-only round.

**Non-Goals.** Renaming `待落地`; policing commits; grading whether the system
change was good.

## Decisions

**D1. "System path" is defined by exclusion, not by a whitelist.** A path token
in `影响面` is a system path when it does not start with `_backlog/`,
`openspec/changes/`, or `runtime/`. A whitelist would drift every time a new
directory appears; the exclusion list changes rarely and is readable.

**D2. The escape is `delivery: docs`, recorded, not silent.** A round that is
genuinely bookkeeping writes `- delivery: docs` plus its reason in the Delivery
Record; the gate passes but the line is visible in review and in the archive.

**D3. Enforce in the shape check, not only in `closeout`.** `openspec:check`
runs it for active changes, so the error appears the first time the record is
written; `closeout` calls the same gate before the rename, so the archive door
is covered without a second implementation.

**D4. Do not rename the state.** The ambiguity is the word used as an act; a
rename is a 100+ card migration and the sibling project deferred it for the same
reason.

## Alternatives

- **Wording only.** Rejected: the sibling project already ran that experiment.
- **Detect commits that only touch `_backlog/`.** Rejected: it would flag the
  legitimate research/issue commits this very session produced (`4e30a3a`).
- **Add `## 落地证据` to the card.** Rejected: the evidence already lives in the
  change's Delivery Record; a second section writes the same fact twice.
- **Rename `待落地` to `待实施`.** Deferred, not rejected: a migration card.

## Risks / Trade-offs

- **`delivery: docs` becomes a loophole.** Mitigated by making it visible: the
  line is in the record and a review can count it. The next step, if it is
  abused, is to require a named owner on that line.
- **A path typo is treated as non-system.** The error names the rule and the
  field, so the author fixes the path or declares docs.
- **A change that only edits `openspec/specs/`** passes (specs are the system),
  which is intended.

## Migration Plan

No data migration. Existing changes name system paths. Land the definition and
the rule together, run the fixtures red then green, archive with `--skip-specs`.
