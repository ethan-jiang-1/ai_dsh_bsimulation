# Design

## Context

The case is the product unit (D32/D33), but the entry is the old run manual:
`AGENTS.md` asks for `NODES.md`, `state.json`, `frame/GOAL.md`, `RUN_RECORD.md`,
`CURRENT.md`, and `RUN.md` before phase work (2,322 words across seven files).
The six Lead skills already exist; the Lead preset mounts
`dsh-agent-instructions`, `dsh-skill-filesystem` (custom root, default roots
off), and `dsh-tool-skill`. No entry file names a skill.

`CURRENT.md` is derived but carries only machine fields and a static next action
that is wrong at `simulated`, after the H1 route, and at `closed`. `RUN.md` has
a `## Decision question` field that `bsim list` reads, but H0 never writes it.
`bsim status` warns on manual drift; old runs keep their snapshot (CHARTER §9).

DSH facts that bound the design:

- `dsh-agent-instructions` injects the candidate chain from the project root to
  the session cwd, supports `instructionFileCandidates`, has a byte budget, and
  refreshes on a successful first-party `read`/`write`/`edit` or resume, not a
  watcher.
- `dsh-skill-filesystem` discovers directory bundles/flat files, validates
  kebab-case names, and with `includeDefaultRoots: false` sees only the custom
  root. `dsh-tool-skill` renders name + capped description and loads a body on
  demand; loaded bodies are retained tool history.
- `dsh-system-prompt` can contribute a scoped section/context, but adding that
  host plugin is deferred to T-012 unless the probe shows the injected compass
  is skipped or stale.

## Goals / Non-Goals

- Goal: after `AGENTS.md` + `CURRENT.md` + the named entry skill, an agent can
  state question, phase/status, next action, entry skill, and gate without
  reading `NODES.md`, `state.json`, or scanning the tree.
- Goal: one owner for each rule; the router keeps invariants, `reference/` owns
  detail, the skill owns procedure.
- Goal: route `simulated`, `reviewed`, `validated`, `closed`, `blocked`, and
  `superseded` honestly, including the `validated → reviewed` and
  `candidates → reviewed` returns.
- Non-goal: on-demand init/structure/v8 (A2); workspace labels (B1); cockpit
  cases home (T-013); skill rename; generated `MAP.md`; prompt-section plugin;
  migration of v7 runs.

## Decisions

1. **`CURRENT.md` is the one compass and cover.** Question, phase, status label
   plus raw enum, iteration, schema, active decision/candidate, next action,
   entry skill or none, next gate, FINAL path/existence. Machine-only fields
   (`revision`, `basis_digest`, `session_id`, `updated_at`) stay in `state.json`
   so the compass stays ≤40 lines. `CURRENT` is derived by `bsim`; a second
   rewrite from the same state/files is byte-identical.
2. **Question source is `RUN.md` `## Decision question`.** `init` keeps the
   `TBD in H0.` placeholder; the `intake` skill writes the exact question at H0;
   `CURRENT` and `bsim list` read it through one `readQuestion(runDir)` and show
   `(H0 pending)` only while it is a placeholder. `frame/GOAL.md` remains the H0
   frame authority; the question is a one-line identity, not a frame duplicate.
3. **The resolver is a pure function of state + recorded decisions.** It reads
   phase, status, `review_route`, `active_candidate`, and
   `candidate_disposition`, and returns at most one entry skill. `simulated`
   resolves `simulate` and the skill names `synthesize` when analysis, panel,
   and PEV-A are complete. `reviewed` resolves `synthesize` (no route),
   `deliver` (finalize), `candidate` (candidates, no active candidate), or
   `deliver` (candidates after PEV-C/H2); the change-design discriminator for an
   incomplete candidate is tested on both return paths. `closed` resolves
   `deliver` until `accepted_working_view`, then none. `blocked`/`superseded`
   resolve none.
4. **One reader, no cycle.** Extract read-only decision parsing to
   `src/lib/decisions.mjs` (`decisionRows`, `latestDecision`, `hasDecisionType`,
   `hasDecisionTypeAt`, `decisionNoteValue`) and re-export from `ledger.mjs`.
   `src/lib/navigation.mjs` owns `phaseSkill`, `nextAction`, `nextGate`,
   `readQuestion`, and `deriveCompass`; it reads files but never imports
   `state`. `state.writeCurrent` calls `deriveCompass`; `deriveCurrent` remains
   the pure state-only base. The `nextGate` static map is checked against
   `phaseGates` for every run type.
