# Design: workspace-entry

## Context

The host binds a session to a run (`workspace-session`), and the client already
opens a session on a DSH workspace. What is missing is the first step: a user
with no registered workspace, and a home that still assumes a run path.

## Goals / Non-Goals

- Goal: page → pick/confirm project → new review → run, with no dead end.
- Goal: keep D88's three-line statement and missing-input message intact.
- Non-goal: any new host route; the client uses `workspaces.create` (idempotent),
  `sessions.create`, and the enter route from the previous change.

## Decisions

1. **Onboarding reuses the DSH picker** (`directoryPicker.pick` native, `list`
   browse fallback) and registers through `workspaces.create`; cancel performs no
   write and no session.
2. **The workspace choice is a step, not a replacement.** D88 lives inside the
   new entry, above the fields, after the workspace chip shows the target.
3. **Home groups by human action** (needs-you / active / closed) and names the
   workspace per row; it never marks a latest run.
4. **The client always passes `?session=` to projection/final**, so the host
   resolves the run and the client never handles run paths.

## Alternatives

- Ask for the folder only inside the new form: rejected — returning users would
  re-pick per run, and the home would still have nothing to list.
- Let the page create a missing folder: rejected (FAQ 16: re-select, don't create).

## Risks / Trade-offs

- [Browse-only deployments] → the picker fallback is exercised by the page probe;
  cancel remains a no-write path.
- [A workspace with many runs] → the home lists them grouped; opening one is an
  explicit choice, never "latest".
