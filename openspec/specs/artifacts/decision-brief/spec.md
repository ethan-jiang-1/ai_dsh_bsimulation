# artifacts/decision-brief Specification

## Purpose

Define the sole terminal deliverable (`deliverables/FINAL.md`), its single authored source (`assessment/DECISION.json`), derived readiness, deterministic grammar-safe rendering and region digest, atomic multi-document writes, and the standalone single-page `bsim pack` output. Excludes Cockpit UI presentation (`cockpit/decision-ui`) and historical pre-brief `v8` FINAL rules (`run/legacy`).

## Requirements

### Requirement: FINAL is the sole terminal deliverable

A `closed` run SHALL contain exactly one `deliverables/FINAL.md` carrying `## Decision brief`. `FINAL.md` SHALL NOT exist before the H2 `candidate_disposition` row is recorded, and SHALL be allowed at `reviewed`, `validated`, and `closed`.

#### Scenario: FINAL lifecycle boundary and complete closure

- **WHEN** `FINAL.md` exists before `reviewed` or without H2 `candidate_disposition` versus after H2 with all required sections and no `TBD`/`TODO`
- **THEN** premature `FINAL.md` fails the structure gate, while a complete post-H2 `FINAL.md` passes `bsim check --gate final`

### Requirement: FINAL cites evidence and a human decision

Every material claim in `FINAL.md` SHALL cite a `B-*`, `D-*`, or named file. `FINAL.md` SHALL record the actual H2 `candidate_disposition` `DEC-*` in `## Human decision record`, disclose open gaps in a non-empty `## Open gaps`, and carry a non-empty `## Evidence map`.

#### Scenario: Missing evidence map, wrong DEC reference, or empty open gaps fails

- **WHEN** `FINAL.md` omits `## Evidence map` rows, cites a non-H2 or unknown `DEC-*` in `## Human decision record`, or leaves `## Open gaps` empty
- **THEN** `bsim check --gate final` fails naming the offending section or decision

### Requirement: FINAL outcome matches the disposition

`FINAL.md` SHALL carry `- outcome_kind: adopted | revised | alternative | rejected` derived from the latest `candidate_disposition` (`adopt|revise|alternative|reject`) in the top identity block before the first `##` section (a section-body line SHALL NOT satisfy it). A missing or mismatched outcome (such as `reject` producing `adopted`) SHALL fail the final gate.

#### Scenario: Top-block outcome matches disposition while mismatch or section-body placement fails

- **WHEN** `candidate_disposition` is `reject` and `FINAL.md` claims `adopted` or moves `outcome_kind` inside a body section
- **THEN** `bsim check --gate final` fails naming the outcome mismatch or missing header

### Requirement: FINAL carries a source map and settled judgments

`## Evidence map` SHALL be a `claim | basis | judgment | decision | evidence` table with at least one row and non-empty claim. Every `D-*` in the source map and `## Key judgments` SHALL exist and be `accepted`/`revised`; every `DEC-*` SHALL exist; every `B-*` SHALL resolve in `basis/basis.json`; every `SRC-*` in `basis/sources.json`; and every named evidence file SHALL exist inside the case.

#### Scenario: Unknown or rejected D-ID or unresolved reference fails the final gate

- **WHEN** `FINAL.md` cites an unknown `D-999`, a `rejected` `D-*`, an unknown `B-*`, or a nonexistent evidence file
- **THEN** `bsim check --gate final` fails naming the row and reference

### Requirement: Current cases author DECISION.json as the sole brief source

Current runs (`run_schema_version >= 9`) SHALL author `assessment/DECISION.json` (`schema: "decision-brief/1"`) as the sole brief source with optional v13 link fields. `against.*` items are objects; empty `ask.recommended` is legal (>=2 options). `bsim brief --sync-facts` refuses blocked/terminal runs and non-`decision-brief/1` schemas; `--write` refuses terminal/blocked runs. Dissent readiness accepts `what_would_resolve` or `resolved_by`; `not_computed` is strictly boolean.

#### Scenario: Valid DECISION.json renders idempotently while malformed against rows or legacy runs fail

- **WHEN** `bsim brief --write` runs on a valid brief (including empty `ask.recommended`) versus `against.dissent: [null]`, an invalid `ask.recommended`, a missing region marker, or a `v8` run
- **THEN** valid briefs replace only the marked region idempotently, while invalid rows, missing markers, or legacy runs fail without modifying files

#### Scenario: bsim brief --sync-facts syncs objective facts atomically while preserving human judgments

