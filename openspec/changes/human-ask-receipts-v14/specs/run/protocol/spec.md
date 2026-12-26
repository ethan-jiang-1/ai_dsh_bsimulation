## MODIFIED Requirements

### Requirement: Decisions carry provenance, unique ids, finite phase-bound options, and machine-first ordering

`bsim decide` SHALL append decisions to `decisions/DECISIONS.md` with explicit owner provenance, monotonic `DEC-*` IDs, idempotent `call_id` retry deduplication, and machine facts ahead of user notes. At `v14+`, `--owner human` SHALL verify a valid `ask_receipt` (or `user_turn` when `--call-id` is omitted) and record `proof=*`; `--owner operator` SHALL record `proof=operator`. `bsim rerun` SHALL invalidate only per-iteration checkpoints, preserving `frame_run` and `research_approve`.

#### Scenario: Unique decision IDs and machine-first provenance cannot be shadowed

- **WHEN** `bsim decide` appends decisions after a deleted ID or with a user note mimicking `basis_digest=...` or `call_id=...`
- **THEN** the new `DEC-*` ID never reuses a prior ID and machine-authored facts precede user notes

#### Scenario: Repeated decide calls with identical call_id are idempotent and conflicts fail closed

- **WHEN** `bsim decide --call-id <id>` is invoked twice with matching `(type, option)` versus a conflicting `(type, option)` or malformed `call_id`
- **THEN** matching retries return the original `DEC-*` ID without duplicating rows or mutating `state.json`, while conflicts or malformed IDs exit non-zero without writing

#### Scenario: Unknown option or wrong phase appends no decision row

- **WHEN** `bsim decide` receives an undeclared option or a decision type disallowed in the current phase
- **THEN** the command exits non-zero and `decisions/DECISIONS.md` is unchanged

#### Scenario: v14 human decisions require non-pending receipts while rerun preserves whole-case approvals

- **WHEN** a v14+ case invokes `bsim decide --owner human` without proof or with a `pending`/skipped `call_id`, versus with a valid receipt, real chat turn, or `--owner operator`, or runs `bsim rerun`
- **THEN** missing, pending, or skipped proofs exit non-zero, valid proofs record `proof=ask_receipt|user_turn|operator`, and `bsim rerun` invalidates only per-iteration checkpoints while keeping `frame_run` and `research_approve` valid
