## MODIFIED Requirements

### Requirement: The cockpit reads one host projection

The cockpit SHALL read one host projection route, poll it on a bounded interval, and
serve both the sidebar and the full view from one store. A response SHALL apply only to
the request that produced it: a stale response SHALL NOT overwrite a newer one, and a
`no-run` refusal SHALL clear the previous projection data so the panel renders the
no-case state instead of the last case. The process, cases, and settings surfaces SHALL
share the same latest-wins/generation controller, so a late failure keeps the last good
value and a reset drops in-flight responses.

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view read the same snapshot with one fetch

#### Scenario: A late response

- **WHEN** an older projection request resolves after a newer one for the same key
- **THEN** the store keeps the newer snapshot

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed v9 run with a rendered brief
- **THEN** it returns the run, readiness, the parsed brief, the ask, and the FINAL
  path/existence

#### Scenario: A non-run path

- **WHEN** the resolved run is not a run bundle
- **THEN** the projection reports an error instead of scanning for one

#### Scenario: A read leaves the bundle unchanged

- **WHEN** a projection is produced
- **THEN** no file under the run is written

#### Scenario: A v9 run before the brief

- **WHEN** the projection reads a v9 run with no `assessment/DECISION.json`
- **THEN** `readiness.state` is `not_ready` and `missing[]` names `brief`, never
  `legacy`

#### Scenario: A half-written brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** the projection returns a degraded shape with `brief: null` and
  `errors[]`, not a 500

#### Scenario: A v8 run

- **WHEN** the run has `run_schema_version` below 9
- **THEN** the projection carries `legacy` and no parsed brief

#### Scenario: A no-case refusal clears stale data

- **WHEN** a session that previously projected a case answers `no-run`
- **THEN** the store drops the previous data and the panel renders the no-case state

#### Scenario: A late failure keeps the last good value

- **WHEN** a refresh resolves after a later successful request for the same surface
- **THEN** the older failure is ignored and the surface keeps the newer value, on
  `useProjection`, `useProcess`, `useCases`, and `useSettings` alike

#### Scenario: A reset drops in-flight responses

- **WHEN** the store or settings cache is reset while a request is in flight
- **THEN** the in-flight response does not write the entry the reset cleared, and a
  new subscription starts empty

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register a `BizSim Cockpit` guide entry on the right-sidebar Start page, and picking it SHALL open the existing cockpit tab. Each BizSim tab chip SHALL show the 16px product mark plus the localized label from the `bizsim` dictionary (`BizSim`, `案件`/`Cases`, `过程`/`Process`, `新建推演`/`New`), never a literal. At `reviewed`, the projection SHALL report `review_route` until that decision is recorded, then `candidate_disposition`. The pending HITL SHALL follow the decision ledger's phase table, not a private copy.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists a BizSim Cockpit capsule

#### Scenario: Picking the capsule

- **WHEN** a user picks BizSim Cockpit
- **THEN** the read-only cockpit tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and the Cases tab is open
- **THEN** its chip shows the 16px mark and `案件`, not an English literal

#### Scenario: The process chip

- **WHEN** the active locale is `zh` and the Process tab is open
- **THEN** its chip shows the 16px mark and `过程`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

#### Scenario: The pending HITL matches the decision ledger phases

- **WHEN** a run is at `basis` with no `basis_authorize`, or at `reviewed` with a
  `candidates` review route and no `candidate_selection`
- **THEN** the pending HITL is `basis_authorize` at `basis` and
  `candidate_selection` at `reviewed`, matching `DECISION_PHASES` and
  `DECISION_OPTIONS` from the ledger, not `framed`/`candidates`

### Requirement: The cockpit projects a bounded process document

The cockpit SHALL project a bounded process document through the same `/bizsim/projection` route when the request sets `detail=process`. It SHALL return the eight phase states, gate results, the three panel verdicts with dissent, the PEV verdict and finding counts, the HITL records with owner, and the check history; read only known files; write nothing; omit long prose; and flag truncation instead of failing. Every Markdown table and the `validation_verdict` SHALL be read through the artifact grammar (`document.mjs`/`md.mjs`/`decisions.mjs`), never by hand-rolled pipe-splitting or raw verdict regexes, so `human_review_required` SHALL NOT be truncated.

#### Scenario: A reviewed run

- **WHEN** the projection is requested with `detail=process` for a reviewed run
- **THEN** it returns the phase rail, the gate result, three lens verdicts, the PEV summary, the HITL records, and the check history

#### Scenario: A skipped finalize path

- **WHEN** a run closes on the finalize route without candidates
- **THEN** the candidate and validated phases are `skipped`, not `failed`

#### Scenario: Bounded

- **WHEN** the bundle carries more checks, verdicts, or PEV directories than the bound
- **THEN** the document is truncated and says so in `truncated`

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the process document is read twice
- **THEN** the run files are byte-identical

#### Scenario: A full validation verdict is not truncated

- **WHEN** the latest `VALIDATE.md` records `validation_verdict: human_review_required`
- **THEN** the projection and the process document both report `human_review_required`,
  never a truncated `human`

#### Scenario: A malformed table is an error row, not a throw

- **WHEN** a `logs/checks.md`, `decisions/DECISIONS.md`, or `VALIDATE.md` table is
  grammatically malformed
- **THEN** the read-only adapter records a `GrammarError` in `errors[]` and keeps the
  document non-throwing, while the product gates stay fail-closed

### Requirement: The FINAL read route serves a regular file inside the case

The host SHALL serve `/bizsim/final?run=<run>` as a read-only GET. It SHALL answer 405 for
any other method, and it SHALL serve `deliverables/FINAL.md` only when it is a regular file
inside the case: a symlink, a directory, or a special file SHALL be refused with a readable
code rather than read or followed. The containment SHALL be the shared `assertContainedPath`
check, so a symlinked parent directory SHALL be refused exactly like a symlinked leaf.

#### Scenario: A normal FINAL

- **WHEN** the case holds a regular `deliverables/FINAL.md` and a GET arrives
- **THEN** the route answers 200 with the markdown body

#### Scenario: A symlinked FINAL

- **WHEN** `deliverables/FINAL.md` is a symlink to a file outside the case
- **THEN** the route refuses without reading the target and the outside content is not served

#### Scenario: A symlinked parent directory

- **WHEN** the `deliverables/` directory is a symlink pointing outside the case and
  `deliverables/FINAL.md` is a regular file through it
- **THEN** the route refuses with `code: symlink-final` and serves no outside content

#### Scenario: A non-GET method

- **WHEN** the route receives POST or HEAD
- **THEN** it answers 405 and serves no body
