## MODIFIED Requirements

### Requirement: Studio projection serves bounded read-only visuals with readable labels

`/bizsim/projection` SHALL stay bounded and read-only while exposing `run.question` and `run.phase`, and `detail=studio` SHALL return bounded decision visuals with readable human labels on Basis items, `model.derived` metrics (authored label preferred, clean fallback otherwise), and Markdown-stripped scenario names.

#### Scenario: Studio projection bounds payload and cleans basis/scenario labels

- **WHEN** `detail=studio` builds visuals for a case whose Basis items lack explicit labels or whose scenario names contain Markdown formatting
- **THEN** bounded visuals are returned alongside readable fallback labels with Markdown syntax stripped

#### Scenario: Projection exposes question and phase while studio cleans derived-metric labels

- **WHEN** `/bizsim/projection` reads a run bundle and `detail=studio` builds visuals for a case whose `model.derived` entries supply or omit explicit labels
- **THEN** `/bizsim/projection` includes read-only `run.question` and `run.phase`, and `detail=studio` populates non-empty readable `label` fields on every `model.derived` entry while keeping `metric_id` and `formula_ref` intact
