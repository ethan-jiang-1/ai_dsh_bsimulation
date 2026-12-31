## MODIFIED Requirements

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the bilingual `bizsim` dictionary in both `zh` and `en` with identical key sets, zero CJK literals outside `zh`, and zero engineering jargon, patronizing labels, commercial taboos, or flippant colloquialisms. Each rendered sentence SHALL be a single template with placeholders, and relative timestamps SHALL match the resolved copy locale (`zh`/`en`).

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en`, no CJK literal exists outside the `zh` dictionary, and the full `zh` dictionary avoids patronizing labels, commercial taboos (such as death/autopsy metaphors), flippant colloquialisms, and internal design jargon

#### Scenario: Commercial vocabulary purification and hover audit tooltips

- **WHEN** the cockpit surfaces render tabs, document links, Decision Desk audit counts, What-If KPIs, expert artifact buttons, settings, and read-only viewer notices in `zh` and `en`
- **THEN** commercial labels replace internal jargon (`tab.guide` as `Decision Brief` / `商业决策简报`, `view.decision` as `Decision Desk` / `决策台`, `brief.final`, evidence docs, `view.instrument`, `studio.criteriaTitle`, `studio.whatIf*`, `D-ID`/`DEC`, `cases.newSession`, `H0`/`PEV-*`, expert artifact buttons, settings/readonly copy) while raw paths or formula IDs stay inspectable via `title` tooltips

#### Scenario: A rendered sentence is one template and the clock matches its language

- **WHEN** a count, a dissent label, a PEV summary, a reliability clause, a
  readiness badge, a document action, or a relative timestamp renders in `zh`,
  `en`, or a host locale the dictionaries do not ship
- **THEN** the sentence keeps its classifier/word order in both languages, and
  the timestamp uses the same locale as the copy around it
