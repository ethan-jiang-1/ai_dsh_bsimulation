# Spec Delta

## ADDED Requirements

### Requirement: Live Expert Room renders role-specific subagent tool views

The client SHALL register keyed `tool.call.toolview` cards for `'analyst'`, `'critic'`, `'panelist'`, and `'validator'` across `'preparing'`, `'start'`, `'result'`, and `isError` states, without fabricating unreturned child summaries.

#### Scenario: Subagent toolview renders lifecycle phases and child navigation safely

- **WHEN** `ExpertToolCard` renders for `'analyst'`, `'critic'`, `'panelist'`, or `'validator'` in `'preparing'`, `'start'`, or settled `'started subagent <childId>'` state (including `isError: true` or malformed `argsRaw`)
- **THEN** it parses `argsRaw` or pre-parsed `args` defensively, tracks child session state via `useSessions` (`DshTextShimmer` while active), opens `dsh-resource://subagentchat/session/...` via `openResource`, opens valid relative artifact paths via `openFile`, and surfaces persisted `panelist` verdict tags only from cached projections

### Requirement: Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions

`QuickstartDock` (`conversation.input.dock`) SHALL render 3 dismissible `setDraft`-only scenario pills on blank Lead sessions (unlinked, empty draft, `'lead'` or verified host default `'lead'`) and return `null` for non-Lead presets. `CaseDocActions` (`sidebar.right.tab.document.actions`) SHALL render case-only brief/copy actions cleanly.

#### Scenario: QuickstartDock enforces 4-guard isolation and CaseDocActions scopes to case paths

- **WHEN** `QuickstartDock` renders on a blank Lead session with an empty draft versus an explicit `'ptc'` preset, and `CaseDocActions` renders for `/ws/runs/case-demo/deliverables/FINAL.md` versus `/tmp/readme.md`
- **THEN** `QuickstartDock` shows 3 draft-only buttons on Lead (`inputActions.setDraft` only, zero `submit`) and returns `null` for `'ptc'`; `CaseDocActions` matches `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` only to render Back to brief and `writeClipboard`-backed Copy one-pager for `FINAL.md` while returning `null` for `/tmp/readme.md`

### Requirement: Pending H1 and H2 ask states highlight brief decision sections

When the case projection carries an active `ask.hitl.type` of `'H1'` or `'H2'`, `briefDocument` SHALL highlight the countercase and decision ask sections while remaining read-only, and `.bsim-view--wide` SHALL preserve bottom clearance above the floating host composer.

#### Scenario: H1 and H2 pending review highlights brief countercase and ask sections

- **WHEN** `briefDocument` renders a ready projection whose `ask.hitl.type` is `'H1'` or `'H2'` versus one without pending HITL
- **THEN** the `against` and `ask` sections include the highlight class `bsim-section--highlight` with an active H1/H2 cue when pending, and omit it otherwise
