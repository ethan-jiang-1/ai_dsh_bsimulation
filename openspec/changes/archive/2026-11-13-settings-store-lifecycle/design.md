# Design

## Context

The store is a module-level cache keyed by workspace. It has one GET on first
subscribe, a `saveSettings` POST, and a locale sync that used to send
`current.settings`. The four defects are all consequences of that one-shot
shape: no write order, no response order, no retry, and a workspace state that
only updates on truthy cwd.

## Goals / Non-Goals

- Goal: a locale sync and a user save reach the host in call order; the later
  user save is the final file and the visible value.
- Goal: a failed GET or locale POST recovers with bounded retries; a success
  resets the counter; a persistent failure stops.
- Goal: an empty session cwd clears the workspace and does not write the old
  project.
- Non-goal: server-side revision/CAS. The route is full-object replace; the
  client is the only writer in this flow and can serialize.
- Non-goal: retrying a user save automatically (the page has a visible
  `saveFailed` state and the human can retry); only the metadata/lifecycle reads
  and locale handoff retry.
- Non-goal: persisting unsaved drafts across remounts.

## Decisions

1. **One per-workspace write chain.** `saveSettings` appends to
   `current.writeChain`; each request starts after the previous settles. A
   `writeSeq` stamps each call; an older response may not update
   `settings`/`persisted`. This makes the host order match the call order and
   keeps the UI from jumping back.
2. **Locale sync patches the persisted snapshot, not the draft.** It reads
   `current.persisted`, applies only `locale`, and skips while a user write is in
   flight (`current.saving`). After the user save lands, the settings effect
   reruns and sends the locale patch over the new persisted value. It can never
   resurrect an old pace.
3. **Bounded retry.** A failed read schedules a 250 ms / 500 ms retry (max 2),
   and a second subscriber triggers an immediate reload. A failed locale write
   schedules 500 ms / 1000 ms (max 2). Timers are cleared on success or when the
   last listener unsubscribes; `unref` is used when available so tests/Node do
   not hang.
4. **A read response is stale if a write started.** `loadSettings` captures the
   `writeSeq` at request time; if a save starts before the GET resolves, the GET
   response is ignored. A save response is stale if a newer `writeSeq` exists.
5. **Empty cwd is a real workspace value.** `useSessionWorkspace` sets
   `currentCwd || ''`; the fallback effect then resolves the startup workspace or
   the page shows `noWorkspace`. The old project is never kept by omission.

## Alternatives

- **Server revision/CAS**: stronger for multiple clients, but adds a field and a
  route contract; this defect is one client's own metadata write racing its own
  save.
- **Send only `locale` to the route**: the route's settings object is a full
  replace; a locale-only POST would reset the groups. A dedicated PATCH would be
  a larger route change.
- **Retry forever**: a broken host would spin; bounded retries plus the visible
  failure state is the honest recovery.
- **Keep the old workspace until a new truthy cwd**: exactly the stale-write
  defect.

## Risks / Trade-offs

- **A user save waits behind a slow locale POST.** The queue trades a short wait
  for ordering; the locale POST is small and the saved indicator covers it.
- **Retry duplicate writes**: a response that was actually applied but whose
  connection failed may be retried; the write is idempotent full-object, so the
  final value is the same.
- **Timer in tests**: the harness uses real timers; the new tests wait for the
  bounded delays, and `unref` prevents a hanging process.

## Migration Plan

- No data migration or new file field.
- A page/entry already open picks up the new store after the normal client
  bundle load; no session restart is required beyond the pack reload.
