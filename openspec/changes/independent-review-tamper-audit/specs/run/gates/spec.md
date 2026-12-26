## MODIFIED Requirements

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL report each child session of the linked Lead with its `agentPreset`, depth, and label, enforce the required role set, and reject `lead`-preset clones, unknown presets, or unreadable logs. At `v14+`, `decision_review`/`stress_test` SHALL also reconcile human decision proofs, require `>= max(3, verdictFiles.length)` completed `panelist` children, reject Lead writes or single-seat multi-verdict ghostwriting, and require `session_verified` when PEV applies.

#### Scenario: Required worker roles pass while role-clone Lead child or missing validator fails

- **WHEN** a full run has a `lead`-preset child, omits `validator`, or has an unreadable child session
- **THEN** `bsim check --gate trace` fails naming the role-clone, missing role, or unavailable child

#### Scenario: v14 trace rejects ghostwritten panel verdicts and unverified human or validator evidence

- **WHEN** a `v14+` `decision_review`/`stress_test` has fewer than `max(3, verdicts)` completed `panelist` children, a Lead or single-seat writing multiple `panel/verdicts/*.json`, missing human proof, or non-`session_verified` PEV
- **THEN** `bsim check --gate trace` fails naming the violation while `v7–v13` stays exempt

### Requirement: PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper

A PEV lane SHALL allow at most three numeric iterations (rejecting duplicate names like `iter-1`/`iter-01`), require `DISPOSITION.md` rows plus `## Next`, match `validated_by` to a `validator` child (including bare UUIDs), keep `PLAN.template.md` headers unquoted, and fail if Lead mutated `VALIDATE.md` (via shared tamper audit). At `v14+`, `Hook results.evidence` SHALL be non-fluff (`>= 8` non-space chars) with a verifiable anchor, emitting 3-state `validator_provenance`.

#### Scenario: Attempt cap, duplicate iter directories, bare-UUID validator, and Lead tampering checks

- **WHEN** a lane reaches `iter-4`, contains `iter-1` and `iter-01`, omits `## Next`, sets `validated_by` to an `analyst` UUID, or shows Lead mutating `VALIDATE.md`
- **THEN** `bsim check --gate pev` fails naming the violation while a clean `validator` bare-UUID session passes

#### Scenario: v14 PEV rejects fluff evidence and emits structured validator_provenance

- **WHEN** a `v14+` PEV lane records `"已检查通过"` or runs with unset `DSH_HOME`, absent log, or verified validator log
- **THEN** fluff evidence fails `checkPev`, anchored evidence passes, and `validator_provenance` reports `unverified_no_home`, `unverified_no_session`, or `session_verified`
