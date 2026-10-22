# Fresh-agent sweep — seven-dimension deep review

- date: 2026-10-22 (Asia/Shanghai)
- kind: **review snapshot**, not authority; verify before quoting
- supersedes on grades: [A review](../../_archive/research/2026-10-22-a-review.md) (its claims held at its
  scope; this dig goes one level deeper, so the bar moves with it)
- scope: everything outside `vendor/`, `runs/`, `runtime/`; three parallel
  deep-dives (tests, feedback, flow+rot) plus a fresh-agent entry-chain walk
- method: 1 parent + 3 read-only subagents; every finding below carries a
  file:line or command output; nothing is claimed from static reading alone

## What was actually run

| Check | Result |
|---|---|
| `pnpm verify` | PASS, 9 gates |
| `pnpm test` | PASS, 135/135, ~25s |
| `pnpm test:coverage` | 94.68 lines / 81.82 branches / 97.27 functions; floor 90/75/90 held |
| `pnpm openspec:check` | PASS |
| `pnpm backlog:status` | 2 live cards, 5 active triggers, 0 in-flight changes |
| `probes/e2e/session.mjs` | not re-run this pass; green artifact `runtime/e2e/turn.png` (mtime 18:08 today) proves the chain end-to-end earlier |
| symptom drill | `bsim check --gate panel` on `runs/sample-2` → root cause "phase lag, not gate bug" in 4 read-only commands; live catch: `runs/acme-ai-cost` trace gate correctly rejected a session owned by `runs/sample-2` |

## Scorecard

| # | Dimension | Grade | One-line verdict |
|---|---|---|---|
| 1 | docs / progressive disclosure | **A−** | entry chain ~260 lines to productivity; 295-line method doc with template duplication and 4 stale doc lines are the rot edge |
| 2 | code / test layering | **A−** | clean cli→commands→lib→gates layering; failure-branch debt + contracts/ misplacement + helper duplication |
| 3 | docs / execution / acceptance structure | **A** | layers table + precedence + product/dev gate split + L0–L4 faces + enforced spec-trace 1:1 |
| 4 | context rot / drift | **B+** | markers clean, supersede chain controlled; D13 table break is live, 7/9 research files orphaned, guard blind to presets/ |
| 5 | test assets | **B+** | 135 green, coverage above floor, strong traceability; real e2e lives in probes not tests, failure branches untested, 2 weak proofs |
| 6 | feedback channels | **B+** | e2e page path real and proven today; blind spots: check failures leave no bundle trace, e2e failure path drops its promised evidence, shallow panel gate |
| 7 | backlog → openspec flow | **A−** | mechanical quality exceptional (11/11 delivery records); lifecycle invisible in git ("born archived"), commit granularity < change granularity |

Overall: **healthy, early-stage rot, all fixable**. No dimension is structurally
wrong; every finding below is a located defect, not a design objection.

## Key findings (evidence)

### Dimension 1 — docs / progressive disclosure

- Entry chain AGENTS(85) → CONTEXT-MAP(42) → 00-index(57) → 60-dev-loop(76);
  every doc has `> Read when:`; no sub-INDEX by rule; skills 17–29 lines.
- `_backlog/methods/issues-to-openspec.md` is 295 lines (longest doc): the
  proposal template is written in full at :157-196 while
  `openspec/templates/proposal-template.md` is the declared owner (one-owner
  principle violated); skip_specs explained twice (:22-38, :86).
- Stale doc lines: `tests/README.md:25-26` says `pnpm test` uses tsx (script is
  bare `node --test`); `probes/e2e/README.md:40-41` promises a failure
  screenshot the code never takes; `docs/design/70:81` says the JSON report
  lands under `runtime/e2e/` (stdout only, `session.mjs:293`);
  `docs/design/70` checks.md writer row omits `init` (`init.mjs:50`) and
  `publish` (`publish.mjs:8,59`).

### Dimension 2 — code / test layering

