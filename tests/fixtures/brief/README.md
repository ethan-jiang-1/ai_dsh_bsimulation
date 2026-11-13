# Brief corpus

The negative corpus for the v9 `brief` gate. Each file is a whole
`assessment/DECISION.json`; the gate names the first failing field.

- `valid.json` — the positive shape: one call, one verified crux, one owned
  critical gap, a dissent and a red-team kill criterion, the instrument block,
  and the ask. All three run types accept it.
- `hollow.json` — the four §1 probes at the brief level: a `Cited B-001.` body
  and a cell equal to its column name (`unit: "unit"`). The gate fails with a
  placeholder, never a readiness word.
- `circular.json` — the B-018 failure: an `evidence` route names the candidate
  decision (`candidate:C1`). The gate rejects it.

The four probes themselves (`assessment`, `panel`, `scenario`, `final` on a
hollow copy of `runs/sample-3`) are reproduced by the existing artifact
gates in `tests/lib/gates/artifact-gates.spec.mjs`; this corpus is the brief-level
fixture the `brief` gate reads. `runs/sample-1` is the legacy fixture and is not
rewritten.
