# Design

## Context

`CockpitShell` (BUG-001) already gives both sidebar bodies a 100%-height flex
column, a fixed 38px header, a scrolling body, a 16px inset, and a 720px
reading column. BUG-002 wired every tab title through the `bizsim` dictionary.
The remaining gap is visual and informational: hierarchy, tokens, state
semantics, the ask's real options, the chip mark, and the `Decision` view's
inset.

The bundle is a prebuilt `window.__ModuleLoader__` wrapper with no build step.
It may `require` only what `package.json` declares; the issue's fallback rule
applies: if a `ui-primitives` component is not reachable from the current boot
manifest, use token-styled native elements instead of adding a second design
system. This change therefore styles native elements with `--dsw-*` tokens.

## Goals / Non-Goals

- Goal: one visual language for Brief, Cases, and the Decision view, readable in
  light and dark, at 390/575/920, with visible hover/focus and reduced motion.
- Goal: the ask shows its real options and never offers an answer control.
- Goal: the chip identifies the pack with a 16px mark and a localized label.
- Non-goal: a shell fork, vendor edit, new build step, MarkdownText, copy
  summary, answer path, or case writes.
- Non-goal: re-stating BUG-001's layout invariants as a new requirement; the
  shell test keeps guarding them.

## Decisions

- **One injected stylesheet, class prefix `bizsim-`.** `apply(ctx)` injects
  `<style id="bizsim-surface">` once; components keep the inline `SHELL` layout
  invariants and add class names for visuals. This keeps the layout contract in
  JS (tested) and the theme in CSS (tokens), with no build step.
- **Tokens only.** Colors, borders, radii, and fills come from `--dsw-alias-*`
  (`bg-layer-1/2`, `border-l2`, `label-primary/secondary/tertiary`, `brand`,
  `state-success/warn/error-*`). The existing no-hex test stays the detector.
- **Semantic mapping.** `go` → success, `conditional_go` → warn, `no_go` →
  danger, `insufficient_evidence` → neutral; confidence is text plus a 3-dot
  meter, never color alone. Phase uses a dot with a text label.
- **Relative time with the ISO on `title`.** `Intl.RelativeTimeFormat` with the
  active DSH locale id (`ctx.locale.getLocale().id`), `Intl.DateTimeFormat` for
  the absolute fallback; the raw ISO stays on the element's `title`.
- **Ask fold is view state.** More than three options fold behind one button;
  it is local `useState`, not run state, and offers no answer control.
- **Pure helpers for testability.** `askOptions(ask, expanded, limit)` and
  `relativeTime(iso, locale, now)` are exported from the bundle; components
  render what they return. Keyless tests exercise the logic without a DOM.
- **Chip mark via the keyed title slot.** The registry `title` stays a string
  (the host's contract); the keyed `sidebar.right.pane.tab.title` component
  returns `mark + label`, which the host renders inside its chip title span.

## Alternatives

- **Require `ui-primitives` components (Button/Tag/StateDot).** Rejected for
  this round: the bundle declares no such require edge, and adding one risks a
  runtime resolution failure in profiles that do not mount it. Token-styled
  native elements satisfy the same visual contract now.
- **Keep cards and only adjust tokens.** Rejected: the hierarchy problem is the
  equal weight of three cards; spacing alone does not create a hero or a footer.
- **Show all ask options without folding.** Rejected: on a 390-wide pane it
  pushes the sticky FINAL far below and duplicates the Decision view.
- **Put the chip mark in the registered `title` string.** Rejected: the host
  contract types `title` as a string; the keyed title slot is the element
  carrier.

## Risks / Trade-offs

- **Risk:** a token rename upstream breaks the stylesheet silently.
  **Mitigation:** the no-hex test plus the live light/dark matrix; a broken
  token shows as an unstyled surface, not a crash.
- **Trade-off:** native elements lack the primitives' focus-ring helper; we
  hand-write `:focus-visible` with the brand token.
- **Trade-off:** relative time depends on the client clock; the ISO stays on
  `title` for the audit reader.
- **Risk:** folding hides an option in a narrow pane. **Mitigation:** the fold
  states the total count and expands in one click; the Decision view lists all.

## Migration Plan

- No data migration: read-only projection, same store, same poll.
- The change lands after BUG-001/BUG-002; it only adds classes, copy keys, pure
  helpers, and components. It archives with the cockpit spec sync.
