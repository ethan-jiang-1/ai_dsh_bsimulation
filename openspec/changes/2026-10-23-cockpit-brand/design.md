# Design

## Context

- `ui-sidebar` declares `sidebar.brand.mark` (single, root, owner `{ size }`)
  and `sidebar.brand.name` (single, root, empty owner). The shell falls back to
  its fish logo and the locale string `brand.localBuild` ("DSH Local Build").
- The pack client already injects `slots` and registers the cockpit tab, its
  title, and the Decision view. It does not occupy the brand slots.
- The brand row is visible on every page, expanded and collapsed; it is the
  right place to show that the pack is loaded.
- The host document title is app-frame-owned; a client write would be
  overwritten and is outside the pack.

## Goals / Non-Goals

Goals:

- Replace the fish + "DSH Local Build" with a BizSim mark + `BizSim`.
- Work in the expanded sidebar and the 24px collapsed rail.
- Use only public DSH slots; no shell, title, or vendor change.

Non-Goals:

- No `document.title` change; no shell fork; no panel or header badge.
- No separate zh/en product name; `BizSim` is locale-stable.
- No change to the cockpit projection, view, tab, or store.

## Decisions

1. **Use the two root-scoped slots.** They are declared for this replacement and
   render in both the expanded brand row and the collapsed rail; no new surface.
2. **A compass/decision glyph in `currentColor`.** The mark follows the sidebar
   theme and the owner-provided size; no hardcoded hex and no image asset.
3. **`BizSim` as the name.** The product word is the same in every locale; the
   surrounding copy is translated by the locale dictionaries.
4. **Do not touch the document title.** The app frame owns it; the in-app brand
   row is the visible identity, and a title write would fight the frame.
5. **No fallback removal.** If the pack unloads, the host fallback returns; the
   pack does not patch the shell.

## Alternatives

- **Edit `ui-sidebar`/the shell.** Rejected: `vendor/dsh` is read-only; a shell
  fork is outside the pack.
- **Set `document.title = 'BizSim'`.** Rejected: the app frame owns the title and
  would overwrite it; it also does not change the visible brand row.
- **A header badge inside the cockpit surfaces.** Rejected: only visible after
  opening the cockpit; the brand row is always visible.
- **An image asset.** Rejected: an inline SVG in `currentColor` is smaller,
  theme-aware, and needs no client asset pipeline.

## Risks / Trade-offs

- **The brand row is root-scoped.** While the pack is loaded, the host fallback
  is replaced on every page; that is the intent. Unloading restores it.
- **Name width.** `BizSim` is short; no layout change.
- **Host title unchanged.** The browser tab still says "DSH Local Build"; the
  in-app brand is BizSim. If a deployment wants the tab title too, that is a host
  config decision, not this pack.

## Migration Plan

None. Only the two brand slots are occupied; the projection, view, tab, store,
and run bundles are unchanged.
