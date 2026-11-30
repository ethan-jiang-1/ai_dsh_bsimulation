## ADDED Requirements

### Requirement: A writer's lock wait is a deployable budget, and a malformed one fails closed

The run-bundle writer lock SHALL wait for a healthy peer for a budget of
`BSIM_LOCK_WAIT_MS` milliseconds when that variable is set, and for 2000
milliseconds when it is unset. A set value SHALL be a positive decimal integer of
at most seven digits; any other value SHALL be refused before the writer waits,
naming the variable. A lock whose owner is gone SHALL still be reclaimed
immediately, without spending the budget.

#### Scenario: A budget wider than the hold still leaves exactly one owner

- **WHEN** one process holds a run's writer lock for 2500 ms and two `bsim session`
  writers start with `BSIM_LOCK_WAIT_MS=8000`
- **THEN** exactly one writer succeeds and takes the session, the other fails from
  the locked mutation (`already linked to …`), and the run records one revision

#### Scenario: A malformed budget is refused before waiting

- **WHEN** `BSIM_LOCK_WAIT_MS=soon` and any writer starts
- **THEN** the command exits non-zero, names `BSIM_LOCK_WAIT_MS` on stderr, and
  writes no state

#### Scenario: The default stays fail-fast

- **WHEN** `BSIM_LOCK_WAIT_MS` is unset and a peer holds the lock past the 2000 ms
  default
- **THEN** the waiter fails closed with `run is locked by another bsim process`,
  and a lock whose owner has exited is reclaimed instead of waiting
