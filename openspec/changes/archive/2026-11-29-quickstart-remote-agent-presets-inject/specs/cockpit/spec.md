## MODIFIED Requirements

### Requirement: Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions

`QuickstartDock` (`conversation.input.dock`) SHALL render 3 dismissible `setDraft`-only scenario pills on blank Lead sessions and return `null` for non-Lead presets, resolving optional `remote.agentPresets` and `remote.workspaceFiles` strictly via Cordis sub-service lookup or explicit `ctx.inject` with zero `without inject` errors. `CaseDocActions` (`sidebar.right.tab.document.actions`) SHALL render case-only brief/copy actions cleanly.

#### Scenario: QuickstartDock enforces 4-guard isolation and CaseDocActions scopes to case paths

- **WHEN** `QuickstartDock` renders on a blank Lead session with an empty draft versus an explicit `'ptc'` preset, and `CaseDocActions` renders for `/ws/runs/case-demo/deliverables/FINAL.md` versus `/tmp/readme.md`
- **THEN** `QuickstartDock` shows 3 draft-only buttons on Lead (`inputActions.setDraft` only, zero `submit`) and returns `null` for `'ptc'`; `CaseDocActions` matches `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` only to render Back to brief and `writeClipboard`-backed Copy one-pager for `FINAL.md` while returning `null` for `/tmp/readme.md`

#### Scenario: Optional remote sub-services mount without Cordis without-inject crashes

- **WHEN** the BizSim client activates under real Cordis `inject` guards (`TestClient.start` 66-plugin assembly or `guardCordisCtx`) with `remote.agentPresets` and `remote.workspaceFiles` provided as separate Cordis sub-services, or omitted on a minimal host
- **THEN** `<QuickstartDock>` and `mountEnhancements` resolve `remote.agentPresets` and `remote.workspaceFiles` without throwing `without inject` or crashing into `SlotErrorBoundary`, rendering `<QuickstartDock>` when host default is `'lead'` and returning `null` when absent
