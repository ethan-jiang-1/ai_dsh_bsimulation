## MODIFIED Requirements

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL report each Lead child session with its `agentPreset`, depth, and label, enforce required roles, and reject `lead` clones, unknown presets, or unreadable logs. At `v14+`, full reviews reconcile unique human proofs (`call_id`/`turn_seq`), require `>= max(3, verdicts)` completed `panelist` children, reject Lead, non-panelist, or multi-verdict writes, attribute every on-disk verdict file to a completed `panelist`, and require `session_verified` PEV.

#### Scenario: Required worker roles pass while role-clone Lead child or missing validator fails

- **WHEN** a full run has a `lead`-preset child, omits `validator`, or has an unreadable child session
- **THEN** `bsim check --gate trace` fails naming the role-clone, missing role, or unavailable child

#### Scenario: v14 trace rejects ghostwritten panel verdicts and unverified human or validator evidence

- **WHEN** a `v14+` `decision_review`/`stress_test` has fewer than `max(3, verdicts)` completed `panelist` children, Lead/non-panelist/multi-verdict writes, an unattributed on-disk `panel/verdicts/*.json`, missing/opening/reused human proof (`call_id` or `turn_seq`), or non-`session_verified` PEV
- **THEN** `bsim check --gate trace` fails naming the violation while `v7–v13` stays exempt
