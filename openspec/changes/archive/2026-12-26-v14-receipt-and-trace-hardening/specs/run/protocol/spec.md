## MODIFIED Requirements

### Requirement: Decisions carry provenance, unique ids, finite phase-bound options, and machine-first ordering

`bsim decide` SHALL append decisions to `decisions/DECISIONS.md` with explicit owner provenance, monotonic `DEC-*` IDs, idempotent `call_id` retries, and machine facts ahead of user notes. At `v14+`, `--owner human` requires an unconsumed `ask_receipt` or (without `--call-id`) a fresh post-prompt, post-unresolved-ask `user_turn` (`turn_seq=<n>`). `--owner operator` records `proof=operator`. `bsim rerun` invalidates only per-iteration checkpoints.

#### Scenario: Unique decision IDs and machine-first provenance cannot be shadowed

- **WHEN** `bsim decide` appends decisions after a deleted ID or with a user note mimicking `basis_digest=...`, `call_id=...`, or `turn_seq=...`
- **THEN** the new `DEC-*` ID never reuses a prior ID and machine-authored facts precede user notes

#### Scenario: Repeated decide calls with identical call_id are idempotent and conflicts fail closed

- **WHEN** `bsim decide --call-id <id>` is invoked twice with matching `(type, option)` versus a conflicting `(type, option)` or malformed `call_id`
- **THEN** matching retries return the original `DEC-*` ID without duplicating rows or mutating `state.json`, while conflicts or malformed IDs exit non-zero without writing

#### Scenario: Unknown option or wrong phase appends no decision row

- **WHEN** `bsim decide` receives an undeclared option or a decision type disallowed in the current phase
- **THEN** the command exits non-zero and `decisions/DECISIONS.md` is unchanged

#### Scenario: v14 human decisions require non-pending receipts while rerun preserves whole-case approvals

- **WHEN** a v14+ case invokes `bsim decide --owner human` with only an opening BP prompt, after a `pending`/skipped `ask_user_question` without a later reply, or reusing a consumed `call_id`/`turn_seq`, versus with an unconsumed receipt, fresh post-prompt chat turn, or `--owner operator`, or runs `bsim rerun`
- **THEN** opening, unresolved, or reused proofs exit non-zero, valid proofs record `proof=ask_receipt` or `proof=user_turn; turn_seq=<n>` or `proof=operator`, and `bsim rerun` invalidates only per-iteration checkpoints while keeping `frame_run` and `research_approve` valid
