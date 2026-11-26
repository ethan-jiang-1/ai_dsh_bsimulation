# Delta for cockpit

## ADDED Requirements

### Requirement: Cases cards are keyboard-focusable and Escape dismisses the preview regardless of focus

Interactive `CaseCard` elements SHALL expose `tabIndex={0}`, `role="button"`, `aria-pressed`, and `onKeyDown` handling for `Enter` and `Space` when `target === currentTarget`, `SURFACE_CSS` SHALL define a visible focus ring for `.bsim-case:focus-visible`, and `Cases` SHALL register a `document` `keydown` listener while a preview is selected so pressing `Escape` clears selection even when focus sits outside `.bsim-cases-page`.

#### Scenario: Keyboard activation selects a card and document Escape clears preview

- **WHEN** a `CaseCard` receives `Enter` or `Space` directly (`target === currentTarget`)
- **THEN** the card becomes selected and renders its preview in `CaseDetailPane`, whereas keyboard events bubbling from child buttons do not re-trigger card selection
- **AND** dispatching `Escape` on `document` while a preview is open clears the selected card back to the empty detail state
