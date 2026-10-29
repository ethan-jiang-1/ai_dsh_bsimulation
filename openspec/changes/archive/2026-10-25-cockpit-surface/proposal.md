# Proposal: cockpit-surface

## Why

The cockpit works but does not read as a DSH-native panel: the Brief is three
same-weight cards (`1px` border, `10px` radius, `marginBottom`) with no
hero/section/footer hierarchy; recommendation and confidence are plain words;
the as-of time exposes an ISO string; loading/error/`not_ready`/legacy/degraded
are one line or one error card; the Cases page is plain text cards with no
phase/readiness distinction; the tab chip has no product mark; the `Decision`
view has no inset and a wide table can push the page. BUG-001 made both sidebar
bodies reachable and BUG-002 localized the Cases title; both landed as 0-change
fixes on one `CockpitShell`. This change builds the visual system on that shell
and lands the carried ask-options behavior.

## What Changes

- Inject one token-only stylesheet (`bizsim-` prefixed, `--dsw-*` tokens, no
  hex) from `apply(ctx)`; light/dark, hover/focus-visible, reduced motion.
- Brief: 38px header (16px mark + localized title + level + readiness `Tag` +
  relative time), a filled hero (call + recommendation `Tag` + 3-dot confidence
  meter), hairline sections (crux / ask), a sticky FINAL footer, and readable
  states (skeleton, error, `not_ready`, legacy, degraded).
- Ask: list every option's label and consequence, `Tag` the recommended and
  recorded ones, say "no recommendation" explicitly, fold beyond three; still
  read-only with no answer control.
- Cases: the same header/list/state language, phase and readiness as state
  markers, relative updated time, a count, and the existing open path.
- `Decision` view: 16px inset and a 720px reading column; wide tables scroll in
  their own wrapper; the same hero/section language.
- Chip: 16px `BizSimMark` plus the localized label through the keyed title slot.
- `zh`/`en` dictionaries gain the same new keys.
- 明确不做：host shell 样式、`vendor/dsh` 改动、第二套设计系统、回答控件、
  MarkdownText、复制摘要、case 写入。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the tab chip carries the product mark and a localized label; the
  sidebar ask lists its options (recommended/recorded/folded); timestamps render
  as locale-aware relative copy.

## Impact

- Owner files: `packages/bizsim-pack/src/client/client.js`,
  `tests/contracts/cockpit-client.test.mjs`,
  `tests/contracts/cockpit-shell.test.mjs` (unchanged guard),
  `docs/design/40-cockpit.md`, `docs/design/45-cockpit-copy.md`, and live
  evidence under `_backlog/_archive/research/evidence/2026-10-25-cockpit-surface/`.
- Compatibility: no run-bundle, state, or route change; the one store, the 2s
  poll, the no-root-scan contract, and the read-only boundary are unchanged; the
  BUG-001 shell contract still pins `height/overflow/inset`.
- Acceptance: `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; live
  light/dark at 390/575/920, hover/focus, reduced motion, 5+ cases, and the
  docked/fullscreen/split/floating forms where reachable.

## Decomposition

- source_issue: `cockpit-surface-visual-system`
- change_count: 1
- this_change: none
- carried_issues: `cockpit-ask-options`
- why_this_many: one presentation contract on one capability; the ask is a
  section of the same surface and must share the same tokens and shell.
- not_split_because: splitting chip, hero, states, and ask would produce two
  style systems on one shell; the issue's map already decided 1.
- landing_order: after BUG-001 and BUG-002, both landed 2026-10-25.

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: can the cockpit read as a native DSH document panel and show
  the real ask options without a second design system, a write path, or a vendor
  edit? yes: one token-only stylesheet on the existing `CockpitShell`.
- adjacent contracts: `run-protocol` (state words only, no delta),
  `decision-brief` (brief fields read-only), `host-boundary` (public slots only,
  no vendor import)
- evidence seam: the live dev GUI on 3110 with CDP, plus keyless contract tests
  for the pure helpers and the chip
- not in scope: host shell styles, MarkdownText, copy-to-clipboard, answer
  controls, run writes, vendor edits
- triggered policies: none: no protected surface is touched (no state semantics,
  FINAL provenance, identity/digest versioning, or vendor boundary)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/client.js` (one bundle owns both
  surfaces)
- discovery entry: the Start-page capsule and the tab chip
- earliest capture layer: the client bundle's contract test, before the live GUI
