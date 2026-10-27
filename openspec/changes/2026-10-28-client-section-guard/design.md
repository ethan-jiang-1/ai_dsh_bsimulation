# Design

## Context

The bundle is loaded as one `window.__ModuleLoader__.load` factory; the top
comment is its only map. Existing tests cover registrations and dictionaries but
not the map itself. Splitting the file would require a loader/build chain that
DSH does not need today.

## Goals / Non-Goals

- Goals: make the section map executable; pin the public export list; keep the
  single prebuilt bundle.
- Non-goals: file split, generated source, UI changes, performance work.

## Decisions

- Parse section titles and the map from the source; an alias table maps the six
  concepts to their headings (Style tokens is the UI primitives group).
- Assert exactly six sections and no missing/extra alias.
- Pin the exports with a sorted list; a removal or accidental rename fails.

## Alternatives

- Split into modules: rejected; DSH loads one bundle and the build chain is not
  earned by this A− fix.
- Trust the comment: rejected; it is exactly the drift this test prevents.
- Snapshot the whole file: rejected; it would fail on every copy change.

## Risks / Trade-offs

- [Alias table becomes another manual map] → it is only six entries; a new
  section fails until the alias and the top map are both updated.
- [Export list churns] → update deliberately when the public client surface
  changes.

## Migration Plan

none: no bundle format or behavior change.
