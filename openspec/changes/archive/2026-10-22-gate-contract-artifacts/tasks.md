# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/run.test.mjs`: a Basis row with a blank role/status/route
  fails; a `basis.json` item that is a string or misses a required field fails;
  a decision-critical `missing` row routed `needs ...` fails
- [x] 1.2 `tests/lib/run.test.mjs`: a conflict-register B-* id that is absent
  from `basis.json` fails (and a full JSON item passes)
- [x] 1.3 `tests/lib/scenario.test.mjs`: a base-only matrix without
  `no_alternative_reason` fails; with a reason it passes
- [x] 1.4 `tests/lib/scenario.test.mjs`: a missing Derived Metrics table, a row
  without a formula, or a row without a `B-*` ref fails

## 2. Implementation

- [x] 2.1 `src/lib/gates/basis.mjs`: required Markdown columns and values;
  `basis.json` item validation; id cross-check; status enum; decision-critical
  route rule
- [x] 2.2 `src/lib/gates/scenario.mjs`: `## Derived Metrics` table validation;
  base-only `no_alternative_reason`
- [x] 2.3 workspace templates `basis/BASIS.md`, `scenarios/SCENARIOS.md` and
  `NODES.md`: the new columns/table and the phase minimum

## 3. Docs and close

- [x] 3.1 `openspec/specs/{simulation-basis,scenario-model}/spec.md`: modified
  requirements + scenarios (delta applied at archive)
- [x] 3.2 `docs/spec-trace.md`: proof rows for the changed requirements
- [x] 3.3 `docs/design/30-simulation-method.md`: derived metrics and base-only
  reason; decisions D16/D17
- [x] 3.4 run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; archive and
  update the residual card to 2/3

## Delivery Record

- 外部行为: `bsim check --gate basis` now requires the eight Basis fields in
  both Markdown and `basis.json`, a matching id set, a known status, and a
  `human_now`/`hard_stop` route for decision-critical missing/conflicting rows;
  a conflict register is allowed as a human table but must be machine-complete.
  `bsim check --gate scenario` now requires a `## Derived Metrics` table with a
  formula and `B-*` input per row, and accepts a base-only matrix only with a
  `no_alternative_reason`.
- 影响面: `src/lib/gates/{basis,scenario}.mjs`, workspace templates
  `basis/BASIS.md` and `scenarios/SCENARIOS.md`, `workspace/NODES.md`,
  `presets/lead/skills/simulate/SKILL.md`, `docs/design/30`,
  `docs/spec-trace.md`, `docs/decisions.md` D16/D17,
  `tests/lib/{run,scenario,artifact-gates}.test.mjs`, `tests/helpers/run.mjs`.
- 实际跑了什么: `pnpm test` green 200/200; `pnpm verify` PASS (9 gates);
  `openspec validate 2026-10-22-gate-contract-artifacts --strict` valid.
  Live probes: `runs/sample-2 --gate basis` PASS; `runs/acme-ai-cost --gate
  basis` now FAILs on 11 decision-critical `missing` rows whose route is
  `needs ...`; `runs/acme-ai-cost --gate scenario` FAILs on the missing
  `## Derived Metrics` table and no `base` row. These are the intended
  exposures, not repaired product data.
- 未执行的检查: no model/Web page run; no live-run repair or re-run.

## Deviation Register

- red-first evidence: the tests were written with the implementation, so a
  standalone red run was not captured. Basis: the new assertions fail on the old
  gate by construction (two-column Markdown, opaque JSON, comment-free derived
  table). Landing: this record; the green suite proves the fixed behavior.
- live-run deviation: `runs/acme-ai-cost` is intentionally left red on basis
  and scenario. Basis: product data is not edited by a repo change; the run is at
  `reviewed` and the errors name the repair (route decision-critical gaps,
  add the derived table and a base row). Landing: the run's owner/card.
