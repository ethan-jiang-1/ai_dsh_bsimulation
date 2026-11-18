# Design

## Context

`useCases` fetches when `[key, refresh]` change: a workspace-list notification bumps an
internal `version` state but not the fetch effect, so rows under the same paths go stale.
`Cases` renders `if (view.error)` before the row list, although the hook kept
`rows: current.rows`. `settings.mjs` guards the read *success* with `writeSeq` but not the
read *failure*, and a failed user save leaves `localeWanted` set with no retry scheduled
(the locale retry only exists on the locale write's own failure path).

## Goals / Non-Goals

- Goal: a list revision and a failed refresh both end on the newest good face.
- Goal: a saved form survives a stale read; a pending locale still lands after a failed save.
- Non-goal: change the routes, the settings schema, or the retry caps.
- Non-goal: re-render the home on every unrelated workspace mutation (the revision is the
  list's own notify).

## Decisions

1. **`version` joins the fetch deps.** The subscription already increments it; the effect
   then refetches on a list revision, keeping the path-keyed abort behavior.
2. **The error page needs an empty home.** With rows, the render keeps the groups and adds
   an error note with the existing retry; only a home with no rows becomes the error page.
3. **A failed save reschedules the handoff.** The save's catch calls
   `scheduleLocaleRetry` when `localeWanted` exists and the save did not carry it; the
   existing 500/1000 ms retries and the 2-attempt cap apply, so a persistently failing
   route stops after two tries.
4. **The read catch respects `writeSeq`.** A failure from a read the save superseded is
   ignored; the success branch already does the same.

## Alternatives

- **Include `version` in the fetch key.** Equivalent; a separate dep is clearer.
- **Render the error note only in the header.** Rejected: the list is the page's content;
  the note belongs next to the rows it could not refresh.
- **Retry the locale immediately after the failed save.** Rejected: the save just failed;
  the delayed retry follows the existing budget.

## Risks / Trade-offs

- A list notification that changes nothing still refetches once (the service notifies on
  its own writes only); the route is read-only and cheap.
- A failed refresh note and a stale-looking row can coexist; the note names the failure and
  offers retry, which is the contract.
- The bundle ships; the fix requires `pnpm build:client`.

## Migration Plan

No migration. Land the four regressions red, change the two stores and the Cases render,
rebuild the bundle, run the lanes, re-cut, and archive with the cards.