- Layering is real: `cli.mjs`(34) → `commands/*` → `src/lib/*` → `gates/*`
  (one gate per file, 30–78 lines), declarative `PHASE_GATES` table
  (`check.mjs:33-42`); git history shows deliberate refactors to this shape.
- `tests/contracts/` 12 files: 6 test `checks/` dev-gate infrastructure, not
  product contracts (`repo-gates`/`framework`/`run-audit`/`backlog-audit`/
  `backlog-move`/`openspec-flow`); `tests/README.md:9` admits "repo gates".
- Helper duplication: `withHome` ×3 (trace/publish/trace-run tests); two CLI
  scaffolds (`cli.test.mjs:21-34` vs `cli/lifecycle.test.mjs:9-23`); near-
  duplicate scenario `cli.test.mjs:85-99` ≈ `lifecycle.test.mjs:112-121`.
- Failure-branch debt: `publish.mjs` 5 fail branches, `gates/trace.mjs`
  preset/persona/tool-face negatives, `init.mjs:27-31` throws, `trace.mjs:150-155`
  `writeTrace` (CLI-only) — none tested in any process.
- `.bsim.lock` (`state.mjs:128-152`) has no stale-lock liveness check; a hard-
  crashed writer leaves a lock that blocks for 2s then throws. Error names the
  path (discoverable), so medium-low.

### Dimension 3 — overall structure

- Authority chain explicit (specs > docs > `_backlog`), product gate ≠ dev gate,
  L0–L4 faces with owners, `docs/spec-trace.md` 20 requirements ↔ 20 proofs
  enforced by `spec-trace.test.mjs`.
- Wart: `_backlog/README.md:10` folds `毕业门: 已过` (a separate header field)
  into the lifecycle arrow, while :49 lists only the status enum — reads as a
  second, different enum.

### Dimension 4 — context rot

- **D13 sits after `## See also`** (`docs/decisions.md:23-27`): the row renders
  as broken text, outside the table; no test guards table shape.
- **7/9 research files are orphans** (sample-1/L1×2/L2/G7/G8/hitl evidence):
  no live carrier links them (only the archived first audit does);
  `decisions.md:5-6` points to `_backlog/research/` for rationale, yet no D-row
  names a file. The pool risks becoming sediment.
- Micro-drift: `60-dev-loop.md:26` "Default 0, 1, or N" vs method :6 "Default
  1"; `60-intent-carriers.md:13` lifecycle "draft → approved → applied →
  archived" vs method :60 "proposed|applied|archived".
- `stale-phrases.test.mjs` scans only docs/guides area; `presets/**` (the
  model-facing layer, highest rot cost), `src/**`, `tests/` are out of scope.
- Superseded first audit lacks a header marker (only successors declare it).
- Clean: TODO/FIXME sweep is all domain vocabulary; no leftover scaffolding.

### Dimension 5 — test assets

- Types present: unit / contract / CLI e2e (init→closed) / gates. Absent by
  design: real model e2e in `pnpm test` (lives in probes, L1 face) — declared,
  not drift.
- Two weak proofs in spec-trace: "Phases advance only through bsim" points at
  an in-memory table check; "exactly one writer" proves the lock, not sole
  authorship. Both should either gain a real CLI-tamper test or be labeled
  honestly.
- `tests/README.md` does not link `docs/spec-trace.md` (the requirement→proof
  map is one hop away from the test reader) and omits the
  `snapshots/session/lead-l1.v1.jsonl` fixture.

### Dimension 6 — feedback channels

- The e2e path is genuine: self-started GUI + headless Chrome + composer-driven
  turn + "answer AND usage-line-increased" completion + session-log provenance
  (`session.cwd` == page workspace) + screenshot only after provenance
  (`session.mjs:220-283`). Proven green today (artifact above).
- Blind spots: standalone `bsim check` failures append nothing to
  `logs/checks.md` (only advance/publish/init write) — a run bundle carries no
  trace of a failed check; e2e failure exits before its promised screenshot and
  the JSON report is stdout-only; `--events` timestamps lack dates
  (`ledger.mjs:55`); no `OPENROUTER_API_KEY` preflight (missing key surfaces as
  an in-page turn failure); panel gate accepts an unfilled template brief
  (existence-only); workspace sessions not linked to any run are invisible.
