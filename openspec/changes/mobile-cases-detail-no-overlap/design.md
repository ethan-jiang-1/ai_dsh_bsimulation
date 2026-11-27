# Design

## Context

`Cases` (`surfaces/cases.mjs:349`) already sets `.bsim-cases-page--detail` whenever a case card is selected. Under `@media (max-width: 820px)`, keeping a grid with `height: auto` allowed `.bsim-cases-master` and `.bsim-cases-detail` to overlap on `390×844`.

## Goals / Non-Goals

- Goals:
  - Eliminate master/detail overlap on `<= 820px` viewports while preserving `overflow-x: hidden; overflow-y: auto;`.
  - Provide clean single-pane detail drill-down on `<= 820px` when `.bsim-cases-page--detail` is active (relying on the existing "Close preview" button and `Escape` handler to return to `.bsim-cases-master`).
- Non-Goals:
  - Alter `> 820px` desktop split master-detail layout.

## Decisions

- Switch `.bsim-cases-page` inside `@media (max-width: 820px)` from CSS grid to `display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto;`, give `.bsim-cases-master, .bsim-cases-detail` `flex: 0 0 auto; min-height: max-content; overflow: visible;`, and add `.bsim-cases-page--detail .bsim-cases-master { display: none; }`.

## Alternatives

- Show both stacked list and detail on 390px without hiding master: rejected because even with `flex: 0 0 auto`, users on 390px must scroll past all case cards every time they tap one; hiding `.bsim-cases-master` on selection is cleaner UX AND makes overlap physically impossible.

## Risks / Trade-offs

- None; desktop `> 820px` is untouched and "Close preview" / `Escape` remain always visible at the top of `.bsim-cases-detail`.