- **WHEN** `bsim brief --sync-facts` runs on an open `v9+` run with missing critical Basis gaps, opposing panelists, computed scenario values, or deferred PEV findings versus a `v8`, `closed`, or symlinked `DECISION.json`
- **THEN** open runs atomically populate objective fields without overwriting `call`/`criteria`/`ask`/`crux`, while disallowed runs fail closed

#### Scenario: Legacy brief aliases are read in memory and never written back

- **WHEN** a `v7..v12` brief carries legacy `against.dissent[].dissent`, `against.red_team[].criterion`, or an integer `ask.recommended`, versus a `v13+` brief whose row is malformed
- **THEN** the one validated-brief parser reads the legacy aliases without rewriting `assessment/DECISION.json` or its digest, while the malformed `v13+` row still fails naming its field

#### Scenario: Terminal, blocked, and non-v1 brief writes fail closed without mutating files

- **WHEN** `bsim brief --write` runs on a `closed`, `blocked`, `superseded`, `accepted_working_view`, or `closed_unpublished` case, or `bsim brief --sync-facts` runs on a `blocked`/terminal case or a `DECISION.json` with missing or non-`decision-brief/1` schema
- **THEN** both commands refuse before writing and leave `ASSESSMENT.md`, `FINAL.md`, and `DECISION.json` byte-identical

#### Scenario: Template-authored dissent reaches ready and string not_computed does not mask calculations

- **WHEN** brief readiness evaluates a complete brief whose `against.dissent[]` sets `what_would_resolve` without `resolved_by`, or deterministic calculation detection inspects `not_computed: "false"`
- **THEN** readiness resolves to `ready`, and `"false"` is not treated as `not_computed: true`

### Requirement: The brief carries the required depth by run type

`DECISION.json` SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance` with run-type depth (`quick_review` allows `not_declared`; `stress_test` adds falsifiers; `decision_review` adds refs/verified `formula_ref`/owner+route, kill criteria, and review date). On `v12+`, `formula_ref` SHALL resolve in the closed registry; `v9–v11` allows free-text refs. `gaps[].basis_ref` matches `B-*`.

#### Scenario: Run-type depth validates quick_review through decision_review

- **WHEN** a `decision_review` brief omits the review date, leaves a crux without `refs`, registered `verified` `formula_ref`, or `owner+route`, or cites an unregistered `formula_ref` (such as `cf.hallucinated.v99`)
- **THEN** `bsim check --gate brief` fails naming the missing or unregistered field, while a `verified` crux citing a registered `formula_ref` (e.g. `cf.min_cash.v1` or `calc.runway.v1`) passes consistently across `quick_review`, `stress_test`, and `decision_review`

#### Scenario: v9-v11 briefs accept free-text formula_ref while v12+ enforces closed registry

- **WHEN** a `v11` brief cites a non-empty free-text `crux[].formula_ref` versus a `v12+` brief citing the same string
- **THEN** `v11` passes brief validation and readiness, while `v12+` fails naming `formula_ref`

### Requirement: Readiness is derived, never authored

Brief readiness SHALL be derived by one shared function (used by both the brief gate and cockpit projection) into `not_ready`, `ready_with_gaps`, `ready`, or `legacy` (`run_schema_version < 9` or absent). A current run without `assessment/DECISION.json` SHALL derive `not_ready` with `missing: ["brief"]`, never `legacy`.

#### Scenario: Missing brief on current schema derives not_ready rather than legacy

- **WHEN** readiness is computed for a current-schema run lacking `assessment/DECISION.json` versus a `v8` run
- **THEN** the current run reports `not_ready` (`missing: ["brief"]`) and the `v8` run reports `legacy`

### Requirement: The brief gate rejects placeholders and structural escapes

The `brief` gate SHALL reject placeholders (`TBD`, `TODO`, `...`, `<...>`, `Cited <ID>.`-only bodies, duplicate rows, column-name cells), unrouted `not_verified` cruxes, unexplained `not_computed` rows, and any multi-line string scalar (containing CR/LF) in `DECISION.json`. The rendered region marker SHALL be recognized only as standalone structure (never inside fences, HTML comments, or inline code), and grammar failures SHALL return `{ ok: false, errors }`.

#### Scenario: Placeholders, multi-line scalars, inline-code marker mentions, and unclosed fences fail cleanly

- **WHEN** `DECISION.json` carries `TBD`, a newline in `call.confidence_reason`, an inline-code mention of the region marker, or an unclosed fence
- **THEN** placeholders and newlines fail naming the field, inline-code mentions stay untouched outside the real region, and unclosed fences report `G4` without throwing

### Requirement: The region digest covers the rendered inputs

The rendered `## Decision brief` region SHALL carry a digest over `DECISION.json` (excluding `brief_digest`) and the latest `candidate_disposition` row, and `FINAL.md` verification SHALL require brief schema `decision-brief/1`. Current-schema runs also match the rendered region body byte-for-byte; historical `v9–v13` runs bind by digest, markers, and placeholder checks without cosmetic body diffs failing.