5. **L0 injection uses the public `agent-instructions` config.** The Lead row
   sets `instructionFileCandidates: [AGENTS.md, CLAUDE.md, CURRENT.md]` with the
   existing 65,536-byte budget. The router still says to read `CURRENT` so a
   touch-driven refresh or a client without the candidate list has a fallback.
   A refresh-per-turn prompt section is T-012, not this change.
6. **The skill names stay.** The Lead custom root is the only scanned root
   (`includeDefaultRoots: false`); `bizsim-` adds deployment churn and breaks
   `/name` docs without a collision. A catalog test asserts unique names.
7. **No generated map.** `README.md` becomes the static case map (path, role,
   read depth, authority, created-at); a doc test compares it to the top-level
   path list in `navigation.mjs`. T-014 reopens a generated map only if the
   probe still scans.
8. **Reference owns detail; root files stay as v7 shims.** `NODES.md` becomes a
   three-line shim; `method-library.md` and `question-patterns.md` move to
   `reference/` with two-line root shims. `MANUAL_FILES` gains conditional
   reference checking; old runs without `reference/` are not warned about files
   they never had.
9. **No schema bump.** No new required artifact or gate lands. A v7 run created
   by this change uses the new manual/reference but the same old 19-file
   structure gate. A2 owns v8.

## Alternatives

- Per-case `phases/<phase>.md` cards: duplicate the skill procedure, drift, add
  files to every case. Rejected.
- One `NAV.md` with all phase rules: re-creates the front-loaded manual.
  Rejected.
- Static phase → skill table: false at `simulated` (two skills) and `reviewed`
  (three routes + returns). Rejected.
- `bizsim-` skill prefix: no collision evidence; breaks installed profiles and
  `/name` docs. Rejected.
- Generated `MAP.md` + `bsim map`: new derived file/command, duplicates
  `README`/`OWNERS`/`PHASES`; no measured need. Rejected; T-014.
- `ctx.systemPrompt.section` now: a new host plugin before the public candidate
  list is measured. Deferred T-012.
- Nested `AGENTS.md` as phase cards: touch-driven/ directory-bound, not every
  phase has a directory, and the injection persists after leaving. Rejected as
  the primary carrier; optional guardrails later.
- One big change including v8: couples a reversible routing/manual edit with
  init/gate/schema behavior. Rejected.

## Risks / Trade-offs

- **Hard rule lost in the router.** Mitigation: migration matrix by section +
  invariant-marker test; reference files own detail; the review checklist names
  the lost-rule test.
- **Resolver drift from `phaseGates`.** Mitigation: `nextGate` test against
  `phaseGates`; exhaustive state matrix including returns.
- **Stale compass after `advance`.** Mitigation: router read fallback; probe;
  T-012 if still stale/skipped.
- **Link migration breaks docs/checks.** Mitigation: root shims, link sweep,
  `doc-contract` NODES assertion moves to `reference/PHASES.md`, workspace gate
  updated.
- **Manual drift noise on old runs.** Expected by CHARTER §9; closed runs skip
  the check; reference files are conditional.
- **Profile copies keep old skills.** The `bizsim` profile is symlinked;
  non-symlink profiles need reinstall. Probe the symlink profile first.
- **Portability overclaim.** Case content/reference are portable; skills and
  `bin/bsim` are pack/host dependencies; the case says so.

## Migration Plan

- New runs copy `reference/` and the root shims; the v7 structure gate still
  finds `AGENTS.md`, `NODES.md`, `method-library.md`, `question-patterns.md`,
  `CURRENT.md`, and the rest.
- Existing runs keep their copied manual byte-for-byte. `bsim status` may warn
  `stale AGENTS.md/NODES.md`; that is the snapshot contract, not a failure.
- No migration, no rename, no second writer.
- A2 (v8) is a separate dependent change; this change leaves
  `RUN_SCHEMA_VERSION` at 7.
