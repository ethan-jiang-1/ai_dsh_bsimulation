# Spec Delta

## ADDED Requirements

### Requirement: The client offers one entry: a new session plus a pasted BP

The client SHALL offer exactly one entry: a new session plus a pasted BP. It
SHALL NOT register a `新建推演` form page and SHALL NOT render an inline new-case
form in Cases. The Cases empty state SHALL name the entry in one sentence. The
`POST /bizsim/cases/new` route MAY remain for CLI/tests; the UI SHALL NOT expose
it.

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

## REMOVED Requirements

### Requirement: The client offers one new-simulation entry

**Reason**: The form page is retired; the entry is a new session plus a pasted
BP, and the case is created at H0 by the Lead, not by the form.

**Migration**: Read the new one-entry requirement; the route remains for
CLI/tests.

### Requirement: The new-simulation entry states the task before asking for input

**Reason**: There is no form first screen; the entry is the conversation.

**Migration**: The Cases empty state carries one-sentence guidance; the `start`
skill and H0 card explain the task.

### Requirement: A blocked new-case submission names the missing input

**Reason**: There is no form submission to block; a missing BP is a conversation
state.

**Migration**: The `start` skill asks for the BP; the H0 card names gaps.
