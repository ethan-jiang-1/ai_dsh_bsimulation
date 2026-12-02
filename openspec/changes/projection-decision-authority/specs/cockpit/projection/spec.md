## ADDED Requirements

### Requirement: The pending decision a projection reports is one the writer accepts

The projection SHALL offer a pending decision (`ask.hitl`) only when the state writer would accept at least one option of that type at the run's current phase and status, and SHALL NOT invent a phase window the writer refuses. `process.refusals` SHALL name only requests the decision ledger has not yet resolved.

#### Scenario: A decision the writer refuses is never offered

- **WHEN** a `decision_review` run stands at `reviewed` on the candidates route, or a run was disposed `superseded`, or its phase is `closed`
- **THEN** the projection offers no `candidate_disposition` before `validated`, offers no answerable decision on a superseded or closed run, and reports no block request the ledger already resolved

#### Scenario: The accepted path still offers its decision

- **WHEN** a `finalize`-route run stands at `reviewed` with no recorded H2, or an unblocked run stands at a phase whose decision is unrecorded
- **THEN** the projection offers that decision with its full option set

#### Scenario: A blocked run reports the block, not the decision that would leave it

- **WHEN** a run is `status: blocked`, with or without an exhausted candidate route
- **THEN** the projection reports `hitl.blocked` with the retry-cap wording when the cap applies and the resume guidance otherwise, even though the writer would accept `block_disposition resume|supersede` — leaving the block is not the next decision to take
