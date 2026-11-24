# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-254` | a Basis row writes `Decision_Critical`, `Constraint`, or `Base` | the gate validates only `status`, so the variant neither errors nor triggers the decision-critical/frame rules | `tests/lib/gates/artifact-gates.spec.mjs :: basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules` |
| `BUG-255` | `role: bp_number` with a resolvable `frame_ref: FC-1` | the gate resolves the ref and passes; the spec's "other roles SHALL leave it empty" is unimplemented | `tests/lib/gates/frame-binding.spec.mjs :: a non-frame role with a resolvable frame_ref fails the basis gate` |

## Context

`checkBasis` runs one required-column loop over the Markdown table and one item loop over `basis.json`. Both call `checkRoute` (exact match on `materiality === 'decision_critical'`) and `checkFrameRef` (exact match on `FRAME_ROLES.includes(role)`), so an unvalidated spelling is a fail-open: it is not "illegal" to anyone and it does not match either rule.

## Goals / Non-Goals

- Goals: close `role`/`materiality`/`use_mode` as enums on both views; scope `frame_ref` to the frame roles.
- Non-Goals: no new column, no change to `status`/routing, no scaffold change.

## Decisions

- One `checkEnums(errors, label, role, materiality, useMode)` called from both loops keeps the two views from drifting.
- Enum checking skips an empty value: the required-column rule already reports a missing field, and a second message would be noise.
- `checkFrameRef` rejects a non-frame role's non-empty `frame_ref` *before* resolving it: the row is wrong regardless of whether the id exists, and one error names the actual defect.

## Alternatives

- Case-insensitive matching (`role.toLowerCase() === 'constraint'`): rejected — it would accept `CONSTRAINT` as legal and change the declared artifact contract instead of enforcing it.
- Validating enums only on the JSON view: rejected — the Markdown table is the human-readable view a human edits, and the two views must agree.

## Risks / Trade-offs

- A hand-authored Basis that used a variant spelling now fails the gate; that is the contract the spec already states, and the error names the field and value.

## Migration Plan

- None: scaffolded rows already use the legal enums.
