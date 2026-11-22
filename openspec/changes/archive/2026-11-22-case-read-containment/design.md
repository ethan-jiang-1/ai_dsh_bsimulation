# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-192 | `deliverables/` or its FINAL is a symlink out of the case | the gate PASSes, the page says delivered, the route 400s | `tests/lib/gates/artifact-gates.spec.mjs` :: `the final gate refuses a FINAL outside the case` |
| BUG-198 | `assessment/DECISION.json` is a symlink out of the case | the brief gate PASSes and the projection renders the outside brief | `tests/lib/gates/artifact-gates.spec.mjs` :: `a brief symlink outside the case fails G18` |

## Context

`lib/read.mjs` is two bare calls (`exists`, `read`). Fourteen modules import it
and every gate reads its documents through it, but nothing binds the call to a
case root, so `assertContainedPath` — already used by the write layer, the
receipt reader, and the FINAL route — never runs on reads. A symlinked
`deliverables/`, `assessment/DECISION.json`, or `basis/BASIS.md` is therefore
read from outside the case and the gate stamps it. The FINAL fact has four
consumers (gate, route, projection, process) with three different answers, and a
fifth (`publishRun`) that also reads the file.

## Goals / Non-Goals

Goals: one reader decides every case-document read; FINAL has one predicate that
all consumers use; a read that leaves the case fails with its rule id; a read-only
consumer degrades instead of serving outside content or crashing; case-internal
symlinks and missing documents keep their behavior.

Non-goals: the write path (already contained), bundle transfer
(`case-archive`/`case-export`/`case-adopt`), the client bundle, and read-failure
attribution beyond containment (BUG-194/195).

## Decisions

1. **`caseFiles(runDir)` is the read owner.** It exposes `exists`, `read`,
   `stat`, `list`, and `path`, each resolving through `assertContainedPath(root,
   target)`: a `..` escape fails `G17`, a symlink whose realpath leaves the root
   fails `G18`, and a symlink whose target stays inside is read normally. A
   missing document is `exists:false`, never an error. The raw `exists`/`read`
   exports are removed, so a new reader cannot import the uncontained pair.
2. **`finalFile(runDir)` is the one FINAL predicate.** Containment with
   `rejectSymlinks: true` plus `lstat(...).isFile()`: any symlinked segment, a
   directory, or a missing file is not a deliverable. The route keeps its
   `symlink-final` code; the gate turns the `GrammarError` into a failed gate
   naming `G18`; the projection reports `final.exists:false` and records the
   error; the process reports the FINAL absent. `publishRun` uses it too.
3. **Gate failures propagate.** `evaluateGate` already turns a `GrammarError`
   into `{ok:false, errors:[message]}`, so the gate bodies do not catch: they
   let the reader throw. A contained-out document fails the gate with its rule
   id, which is what the contract asks.
4. **Read-only consumers degrade, never 500.** `buildProjection` and
   `buildProcessDetail` create one reader, and each document read that may be
   contained-out is wrapped once: the projection records the message in
   `errors[]` and keeps its shape; the process records it and treats the
   document as absent. `isRunDir` is containment-aware, so a symlinked identity
   document is `not-a-run` (404), not a crash.
5. **Transitive readers use the owner.** `state`, `brief-core`,
   `brief-readiness`, `brief-render`, `posture`, `navigation`, `ledger`,
   `decisions`, `digest`, `check`, `trace`, `manual`, `publish`, and the two
   `hitl` modules create `caseFiles(runDir)` for the paths inside the case; pack
   files, the DSH session log, home records, and HTTP bodies stay raw reads
   because they are not case documents.
6. **The static gate names the channel.** `checks/gates/document-only.mjs`
   forbids a bare `fs.existsSync`/`readFileSync`/`readdirSync`/`statSync` in
   `lib/gates/**` and `cockpit/{projection,process}.mjs`; every read there is a
   case read, so the rule needs no allowlist. The helper modules are proven by
   their callers and the suite; the gate is the graduation for the hot surface.

## Alternatives

- **Check containment at each gate entry** (lost): the gate reads a document set
  it does not enumerate (evidence files named by FINAL content), so the entry
  cannot know the paths; the reader can.
- **Reject every symlink on every case read** (lost): an internal symlink is a
  legal layout; the escape is the rule, and only FINAL needs the stricter "no
  symlinked segment" because the route already promises it.
- **Let projection/process throw and map to 400** (lost): the page must keep its
  shape and name the broken document; a whole-request failure hides which
  document left the case.

## Risks / Trade-offs

- The sweep is broad (~20 modules). It is mechanical: each read becomes
  `files.read(...)` with the same argument; the full suite plus the gate and
  cockpit suites cover the behavior.
- A read now costs a segment walk and a realpath. Cases are small and the gates
  already parse more than they stat; the e2e budgets are unaffected in practice.
- A case with a symlinked identity document now reads as `not-a-run` (404)
  instead of a 500; that is the honest answer and matches the route's refusal
  language.
- The static rule covers the gate bodies and the two cockpit readers, not every
  helper module; a helper could still be written with raw fs. The reader's
  removed exports make that visible in review, and the named tests cover the
  documented surfaces.

## Migration Plan

No data migration. A case that relied on a document symlink leaving the root
stops being readable and fails with `G18`; the fix is to move the real file in.

## Open Questions

none: the FINAL predicate, the degrade shapes, and the channel rule are decided
here; broadening the static rule to every helper would be a separate hardening.
