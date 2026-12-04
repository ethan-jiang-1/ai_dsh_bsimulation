# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-528` | Modern run loses `run_schema_version` in `state.json` while `RUN_RECORD.md` keeps `11` | `bsim advance` downgrades to legacy version `0`, skipping gates & HITL checks | `tests/lib/case/compat.e2e.mjs :: advance fails record gate instead of downgrading to legacy when state omits run_schema_version` |
| `BUG-522` | Lead shell uses `ln`, `install`, `dd`, `node --input-type=module -e`, or lowercase `validate.md` | `checkPev` tamper scan misses mutation and returns pass | `tests/lib/gates/pev-contract.e2e.mjs :: checkPev catches ln install dd and node flag shell tampering on VALIDATE` |
| `BUG-530` | `bsim decide` or `feedback` note contains `\|` | `ledger.mjs::cell` produces `\\|` causing G11 extra column error | `tests/lib/gates/artifact-gates.spec.mjs :: appendDecision and appendFeedback preserve backslash-pipe sequences without corrupting G11 tables` |
| `BUG-532` | `FINAL.md` brief region omits `brief_digest` or has non-hex digest | `regionDigest` returns `null`, bypassed by `actual !== null` | `tests/lib/gates/artifact-gates.spec.mjs :: checkFinal rejects FINAL when region brief_digest is missing or non-hex` |
| `BUG-542` | PEV-C fails at `candidates` and Lead runs retry or follows `candidate/SKILL.md` steps 4–5 | `decide` refuses `candidates` phase and step 4 runs `--gate plan` before selection | `tests/lib/gates/comparison-round.e2e.mjs :: candidate_selection retry reconfirmation succeeds at candidates phase and candidate skill orders selection before plan gate` |

## Context

- Checked rejected: R-023, R-024, R-028 (run protocol, gate enforcement, and candidate SKILL alignment).

## Goals / Non-Goals

- Goal: Close all five protocol/gate enforcement gaps while preserving unversioned legacy compatibility and initial `reviewed` H1 confirmation boundary.
- Non-Goal: Open `bsim rerun` to `candidates` phase.

## Decisions

- Export `runSchemaVersion(runDir)` from `check.mjs` so `lifecycle.mjs::advance` uses the record-backed version and explicitly includes `'record'` when `state.json` omits `run_schema_version` under a declared record version.
- Use `declaredRecordVersion(runDir)` fallback in `agent-pack.mjs` so unsupported record versions (`v6`) cannot hide behind missing `state.run_schema_version`.
- Broaden `SHELL_MUTATE` in `pev.mjs` (`ln`, `install`, `dd`, `node` flags) and match `VALIDATE.md` case-insensitively in both `mutatingValidateToolCall` and `checkLeadValidateTampering`.
- Escape `\` -> `\\` before `|` -> `\|` in `ledger.mjs::cell`, matching `brief-render.mjs`.
- Drop `actual !== null` guard in `final.mjs` so missing/non-hex `brief_digest` (`null`) fails mismatch check whenever `!threw`.
- Permit `candidate_selection --option select` retry reconfirmation at `candidates` only when `comparisonSet(runDir)` already exists (`decisions.mjs`), and order `candidate_selection` before `--gate plan` in `candidate/SKILL.md`.

## Alternatives

- Promote to openspec/rejected/: no (bugs directly contradict existing `run/gates` and `run/protocol` specs)

## Risks / Trade-offs

- Low risk: unversioned legacy cases remain supported (`declaredRecordVersion === null`).

## Migration Plan

none
