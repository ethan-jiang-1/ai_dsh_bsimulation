# Design: brief-pack-and-structure-gate-integrity

## Context

`renderDecisionPack` silently dropped all panel verdicts due to a local `const text` shadowing module `text()`, missed `brief.provenance.brief_digest`, dropped integer `ask.recommended = 0`, and never looked under `candidates/<id>/pev/c`. Meanwhile `brief-core.mjs` / `brief-render.mjs` rejected numeric `threshold` values on long runs, coerced numeric `0` to `not computed`, and failed to bounds-check integer `ask.recommended`. Finally, `gates/structure.mjs::v8Required` only inspected `state.active_candidate` instead of `comparisonSet(runDir)`.

## Goals / Non-Goals

- **Goals:**
  - Fix shadowed `text` locals, `provenance.brief_digest` lookup, integer `ask.recommended` resolution, and per-candidate `candidates/<id>/pev/c` validation appendix rendering in `pack.mjs`.
  - Support finite numeric `threshold` (including `0`) in `brief-core.mjs` and `brief-render.mjs` and enforce `0 <= ask.recommended < options.length` in `brief-core.mjs`.
  - Align `gates/structure.mjs::v8Required` with `gates/plan.mjs` and `gates/pev.mjs` via `comparisonSet(runDir)`.
- **Non-Goals:**
  - Modifying legacy schema-10 `CURRENT.md` `language` checks (`BUG-364`, Cluster C8).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-415` | Valid panel verdict JSON, `provenance.brief_digest`, integer `ask.recommended = 0` | Panel dropped via shadowed `text()`, wrong digest, `0` rendered as `未提供` | `tests/lib/delivery/pack.e2e.mjs :: renderDecisionPack renders panel verdicts, provenance brief_digest, and integer ask.recommended` |
| `BUG-416` | Numeric `change[].threshold` (`0`, `850`) or OOB integer `ask.recommended` (`-1`, `99`) | `0` rendered as `not computed`, numeric rejected on stress/decision, OOB accepted | `tests/lib/gates/brief.e2e.mjs :: brief validation and renderer preserve numeric threshold including zero and reject out-of-bounds integer ask.recommended` |
| `BUG-423` | 2–3 candidate comparison set (`active_candidate = null`) in `structure` and `pack` | `structure` skipped `PLAN.md`/`pev/c`; `pack` missed `candidates/<id>/pev/c` | `tests/lib/gates/artifact-gates.spec.mjs :: structure gate requires PLAN.md and pev/c for multi-candidate comparison sets and renderDecisionPack includes candidate pev/c verdicts` |

1. **`pack.mjs::validationAppendix`**: Enumerates `pev/a`, legacy `pev/c`, and every safe-named candidate directory `candidates/<id>/pev/c` (sorted), emitting one line per lane with a valid `validation_verdict` (`- <iter> (<laneDir>): <verdict>`), preserving both `pev/a` and every candidate's `pev/c` without overwriting earlier lanes.
2. **`pack.mjs::recommendedLabel`**: Resolves in-bounds integer `ask.recommended` to `ask.options[rec].label` (falling back to `String(rec)` if label missing), otherwise string `text(rec, c.notProvided)`.
3. **`gates/structure.mjs::structureCandidates`**: Uses `comparisonSet(runDir)` when `(state.comparison_round ?? 0) >= 1` and non-empty, else `[state.active_candidate]` if set — identical to `gates/plan.mjs::planSubjects`.

## Alternatives

- **Rendering only a single "best" lane in `validationAppendix`:** Rejected because a 2- or 3-candidate comparison set has multiple peer PEV-C lanes (`candidates/C1/pev/c`, `candidates/C2/pev/c`) and picking one would hide the others' verdicts.

## Risks / Trade-offs

- None; legacy `pev/c` cases continue rendering identically while modern `candidates/<id>/pev/c` cases finally display their real PEV-C results.
