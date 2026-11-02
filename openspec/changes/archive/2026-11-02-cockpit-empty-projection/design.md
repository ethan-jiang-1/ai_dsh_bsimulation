# Design

## Context

The cockpit's three panels read `/bizsim/projection`. The client asks with
`?session=<id>` because it must not know run paths; the host rewrites that to
`?run=<path>` when the session has a bound run. When it does not, the URL keeps
`?session=`, `runFrom()` reads no `run`, and the route answered
`404 { error: 'run bundle not found' }` — the same body it uses for a path that is
not a run. The client then rendered `brief.error + ': ' + error.message`, where
`error.message` was `projection HTTP 404`.

So the panel could not tell "nothing here yet" from "broken", and it printed the
transport detail either way.

## Goals / Non-Goals

Goals: the first screen of a new session reads as empty with a next step; a real
failure reads as a sentence; the two 404s are distinguishable on the wire.

Non-goals: creating or binding cases, changing the projection payload, adding a
creation route, or redesigning the panels.

## Decisions

### D-A The refusal carries a code, not just prose

`{ code: 'no-run' }` (nothing bound), `{ code: 'not-a-run' }` (the named path is not
a run), `{ code: 'no-final' }` (the case exists, no FINAL yet). The existing
`error` string stays for logs and for an older client that only reads it. A client
that predates this change ignores the new member, which is why it is additive.

### D-B The client classifies once, in a pure function

`projectionState(view)` returns `ready | loading | no-case | error`. It is pure and
exported, so the contract is testable by name instead of by scraping rendered
text; the three panels call it and differ only in the copy they show. Keeping the
branch in one function is what stops the next panel from inventing a fourth
treatment.

### D-C The panel never shows the status

`no-case` renders the neutral state box with the next step. `error` renders the
retry sentence. The status code and the server's `error` string remain on the
`failure` object for diagnosis (a future "details" affordance or a console log),
but no renderer reads them into copy.

### D-D The empty state does not add a creation route

The copy names the two existing paths (open from Cases, or start a review). Putting
a create button inside the panel would create a second creation entry, which D83
and the entry work forbid.

## Alternatives

- **Fix only the client: treat every 404 as empty.** Would hide a genuinely broken
  case behind "no case yet". Rejected: the host must say which refusal it is.
- **Fix only the host.** The status string would still reach the panel. Rejected.
- **Return 200 with an empty projection.** Makes every consumer handle a null run
  shape, and conflates "no case" with "a case whose projection failed to build".
  Rejected in favour of a distinguishable refusal.
- **A toast instead of a panel state.** The panel is the surface the user is
  looking at; a toast would leave an empty panel behind it. Rejected.

## Risks / Trade-offs

- An older cached client shows the old error box until the profile restarts. The
  bundle is reinstalled with the profile; no data changes.
- Code values are a wire contract now. Adding one later is additive; changing one
  is a breaking change to a client that reads it, so the names are deliberately
  boring (`no-run`, `not-a-run`, `no-final`).

## Migration Plan

1. Host and client ship together in the bundle; no version skew to manage.
2. A run that already works is unaffected: the bound path still resolves before
   the classification runs.
3. No data, schema, or digest change.
