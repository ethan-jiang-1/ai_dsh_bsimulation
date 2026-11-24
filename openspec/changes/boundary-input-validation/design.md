# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-262` | a POST with `pace: warp` or `v: 2` | normalized to `auto`/`1` and written with 200 | `tests/lib/run/run-settings.spec.mjs :: a POST carrying an unknown enum value is refused and leaves the file unchanged` |
| `BUG-273` | `assertContainedPath(root, 42)` or a `\0` string | coerced, then fails at the fs layer | `tests/lib/run/paths.spec.mjs :: assertContainedPath rejects a non-string and a NUL-bearing target` |

## Context

`writeRunSettings` called `validateRunSettingsInput`, which only enforced the custom-text rule; `normalizeRunSettings` silently defaulted unknown enums. `assertContainedPath` stringified its target.

## Goals / Non-Goals

- Goals: refuse out-of-contract values at the boundary, naming the field; keep legal input byte-identical.
- Non-Goals: the GET path, the custom-text rule, the G17/G18 messages.

## Decisions

- Validation lives in `validateRunSettingsInput` (the function `writeRunSettings` already calls) so the route, the CLI, and tests share one gate; the error carries `code`/`field` for the route's 400 body.
- `assertContainedPath` rejects a non-string or NUL target with the existing `G17` rule id, so callers classify it like any containment failure.

## Alternatives

- A separate strict schema validator: rejected — the existing validate function is the single boundary and already throws `RunSettingsError`.
- Coercing numbers in `assertContainedPath`: rejected — that is the bug.

## Risks / Trade-offs

- A client that posted an unknown value now gets a 400 instead of a silent default; that is the contract.

## Migration Plan

- None.
