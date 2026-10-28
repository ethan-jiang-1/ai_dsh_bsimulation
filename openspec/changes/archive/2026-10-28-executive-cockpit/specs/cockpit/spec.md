## ADDED Requirements

### Requirement: The cockpit derives one reliability line from case evidence

The projection SHALL expose `reliability` with evidence coverage, panel seats and verdict distribution, and the latest validation verdict, computed only from case files. A segment whose files are missing SHALL render as "未统计 / 未跑", never as a fabricated number, and SHALL NOT fail the whole projection.

#### Scenario: A complete case

- **WHEN** `basis/basis.json`, `panel/verdicts/*.json`, and a `VALIDATE.md` exist
- **THEN** `reliability` carries the usable/total B-* count, the panel seat distribution, and the latest validation verdict

#### Scenario: A case without a panel

- **WHEN** no `panel/verdicts` directory exists
- **THEN** the panel segment is `未跑` and the other segments still render

### Requirement: The process tab narrates phases and folds gate detail

The process projection SHALL expose one stage state per phase (`完成 / 进行中 / 返工 / 阻塞 / 待走 / 不适用`), a one-sentence summary, and an unresolved exception when one exists. The main process list SHALL NOT render gate names, `PASS`, or `FAIL`; the original gate attempts SHALL remain available under a collapsed technical detail.

#### Scenario: A reworked phase

- **WHEN** `check:panel` failed and a later attempt passed
- **THEN** the phase state is `返工` with the final result, and the failures appear only under the technical detail

#### Scenario: An unresolved exception

- **WHEN** the latest PEV verdict is `fail` and no later pass or human decision exists
- **THEN** the phase state is `阻塞`, the exception names what needs a human, and a next action is offered

#### Scenario: A quick review

- **WHEN** the run is `quick_review`
- **THEN** panel and PEV phases are `不适用` and do not read as failures

### Requirement: The decision brief carries the countercase, gaps, and the next step

The Brief surface SHALL show, on its first screen: the recommendation, confidence, up to three crux items with verification status, up to two dissent or red-team lines, up to three gaps with impact and owner, one reliability line, and the next step. A crux SHALL name what would falsify it when the brief provides a falsifier.

#### Scenario: A ready-with-gaps case

- **WHEN** readiness is `ready_with_gaps`
- **THEN** the Brief shows the gaps block and the reliability line without requiring the Decision view

#### Scenario: No dissent

- **WHEN** the brief carries no dissent and no red-team row
- **THEN** the Brief says `无已记录的反方` and still shows the gaps and reliability blocks

### Requirement: The cases home groups cases by what the manager must do

The Cases surface SHALL group rows as `待你决定`, `进行中`, and `已关闭`, in that order. A case with a pending HITL decision SHALL be in `待你决定`; a closed case SHALL be in `已关闭`; the empty state SHALL offer `提交 BP` and `打开已有案件`.

#### Scenario: A case waiting on H2

- **WHEN** a case has a pending `candidate_disposition`
- **THEN** it appears under `待你决定` before any active case

#### Scenario: No cases

- **WHEN** the workspace registry has no run bundle
- **THEN** the surface shows the two entry actions and no empty table
