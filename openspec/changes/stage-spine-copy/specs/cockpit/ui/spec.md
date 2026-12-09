# Delta for cockpit/ui

## ADDED Requirements

### Requirement: The progress strip speaks one five-stage vocabulary and always says whether the human is needed

The conversation progress strip and the not-ready brief SHALL show the five stages the Lead speaks (确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 / Frame · Basis · Simulate · Review · Decide), derived purely from fields the projection already carries. The dock SHALL show a waiting tag naming the pending decision, or a tag saying nothing is needed from the human. The Basis SHALL be called 推演依据 in the Chinese copy, and the first screen SHALL carry one line previewing the route.

#### Scenario: Phase, run type, and review progress map onto the five stages

- **WHEN** a projection's phase, run type, and panel/PEV step states are derived
- **THEN** each of the eight phases lands on exactly one active stage (review is not applicable for a quick review), a pending decision of type `blocked` marks the active stage blocked, and an unknown phase falls back to the raw evidence steps instead of throwing

#### Scenario: Finalize, adoption, and a stopped route land on the right stage

- **WHEN** a full run is at `reviewed` with the route choice pending, with the route answered (finalize or candidate selection, adoption pending), and with the route answered `stop`
- **THEN** Review is active only while the route choice is open or the run stopped there, Decide is active once the route is answered, and the stopped run reports a stopped need instead of claiming to be working

#### Scenario: The dock answers whether the human is needed

- **WHEN** the dock renders a live case with a pending decision, with no pending decision, and with a closed case
- **THEN** it shows a waiting tag with the decision's plain name, an "in progress, nothing needed from you" tag, and no tag respectively

#### Scenario: One word for the Basis and a route preview on the first screen

- **WHEN** the Chinese dictionary entries for the Basis phase, step, and authorization are read, and the first-screen mark renders
- **THEN** they say 推演依据 / 依据授权, never 基准 or 基座, both languages carry the five stage names, and the first screen shows the route-preview line under the subtitle
