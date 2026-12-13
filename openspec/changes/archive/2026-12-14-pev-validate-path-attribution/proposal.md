# Proposal: pev-validate-path-attribution

## Why

The PEV gate attributes a `VALIDATE.md` mutation by looking for the literal substring `pev/<lane>/iter-<n>/VALIDATE.md` in the serialized tool input. A `bash` call that sets `workdir` to the lane, or runs `cd pev/<lane>/iter-<n> && … > VALIDATE.md`, splits that path into separate fields or shell words, so the substring never appears and the tamper check misses a real write (BUG-741). A read-only command that mentions the path (`cat … 2>/dev/null`) must keep passing.

## 可观察断言

- 入口: `bsim check <run> --gate pev` on a case whose Lead session log records a `bash` write of the lane's `VALIDATE.md`.
- 看到: the gate fails naming the Lead mutation for the direct path, the `workdir` form, and the `cd` form alike; the same shapes used only to read the file stay green.
- 反例: restoring the substring-only attribution makes the `workdir` and `cd` forms pass again.

## What Changes

- One shell reader (`src/lib/shell.ts`) tokenizes a command and resolves the paths a writer statement writes, honouring `workdir` and `cd`; the host fence and the PEV gate share it.
- `checkLeadValidateTampering` matches the resolved targets against the lane's `VALIDATE.md`, in addition to the existing substring attribution; a call is recorded only when a statement actually writes a `VALIDATE.md`.
- 明确不做: no change to the PEV verdict requirements, the validator identity check, or the attempt cap; no `vendor/dsh` edit.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/shell.ts` (new shared reader), `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/hitl/egress.ts` (uses the shared tokenizer)
- Compatibility: a direct-path write keeps its existing attribution; a read-only command keeps passing; a validator's own write is still excluded by origin.
- Acceptance: `tests/lib/gates/gates.spec.ts` (the named regression plus the BUG-586 read/write matrix), the gate/evidence/host suites, `pnpm backlog:prove-red BUG-741`.

## Decomposition

- source_issue: `BUG-741-pev-lead-tamper-check-bypassed-by-bash-workdir-or-cd`
- change_count: 1
- this_change: `pev-validate-path-attribution`
- carried_issues: none
- why_this_many: one contract (a shell write is attributed by its resolved target) and one shared owner (`lib/shell.ts`).
- not_split_because: the tokenizer is the mechanism; both the fence and the gate must read a command the same way.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/shell.ts`
- seam: gate
- bounded question: is a Lead's `VALIDATE.md` mutation attributed by the path the shell actually writes, or by a substring of the serialized call?
- adjacent contracts: `run/gates` PEV anti-tamper, `R-021`/`R-023` session-log provenance
- evidence seam: gate evaluation over a real v4 session log (`tests/lib/gates/gates.spec.ts`)
- not in scope: PEV disposition/identity rules, the app log reader, the host fence's protected-file set
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/shell.ts`
- discovery entry: `bsim check --gate pev`
- earliest capture layer: gate evaluation (`tests/lib/gates/gates.spec.ts`)
