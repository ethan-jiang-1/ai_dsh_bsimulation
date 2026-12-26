## MODIFIED Requirements

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only exposing `run.question` and `run.phase`; `detail=studio` SHALL return readable Basis/`model.derived` labels, validated `model.drivers`, `sources[].readiness`, `conditional_refs`, bounded `model.scenarios[]`, unique `verdicts[].subagent_session_id` (`null` offline/specimen/ambiguous), `iterationDiff`, and effective `posture`.

#### Scenario: Studio projection bounds payload and cleans basis/scenario labels

- **WHEN** `detail=studio` builds visuals for a case whose Basis items lack explicit labels or whose scenario names contain Markdown formatting
- **THEN** bounded visuals are returned alongside readable fallback labels with Markdown syntax stripped

#### Scenario: Projection exposes question and phase while studio cleans derived-metric labels

- **WHEN** `/bizsim/projection` reads a run bundle and `detail=studio` builds visuals for a case whose `model.derived` entries supply or omit explicit labels
- **THEN** `/bizsim/projection` includes read-only `run.question` and `run.phase`, and `detail=studio` populates non-empty readable `label` fields on every `model.derived` entry while keeping `metric_id` and `formula_ref` intact

#### Scenario: Studio projection preserves source readiness for client display

- **WHEN** `basis/sources.json` declares `readiness` on case sources and the client consumes `StudioSourceItem`
- **THEN** both host `StudioDetail` and client `StudioSourceItem` retain `readiness` without stripping it

#### Scenario: Studio projection validates optional declared drivers

- **WHEN** `scenarios/model.json` supplies valid or invalid `drivers` entries
- **THEN** valid `drivers` aligned to `numericBasis`, step grid, and domain rules populate `model.drivers`, and invalid driver entries fail closed without crashing

#### Scenario: Studio projection surfaces scenarios, conditional refs, panelist session id, iteration diff, and posture

- **WHEN** `detail=studio` inspects a case with `model.scenarios[]`, conditional Basis refs, a matched panelist child session, `iteration >= 2` history, and `frame/GOAL.md` posture versus bundled `cafe-payback`
- **THEN** all five read-only fields populate cleanly without mutating disk, while `cafe-payback` returns `session_id: null` and `subagent_session_id: null`
