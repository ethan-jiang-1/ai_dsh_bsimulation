# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-739 | `provenance.source_basis_digest: null` on a case whose `state.basis_digest` is a 64-hex string | the `brief` gate passes and the phase can advance on a stale brief | `tests/lib/gates/gates.spec.ts :: checkBrief rejects null provenance.source_basis_digest when state.basis_digest is frozen` |

## Context

- Deterministic software plane: `validateProvenance` (`src/lib/brief-core.ts`) is shared by the brief gate (`brief-readiness`), the renderer preflight, and `bsim pack`; `state.basis_digest` is written by the basis freeze.
- The gate compares the rendered region digest too, so the regression re-renders the region before asserting the provenance rule, otherwise the region error would mask it.
- Checked rejected: none new (`run/protocol` already states the freeze; `R-025` covers structured read errors).

## Goals / Non-Goals

- Goals:
  - One predicate: when the state declares a string digest, the brief must declare the same one; `null` is a mismatch.
  - Keep the pre-freeze case (`state.basis_digest` null/absent) and the stateless call (`state` omitted) exactly as before.
- Non-Goals:
  - Re-rendering briefs, changing digest inputs, or adding a second freshness rule.

## Decisions

1. **Compare unconditionally against a string `state.basis_digest`**, with a message that distinguishes `null` from a wrong value (`null does not match state <hex>`).
2. **A `null` state digest keeps `null` acceptable**: `null !== null` is false, so the pre-freeze case still passes with no branch.
3. **The fixture helper (`syncEvidenceHeaders`) keeps an authored brief in step with a frozen case**, because the fixtures freeze the digest after authoring; that is what a real author does by re-rendering, and it keeps the failure surface at the rule under test.

## Alternatives

- Reject `null` unconditionally: rejected — before the freeze there is no digest to match, and many early-phase briefs legitimately carry `null`.
- Warn instead of failing: rejected — the gate's job is a verdict, and a stale brief is exactly what the freshness rule exists to stop.
- Promote to openspec/rejected/: no (no new route)

## Risks / Trade-offs

- A brief authored before the freeze and never re-rendered now fails the gate until re-rendered; that is the intended direction and the message names the field.
- The fixture helper mutation means a future test cannot silently author a mismatched brief; it would need to write the brief by hand.

## Migration Plan

none: existing frozen cases with a matching digest keep passing; a null digest was a bypass and now fails.

## Open Questions

none
