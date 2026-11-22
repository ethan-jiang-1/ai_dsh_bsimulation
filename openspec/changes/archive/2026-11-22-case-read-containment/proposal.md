# Proposal: case-read-containment

## Why

The final gate stamps a `FINAL.md` that lives outside the case: with
`deliverables/` moved outside and symlinked back, `bsim check --gate final`
answers `PASS` while `/bizsim/final` answers 400 `symlink-final`
([BUG-192](../../../_backlog/bugs/BUG-192-final-containment-gate.md)). The same
hole lets the brief gate PASS on a symlinked `assessment/DECISION.json` and the
projection render the outside brief
([BUG-198](../../../_backlog/bugs/BUG-198-g18-read-containment.md)), even though
`openspec/specs/run-gates/spec.md` already says a read that traverses a symlink
outside the canonical case root SHALL fail naming `G18`. Only the write layer,
the receipt reader, and the FINAL route call `assertContainedPath`; the read
layer is two bare `fs` calls, so every gate, projection, process, and helper
read re-implements the obligation — or forgets it.

## 可观察断言

- 入口: `bsim check <case> --gate final` and `GET /bizsim/final?run=<case>` on a
  case whose `deliverables/` (or `deliverables/FINAL.md`) is a symlink to a
  directory outside the case; `bsim check <case> --gate brief` on a case whose
  `assessment/DECISION.json` is such a symlink.
- 看到: the gate fails naming `G18`, the route answers 400, the projection
  reports `final.exists:false`, the process summary reports `closedPending`, and
  the Brief renders the read failure — never an outside document.
- 反例: restore a bare `fs.existsSync` for the FINAL in `gates/final.mjs`; the
  case `the final gate refuses a FINAL outside the case` goes red and the gate
  PASSes the outside file.

## What Changes

- One case-read owner in `lib/read.mjs`: `caseFiles(runDir)` (contained
  `exists`/`read`/`stat`/`list` via `assertContainedPath`, `G17`/`G18`) and
  `finalFile(runDir)` (the one FINAL predicate: contained, no symlinked segment,
  a regular file).
- Every case-document reader on the gate, projection, process, publish, and HITL
  path goes through them; the raw `exists`/`read` exports are removed.
- The final gate, projection, process, and route consume the same `finalFile`;
  the three read-only consumers degrade (failed gate / absent / `closedPending`)
  instead of serving an outside file or crashing.
- `checks/gates/document-only.mjs` gains a rule: no bare case reads in the gate
  bodies and `cockpit/projection.mjs`/`process.mjs`.
- 明确不做：no write-path change (already contained), no storage/transfer change
  (`case-archive`/`case-export`/`case-adopt` copy a bundle), no new route, no
  client copy.

## Capabilities

### New Capabilities

- none: `run-gates` and `cockpit` own the behavior.

### Modified Capabilities

- `run-gates`: one reader decides whether a case document is inside the case.
- `cockpit`: the FINAL consumers agree, and a read-only consumer degrades
  instead of serving content read through a symlink.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.mjs`,
  `packages/bizsim-pack/src/lib/gates/*.mjs`,
  `packages/bizsim-pack/src/cockpit/{projection,process,routes}.mjs`,
  `packages/bizsim-pack/src/lib/{state,brief-core,brief-readiness,brief-render,posture,navigation,ledger,decisions,digest,check,trace,manual,publish}.mjs`,
  `packages/bizsim-pack/src/hitl/{answers,egress}.mjs`,
  `checks/gates/document-only.mjs`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, plus the tests below.
- Compatibility: ordinary cases, missing documents, and case-internal symlinks
  keep their behavior; a case whose document leaves the root now fails G18
  instead of being read. No state format changes.
- Acceptance: the two cards' named regressions red before and green after; each
  card's own `prove-red` RED then GREEN; ordinary gates and the full suite green.

## Decomposition

- source_issue: `BUG-192-final-containment-gate`
- change_count: 1
- this_change: none
- carried_issues: `BUG-198-g18-read-containment`
- why_this_many: one contract family: every case read resolves inside the case
  root through one reader, and FINAL is one fact with four consumers.
- not_split_because: the FINAL gate, the brief gate, the projection, and the
  process read the same case root through the same predicate; splitting them
  re-creates the four-implementation defect.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/read.mjs` (`caseFiles`, `finalFile`)
- seam: gate
- bounded question: which reads may resolve outside the case, and who answers
  for FINAL?
- adjacent contracts: G17/G18; the FINAL route's `symlink-final` refusal; the
  projection/process degrade path.
- evidence seam: the real gate runner (`runGate`/`bsim check`) and the registered
  cockpit routes.
- not in scope: the write path (`write.mjs` is already contained), bundle
  transfer (`case-archive`/`case-export`/`case-adopt`), the client bundle, and
  read-failure attribution beyond containment (BUG-194/195).
- triggered policies: `CHARTER.md` (one artifact channel: contained reads and writes)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `caseFiles`/`finalFile` in `lib/read.mjs`
- discovery entry: `bsim check` and the cockpit routes
- earliest capture layer: the case-read helper
