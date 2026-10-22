# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/calc.test.mjs`: four formulas compute their expected value;
  a missing/extra/non-finite parameter throws; decimals/units are declared.
- [x] 1.2 `tests/cli/calc.test.mjs`: `bsim calc` writes `model.json` outputs and
  never writes `state.json`.
- [x] 1.3 `tests/lib/scenario.test.mjs`: an unknown `formula_ref`, missing
  input, non-numeric `B-*`, and Markdown/JSON output mismatch fail; a valid row
  passes; a legacy run keeps the old check.

## 2. Implementation

- [x] 2.1 `state.mjs`: v6.
- [x] 2.2 `src/lib/calc.mjs`: registry + `computeMetric`.
- [x] 2.3 `gates/scenario.mjs`: v6 `formula_ref`/model computation and compare.
- [x] 2.4 `commands/calc.mjs` + `cli.mjs`: `bsim calc`.
- [x] 2.5 Templates: `SCENARIOS.md` formula_ref column; `model.json` derived.
- [x] 2.6 Test helper/scenario fixture.

## 3. Docs

- [x] 3.1 `docs/design/30`/`50`, `docs/guides/61`, `workspace/AGENTS.md`,
  `workspace/NODES.md`, `docs/decisions.md` (D24).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: a v6 Derived Metrics row names a closed `formula_ref` and a
  `scenarios/model.json` entry; `bsim calc` computes the outputs; the scenario
  gate recomputes from `B-*` values and compares JSON/Markdown output and unit;
  unknown ref/missing/non-numeric input/output mismatch fail.
- 影响面: `calc.mjs` (new), `gates/scenario.mjs`, `state.mjs` (v6),
  `commands/calc.mjs`, templates, skills, docs, tests. v0–v5 runs keep the old
  formula-string check; no migration.
- 实际跑了什么: `pnpm test` — 258 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; calc unit + CLI tests and the scenario negatives.
- 未执行的检查: no real BP/model run; no host tool (the CLI is the carrier); the
  numeric parsing is unit-blind by design.

## Deviation Register

- `calc.revenue.v1` is `customers * arpu` (two parameters), not the card’s
  three-parameter retention example. The retention parameter waits for a real
  BP; four formulas remain the v1 set.
- The calculator writes an artifact (`scenarios/model.json`), never `state.json`;
  that is the existing `bsim` artifact-writer pattern, not a second state store.
- The fixture uses `calc.runway.v1` with the single B-001 value twice; a real BP
  supplies distinct inputs.
