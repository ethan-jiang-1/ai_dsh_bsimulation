# Design

## Context

The composer entry is a button next to the input. B1/B3 of the archived
`run-settings` card require it to say `设置 · 自动` and follow the current pace.
It says `设置` because the registration passes a static label and the settings
page owned the only copy of the values. The language-handoff change moved the
settings read into a shared workspace cache; the entry now mounts that cache for
the locale, so the same snapshot is one label function away.

## Goals / Non-Goals

- Goal: the entry names the pace the next H0 will read, in the active locale.
- Goal: a save on the settings page updates the entry without a remount or
  refresh.
- Goal: loading, read failure, save failure, and no workspace never display a
  stale pace as if it were current.
- Non-goal: showing evidence/delivery in the entry; a popover; changing the
  registration label used by host customization.

## Decisions

1. **One formatter, no state.** `settingsEntryLabel(t, view)` is pure: default
   `settings.entry`, `settings.entryWith` (`{entry} · {pace}`) when a snapshot
   exists, `settings.entryUnread` on a read error, and the bare entry while
   loading or saving a failed draft. The component renders the formatter; tests
   call it directly for every pace and locale.
2. **The shared cache is the subscription.** The entry already calls
   `useRunSettings` for the locale handoff; that hook re-renders on every cache
   notification, so a page save reaches the entry without a new event bus or a
   second fetch. The cache remains keyed by workspace, so two sessions with
   different projects do not share a pace.
3. **The pace list is explicit in the client.** The formatter only accepts
   `auto`, `fast`, `medium`, `slow`, `custom`; an unknown server value falls back
   to the bare entry rather than rendering a raw token.
4. **The slot `label` stays static.** It names the feature in the host's entry
   customization menu and has no workspace context; the visible button carries
   the pace. Two labels with two jobs, not a duplicate source.

## Alternatives

- **A second fetch/event bus in the entry.** Duplicates the cache and the
  polling question; the shared hook already provides the notification.
- **Label from `document.title`/local storage.** The settings file is the source
  of truth; a UI cache would go stale after another window saves.
- **Always show `设置 · 自动` until the page opens.** Wrong: the human may have
  saved `快` in an earlier session, and the entry is the confirmation surface.

## Risks / Trade-offs

- **A draft is shown before it saves.** Typing a custom text changes the label
  to `设置 · 自定义` while the page is open; the page itself shows the same
  draft. On a save failure the label returns to the bare entry, so it never
  claims an unsaved value as persisted.
- **Read failure copy** is `未读取` rather than a stale pace; the settings page
  carries the detailed error.
- **Width**: `设置 · 慢（尽调）` is longer than `设置`; the composer row already
  wraps at narrow widths and the button keeps its text.

## Migration Plan

- No data or route change; the label reads the existing workspace file.
- Old files without a pace read `auto` through the existing normalization, so
  the entry shows `设置 · 自动`.
