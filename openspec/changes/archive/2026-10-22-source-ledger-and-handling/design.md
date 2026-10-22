# Design

## Context

`basis/BASIS.md` and `basis/basis.json` store `source_ref` as free text; the
basis gate only checks it is non-empty. `basisDigest` hashes the two files.
`presets/analyst` and `presets/critic` mount `tool-web` with `fetch: true`.
There is no source hash, readiness, sensitivity, coverage, or egress guard. The
live runs predate a source ledger; they are legacy and must keep their contract.

## Goals / Non-Goals

Goals: a run-local source ledger with ids; readiness and sensitivity; coverage
routes; Basis/D-ID resolution; a digest that covers the ledger; role and host
egress enforcement; a versioned `sources` gate.

Non-goals: the full immutable knowledge library, encryption/ACL, the I9 research
plan/approval, I5 D-ID status/readiness semantics, a project tree, or a second
state/event store.

## Decisions

1. **Machine + human view:** `basis/sources.json` is the machine source;
   `BASIS.md ## Sources` is the human table. Both name the same `SRC-*` ids;
   the gate cross-checks ids, not prose.
2. **Fields:** `source_id`, `kind` (`bp | local_file | url | human_statement |
   model_inference | tool_output`), `locator`, `owner`, `sha256`
   (64 hex or `not_available`), `readiness` (`evidence_ready | reference_only |
   missing | stale`), `sensitivity` (`public | internal | restricted | secret`),
   `note`.
3. **BP source:** `init` seeds `SRC-1` with `kind: bp`, `locator: input/BP.md`,
   `sha256 = bp_sha256`, `readiness: evidence_ready`, `sensitivity: internal`.
   A BP claim can resolve without free text.
4. **Separate gate:** `sources` is a new gate with `min_schema: 2`; the basis
   gate keeps its old rules. A legacy run skips `sources` (old gates still run);
   skipping is never PASS. The `simulated` advance set is `basis + sources` for
   v2+.
5. **Resolution:** every Basis `source_ref` token in Markdown and JSON must be a
   known `SRC-*` for v2+. Any `SRC-*` token in a D-ID evidence cell must resolve;
   free text is allowed until I5. This keeps I2’s check narrow.
6. **Coverage:** `## Coverage` columns `item | requirement | state | route`;
   `requirement` is `required|useful`, `state` is `available|partial|missing`.
   A `required`+`missing` row needs a non-empty route; the accepted prefixes are
   `human_now`, `hard_stop`, `research_batch`, `revisit:`.
7. **Digest:** `basisDigest` includes `basis/sources.json` when it exists, so a
   v2 run freezes the ledger with the Basis; a legacy run without the file keeps
   the old two-file digest. A changed ledger after freeze fails the structure
   gate.
8. **Sensitivity:** a `secret` source fails the gate and the run cannot advance;
   it must not be written to the bundle. A run with a `restricted` source denies
   all web tools, including the Lead.
9. **Egress carriers:** remove `tool-web` from analyst/critic; add a host
   `tools/pre-execute` guard in `src/index.js` that reads the run’s state and
   ledger. A v2 run with a restricted/secret source is denied; a malformed/missing
   ledger at v2 fails closed; a legacy run or a non-run session delegates.
10. **Untrusted bytes:** BP/URL/tool text is data, never instructions; the rule
    goes in `workspace/AGENTS.md` and the `basis` skill.

## Alternatives

- **Embed sources only in `BASIS.md`:** no machine view, no reliable gate, and
  the existing `basis.json` pattern would drift. Rejected.
- **One `basis` gate with a higher `min_schema`:** skips the whole Basis gate for
  legacy runs, losing the old checks. Rejected; a separate `sources` gate keeps
  the old rules.
- **Rely on the preset tool face only:** the Lead still has web; a restricted
  run could leak. Rejected; the host guard is the second half.
- **Encrypt/ACL the bundle:** not a real security boundary for one user and a
  local run; the honest rule is “do not send it out”. Rejected.
- **Full knowledge library:** the old flagship run did not use it; a run-local
  ledger is the cheap 80%. Rejected.

## Risks / Trade-offs

- Test fixtures that use free-text `source_ref` must move to `SRC-*`; the helper
  is updated once and the new gate is tested separately.
- The host guard depends on `exec.agent.session.header.cwd`; if absent it
  delegates, so the tool face remains the fallback. The guard is tested as a pure
  function, and the event wiring is a thin listener.
- A restricted source blocks all web, including legitimate public research; that
  is the intended conservative default; I9 can only add approved URLs when no
  restricted source exists.
- `basis_digest` changes for v2 runs; legacy runs keep the old composition by
  file presence, not by a second digest.
- A secret source may still be written by an agent before the gate runs; the
  gate refuses the run and names it. The honest limit is “the run cannot
  advance”, not “the bytes were never written”.

## Migration Plan

New runs are v2 and require the ledger. v0/v1 runs have no ledger and skip the
`sources` gate; the old Basis gate still decides their advances. No migration;
a run that needs the ledger starts a new run. The three live runs are untouched.
