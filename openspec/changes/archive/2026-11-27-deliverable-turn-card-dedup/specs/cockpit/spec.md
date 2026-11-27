## ADDED Requirements

### Requirement: DeliverableTurnCard renders only for the latest turn in a session

When multiple `DeliverableTurnCard` instances mount across turns in the same bound BizSim session, `DeliverableTurnCard` SHALL advance `latestTurnBySession` and notify subscribed instances only inside `useEffect` (never during render), causing earlier turn instances (`seq < latestTurnBySession[sid]`) to re-render to `null` and leaving only the latest ready turn card visible.

#### Scenario: Earlier turn card hides after a later turn mounts in render-then-effect order

- **WHEN** Turn 1 (`seq: 1`) mounts and settles, and Turn 2 (`seq: 2`) subsequently mounts and runs its effect for the same `sessionId`
- **THEN** `latestTurnBySession[sessionId]` advances inside Turn 2's effect, Turn 1's listener fires, and Turn 1 re-renders to `null` while Turn 2 renders `.bsim-turn-card`
