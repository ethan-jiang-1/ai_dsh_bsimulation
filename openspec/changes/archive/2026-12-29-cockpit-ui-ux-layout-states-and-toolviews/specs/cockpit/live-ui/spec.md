## MODIFIED Requirements

### Requirement: Typed tool.call.toolview cards mount cleanly and fail closed

The client plugin SHALL register keyed `tool.call.toolview` cards for `bizsim_calc`, `bizsim_state`, `bizsim_check`, `bizsim_case`, `bizsim_project`, and `bizsim_transition` (`BIZSIM_DEEP_TOOL_NAMES`) displaying localized inputs, actions, top values, humanized `hints[]`, and honest parse/error notices. Live docks/turn cards SHALL wrap cleanly without crushing `<BizSimMark>`, and live `BriefPulse` check headers SHALL emit at most three concise tags.

#### Scenario: Typed ToolViews render bizsim_calc, bizsim_state, and bizsim_check with fault-safe JSON parsing

- **WHEN** `registerTypedToolViews` mounts `bizsim_calc`, `bizsim_state`, and `bizsim_check` across preparing, structured JSON results, malformed non-error JSON, plain-text `isError` messages, and `isError` failures
- **THEN** each card renders localized labels and structured outputs safely, surfaces `tool.typed.parseError` on malformed JSON, and shows plain-text error messages verbatim without crashing

#### Scenario: Deep host tools render localized cards and live chrome stays uncrushed

- **WHEN** `registerTypedToolViews` mounts `bizsim_case`, `bizsim_project`, and `bizsim_transition`, or live `CaseProgressDock`, `DeliverableTurnCard`, and `BriefPulse` render in narrow split panes
- **THEN** all six host tools render localized labels and humanized actions safely, dock tags wrap without clipping, `<BizSimMark>` stays uncrushed, and live `BriefPulse` emits at most three status tags

#### Scenario: Calc shows top two values and check humanizes failure hint categories

- **WHEN** `bizsim_calc` returns computed rows or `bizsim_check` returns failed `hints[]`
- **THEN** `BizSimToolCard` shows the top 2 recalculated values and humanized issue categories (keeping file paths on hover tooltips and excluding raw CLI commands from the summary)
