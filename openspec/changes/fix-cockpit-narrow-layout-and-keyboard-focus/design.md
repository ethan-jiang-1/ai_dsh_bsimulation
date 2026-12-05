# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-577` | Open split `FINAL.md` in 390px viewport | `.bsim-doc-actions-bar` `nowrap`/`flex-shrink: 0` pushed `One-pager` off-screen | `tests/contracts/cockpit-client.spec.mjs` :: `390px split document actions stay inside the viewport` |
| `BUG-578` | Toggle `AskOptions` fold and press `Escape` | Separate `'more'`/`'less'` keys unmounted button to `body`; `Escape` ignored | `tests/contracts/cockpit-client.spec.mjs` :: `ask fold keeps focus on the replacement control and closes on Escape` |

## Context

- Deterministic React/CSS UI client plane (`packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`) + real headless Chrome 390px verification (`probes/e2e/dom-replay.mjs`).
- Checked rejected: none (`cockpit` rejected routes checked; no rejected seam touched)

## Goals / Non-Goals

- Goals: Keep doc actions inside a 390px split header without overflow or overlap; keep one persistent fold button ref with `Escape` collapse and focus restoration.
- Non-Goals: Changing host DSH header structure inside `vendor/dsh/`.

## Decisions

1. Allow `.bsim-doc-actions-bar` to wrap (`flex-wrap: wrap; max-width: 100%; min-width: 0; flex-shrink: 1`) and its buttons to shrink/truncate (`min-width: 0; max-width: 100%; flex-shrink: 1; overflow: hidden; text-overflow: ellipsis`) with compact `@media (max-width: 480px)` sizing in `packages/bizsim-pack/src/client/studio-styles.mjs`, and verify pixel bounds live in Chrome via `evaluateDocActionsGeometry` in `probes/e2e/dom-replay.mjs`.
2. Unify `'more'`/`'less'` into a single `key: 'ask-fold'` `<DshButton buttonRef={toggleRef}>` in `packages/bizsim-pack/src/client/primitives.mjs`, forward `onKeyDown` in `packages/bizsim-pack/src/client/dsh-primitives.mjs`, and handle `Escape` when expanded to collapse and invoke `toggleRef.current.focus()`.

## Alternatives

- Wait to build a custom dropdown menu inside `CaseDocActions` — unnecessary complexity when wrapping two compact buttons (`flex-wrap: wrap; min-width: 0; flex-shrink: 1`) keeps both actions directly visible and clickable inside a 195px split header without losing one-click reachability.
- Promote to openspec/rejected/: no (local responsive/a11y bugfix inside `cockpit/ui`)

## Risks / Trade-offs

- At ultra-narrow widths (<195px header), wrapping `.bsim-doc-actions-bar` onto two short lines keeps buttons inside the viewport at the cost of a slightly taller header row.

## Migration Plan

none

## Open Questions

none
