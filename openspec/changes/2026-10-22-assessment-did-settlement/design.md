# Design

## Context

`gates/assessment.mjs` only checks that a D-* row’s claim is non-empty. The
template has no status/reviewer that the gate enforces. `gates/final.mjs`
requires sections, a non-empty evidence-map line, a real DEC, and an H2 row, but
not the disposition option or a source map. A `reject` disposition therefore
opens the same FINAL path as `adopt`. The FINAL template says “closed only”
while the spec and D12 allow `reviewed`.

## Goals / Non-Goals

Goals: a D-ID settlement schema; only accepted/revised with ready evidence and a
real reviewer; a FINAL outcome derived from the disposition; a source map; a
FINAL that cannot contradict a reject; one terminal artifact.

Non-goals: a 15-field terminal block, a second `SOURCE_MAP.md`, prose-quality
judging, candidate content (I7), or a new state store.

## Decisions

1. **Capability:** a new `assessment` owns the D-ID register and its gate;
   `decision-brief` gets the FINAL outcome/source-map delta. `run-protocol`
   keeps phases/HITL.
2. **D-ID schema:** `id | claim | basis_refs | evidence_refs | confidence |
   impact | status | reviewer | plan_effect`. Status is
   `draft|accepted|revised|rejected`; `reviewer` is a `DEC-*` that exists or
   `human:<name>` for accepted/revised; a draft may carry `lead`/`none`.
3. **Evidence:** an accepted/revised D-ID needs at least one `SRC-*` in
   `evidence_refs`; every `SRC-*` resolves in `basis/sources.json` and is
   `evidence_ready`. A free-text note may accompany it; free text alone is not
   evidence for a settled D-ID. The source ledger (I2) is the consumer.
4. **Core conclusion:** every `D-*` cited in `## Core conclusion` must be known
   and accepted/revised; a draft/rejected/unknown citation fails. No minimum
   number of citations.
5. **FINAL outcome:** a `- outcome_kind:` header maps the latest
   `candidate_disposition`: `adopt→adopted`, `revise→revised`,
   `alternative→alternative`, `reject→rejected`. The gate compares; a reject
   cannot produce an adopted FINAL.
6. **Source map:** `## Evidence map` is a table
   `claim | basis | judgment | decision | evidence`; at least one row, `claim`
   non-empty, at least one reference; `D-*` tokens resolve to accepted/revised;
   `DEC-*` exist; `B-*` are syntactically valid. One terminal artifact; no
   separate SOURCE_MAP.md.
7. **Key judgments:** every `D-*` cited in `## Key judgments` is known and
   accepted/revised; a rejected/unknown fails. No minimum.
8. **Human record:** cites a real `DEC-*` (existing rule); the outcome check is
   the disposition comparison, not the cited id.
9. **FINAL-at-reviewed:** the template says “write at `reviewed` or later once
   the H2 disposition exists; `closed` is terminal”; the structure gate stays.
10. **Version:** v5; v0–v4 keep the old assessment/final rules and skip the new
    schema/outcome/source-map checks.

## Alternatives

- **Extend `run-protocol` instead of a new capability:** `run-protocol` owns
  phases/HITL, not the D-ID register; a new owner keeps the spec trace 1:1.
  Rejected.
- **A separate `SOURCE_MAP.md`:** a second terminal artifact contradicts “FINAL
  is the sole terminal deliverable”. Rejected.
- **Only a non-empty evidence-map line:** a line can name one source and hide
  the rest; the table is the minimum source map. Rejected.
- **Require every D-ID accepted:** a draft is a legitimate working state; only
  settled citations are checked. Rejected.

## Risks / Trade-offs

- Fixtures that use a bare `BP §3` evidence value must move to `SRC-1`; the
  shared helper is updated once.
- A free-text evidence note is allowed only alongside a `SRC-*`; the gate names
  the missing source, not the prose.
- A legacy run cannot satisfy the v5 checks; a new run is the migration.
- The FINAL outcome is derived from the latest disposition; a later disposition
  row changes the expectation, which is the intended single decision seam.

## Migration Plan

New runs are v5. v0–v4 runs keep the old assessment/final rules; the new checks
are version-conditional. No migration; a run that needs the settlement contract
starts a new run.
