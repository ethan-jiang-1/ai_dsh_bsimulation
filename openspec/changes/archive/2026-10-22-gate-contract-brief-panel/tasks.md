# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/artifact-gates.test.mjs`: a FINAL whose human row has no
  `DEC-*`, or cites a `DEC-*` absent from the ledger, fails; a valid `DEC-001`
  passes
- [x] 1.2 `tests/lib/artifact-gates.test.mjs`: an empty `## Open gaps` body fails
- [x] 1.3 `tests/lib/artifact-gates.test.mjs`: a brief with no `B-*` or no
  scenario reference fails; a brief naming both passes

## 2. Implementation

- [x] 2.1 `src/lib/gates/final.mjs`: extract `DEC-*` from the human row, require
  it in the ledger; require non-empty open gaps
- [x] 2.2 `src/lib/gates/panel.mjs`: require one `B-*` and one scenario input in
  the brief

## 3. Docs and close

- [x] 3.1 `openspec/specs/{decision-brief,expert-panel}/spec.md`: modified
  requirements + scenarios (delta applied at archive)
- [x] 3.2 `docs/spec-trace.md`: proof rows for the changed requirements
- [x] 3.3 update the deliver/simulate skill notes; run `pnpm verify`,
  `pnpm test`, `pnpm openspec:check`
- [x] 3.4 archive and close the residual card (all 3 changes)

## Delivery Record

- 外部行为: the final gate now requires a `DEC-*` reference in the
  `## Human decision record` that exists in `decisions/DECISIONS.md`, and a
  non-empty `## Open gaps` body. The panel gate now requires the brief to name
  at least one `B-*` and one scenario input (`S-*` or base/upside/downside).
- 影响面: `src/lib/gates/{final,panel}.mjs`,
  `openspec/specs/{decision-brief,expert-panel}/spec.md`,
  `docs/spec-trace.md`, `docs/decisions.md` D18,
  `presets/lead/skills/{deliver,simulate}/SKILL.md`,
  `tests/lib/artifact-gates.test.mjs`, `tests/helpers/run.mjs`.
- 实际跑了什么: `pnpm test` green 202/202; `openspec validate
  2026-10-22-gate-contract-brief-panel --strict` valid; live
  `runs/acme-ai-cost --gate panel` PASSes the new brief freeze check (the
  brief names B-* and base/upside/downside).
- 未执行的检查: no model/Web page run; no historical FINAL repair.

## Deviation Register

- red-first evidence: the tests were written with the implementation, so a
  standalone red run was not captured. Basis: the new assertions fail on the old
  gate by construction (empty human body accepted, brief text without refs
  accepted). Landing: this record; the green suite proves the fixed behavior.
- historical FINAL: no live FINAL was repaired; `sample-1` is historical and
  already fails structure. Landing: its owner if it ever becomes current.
