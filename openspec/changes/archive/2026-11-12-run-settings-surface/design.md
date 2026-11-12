# Design

## Context

`run-start-at-h0` made the Lead create the case at H0. The human now needs a
visible setting for pace/evidence/delivery. The product already has a
right-sidebar tab system and a zh/en typed dictionary; the cockpit is otherwise
read-only, so the settings page is a separate page, not a write surface on the
brief.

## Goals / Non-Goals

- **Goal:** a right-sidebar page with three groups, defaults, options, custom
  text, no language control; a composer entry that opens it; a bounded route
  persisting `<workspace>/runs/_run-settings.json`; zh + en copy.
- **Non-goal:** per-case override, cross-case profile, changing settings after
  H0, a method catalog.

## Decisions

1. **The store is the run set, not a run.** The file is
   `<workspace>/runs/_run-settings.json` (`_*` is run-set meta). It is a
   workspace default read at H0 and copied into the frame; no run is created or
   edited by the page.
2. **One bounded host route.** `GET/POST /bizsim/run-settings` reads/writes that
   one file after `assertWorkspace`; the client never writes a path. The route
   returns the same shape it writes.
3. **The page is a right-sidebar page type.** It follows the existing
   `sidebarRightTabs.register` + `sidebar.right.pane.tab` pattern; the composer
   entry calls `ctx.sidebarRight.openTab('bizsim-settings')`.
4. **No language control.** Language follows the UI locale; the dictionary keys
   are built in both locales in the same change.
5. **The old form tab is removed.** The route stays for CLI/tests; the entry is
   a new session + pasted BP, and the Lead creates at H0.

## Alternatives

- **A popup or modal.** Rejected: the user asked for the right sidebar; DSH's
  habit is the right-sidebar page, and the cockpit contract forbids a second
  write surface on the brief.
- **A per-session client store.** Rejected: the Lead cannot read client memory;
  the H0 needs a durable value.
- **A per-case file.** Rejected: the setting is a project default; per-case
  overrides are a later change.

## Risks / Trade-offs

- **The page writes a workspace file.** The route is bounded by
  `assertWorkspace` and writes one fixed name; it never touches a run.
- **The form retirement removes a route from the entry.** The old route remains
  for tests/CLI; no data migration.
- **Custom text is stored, not resolved.** The Lead maps it at H0 and echoes the
  mapping; the stored value stays a string.

## Migration Plan

- No existing file: defaults `auto`.
- The form route stays; the tab is removed.
- No run or schema change.
