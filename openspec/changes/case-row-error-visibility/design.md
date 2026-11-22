# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-197 | a run's `state.json` is truncated | the card looks like a normal unstarted case; Open fails with a raw path | `tests/contracts/cockpit-client.spec.mjs` :: `a malformed case row renders its error and does not offer a failing open` |

## Context

`readCase` in `cockpit/cases.mjs` catches the state read and returns the row with
`error`, but `CaseCard` renders only phase/readiness/session/pending. The card is
the last consumer of that field, so the failure has no visible state; the raw
message (absolute path plus parser text) is the only signal and only after a
failed Open.

## Goals / Non-Goals

Goals: an unreadable row renders a localized unreadable state and a hint; the raw
diagnostic is available but is not the primary signal; Open is disabled and the
open closure is guarded; readable/legacy/not-ready cards are unchanged.

Non-goals: a route or host row change, a repair action in the page, rewriting the
raw parser message, or a new case state.

## Decisions

1. **The error branch replaces the normal body.** When `row.error` is present the
   card renders the slug, the unreadable tag, the hint line, and a disabled Open;
   the raw message goes into the hint's `title` so it stays available without
   being the only text.
2. **Open is guarded twice.** The button is `disabled`, and the card's `open`
   closure checks the row error before calling `openSelected`, so a programmatic
   click cannot start an open that must fail.
3. **Two dictionary keys, both locales.** `cases.unreadable` (the tag) and
   `cases.unreadableHint` (the line) ship in `zh` and `en`; no literal copy and
   no raw parser text in the visible line.
4. **Rebuild the artifact.** `pnpm build:client` regenerates `client.js`; the
   `client-modules` guard proves freshness.

## Alternatives

- **Show the raw message as the card text** (lost): it carries the host absolute
  path and parser internals; a user needs "this case cannot be read", not a path.
- **Keep Open enabled and show the failure on click** (lost): that is the current
  bug; the card would advertise an action it knows will fail.
- **Drop the row from the list** (lost): the host deliberately degrades one bad
  bundle as a row; hiding it means the user cannot see that the case exists.

## Risks / Trade-offs

- A long raw message in the `title` is a hover-only detail; the visible line is
  generic by design, and the disabled Open tells the user the case needs a repair
  outside the page.
- The error row is sorted by `updatedAt` (null) like any other; no ordering change.

## Migration Plan

No migration. A readable case renders exactly as before.

## Open Questions

none: the card body, the guard, and the copy are decided here.
