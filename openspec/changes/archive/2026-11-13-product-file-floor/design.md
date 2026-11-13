# Design

## Context

`coverage-baseline.json` v1 held a path list; a known file passed with any
coverage number. `src/client/**` was measured by `test:coverage:client` but no
gate read the report. Two identical host coverage runs were compared: line-set
difference 2, branch-set difference 223, total branch difference ~0.15pp. The
first attempt at per-file percentage floors (observed − 5) failed on the next
run: basis 82.02 vs 84, structure 90 vs 91, trace 91.2 vs 92 — a 1–2pp swing was
enough. Percentages are the wrong unit; line counts are stable.

## Goals / Non-Goals

**Goals.** Every product file has an absolute uncovered-line ledger; a test
deletion that uncovers lines fails naming them; the client half enters the same
gate; total branch pressure stays; exemptions are named with a reason and a
removal condition.

**Non-Goals.** Per-file percentage floors; a branch ledger; lowering the host
branch floor; 100% for every file (UI debt would red 18 client files at once).

## Decisions

**D1. The ledger counts uncovered lines.** `maxUncovered` per file, set from the
observed count plus an allowance. The gate parses `DA:line,0` and compares
counts, printing the first eight offending lines. A percentage is only reported.

**D2. Allowance 2 host / 5 client.** The measured line-set jitter is 2; the
client (18 modules, more async/UI paths) gets 5. The allowance is part of the
baseline, not a magic number in the gate.

**D3. Total branch floors stay.** Host 85.5 (current ~85.9, noise ~0.15pp) and
client 66 (current 68.22) catch branch-only decay; the per-file ledger catches
line loss. Neither replaces the other.

**D4. `--update` only ratchets the ledger down.** `maxUncovered = min(previous,
observed + allowance)`. It records new files (with their observed gaps) and
never raises an existing entry; a review sees the diff. An exemption is
`{ reason, remove }`, and a file cannot be both exempt and measured.

**D5. The client scope is the same gate, different lcov.** `--client` uses
`lcov-client.info`, the `clientModules` list, and the client allowance/floor.
`posttest:coverage:client` runs it; the keyless CI job runs
`test:coverage:client` beside the host coverage.

**D6. New files are reviewed gaps.** A file absent from the ledger with
uncovered lines fails with "run --update and review"; a fully covered new file
passes. This is deliberately not a silent new-file percentage.

**D7. Exemptions are for external execution, not for debt.** Each needs a reason
and a `TODO(owner)` removal; none is used today, and `client.js` stays outside
the scope as a generated artifact.

## Alternatives

- **Per-file percentages (the first attempt).** Measured flaky: the next run
  failed three files by 1–2pp; rejected.
- **Branch ledger.** 223 entries flipped between identical runs; rejected.
- **Per-file 100% (DSH's form).** The UI debt is real and large; a 100% gate
  would red the tree and be disabled. The ledger records the debt first.
- **Exemptions only.** Leaves the 83 known files invisible; rejected.
- **A separate client gate with its own report only.** The number was already
  reported and ignored; rejected.

## Risks / Trade-offs

- **`--update` can launder a regression.** It only lowers the ledger, but a
  careless update could record a new gap; the diff is the review, and a branch
  ledger is not available to compare.
- **Branch-only regressions.** The per-file ledger cannot see a branch-only
  loss; the total floor catches large ones, not small ones. Recorded as a known
  limit, not a claim of full branch accounting.
- **Allowance hides 2 (5) lines.** That is the measured jitter; a bigger loss
  fails. The number is in the baseline, not hidden in code.
- **Client run cost.** CI pays one extra suite run (~35s) for a number that is
  now gated; accepted.

## Migration Plan

1. The gate, tests, and baseline v3 land together; `--update` records 87 + 18.
2. Wire `posttest:coverage:client` and the CI step.
3. Docs describe the ledger and the two scopes.
4. Rollback restores v1; no product state.
