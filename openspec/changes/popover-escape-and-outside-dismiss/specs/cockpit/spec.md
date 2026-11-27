## ADDED Requirements

### Requirement: Floating cockpit popovers dismiss on Escape and outside pointerdown

`SessionHeaderChip` (`.bsim-header-popover`) and `SettingsEntry` (`.bsim-pace-menu`) SHALL dismiss immediately on `Escape` (restoring focus to the trigger control) and on outside `pointerdown` events while staying open for clicks inside the popover container.

#### Scenario: Popover dismisses on Escape and outside click while ignoring inside pointerdown

- **WHEN** either `.bsim-header-popover` or `.bsim-pace-menu` is opened
- **THEN** a `pointerdown` outside the popover container closes the menu cleanly, an inside `pointerdown` leaves it open, and `Escape` closes it and returns focus to the trigger button
