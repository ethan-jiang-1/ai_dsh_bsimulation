## ADDED Requirements

### Requirement: State mutation commits state.json and derived CURRENT.md atomically

`mutateState` SHALL validate the next state and derive `CURRENT.md` before writing, and SHALL commit `state.json` and `CURRENT.md` transactionally so any failure in `deriveCompass` or `CURRENT.md` write leaves `state.json` and `CURRENT.md` unchanged.

#### Scenario: deriveCompass fails with G18 during mutateState

- **WHEN** `frame/GOAL.md` is an escaping symlink and `mutateState` attempts a state transition
- **THEN** `mutateState` throws `GrammarError` (`G18`) and both `state.json` (including `phase` and `revision`) and `CURRENT.md` remain unchanged
