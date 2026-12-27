# EVIDENCE — citation, settlement, sensitivity

- Every material claim cites `B-*`, `D-*`, or a named evidence file.
- Every `B-*` `source_ref` is a `SRC-*` from `basis/sources.json`; fill the
  `## Sources` and `## Coverage` tables. A `restricted` source blocks web for the
  whole run; a `secret` source must not enter the case.
- No default numbers; a missing input is a visible gap.
- ASSESSMENT and each candidate `PLAN.md` name `source_iteration` and
  `source_basis_digest`; PEV-A names the same, PEV-C names `plan_digest`. When
  `comparison_round >= 1`, the PEV gate checks every member in
  the confirmed comparison set (and leaves `active_candidate` null for multi-member
  sets); only legacy single-candidate runs check `active_candidate` alone.
- A D-* row has status (`draft|accepted|revised|rejected`), reviewer, and plan
  effect; accepted/revised cite a `DEC-*`/`human:<name>` reviewer and at least
  one `evidence_ready` `SRC-*`. Only settled D-IDs support a conclusion.
- FINAL carries `outcome_kind` matching H2 and a source-map table; key judgments
  and the source map cite only settled D-IDs. FINAL may be written from
  `reviewed` once H2 exists.
- Scenario outputs declare closed formulas (`calc.*.v1` in `scenarios/model.json`
  for `what-if`, or `cf.*.v1` in `scenarios/timeseries.json` for
  `multi-period-cashflow`) grounded in `B-*` rows; run `bsim calc` and never
  hand-write computed outputs. The scenario gate recomputes and checks parity.
- Public research is opt-in and exact-URL: a human-approved `research/plan.json`
  bounds `web_fetch`; `web_search` is denied; a result enters the source ledger
  as `reference_only` and `research accept` (with a `DEC-*`) makes it
  `evidence_ready`.
- Panel verdicts are evidence, not a vote. Preserve dissent.
- A read-only `BizSim Cockpit` tab may be open; it reads the host projection of
  this case. Do not use it as a write surface or a second answer path.
- Validator does not read `EXECUTE.md` reasoning.