- Symptom replay works without a model: `bsim trace --events` drill reached a
  root cause in 4 commands; page-level replay deferred by T-005 (honest).

### Dimension 7 — backlog → openspec flow

- 11/11 archived changes: tasks all checked, Delivery Records name real
  commands, Change map/Decomposition carry real reasoning (spot-checked 4).
  No dangling references either direction (11 changes ↔ 12 cards closed).
- **Lifecycle invisible in git**: every change file first enters history under
  `archive/` (`git log --diff-filter=A`) — proposal/WIP states were never
  committed; "born archived". Commit granularity sometimes below change
  granularity: a0066b4 carries two changes; 7214f73 mixes archive + tooling.
- Pre-bridge commits (all of 10-21, morning of 10-22) changed behavior with no
  change record — the bridge was born 13:20 on 10-22; specs were backfilled.
- Granularity rule: forbidden-split list is mechanically checkable; allowed-
  split wording ("independently landable") stays subjective; all 11 cases were
  1-change, the N branch is untested in practice.
- `triggers.md` T-002 ("Add UI cockpit") has effectively fired (client-cockpit
  card + planned change exist) but still reads `active` — the table lags fact.

## Improvement plan (prioritized; routing per 60-dev-loop)

| # | Item | Severity | Routing |
|---|---|---|---|
| P1 | Fix `decisions.md` D13 placement; add a doc-contract test (D-rows inside the table, ids sequential) | high-leverage, mechanical | direct edit + test |
| P1 | `bsim check` failures append to `logs/checks.md` (`check:<name>`) | closes the biggest feedback blind spot | OpenSpec change (run-protocol) |
| P1 | e2e: failure-path screenshot + report to `runtime/e2e/report.json`; fix the two doc lines that promise it | feedback evidence survives failure | direct edit (probe + README) |
| P2 | Change lifecycle into git: commit change dir at creation; one change per commit convention (write into issues-to-openspec.md + closeout lists) | makes every hop auditable | direct edit (method doc) |
| P2 | Test debt: publish fail branches, trace-gate negatives, init throws, in-process writeTrace; drop duplicate CLI scenario; sink withHome/tempRun into helpers | failure-face coverage | direct edit + tests |
| P2 | research orphans: add reverse links from D-rows/archived cards or archive the absorbed ones | stops sediment | direct edit |
| P2 | stale-phrases scope → include `packages/bizsim-pack/presets/**` | model-facing rot guard | direct edit + test |
| P2 | `--events` full ISO dates; e2e key preflight | grep-ability / fast fail | direct edit |
| P3 | panel gate minimal content check (non-template brief, non-empty verdict fields) or an explicit existence-only note in the spec | "ran" ≠ "did it right" edge | OpenSpec change (expert-panel) |
| P3 | T-002 → fired/linked; superseded-by header on first audit; unify lifecycle wording (proposed/applied/archived); backlog README lifecycle line disentangles 状态 vs 毕业门; issues-to-openspec slimming (~40 lines, template by reference); tests/README fixes (tsx line, spec-trace link, snapshots fixture) | doc hygiene batch | direct edit |
| P3 | spec-trace weak proofs: honest `human:` labels or real tamper tests | claim honesty | direct edit |
| P3 | orphan-session discovery (`bsim trace --orphans` or similar) | visibility | OpenSpec change (defer; needs a customer first) |

Sequencing: P1 items first (all small), then P2 test debt + git discipline,
P3 as a single doc batch. Estimated 3–5 rounds; each lands with its own
minimum evidence per the dev loop.

## Landing progress

- 2026-10-22: **P1 done** — D13 fixed with a table-shape guard test
  (`tests/contracts/doc-contract.test.mjs`); e2e failure screenshot +
  `runtime/e2e/report.json` + README fix (`probes/e2e/session.mjs`);
  `bsim check` failures audited via change
  `2026-10-22-check-failure-audit-row` (bug card
  `2026-10-22-check-failure-no-trace`, archived). Landing used the
  three-commit lifecycle (open → land → archive) this sweep asked for.
  137/137 tests, 9/9 gates.
