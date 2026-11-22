# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The client offers one entry: a new session plus a pasted BP

The client SHALL offer exactly one entry: a new session plus a pasted BP. It
SHALL NOT register a `新建推演` form page and SHALL NOT render an inline new-case
form in Cases. The Cases empty state SHALL name the entry in one sentence. The
`POST /bizsim/cases/new` route MAY remain for CLI/tests; the UI SHALL NOT expose
it. Every live carrier SHALL derive the entry and tabs from the live
registration; no retired entry SHALL appear in one.

#### Scenario: No form page

- **WHEN** the client registers its right-sidebar pages
- **THEN** no `新建推演` page is registered

#### Scenario: The empty state names the entry

- **WHEN** the workspace has no case
- **THEN** Cases says to start a new session and paste the BP, in the active
  locale

#### Scenario: The route still exists

- **WHEN** a CLI or test posts to `/bizsim/cases/new`
- **THEN** the route still creates a case as before

#### Scenario: A live carrier names the live entry

- **WHEN** a live document, README, or guard names the entry or the tab set
- **THEN** it names the four registered labels and the one entry, and no retired
  entry appears in a live carrier outside the recorded history