#### Scenario: Post-H2 decision without re-render fails on stale digest

- **WHEN** `candidate_disposition` changes after the last `bsim brief --write`
- **THEN** the `brief` and `final` gates fail naming the stale digest

#### Scenario: Historical v9-v13 regions bind by digest while FINAL rejects non-v1 brief schema

- **WHEN** a `v11` `ASSESSMENT.md` brief region carries a matching `brief_digest` with minor formatting drift, or a `v14` `DECISION.json` claims `schema: "decision-brief/2"`
- **THEN** `v11` passes digest binding, and `v14` fails `final` naming `schema`

### Requirement: Brief rendering is deterministic, grammar-safe, and normalized

`bsim brief --write` SHALL render every row field without `undefined` or `[object Object]` (using `(not stated)` for absent optional fields), escape `|` as `\|` and fold CR/LF in table cells so rendered tables round-trip through `checkBrief`, strip duplicate `${route_kind}:` prefixes in `gaps[].route`, omit empty `verified`-crux owner/route noise, and sync confirmed `DEC-*` IDs into `provenance.decisions_recorded` (with `checkBrief` failing on missing confirmed IDs).

#### Scenario: Grammar-safe cells, normalized gap routes, and confirmed-decision sync round-trip cleanly

- **WHEN** `DECISION.json` carries a pipe `A | B` in a cell, `route_kind: 'evidence'` with `route: 'evidence:interviews'`, a `verified` crux without owner/route, and newly confirmed `DEC-*` rows
- **THEN** `bsim brief --write` escapes cells, avoids double prefixes and verified no-owner noise, syncs `provenance.decisions_recorded` once under Provenance, and passes `checkBrief`

### Requirement: The decision pack renders one page and degrades explicitly

`bsim pack <runDir>`, `GET /bizsim/final?format=clean`, and the cockpit one-pager copy action SHALL share `src/shared/executive-brief-export.ts` (`one_pager|board_memo|full_pack` linked to `posture.output`), stripping HTML comments, 64-hex digests, and raw English enums while keeping a 4-item honest verification footer, refusing in-case `--out` paths, leaving on-disk `FINAL.md` untouched (`R-018`), and degrading gracefully on legacy/not-ready/cold-cache cases.

#### Scenario: Ready pack renders one page while invalid briefs, newlines, or in-case --out degrade or refuse

- **WHEN** `bsim pack` renders a valid brief, a legacy/not-ready/multi-line-scalar brief, or receives `--out` pointing inside the case (directly or via symlink)
- **THEN** valid briefs render cleanly in the case language, defective briefs degrade explicitly without injected headings, and in-case `--out` targets fail without writing

#### Scenario: Clean export route and copy button strip machine syntax, keep honest footer, and retain raw draft

- **WHEN** `GET /bizsim/final?format=clean` or the primary copy button runs on a ready case versus `schema < 9`, `not_ready`, or cold cache, or the user selects the secondary raw audit copy action
- **THEN** clean output strips HTML comments, 64-hex digests, and raw English enums while preserving the 4-item honest verification footer, legacy/not-ready/cold-cache falls back gracefully to raw `FINAL.md`, and the secondary action copies the raw audit draft without mutating disk

### Requirement: The brief writer commits all documents or none

`bsim brief --write` SHALL preflight `assessment/ASSESSMENT.md`, `deliverables/FINAL.md` (when present), and `assessment/DECISION.json` as existing writable regular files with no symlinked path component inside the case, and commit all updated documents together through staged temporary files. Any preflight or commit failure SHALL leave all three documents byte-identical with no temporary file left behind.

#### Scenario: Read-only FINAL or symlinked target leaves all three brief files unchanged

- **WHEN** `deliverables/FINAL.md` is read-only or any target/parent inside the case is a symlink during `bsim brief --write`
- **THEN** `--write` exits non-zero and `ASSESSMENT.md`, `FINAL.md`, and `DECISION.json` remain byte-identical