- 2026-10-22 (later): **P2 + P3 done** — failure-branch tests (publish ×5,
  trace-gate negatives, init throws, writeTrace, state validation); 7/9
  research orphans relinked from evaluation/decisions; stale-phrases guard now
  scans presets/src/tests; `--events` carries full ISO instants; contracts/
  split (dev-gate tests moved to `tests/checks/`); CLI scaffolding sunk into
  helpers (`withHome`, `initViaCli`, `advanceViaCli`), duplicate scenario
  dropped; e2e model preflight added then demoted to a warning after a real
  run proved the primary provider carries its own credentials (evidence over
  assumption); T-002 → fired; superseded-by marker on the first audit;
  lifecycle wording unified; backlog README lifecycle line disentangled;
  issues-to-openspec slimmed 295→~250 lines (template by reference, skip_specs
  single-owner) and now codifies the born-in-git rule; tests/README fixed
  (tsx line, spec-trace link, snapshots fixture); the weak spec-trace proofs
  replaced by a real CLI tamper test; panel gate content enforcement via
  change `2026-10-22-panel-gate-content` (blank brief and content-free
  verdicts now fail; kill_criteria may stay empty). 155/155 tests, 9/9 gates.
- Deferred by design: orphan-session discovery (`bsim trace --orphans`) —
  recorded in the plan; build it when a customer appears.

## Wave 2 (2026-10-22 evening) — tuning the weak dimensions

- **⑤ coverage**: negative tests for every structural hole the artifact gates
  name — basis (missing table/columns/json, bad row ids), scenario (missing
  tree/matrix/columns), structure (unreadable state, early FINAL), assessment
  (missing register), final (Evidence map in prose but not headed), HITL
  (unparseable answers, unreadable state), plus the first positive `bsim
  status` assertion. Gate branch coverage: basis 46→81%, scenario 64→89%,
  structure 64→82%, assessment 57→73%, final 80→94%; repo 84.84→86.46%.
- **② stale lock**: `withLock` now reclaims a lock whose recorded pid is dead
  (bug card `2026-10-22-bsim-stale-lock`, archived; 0-change fix). A live
  writer still fails loud after the deadline — red tests for both sides.
- **⑥ sibling sessions**: `bsim trace --orphans` lists sessions whose log ran
  in this workspace but that the run does not link (provenance read from each
  log's `session.cwd`, not host directory naming). Verified live on
  `runs/sample-2`: 8+ previously invisible probe/teammate sessions now listed.
  The item above ("deferred by design") got its customer: this wave.
- **④ model-facing drift**: validator persona said `verdict:`, the contract
  and template say `validation_verdict:` — one-word fix; probe READMEs
  (session/cdp) audited accurate; 40-cockpit already links the live issue.
- Final state: 167/167 tests, 9/9 gates, coverage 96.08 lines / 85.49
  branches / 97.83 functions (floor 90/75/90 held; measured after all wave-2
  code landed).

## Corrections (2026-10-22 late, after publication)

This snapshot stays dated; these are factual corrections, not a re-grade:

- The Dimension 7 claim "11/11 archived changes: tasks all checked" was false at
  birth: two archived changes carried open closeout boxes. The records are
  corrected, and the residual card asks for a pre-archive check.
- "Every doc has `> Read when:`" was 17 docs, not every live doc.
- "20 requirements ↔ 20 proofs" was 21 requirements at that point.
- "The weak spec-trace proofs were replaced" left at least one narrow proof;
  see [the residual card](../../_archive/issues/2026-10-22-gate-contract-residual.md).
- The three test counts in this file are wave snapshots (135 → 155 → 167), not
  competing claims about one moment.

Reviews freeze: the grades and landing log above are history; current behavior
and current limits live in the specs, [CHARTER](../../../CHARTER.md), and the
residual card.
