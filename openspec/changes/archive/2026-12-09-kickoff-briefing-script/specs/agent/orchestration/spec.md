# Delta for agent/orchestration

## ADDED Requirements

### Requirement: The Lead opens every simulation with a kickoff briefing before the first decision card

Before the first decision card of a new simulation, the Lead SHALL speak one plain sentence, then post a kickoff briefing of at most 12 lines: the decision, quick findings placed before the card, and five stages (确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付; English Frame · Basis · Simulate · Review · Decide), each marked as needing the human or not. Before the case exists, user-visible text SHALL NOT contain internal words; phase briefs SHALL use the same stage names with an `n/5` count.

#### Scenario: The briefing precedes the first card and names the five stages

- **WHEN** the shipped `start` skill and the communication reference are inspected
- **THEN** the opening-line step precedes the kickoff-briefing step, which precedes the H0 card step; both carriers name the five stages with the human-needed markers and cap the briefing at 12 lines; and the Chinese and English templates carry the same stage names

#### Scenario: Pre-case wording bans internal words and findings come before the card

- **WHEN** the `start` skill's wording rules are inspected
- **THEN** it bans `CURRENT.md`, skill names, `schema`, hashes, `fixture`, `H0/H1/H2`, `PEV`, `gate`, and the retired Basis synonym listed in the skill before the case exists, pins the Basis word to 推演依据, requires findings before the card, and gives the H0 card plain-language headers instead of `H0`

#### Scenario: Phase briefs count five stages

- **WHEN** the communication reference's phase brief templates are inspected
- **THEN** both languages headline `n/5` with a stage name and no six-step count remains
