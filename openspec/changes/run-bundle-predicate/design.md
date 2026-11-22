# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-202 | a directory carries `state.json` but no `RUN_RECORD.md` | the host binds it, the cockpit refuses it; a stray `state.json` reads as legacy-cwd-is-run | `tests/lib/host/host-workspace.spec.mjs` :: `the host and the cockpit agree on what a run bundle is` |

## Context

The spec's refusal rule defines a run bundle by `state.json` at the root, because
it only needs to know "do not create a nested run set here". The projection needs
`RUN_RECORD.md` to render the identity; the host adopted the refusal rule for
*binding*, where the renderable concept is the right one. `bsim init` is atomic
(staging → rename), so a state-only directory is a tampered/hand-made bundle, not
a product state.

## Goals / Non-Goals

Goals: one `isRenderableRun` owner; host binding and cockpit rendering use it; the
host's one-file predicate is gone; a complete run still binds.

Non-goals: changing the refusal rule, the G17/G18 readers, or any route.

## Decisions

1. **Two concepts, one of them named.** `lib/read.mjs` exports
   `isRenderableRun(runDir)`: `caseFiles` exists for `state.json` and
   `RUN_RECORD.md`, with containment failures answering false (a tampered bundle
   is not bindable). The refusal rule stays inline in `lib/workspace.mjs` /
   `lib/paths.mjs` with its `state.json` probe, matching the spec's parenthetical.
2. **The host and the projection both delegate.** `cockpit/projection.mjs` keeps
   `isRunDir` as a re-export of the same function (its consumers: routes and
   cases); `host/workspace.mjs` imports it and drops its local duplicate.
3. **The host fixture becomes a real run.** `tests/lib/host/host-workspace.spec.mjs`'s
   `run()` helper writes both files; the tests were exercising a bundle the product
   never creates.
4. **No route or message change.** `enterSession` still returns `{error}` for a
   non-run; the message may now name the missing record instead of binding.

## Alternatives

- **Require both files in the refusal rule too** (lost): that would weaken the
  protected-root refusal for a tampered run set, contradicting the spec.
- **Make the projection render a state-only bundle** (lost): it cannot render the
  identity without `RUN_RECORD.md`; the page would have to invent one.
- **Leave the host lenient and let the page fail** (lost): that is the bug.

## Risks / Trade-offs

- A state-only directory is now refused at bind time instead of failing later in
  the page; the error names the missing record.
- The host's `legacy-cwd-is-run` check no longer fires for a stray `state.json`;
  that is the intended narrowing (a stray file is not a run).

## Migration Plan

No migration. A complete run behaves identically.

## Open Questions

none: the owner, the delegate sites, and the refusal boundary are decided here.
