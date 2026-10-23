# Design

## Context

- v8 (landed 2026-10-23) is the on-demand artifact boundary: `bsim init` writes
  the L0 files, the intake frame, the run-wide ledgers, and the scaffolds;
  `structure` follows the phase; v7 keeps the 19-file gate.
- The current `final` gate has one section list that includes
  `One-minute summary`. The `assessment` gate checks D-ID settlement and the
  `final` gate checks citations, but neither asks whether the brief has a
  judgment.
- C0 hand-wrote the five-block brief from `runs/sample-1`; two cold readers
  scored 6/6 and chose the recorded call. Every failure was a missing field:
  units, periods, derived counts, provenance, a panel scale, PEV conditions,
  and a circular evidence route.
- `decisions.mjs` already parses the eighth ledger cell as `note`; the run
  template header still says `evidence_ref`.
- The cockpit projection does not exist in v2 yet; C2 will read the same JSON
  and readiness function this change introduces.

## Goals / Non-Goals

Goals:

- One authored `assessment/DECISION.json` per v9 run; one shared module owns
  parse, validate, readiness, digest, and render.
- A `brief` gate that fails a hollow/placeholder brief with a named field, and
  v9 `structure`/`final` integration.
- A producer contract: `synthesize` writes the brief before the reviewed
  advance; `deliver` writes FINAL then re-renders.
- A committed negative corpus and a v9 positive fixture; a rerunnable cold read.

Non-Goals:

- No cockpit projection/client (C2); no Markdown table parser; no second brief
  source or terminal deliverable; no prose grading; no migration; no cross-run
  profile.

## Decisions

1. **v9 is the brief boundary.** `RUN_SCHEMA_VERSION = 9`; a run with schema
   < 9 is brief-legacy and `--write` refuses it. A v9 run without the file is
   `not_ready`, not `legacy`. A file-presence switch would mislabel an
   in-progress v9 run.
2. **The JSON is the only authored brief.** ASSESSMENT and FINAL carry a
   marked `## Decision brief` region; the renderer replaces only the region and
   refuses a document without the marker. `deliver` writes FINAL from the v9
   template before re-rendering, so the marker exists.
3. **The digest covers the rendered inputs.** It is computed over the brief
   JSON with `brief_digest` omitted plus the latest `candidate_disposition` row.
   A JSON-only digest would still pass after H2 while the call line is stale.
4. **Readiness is one derived function.** `completeness | evidence | judgments`
   plus the final state; the `brief` gate and (later) the projection call the
   same function. The run-type matrix lives in that module.
5. **The gate is a floor, not the teacher.** Placeholder and depth checks catch
   form; the validator, PEV, and human catch substance. The skills and persona
   are edited in the same change so the producer writes what the gate expects.
6. **The v9 FINAL replaces `One-minute summary` with `## Decision brief`.**
   `final.mjs` selects the section list by `run_schema_version`; v8 keeps the
   twelve sections. `structure` requires the brief at the same phase set as
   ASSESSMENT (`simulated`+), and the reviewed advance is the hard gate.
7. **The template carries the region; the skills write it.** The v9
   `FINAL.template.md` gains the region; `synthesize` writes the ASSESSMENT
   region from the skill shape. Existing v7/v8 run copies are untouched.

## Alternatives

- **Markdown tables as the machine source.** Rejected: a regex parser is a
  second machine view without a schema; a malformed pipe becomes a silently
  absent field the UI renders as a gap.
- **A fenced JSON block authored inside both ASSESSMENT and FINAL.** Rejected:
  the same block would be authored twice and the projection would still parse
  Markdown.
- **Reuse v8 as the brief schema.** Rejected: v8 is the landed on-demand
  boundary; a v8 run is current but has no brief. v9 is the brief boundary, and
  no v7/v8 migration.
- **Extend `final` instead of adding `brief`.** Rejected: the brief must be
  checkable at `simulated`/`reviewed` before FINAL exists; a final-only check
  would delay the failure until H2.
- **JSON-only digest.** Rejected for the staleness reason above.

## Risks / Trade-offs

- **Checkbox theater.** The gate checks shape; the negative corpus and the cold
  read are the mitigation.
- **Two renderings drift.** One invocation renders both from the same JSON; the
  region digest and the byte-identical-outside test catch drift.
- **Template/skill drift.** The v9 template and the synthesize shape land
  together; a document without the marker is refused, not silently appended to.
- **v9 init surprises.** `init` uses the state version and v8's on-demand rules
  at `>= 8`; the v7 gate is untouched. The v8 structure/FINAL tests pin the old
  behavior.
- **Fixture maintenance.** The positive fixture is built from `runs/sample-1`
  content in a temp dir; the committed corpus stays small.

## Migration Plan

None. New runs are v9; v7 keeps the 19-file gate; v8 keeps its structure and
twelve-section FINAL and is `legacy` for the brief. No existing run is
rewritten. Rollback is the schema constant plus the v9 branches; the v8 path is
covered by tests.
