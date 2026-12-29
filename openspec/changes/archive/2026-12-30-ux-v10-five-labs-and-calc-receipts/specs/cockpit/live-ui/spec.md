## MODIFIED Requirements

### Requirement: Typed tool.call.toolview cards mount cleanly and fail closed

The client plugin SHALL register keyed `tool.call.toolview` cards for all 7 typed tools (`bizsim_calc`, `bizsim_methods`, `bizsim_state`, `bizsim_check`, `bizsim_case`, `bizsim_project`, `bizsim_transition`; 11 total toolview entries), rendering `bizsim_calc` and `bizsim_methods` as bilingual program-verified KPI receipt cards with `openCockpitTab` and `openDocument` CTAs, humanized `hints[]`, fault-safe JSON parsing, uncrushed `<BizSimMark>`, and <=3 `BriefPulse` tags.

#### Scenario: Typed ToolViews render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing

- **WHEN** `registerTypedToolViews` mounts `bizsim_calc`, `bizsim_methods`, `bizsim_state`, and `bizsim_check` across preparing, structured JSON results, malformed non-error JSON, plain-text `isError` messages, and `isError` failures
- **THEN** each card renders localized labels and structured outputs safely, surfaces `tool.typed.parseError` on malformed JSON, and shows plain-text error messages verbatim without crashing

#### Scenario: Deep host tools render localized cards and live chrome stays uncrushed

- **WHEN** `registerTypedToolViews` mounts `bizsim_case`, `bizsim_project`, and `bizsim_transition`, or live `CaseProgressDock`, `DeliverableTurnCard`, and `BriefPulse` render in narrow split panes
- **THEN** all seven typed host tools render localized labels and humanized actions safely, dock tags wrap without clipping, `<BizSimMark>` stays uncrushed, and live `BriefPulse` emits at most three status tags

#### Scenario: Calc shows top two values and check humanizes failure hint categories

- **WHEN** `bizsim_calc` returns computed rows or strategy summaries, `bizsim_methods` returns method manifests/guides, or `bizsim_check` returns failed `hints[]`
- **THEN** `BizSimToolCard` renders a program-verified receipt badge with top KPI values (red/green tone cues) and real Brief/Scenarios CTAs (`openCockpitTab` / `openDocument`) for `bizsim_calc`/`bizsim_methods`, and humanized issue categories for `bizsim_check`
