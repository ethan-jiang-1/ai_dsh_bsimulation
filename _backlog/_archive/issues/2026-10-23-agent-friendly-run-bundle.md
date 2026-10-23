# Issue: Agent-friendly case bundle — entry compass, phase skills, on-demand artifacts

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## Contents

- [Reviewer's brief](#reviewers-brief)
- [Review record](#review-record)
- [Terms](#terms)
- [Why this, why now](#why-this-why-now)
- [Problem, measured](#problem-measured)
- [Expected: the DSH-native read-depth contract](#expected-the-dsh-native-read-depth-contract)
- [Target structure](#target-structure)
- [Shapes](#shapes)
- [Content migration: AGENTS/NODES → reference](#content-migration-agentsnodes--reference)
- [On-demand artifacts (change 2)](#on-demand-artifacts-change-2)
- [What must not break](#what-must-not-break)
- [Impact map](#impact-map)
- [DSH mechanisms: used, not used, deferred](#dsh-mechanisms-used-not-used-deferred)
- [Alternatives](#alternatives)
- [Risks](#risks)
- [Change decomposition](#change-decomposition)
- [Landing plan](#landing-plan)
- [验收标准](#验收标准)
- [Open questions](#open-questions)
- [Definition of done (graduation gate)](#definition-of-done-graduation-gate)
- [Review checklist (for the human and the agent reviewer)](#review-checklist-for-the-human-and-the-agent-reviewer)
- [Change map](#change-map)
- [落地关联](#落地关联)
- [References](#references)

## Reviewer's brief

This is a **design issue**, not implementation authorization. It proposes how a
case directory should be read by an agent: a small auto-injected entry, one
compass file, the next phase procedure loaded as a DSH **skill**, and only the
files the resolver names. The case is the product unit (D32/D33); the bundle is
its carrier.

Review this revision on four axes:

1. **L0 is a chain, not two files.** `dsh-agent-instructions` injects every
   `AGENTS.md`/`CLAUDE.md` from the project root down to the session cwd
   (`agent-instructions:34`). A case under this repo therefore receives the
   repository `AGENTS.md` **and** the case `AGENTS.md`. The revision adds
   `CURRENT.md` as an instruction candidate, so L0 is *repo AGENTS + case AGENTS
   + CURRENT*; the case router states that the repository file is dev context.
2. **The phase skill is a resolver, not a static phase table.** The six skills
   already exist, but the real workflow needs `simulate` then `synthesize` at
   `simulated`, and `reviewed` depends on the H1 `review_route`. A static
   "one skill per phase" table would misroute the candidate and finalize paths.
   The revision makes `bsim` derive one **entry skill or none** from
   phase + status + recorded decisions, and tests every reachable state.
3. **Two changes, one schema bump.** Change 1 is the read path, manual layout,
   and reference move; it does **not** change the phase-artifact set, the
   structure gate, or `run_schema_version` (`init` only gains the reference files
   and root shims). Change 2 changes the init artifact set and the phase-aware
   structure gate and bumps **v8** once. There is no v9 in this issue.
4. **The skill prefix is dropped, and `MAP.md` is dropped.** The Lead's skill
   provider sets `includeDefaultRoots: false`, so project/user skill roots are
   not scanned; `bizsim-` adds deployment churn without a collision to fix. The
   generated `MAP.md`/`bsim map` was speculative; the existing run `README.md`
   becomes a static, test-checked case map, and a trigger reopens the generated
   map only if a probe still scans.

Not decided here: the exact reference-file content split, the v8 init file set,
the phase-aware structure matrix, and the frame-gate check for the H0 question.
Those belong to the two change designs.

Read first (about 12 minutes):

- this card;
- [`workspace/AGENTS.md:1-15`](../../packages/bizsim-pack/workspace/AGENTS.md)
  — the current seven-item read order and the case framing;
- [`workspace/NODES.md:1-40`](../../packages/bizsim-pack/workspace/NODES.md)
  — the phase table, per-phase minimum, and "presence is necessary, not
  sufficient";
- [`structure.mjs:8-46`](../../packages/bizsim-pack/src/lib/gates/structure.mjs)
  — the 19-file required list and the frame/freeze checks;
- [`init.mjs:50-68`](../../packages/bizsim-pack/src/lib/init.mjs) — template
  copy, the four manuals, the Basis seed, and the atomic rename;
- [`check.mjs:82-103`](../../packages/bizsim-pack/src/lib/check.mjs) — the
  advance-gate matrix and the version filter;
- [`state.mjs:233-273`](../../packages/bizsim-pack/src/lib/state.mjs) — the
  static `NEXT_ACTION` table and `deriveCurrent`;
- [`presets/lead/agent.cordis.yml:14-44`](../../packages/bizsim-pack/presets/lead/agent.cordis.yml)
  — the persona read order, the custom skill root, and the `skill` tool;
- [`presets/lead/skills/`](../../packages/bizsim-pack/presets/lead/skills) — the
  six skills that already carry most of the procedure;
- DSH [skills](../../vendor/dsh/docs/subsystems/skills.md),
  [agent-instructions](../../vendor/dsh/packages/context/agent-instructions/README.md),
  and [tool-skill](../../vendor/dsh/packages/skill/tool-skill/README.md).

What would change the recommendation:

- the `AGENTS.md` router cannot stay under 60 lines without losing a hard rule;
- the reference move breaks more links than a shim can absorb;
- the route-aware resolver cannot be tested without a new state field;
- the phase-aware structure gate cannot distinguish a template from an artifact
  without a second state file;
- a fresh-agent probe still scans the tree instead of loading the named skill.

Out of scope: numbered top-level directories, a database/index service, a
project tree, cross-case state, a cockpit redesign, migration of existing runs,
a new phase model, a second runtime.

## Review record

- **Verdict:** revise (this revision supersedes the first draft). The direction
  is sound; the first draft's measurements, skill map, and schema split were not.
- **Verified 2026-10-23** by read-only commands and one fresh temp `bsim init`:
  - fresh bundle: **49 files**, **44 template files**, **19** required by
    `structure`, **15** top-level artifact dirs;
  - entry files: **389 lines / 2,322 words / 16,836 bytes**, not 643 lines;
  - the first draft's "lines" column is the **word count** for five rows and
    its "words" column is approximately the **byte count**; `CURRENT.md` is 24
    lines / 86 words, not 86 lines / 575 words;
  - repository root `AGENTS.md` is 89 lines / 604 words / 4,751 bytes and is
    injected in addition to the case file for a session cwd under `runs/`;
  - the Lead's skill provider has `includeDefaultRoots: false`
    ([agent.cordis.yml:30-35](../../packages/bizsim-pack/presets/lead/agent.cordis.yml)),
    so the prefix risk in the first draft does not exist in this preset;
  - `phaseGates` ([check.mjs:82-103](../../packages/bizsim-pack/src/lib/check.mjs))
    and the phase skills disagree with the first draft's table: `simulated`
    needs `simulate` then `synthesize`, and `reviewed` is route-dependent;
  - `NEXT_ACTION` ([state.mjs:233-242](../../packages/bizsim-pack/src/lib/state.mjs))
    is already wrong at `simulated` ("review the assessment" before it exists),
    at `reviewed` after the route is recorded, and at `closed` ("published"
    before `present`/`publish`);
  - `publish` sets `accepted_working_view`
    ([publish.mjs:65-67](../../packages/bizsim-pack/src/lib/publish.mjs)), so a
    post-publish state is derivable;
  - three skills omit the required `<run>` argument (`intake` step 5,
    `simulate` PEV check, `candidate` PEV check) and `simulate` cites
    `docs/design/20-roles.md`, which is not shipped inside the run or the skill
    base directory.
- **Strongest objections to the first draft, and their resolution:**
  1. *A static phase→skill table is false at `simulated` and `reviewed`.*
     Resolved by a route-aware resolver tested over every reachable state.
  2. *Renaming skills and bumping v8 in change 1 adds risk without changing a
     required artifact.* Resolved: keep skill names; change 1 has no schema
     bump; only change 2's init/gate change bumps v8.
  3. *`MAP.md` is a new derived file and a new CLI command with no measured
     need.* Resolved: use the static, test-checked run `README.md`; reopen a
     generated map only through T-014.
- **Reported checks:** at review, `pnpm test` 281/281 and `pnpm verify` 9/9.
  After A1/A2 landed, the keyless suite is 300/300 and `pnpm verify` is 9/9;
  these prove the landed tree, not a model behavior.
- **Probe completed 2026-10-23:** a fresh v8 case at `runs/sample-3`
  (temporary; the old fixture was restored) was observed with a fresh Chrome
  profile. Intake: `session-<redacted>` answered
  `phase=intake; skill=intake; gate=frame`. Basis
  (`writeFrame` + `frame_run confirm` + advance): `session-<redacted>`
  answered `phase=basis; skill=basis; gate=simulated`. Both injected
  `AGENTS.md`, `runs/sample-3/AGENTS.md`, and
  `runs/sample-3/CURRENT.md`; both catalogs listed all six skills
  (`basis,candidate,deliver,intake,simulate,synthesize`); both had preset
  `lead`, no tool events, and the exact session cwd. Screenshots:
  `runtime/e2e/a1-probe-ok.png`, `runtime/e2e/a1-basis-probe-ok.png`; report:
  `runtime/e2e/report.json`. This closes the A1 deviation and T-015.

## Terms

| Term | Meaning |
|---|---|
| **case** | One business question, carried by one `runs/case-<slug>/`; the unit of isolation, identity, portability, and delivery (D32/D33). |
| **run bundle** | The technical carrier of a case; the directory itself. `run_id` remains the state field. |
| **agent** | The Lead or a teammate/subagent session working in the case. |
| **L0** | The injected entry chain: repository `AGENTS.md` (dev context) + case `AGENTS.md` (run contract) + `CURRENT.md` (compass). |
| **L1** | The entry skill named by the compass, loaded by the `skill` tool. |
| **L1.5** | `README.md` (static case map) and/or `reference/PHASES.md`; read only when lost or when the table is needed. |
| **L2** | Artifacts the skill names, e.g. `basis/BASIS.md` and `basis/basis.json`. |
| **L3** | Evidence named by the skill or gate: `basis/sources.json`, `panel/verdicts/*`, `pev/*/iter-*`, `work/*`. |
| **reference** | Run-wide owners, evidence, operations, phase table, method library, question patterns; read only when needed. |
| **entry skill** | The single skill the compass names for the current state, or `none`. It may name the next skill (e.g. `simulate` → `synthesize`). |
| **skill catalog** | The model-facing list of skill names + short descriptions; bodies load on demand. |
| **compass / cover** | `CURRENT.md`: question, phase, plain-language status, next action, entry skill, gate, FINAL path. One file, two jobs. |
| **case map** | `README.md`: the static table of top-level paths, role, read depth, authority, and created-at phase. |
| **authority** | `state.json` for machine state; the named artifact for content. |
| **template** | A scaffold (`*.template.md` / `*.template.json` / `.example.json`); never evidence, never a pass. |
| **derived** | Regenerable (`CURRENT.md`, `TRACE.md`); not authority. |
| **legacy** | A v7 run (old or created between change 1 and change 2) that keeps the v7 gate; no migration. |
| **schema boundary** | The `run_schema_version` that switches layout/gate behavior; only **v8** in change 2. |

## Why this, why now

- **DSH already provides the carriers.** `dsh-agent-instructions` injects the
  `AGENTS.md` chain on the first request and supports custom candidate names;
  `dsh-skill-filesystem` discovers the Lead's six skills; `dsh-tool-skill`
  renders a catalog and loads a full body on demand. The pack mounts all three;
  the entry path still tells the agent to read `NODES.md`, `state.json`, and a
  manual. **The missing link is routing, not a new carrier.**
- **The unit was just settled.** D20 kept runs flat; D32 made the case the
  directory; D33 gave it a `case-` prefix. The carrier should now match the
  unit ([D20/D32/D33](../../docs/decisions.md)).
- **Real batch runs are next.** The repo is at P1/P2 with T-004 pending; every
  case currently starts with 49 files and a 2,322-word entry read, and every
  phase's blank artifact looks present at intake.
- **The audit has been open since 2026-10-22.** C2 called the bundle "flat and
  pre-filled; presence = done is false"
  ([audit:127](../_archive/research/2026-10-22-repo-hygiene-audit.md)).
- **The cost is low now.** Change 1 is additive and version-free; change 2 can
  start new runs at v8 while v7 runs keep their gate. Later this is a migration.
- **Cockpit v2 is about to freeze the user-visible unit.** Its projection is one
  run, read-only, and never scans a root
  ([projection card:12-13](2026-10-23-cockpit-projection-ui.md)). Fix the entry
  before the UI hardens. The workspace home is a separate, deferred problem
  (T-013), not a cockpit change.

## Problem, measured

All measurements are read-only and reproducible on 2026-10-23; the fresh-init
row used a temp directory and `node packages/bizsim-pack/scripts/bsim/cli.mjs
init <tmp>/case-fresh --bp tests/fixtures/bp/sample.md --type stress_test`.

### P1 — The fresh case is large and pre-filled

| Measure | Value | Command / source |
|---|---|---|
| Template files | 44 | `find packages/bizsim-pack/workspace/templates/run -type f \| wc -l` |
| Files in a fresh `bsim init` run | 49 | `find <run> -type f \| wc -l` |
| Required by the `structure` gate | 19 | [structure.mjs:10-30](../../packages/bizsim-pack/src/lib/gates/structure.mjs) |
| Top-level artifact dirs pre-created | 15 | template tree |
| Later-phase **real** artifacts present at intake | 13 | `find` minus scaffolds; the two run-wide ledgers (`decisions/DECISIONS.md`, `human/FEEDBACK.md`) are separate |

`bsim init` copies the whole template tree, then four manuals, then writes
`bin/bsim`, the BP copy, a Basis seed (`basis/BASIS.md` + `basis/sources.json`),
state, `RUN.md`, `RUN_RECORD.md`, and `CURRENT.md`
([init.mjs:50-68](../../packages/bizsim-pack/src/lib/init.mjs)). Every phase's
blank artifact exists at `intake`, whether or not the phase ran. `NODES.md`
already says presence is necessary, not sufficient
([NODES.md:3-4](../../packages/bizsim-pack/workspace/NODES.md)); the tree and
the structure gate still make presence the only gate-visible fact.

### P2 — The entry reads 2,322 words before phase work

| File | Lines | Words | Bytes | Read when |
|---|---:|---:|---:|---|
| `AGENTS.md` (case) | 183 | 1,237 | 9,030 | injected |
| `NODES.md` | 89 | 714 | 5,087 | entry (today) |
| `frame/GOAL.md` | 42 | 139 | 778 | entry (today) |
| `RUN_RECORD.md` | 15 | 60 | 417 | entry (today) |
| `CURRENT.md` | 24 | 86 | 577 | entry (today) |
| `RUN.md` | 19 | 54 | 461 | entry (today) |
| `state.json` | 17 | 32 | 486 | entry (today) |
| **Total** | **389** | **2,322** | **16,836** | before phase artifacts |

The first draft's **line** column was actually the word count for five rows, and
its **word** column was approximately the byte count. The word total 2,322 is
correct; the line total is 389. Word counts are a deterministic proxy for read cost, not a
token count; the budget is in lines/words so tests can enforce it without a
model.

The host adds the repository `AGENTS.md` for a case under this repo
(`agent-instructions:34` "from the project root down to the session working
directory"). The actual first-request chain today is:

| Injected file | Lines | Words | Bytes |
|---|---:|---:|---:|
| repository `AGENTS.md` | 89 | 604 | 4,751 |
| case `AGENTS.md` | 183 | 1,237 | 9,030 |
| **Total without CURRENT** | **272** | **1,841** | **13,781** |

`CURRENT.md` is **not** injected today; the router tells the agent to read it.
The 65,536-byte `maxBytes` is not the binding constraint. The case `AGENTS.md`
is the file to shrink; the repository file is dev context.

### P3 — The on-demand carrier exists, but the entry ignores it

The Lead preset declares a custom skill root and mounts the `skill` tool
([agent.cordis.yml:30-44](../../packages/bizsim-pack/presets/lead/agent.cordis.yml)):

```text
presets/lead/skills/
  intake/      H0 frame, run type, advance to framed
  basis/       B-* ledger, sources, authorize
  simulate/    analysis, panel, PEV-A
  synthesize/  assessment, D-IDs, H1 route
  candidate/   candidate plan, plan gate, PEV-C
  deliver/     FINAL, present, publish
```

The catalog lists them; the `skill` tool loads one body on demand; the skill
names files. But the entry path does not route to it:

- `AGENTS.md` read order says `NODES.md`, `state.json`, `frame/GOAL.md`,
  `RUN_RECORD.md`, `CURRENT.md`, then the phase files
  ([AGENTS.md:7-15](../../packages/bizsim-pack/workspace/AGENTS.md));
- the Lead persona says "先读 AGENTS.md、NODES.md、state.json、CURRENT.md"
  ([agent.cordis.yml:17](../../packages/bizsim-pack/presets/lead/agent.cordis.yml));
- `NODES.md` duplicates the phase table and the per-phase minimum
  ([NODES.md:9-56](../../packages/bizsim-pack/workspace/NODES.md));
- no file names the phase skill, and `CURRENT.md` has no question, no
  plain-language status, no entry skill, and a stale next-action string.

### P4 — The skills carry most of the procedure, but not a clean route

The six skills are 25–54 lines each and contain real procedure. Measured gaps
against the current phase graph and commands:

| Finding | Evidence | Why it matters |
|---|---|---|
| `simulated` needs two skills, not one | [`simulate/SKILL.md:20-41`](../../packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md) includes synthesis; [`synthesize/SKILL.md:1-31`](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md) also writes the assessment | A static phase map would load one and skip the other |
| `reviewed` is route-dependent | `review_route` is `finalize|candidates|stop`; the phase stays `reviewed` after `finalize` | A static map would send a candidate run to `deliver` or a finalize run to `synthesize` |
| `NEXT_ACTION` is already wrong | [state.mjs:233-242](../../packages/bizsim-pack/src/lib/state.mjs) says "review the assessment" at `simulated`, "record the route" at `reviewed` after it is recorded, and "FINAL is published" at `closed` before `present` | The compass contradicts the skill and the gate |
| Three skills omit `<run>` | `intake` step 5, `simulate` PEV check, `candidate` PEV check | The commands fail as written; a skill cannot be the L1 carrier if its commands are invalid |
| One skill cites a repo-only doc | `simulate` step 1 cites `docs/design/20-roles.md`; the skill base is the pack skill directory and the case does not ship `docs/` | The skill cannot resolve the reference from a portable case |
| Two skills repeat an illegal step | `synthesize` says "advance to reviewed" even when the run is already `reviewed`; `deliver` says "record H2 first" even when the run is already `closed` | Loading the resolver's skill can instruct a repeat that the state machine rejects; the skill must branch on the current phase |

The skills are the right carrier; they need a route and a command/link check,
not a rewrite.

### P5 — The tree cannot answer "what is this file?"

A fresh case mixes, in one namespace:

- current artifacts (`state.json`, `RUN.md`, `CURRENT.md`);
- future blank artifacts (`scenarios/SCENARIOS.md`, `panel/brief.md`, ...);
- scaffolds (`*.template.md`, `.example.json`);
- evidence placeholders (`panel/verdicts/.gitkeep`, `pev/a/.gitkeep`);
- reference (`method-library.md`, `question-patterns.md`, `NODES.md`);
- derived (`CURRENT.md`, later `TRACE.md`).

An agent cannot tell authority from derived or artifact from template by
looking. It must read the manual and the phase table, then navigate. That is the
cost this issue targets. The static `README.md` case map is the fix; a generated
`MAP.md` is not justified until a probe shows the static map is insufficient
(T-014).

### P6 — The compass cannot answer the cover questions

`CURRENT.md` is machine navigation, not a cover:

- no question (it is not in the file);
- no plain-language status; only the raw enum;
- a static next action that is wrong at three phases (P4);
- no entry skill, no gate, no FINAL path;
- `bsim list` has a `question` column, but it reads `RUN.md`, which `init` seeds
  as `TBD in H0.`; no command or skill updates it
  ([runs.mjs:23-32](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs),
  [init.mjs:82-92](../../packages/bizsim-pack/src/lib/init.mjs)). A fresh case
  and `runs/sample-3` report `(H0 pending)`; the older fixtures show a real
  question only because a human/agent edited `RUN.md` by hand. The workflow has
  no step that fills the field.

The workspace view and the question source are shared with
[the case workspace issue](../_archive/issues/2026-10-23-case-workspace.md); this issue owns the
compass fields and the question parse, and that issue owns the workspace view.

### P7 — Manual drift is intentional, but the file list is incomplete

`bsim status` warns when a run's copied manual differs from the pack
([manual.mjs:5-35](../../packages/bizsim-pack/src/lib/manual.mjs)). That is
CHARTER §9: a run's manual is a snapshot, not frozen truth
([CHARTER:94-100](../../CHARTER.md)). After this change an open old run's
`bsim status` will warn `stale AGENTS.md/NODES.md`; closed runs skip the drift
check and stay silent. That is honest and expected. What is missing is the
new `reference/` set: `MANUAL_FILES` still names only the four root files, so a
new run's reference files would never be checked. The change must add them
conditionally, without warning old runs about files they never had.

## Expected: the DSH-native read-depth contract

| Depth | Carrier | When | Budget / proof |
|---|---|---|---|
| **L0** | repository `AGENTS.md` (host) + case `AGENTS.md` (host) + `CURRENT.md` (host, via `instructionFileCandidates`) | every entry | case AGENTS ≤ 60 lines / ≤ 500 words; CURRENT ≤ 40 lines; injected chain measured by probe |
| **L1** | the entry skill named by `CURRENT.md`, loaded by `skill` | current state | 1 body; ≤ 120 lines; `simulate` may name `synthesize` |
| **L1.5** | `README.md` (static case map) / `reference/PHASES.md` | if lost or the table is needed | on demand |
| **L2** | artifacts the skill names | current phase | typically 1–3 files |
| **L3** | evidence the skill or gate names | when needed | on demand |
| **Ref** | `reference/{OWNERS,EVIDENCE,OPERATIONS}.md`, `method-library.md`, `question-patterns.md` | when needed | on demand |

The entry test: after L0 (with the compass injected or read) and L1, an agent can
state five things without reading the tree — the question, the current phase and
plain-language status, the next action, the entry skill (or `none`), and the
gate that must pass. The skill names the L2 files. The agent does not guess.
`state.json` remains available for machine fields; the compass does not duplicate
it.

### Control states and route-aware routing

The resolver returns **at most one entry skill** for any reachable state. It is a
pure function of phase, status, the latest `review_route`, `active_candidate`,
and the latest `candidate_disposition`:

| State | Entry skill | Why |
|---|---|---|
| `intake` | `intake` | H0 frame, run type, advance |
| `framed` | `basis` | build the Basis |
| `basis` | `basis` | authorize the digest, advance |
| `simulated` | `simulate` | analysis, red team, panel, PEV-A; when those are complete the skill names `synthesize` |
| `reviewed`, no `review_route` | `synthesize` | write/record the H1 route |
| `reviewed`, route `finalize` | `deliver` | H2, FINAL, present, publish |
| `reviewed`, route `candidates`, no active candidate | `candidate` | select/build a candidate plan |
| `reviewed`, route `candidates`, active candidate / after PEV-C | `deliver` | H2/FINAL; a still-incomplete candidate is the change-design discriminator, tested on both return paths |
| `reviewed`, route `stop` | none | terminal for this round |
| `candidates` | `candidate` | plan, PEV-C, advance |
| `validated` | `deliver` | H2, FINAL, close |
| `closed`, status not `accepted_working_view` | `deliver` | present and publish |
| `closed`, `accepted_working_view` | none | done |
| `blocked` | none | human `block_disposition` |
| `superseded` | none | terminal |

`simulated` is the one state with an intentional hand-off: `simulate` ends by
naming `synthesize`; loading the second skill is on-demand, not a second
front-loaded read. `reviewed` has a real ambiguity after a candidate round:
`validated → reviewed` and `candidates → reviewed` can mean "finish H2" or
"revise the plan". The resolver must use `active_candidate` plus the recorded
PEV/H2 state, not the phase name alone; the change design picks the exact
discriminator and tests both returns. The skills keep their names; the catalog
description tells the agent when each applies.

### One owner per rule

- `AGENTS.md` — global invariants and routing only.
- `CURRENT.md` — where am I, what next, which skill, which gate, where is FINAL.
- entry skill — how to do the current step.
- `reference/PHASES.md` — phase → entry skill → gate → outputs table and the
  per-phase minimum.
- `reference/OWNERS.md` — who writes which artifact.
- `reference/EVIDENCE.md` — citation, settlement, sensitivity rules.
- `reference/OPERATIONS.md` — commands, HITL, block/rerun, traces, headless.
- `state.json` / `run-protocol` — machine state and phase graph.
- artifact — content authority.
- `README.md` — the static map; never authority.

No text is owned twice. The router keeps the invariant, the reference keeps the
detail, the skill keeps the procedure.

## Target structure

The case holds data and pointers; the procedures stay in the pack.

```text
runs/case-<slug>/
  AGENTS.md            # L0 router, auto-injected
  README.md            # static case map (L1.5; not authority)
  CURRENT.md           # L0 compass + cover
  RUN.md               # identity + one-line decision question
  RUN_RECORD.md        # write-once identity (bsim)
  state.json           # the only mutable state
  reference/
    PHASES.md          # phase -> entry skill -> gate -> outputs; per-phase minimum
    OWNERS.md          # who writes what
    EVIDENCE.md        # common evidence rules
    OPERATIONS.md      # commands / HITL / traces / headless
    method-library.md  # moved content
    question-patterns.md
  NODES.md             # v7 shim (structure gate / old links)
  method-library.md    # v7 shim
  question-patterns.md # v7 shim
  frame/               # H0
  basis/               # B-* and sources
  scenarios/           # drivers and scenarios
  work/                # lens notes and red team
  panel/               # rubric, brief, verdicts
  assessment/          # ASSESSMENT and D-*
  candidates/          # optional C-* plans
  pev/                 # bounded validation lanes
  deliverables/        # FINAL
  decisions/           # human decision ledger
  human/               # feedback and headless answers
  logs/                # gate audit
  history/             # archived iterations
```

```text
packages/bizsim-pack/presets/lead/skills/
  intake/SKILL.md
  basis/SKILL.md
  simulate/SKILL.md
  synthesize/SKILL.md
  candidate/SKILL.md
  deliver/SKILL.md
```

Rules:

- **No per-case `phases/`.** The procedure is a pack skill; a case copy would
  duplicate it, drift, and add files to every case.
- **Artifact paths and canonical names stay.** No numbered top-level re-layout;
  no evidence under phase directories.
- **`NODES.md` becomes a shim** for the v7 structure gate and old links; new
  runs read `reference/PHASES.md`.
- **`method-library.md` and `question-patterns.md` move to `reference/`**, with
  two-line root shims so the v7 gate still resolves them.
- **`README.md` is the static case map**, not a generated `MAP.md`; it is
  copied by `init` and checked against the top-level path list.
- **The case is portable product state, not a standalone method.** A copied case
  keeps its state and reference, but the phase skill bodies and `./bin/bsim`
  wrapper live in the installed pack (the wrapper points at the pack CLI). State
  and content are portable; the harness and skill bodies are host dependencies.
  `RUN_RECORD.created_with` records the pack version.

## Shapes

### `CURRENT.md` — the compass and cover

```markdown
# CASE — case-dach-entry

> Derived compass. Do not edit. Regenerate with `bsim status` or `bsim advance`.

## Question

<the exact decision question from RUN.md, or "(H0 pending)">

## Where this is

- phase: basis
- status: agent working (draft_by_agent)
- run_type: stress_test
- iteration: 0
- schema: 7
- active_decision: DEC-002
- active_candidate: none

## Next

- Load skill `basis` with the `skill` tool.
- Record `basis_authorize approve` with `./bin/bsim digest`; advance to `simulated`.
- Gate to `simulated`: `basis` + `sources` + `authorize`.
- FINAL: `deliverables/FINAL.md` (not yet)

## Read budget

L0 is this compass plus the injected AGENTS chain. Do not scan the tree; load the
named skill and read only its files. If lost, read `README.md` or
`reference/PHASES.md`.
```

Rules:

- The question is read from `RUN.md` `## Decision question`; `init` seeds it as
  `TBD in H0.`; the `intake` skill writes the exact question at H0. The compass
  shows `(H0 pending)` until then. The question is one line, not a duplicate of
  `frame/GOAL.md`.
- `status` is a label plus the raw enum. The labels are: `agent working`,
  `waiting for a human decision`, `accepted working view (published)`,
  `blocked`, `superseded`.
- `Next` is route-aware and comes from the same resolver as the entry skill.
  `simulated` names both steps; `reviewed` names the recorded route; `closed`
  names `present`/`publish` until `accepted_working_view`, then `done`.
- `FINAL` is a relative path plus `exists | not yet`; it is derived, never a
  second authority.
- Do not add `revision`, `basis_digest`, `session_id`, or `updated_at`; those
  are machine fields in `state.json` and would push the compass past 40 lines.

### The entry-skill resolver

One module (`src/lib/navigation.mjs`) owns phase → entry skill, the next action,
the next gate, the status label, and the question parse. `CURRENT`,
`bsim list`, and `reference/PHASES.md` tests read from it; no second table.

- `phaseSkill(state, decisions)` returns a skill name or `null`.
- `nextAction(state, decisions)` returns the one-line action.
- `nextGate(state, decisions)` returns the gate set for the current phase's
  next meaningful transition; a test compares it to `phaseGates` for all run
  types.
- `readQuestion(runDir)` reads `RUN.md`; `(H0 pending)` when absent/placeholder.
- `deriveCompass(runDir, state)` appends the facts to the state view;
  `deriveCurrent(state)` stays as the pure state-only base, and `writeCurrent`
  calls `deriveCompass`. No circular import: `navigation` reads files directly
  (or through a small `decisions.mjs`), `state` imports `navigation`, and
  `navigation` never imports `state`.

`NEXT_ACTION` in `state.mjs` is removed. The route-aware action and skill are
tested over `phase × status × review_route × candidate_disposition`, including
the return path `validated → reviewed` and `candidates → reviewed`.

### `reference/PHASES.md` — the phase contract

The existing `NODES.md` table is re-derived with the entry skill, the gate, and
the output columns; the per-phase minimum moves here. Draft:

| Phase | Entry skill | Read | Produce | Gate to next | Next |
|---|---|---|---|---|---|
| `intake` | `intake` | BP | `frame/GOAL.md`, `RUN.md` question, `frame_run` | `frame` | `framed` |
| `framed` | `basis` | BP, frame | `basis/BASIS.md`, `basis.json`, `sources.json` | none to `basis`; `basis`+`sources`+`authorize` to `simulated` | `basis` |
| `basis` | `basis` | basis files | `basis_authorize`, digest | `basis`+`sources`+`authorize` | `simulated` |
| `simulated` | `simulate` → `synthesize` | basis, scenarios | `scenarios/`, `work/`, `panel/`, `pev/a/`, `assessment/` | `structure`+`assessment`+`scenario` (+`panel`+`pev` for long runs) | `reviewed` |
| `reviewed` | `synthesize` if no route; `deliver` if finalize; `candidate` if candidates and no active candidate; `deliver` if candidates after PEV-C/H2; none if stop | assessment, panel | H1 `review_route`; H2 `candidate_disposition` and FINAL on finalize | `review` to `candidates`; final set to `closed` | `candidates` / `closed` / stop |
| `candidates` | `candidate` | H1, basis | `candidates/C*/PLAN.md`, PEV-C | `structure`+`pev`+`plan` | `validated` |
| `validated` | `deliver` | candidate, PEV-C | H2, FINAL | `structure`+`record`+`final`+`review` (+`panel`+`pev`) | `closed` / `reviewed` |
| `closed` | `deliver` until publish, then none | FINAL | `present`, `publish` | none; `publish` checks the session log | end |

Control states: `blocked` and `superseded` name no skill; the compass points to
the block disposition or the handoff.

The per-phase minimum (moved from `NODES.md:20-56`) stays as the content
contract; the gate column is checked against `phaseGates` by a test so the table
cannot drift. The `CANDIDATE_PEV_PATH` assertion currently in
`tests/contracts/doc-contract.test.mjs:65-68` moves here.

### `README.md` — the static case map

The current template README is rewritten as a run-facing map and copied by
`init`. It is not authority and is read only when lost:

| path | role | read | authority | created at |
|---|---|---|---|---|
| `AGENTS.md` | router | L0 (auto) | rules | init |
| `CURRENT.md` | compass/cover | L0 (auto) | no | init/advance/status |
| `RUN.md` | identity + question | entry if question missing | question | init/H0 |
| `state.json` | machine state | on demand | yes | init |
| `reference/PHASES.md` | phase contract | L1.5 | yes (contract) | init |
| `reference/OWNERS.md` | ownership | Ref | yes | init |
| `basis/` | artifacts | L2 | yes | basis |
| `panel/verdicts/` | evidence | L3 | yes | simulated |
| `history/` | archive | on demand | no | rerun |

A doc-contract test parses the table and compares it to the top-level path list
in `navigation.mjs`; a new top-level path without a map row fails the test. No
`bsim map` command and no generated file.

### The router (`AGENTS.md`)

≤ 60 lines / ≤ 500 words. The exact content is a change task; the invariants
that must remain visible in the router (not only in a reference):

1. one writer: `state.json` only by `bsim`; never edit `CURRENT.md`;
2. one case answers one question; a new question is a new case;
3. only H0/H1/H2; one ask card per checkpoint; no mid-phase interruption;
4. every material claim cites `B-*`/`D-*`/evidence; no default numbers;
5. `secret` sources never enter the case; `restricted` blocks web;
6. panel verdicts are evidence, not a vote; preserve dissent;
7. PEV Validator is independent and does not read `EXECUTE.md` reasoning;
8. FINAL is presented before publish; publish verifies the session log;
9. the cockpit is read-only; never a write surface or second answer path;
10. the repository `AGENTS.md` is dev context; this case manual governs the run;
11. legacy runs keep their snapshot; the drift warning is informative.

Everything else (owner table, per-phase rules, commands, traces, headless) moves
to `reference/*` as the migration matrix below shows. A test asserts the markers,
not the prose.

## Content migration: AGENTS/NODES → reference

The first draft said "move owners/evidence/operations detail" but did not name a
rule, so it could not prove no hard rule was lost. This is the inventory:

| Current source | Rule / section | New home | Router keeps |
|---|---|---|---|
| `AGENTS.md:1-5` | case framing, conversation is not state | `AGENTS.md` | case framing + repo-AGENTS precedence |
| `AGENTS.md:7-15` | seven-item read order | `AGENTS.md` | read CURRENT, load the named skill, read only its files, no tree scan |
| `AGENTS.md:17-36` | owner table | `reference/OWNERS.md` | bsim owns state/CURRENT/logs; RUN_RECORD is write-once |
| `AGENTS.md:38-52` | phases | `reference/PHASES.md` | pointer only |
| `AGENTS.md:54-67` | H checkpoints | `reference/OPERATIONS.md` + skills | only H0/H1/H2; one ask card; no mid-phase |
| `AGENTS.md:69-100` | state rules (advance, decide, block, rerun, freeze, new case, publish) | `reference/OPERATIONS.md` + skills | one writer; advance only via bsim; new question = new case; FINAL before publish |
| `AGENTS.md:102-129` | evidence rules | `reference/EVIDENCE.md` | cite; no defaults; secret/restricted; panel ≠ vote |
| `AGENTS.md:131-145` | feedback, traces, logs | `reference/OPERATIONS.md` | session log is the trace; no copied trace |
| `AGENTS.md:147-154` | headless HITL | `reference/OPERATIONS.md` | pointer only |
| `AGENTS.md:156-177` | commands + gate list | `reference/OPERATIONS.md` | `status`, `check`, `advance`, `--help`; the gate list stays in the router for the existing doc test |
| `AGENTS.md:179-183` | see also / portability | `AGENTS.md` + `README.md` | reference pointers; pack dependency |
| `NODES.md:1-7` | file as interface, content = done, template = schema instance | `reference/PHASES.md` | pointer |
| `NODES.md:9-18` | phase table | `reference/PHASES.md` | pointer |
| `NODES.md:20-56` | per-phase minimum | `reference/PHASES.md` | pointer |
| `NODES.md:58-65` | trace / feedback | `reference/OPERATIONS.md` | pointer |
| `NODES.md:67-84` | failure, control, "do not" | `reference/OPERATIONS.md` | block/rerun pointer; PEV independence |
| `NODES.md:86-89` | see also | `README.md` / `reference/PHASES.md` | pointer |

`NODES.md` becomes a three-line shim. `method-library.md` and
`question-patterns.md` move to `reference/` and keep two-line root shims. The
router does not restate the moved detail.

## On-demand artifacts (change 2)

Principle: **a phase's real outputs exist when the phase starts, not at `init`;
a template is not an output.** The structure gate must require the real outputs
for the current phase (at or before it), with run-type exceptions, not the union
of every phase.

### What `init` copies

Change 2 stops copying the 13 later-phase blank real artifacts (the intake
`frame/GOAL.md` stays as the H0 placeholder). It copies:

- L0: `AGENTS.md`, `README.md`, `CURRENT.md`, `RUN.md`, `RUN_RECORD.md`,
  `state.json`, `input/BP.md`, `frame/GOAL.md`, `bin/bsim`, `reference/**`;
- the run-wide ledgers: `decisions/DECISIONS.md`, `human/FEEDBACK.md`,
  `logs/checks.md`, `journal.md` (they are not phase outputs);
- the scaffold set: `*.template.md`, `*.template.json`, `.example.json`
  (work lenses, candidate plan, PEV lanes, FINAL, verdict, answers);
- the standard directories (empty dirs are not artifacts).

It does not copy: `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json`,
`scenarios/SCENARIOS.md`, `scenarios/model.json`, `assessment/ASSESSMENT.md`,
`assessment/DECISIONS.md`, `panel/RUBRIC.md`, `panel/brief.md`, the blank
`research/` files, or `deliverables/FINAL.md`. The `basis` BP seed (`SRC-1`)
becomes the `basis` skill's job.

The two ledgers stay at init because they are run-wide contracts, not phase
outputs: the decision ledger has a header and the first `frame_run` row is
appended at H0; the feedback ledger is required by the trace gate and by the v7
structure gate. Keeping them avoids a trace regression and an `appendDecision`
header fix, and it does not pre-fill any phase artifact.

The exact count is a change task; the target is roughly **40 files, with zero
later-phase real artifacts** (from 49). `work/*.template.md`,
`panel/verdict.template.json`, `pev/a/*.template.md`,
`candidates/*.template.md`, `deliverables/FINAL.template.md`, and
`human/ANSWERS.example.json` stay so the skills can copy them.

### Who creates the real artifact

The **agent** writes the real artifact from the skill; `bsim` never fabricates a
blank real artifact. `advance` changes state and computes the basis digest; it
does not write a template into a real path. The existing atomic `init` and the
one-state-writer rule are unchanged.

### Phase-aware structure gate

`checkStructure` keeps its current state/record/freeze/FINAL checks, but the
required list is a function of the run's **current phase**, status, and run type.
The advance-gate table in `check.mjs` stays the same; the structure gate is
re-evaluated at the same targets as today (`reviewed`, `validated`, `closed`).

Draft required set (the change design finalizes names):

| Current phase | Required real artifacts |
|---|---|
| `intake` | L0 + `input/BP.md` + `frame/GOAL.md` + `logs/checks.md` |
| `framed` | + `decisions/DECISIONS.md` with `frame_run confirm` (content gate) |
| `basis` | + `basis/BASIS.md` + `basis/basis.json` + `basis/sources.json` |
| `simulated` | + `scenarios/SCENARIOS.md` + `scenarios/model.json` + `work/<lens>.md` + `work/red-team.md` + `assessment/ASSESSMENT.md` + `assessment/DECISIONS.md`; long runs also `panel/RUBRIC.md` + `panel/brief.md` + 3 verdicts + `pev/a/iter-<n>/` |
| `reviewed` | + H1 `review_route` row; FINAL may exist |
| `candidates` | + `candidates/<active>/PLAN.md`; active candidate set |
| `validated` | + active PEV-C lane; H2 row (for the candidate path) |
| `closed` | + `deliverables/FINAL.md`; H2 row; `human/FEEDBACK.md` (the trace gate); `present`/`publish` checked by the final/publish path |

`quick_review` excludes panel/PEV/candidates; `stress_test` excludes candidates;
`decision_review` includes the candidate lane. The `work/` and red-team row is
also run-type aware: a `quick_review` may run a narrower analysis set, so the
structure gate must not require a lane that run type never creates. The content
gates (`basis`, `assessment`, `scenario`, `panel`, `pev`, `plan`, `final`) still
prove content; presence is necessary, not sufficient. A blank file at the real
path still fails its content gate.

### Legacy

- Change 1 is v7; it changes only content/read path and does not require a new
  artifact. A v7 run created between the changes has the new manual but the old
  19-file gate.
- Change 2 bumps `RUN_SCHEMA_VERSION` to **8**; only v8 runs use the phase-aware
  set. A v7 run (old or change-1-era) keeps the old 19-file gate byte-for-byte;
  no migration.
- The `frame` gate in change 2 may check that the `RUN.md` question is not a
  placeholder, but only for `run_schema_version >= 8`; v7 behavior is unchanged.

## What must not break

- **One state writer:** `state.json` only by `bsim`; `CURRENT.md` derived
  ([run-protocol:19-22](../../openspec/specs/run-protocol/spec.md)).
- **No phase-model change:** the graph, H0/H1/H2, and advance gates stay.
- **Legacy runs:** a v7 run reads exactly as today; no migration, no rewrite.
  The manual-drift warning is expected (CHARTER §9), not a failure.
- **Manual snapshot:** old runs keep their copied manual; the new `reference/`
  files are checked only when present; the warning names what drifted.
- **Cockpit:** one host projection per run, known files only, no root scan, no
  write path. The case map is not a second projection.
- **Skill catalog:** names stay unique in the Lead custom root; the Lead preset's
  `includeDefaultRoots: false` still resolves; `tool-skill` stays mounted.
  Profile copies (non-symlink) must be reinstalled for a live session.
- **`AGENTS.md` injection:** the router must fit the 65,536-byte budget and be
  the most specific instruction file; the case manual states that the repository
  `AGENTS.md` is dev context.
- **Portability:** relative links only inside the case; the phase skills and
  `bin/bsim` are pack/host dependencies, and the case says so. A copied case
  keeps its product state; a copied case on another host may need the pack and a
  rebuilt `bin/bsim` wrapper (the wrapper points at the pack CLI).
- **Init atomicity:** staging + rename; no partial run.
- **Tests:** the keyless suite (281 tests) and `pnpm verify` stay green; every
  new behavior gets a red test.
- **Doc gates:** `doc-contract` (gate list, advance matrix, NODES assertion,
  README map), `spec-trace` (new requirements), `checks/gates/workspace`
  (reference files/shims) are updated with the code.

## Impact map

| Area / file | Change 1 | Change 2 | Why |
|---|---|---|---|
| `workspace/AGENTS.md` | rewrite router | — | 60-line entry; moved rules |
| `workspace/NODES.md` | shim; table moves | — | v7 gate + old links |
| `workspace/method-library.md`, `question-patterns.md` | root shims; content to `reference/` | — | grouping; v7 gate |
| `workspace/reference/*` | new PHASES/OWNERS/EVIDENCE/OPERATIONS + moved content | — | run-wide contract |
| `workspace/templates/run/README.md` | rewrite as static case map | update scaffold rows | L1.5 map |
| `workspace/templates/run/RUN.md` | question note; no NODES | — | question source |
| `workspace/templates/run/CURRENT.md` | compass placeholder | — | derived |
| `src/lib/init.mjs` | copy reference; no seed change | stop copying blank real artifacts | init set |
| `src/lib/state.mjs` | `writeCurrent` uses `deriveCompass`; drop `NEXT_ACTION` | version 8 | compass + schema |
| `src/lib/navigation.mjs` | new resolver/compass/question/gate | phase/run-type required set helper | one mapping |
| `src/lib/decisions.mjs` | extract read-only parse (ledger re-exports) | — | avoid a state↔ledger cycle |
| `src/lib/ledger.mjs` | re-export decisions | — | keep the run-wide ledgers at init |
| `src/lib/manual.mjs` | reference files conditional | — | drift check |
| `src/lib/gates/structure.mjs` | — | phase-aware v8 list | on-demand |
| `src/lib/gates/frame.mjs` | — | v8 RUN question check | cover trust |
| `scripts/bsim/commands/runs.mjs` | question parse from navigation | — | one question reader for the compass and the workspace; the case labels are the case-workspace change |
| `scripts/bsim/commands/lifecycle.mjs` | — | maybe no change; `advance` still gates | state only |
| `presets/lead/agent.cordis.yml` | `instructionFileCandidates` + CURRENT; persona read order | — | auto-inject + route |
| `presets/lead/skills/*/SKILL.md` | fix `<run>` and dangling link; `simulate`→`synthesize` | copy/artifact wording | valid L1 |
| `presets/analyst/agent.cordis.yml`, `skills/domain-analysis` | NODES → CURRENT/reference | — | no stale pointer |
| `presets/{critic,panelist,validator}` | check only; likely no change | — | role briefs |
| `checks/gates/workspace.mjs` | require reference/shims | adjust template list | workspace gate |
| `tests/contracts/doc-contract.test.mjs` | gate list source; NODES→PHASES | scaffold/artifact list | doc/gate agreement |
| `tests/contracts/presets.test.mjs` | candidate list | — | injection contract |
| `tests/contracts/module-surface.test.mjs` | new navigation surface; state surface unchanged | — | pinned API |
| `tests/lib/state.test.mjs` | compass fields/routes | version | current tests |
| `tests/lib/run.test.mjs` | NODES shim/README | init set; blank vs missing; structure v8 | fresh run |
| `tests/helpers/run.mjs` | — | write `panel/RUBRIC.md`; write the H0 question in `writeFrame`/`confirmFrame`; on-demand fixtures | test fixtures |
| `tests/cli/runs.test.mjs` | question after H0 | — | the case-workspace change owns the labels/index title |
| `tests/cli/lifecycle.test.mjs`, `tests/lib/cockpit.test.mjs` | — | v8 init/advance fixtures | integration |
| `tests/checks/*` | workspace negative tests | template/required set | gate negative coverage |
| `docs/design/50-run-state.md` | CURRENT fields; PHASES link | v8 gate; structure set | live design |
| `docs/guides/61-run-playbook.md` | read order; PHASES; question | init/scaffold flow | operator path |
| `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `docs/design/10-architecture.md` | case/run wording; reference | — | vocabulary |
| `packages/bizsim-pack/README.md` | workspace/reference layout | — | pack readme describes the moved manual |
| `tests/cli.test.mjs` | CURRENT fields/manual drift | — | existing CLI behavior |
| `docs/spec-trace.md` | new requirements → tests | v8 requirement | proof table |
| `openspec/specs/run-protocol/spec.md` | delta: compass, resolver, view | delta: v8 init/structure | contract |
| `_backlog/triggers.md` | T-012 wording; T-014 map | — | deferred decisions |

This is not a two-file edit: the reference move touches every live link and the
doc-contract tests, and the v8 gate changes the test fixtures.

## DSH mechanisms: used, not used, deferred

| Need | DSH mechanism | In this plan |
|---|---|---|
| Case entry manual | `dsh-agent-instructions` AGENTS.md injection (+ the repo chain) | **Yes** — auto-injected router, 65,536-byte budget |
| Compass injection | `dsh-agent-instructions` `instructionFileCandidates: [AGENTS.md, CLAUDE.md, CURRENT.md]` | **Yes** — public config, Lead preset; no new plugin |
| Refresh after `bsim advance` | Agent-instructions is touch-driven, not a watcher | **Fallback** — router says read CURRENT; T-012 if stale |
| Compass every turn / prompt section | `ctx.systemPrompt.section` | **Deferred** — T-012; needs a host plugin, not this change |
| Phase procedure | `dsh-skill-filesystem` + `dsh-tool-skill` | **Yes** — existing six skills, on-demand bodies |
| Skill catalog collision | `includeDefaultRoots: false`; preset layer wins | **No prefix** — keep names; test uniqueness |
| Directory guardrails | nested `AGENTS.md` after first-party fs read/write | **Pilot later** — touch-driven; not phase cards |
| Current phase/state | `bsim` + `CURRENT.md` | **Yes** — derived compass |
| Human checkpoint | `ask_user_question` | Unchanged |
| Delivery | `present` | Unchanged |
| Case home / workspace index | client slots + host projection | **Separate** — CLI/index now; workspace home T-013 |
| Cross-case state | storage domain | **No** — D20/D32 |
| New runtime | — | **No** |

The important split: `agent-instructions` is the right carrier for the initial
compass because it is already mounted, reads the session cwd chain, and needs
only a config change. `ctx.systemPrompt` would be a new host plugin and is only
justified if the probe shows the baseline is stale or skipped after an advance.

## Alternatives

- **A. Pack skills + `CURRENT.md` compass + reference move (chosen).** Uses the
  existing skill catalog and AGENTS injection; one copy of the procedure; no
  per-case phase files.
- **B. Per-case `phases/<phase>.md` cards.** Copies the procedure into every
  case, adds files, drifts from the skills, duplicates `NODES.md`. Rejected.
- **C. One `NAV.md` with all phase rules.** Re-creates the front-loaded manual;
  every phase pays for every other phase. Rejected.
- **D. Numbered top-level directories.** Better for a human scanning the tree,
  breaks every path, gate, link, and existing run. Rejected.
- **E. Only shorten `AGENTS.md`.** Cheap, but 49 files remain and presence still
  cannot distinguish ran from not-ran. Rejected as a partial fix.
- **F. Database/index service.** A second authority and a loss of portability.
  Rejected.
- **G. Inject the compass with `ctx.systemPrompt` now.** Strong, but a new host
  plugin before the simple `CURRENT.md` candidate is measured. Deferred to
  T-012.
- **H. Nested `AGENTS.md` as phase cards.** The trigger is directory-bound and
  touch-driven, not every phase has a directory, and the injection persists after
  leaving. Rejected as the primary carrier; optional directory guardrails later.
- **I. One big change.** Couples a zero-schema routing/manual change with
  `init`/gate/schema changes; cannot be probed or reverted independently.
  Rejected.
- **J. Rename the six skills to `bizsim-*`.** The custom root is the only Lead
  skill source (`includeDefaultRoots: false`), the catalog shows one entry per
  name, and the rename breaks `/name` docs and installed profiles. No collision
  evidence. Rejected; keep names.
- **K. Generated `MAP.md` + `bsim map`.** A new derived file and CLI command
  with no measured need; it duplicates `README.md`/`OWNERS.md`/`PHASES.md`.
  Rejected; static map + T-014.
- **L. Static one-skill-per-phase table.** False at `simulated` (two skills) and
  `reviewed` (three routes). Rejected; route-aware resolver.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A hard rule is lost when the router shrinks | M | H | Migration inventory + invariant-marker test; reference files own detail |
| Resolver misroutes `reviewed`/`validated` | M | H | Exhaustive state matrix test; `simulate` names `synthesize`; route rows per run type |
| Agent still scans the tree | M | H | CURRENT names the skill; AGENTS says no scan; static README map; probe; T-012/T-014 if it fails |
| Agent skips the injected compass after `advance` | M | M | Router read fallback; touch-driven refresh; probe; T-012 |
| Reference move breaks links | H | M | Link sweep in `presets/`, `docs/`, `checks/`, `tests/`; root shims; legacy untouched |
| `manualDrift` warns every old run | H | L | Expected by CHARTER §9; wording names drift; reference files checked only when present |
| Profile copies keep old skills | M | M | Reinstall/relink non-symlink profiles; probe the `bizsim` symlink profile first |
| On-demand gate weakens structure | M | H | Phase-aware matrix; content gates; v7 old gate; negative tests for missing/blank at each phase |
| Test fixtures assume 49 files | H | M | Update `tests/helpers/run.mjs`, `tests/lib/run.test.mjs`, `tests/lib/cockpit.test.mjs`, lifecycle fixtures; red first |
| Case under repo inherits repo AGENTS | M | M | Router states precedence; probe records the actual chain |
| Portability claim overstates | M | M | Case says pack/skills/wrapper are host dependencies; product state portable |
| Doc-contract tests disagree | H | M | Move the NODES assertion to PHASES; update gate list/README map in the same change |
| One schema bump becomes two | M | M | Change 1 has no required artifact/gate change; only change 2 bumps v8 |
| `CURRENT`/`state` import cycle | M | M | `navigation` reads files; `decisions.mjs` extraction; no state import in navigation |

## Change decomposition

### Change 1 — `2026-10-23-agent-navigation` (no schema bump)

- **Scope:** `AGENTS.md` router; `README.md` static map; `CURRENT.md` compass
  with question/status/next/skill/gate/FINAL; route-aware resolver; question
  parse; `reference/{PHASES,OWNERS,EVIDENCE,OPERATIONS}.md`; `NODES.md` shim;
  reference move with root shims; `agent-instructions` CURRENT candidate;
  persona/skill read order; skill command/link fixes; `manual.mjs` reference
  files; tests/docs. **No change to the phase-artifact set, the structure gate,
  or `run_schema_version`;** `init` additionally copies `reference/` and the
  root shims.
- **Owner files:** `workspace/AGENTS.md`, `NODES.md`,
  `method-library.md`, `question-patterns.md`, `workspace/reference/**`,
  `workspace/templates/run/{README,RUN}.md`, `src/lib/navigation.mjs` (new),
  `src/lib/decisions.mjs` (new), `src/lib/state.mjs` (`writeCurrent`),
  `src/lib/manual.mjs`, `scripts/bsim/commands/runs.mjs`,
  `presets/lead/agent.cordis.yml`, `presets/lead/skills/*/SKILL.md`,
  `presets/analyst/**`, tests, docs, `openspec` delta, spec-trace.
- **Evidence:** resolver matrix; CURRENT fields; AGENTS budget/invariants; skill
  names/commands; README map; reference table matches `phaseGates`; v7 shim;
  manual drift; fresh-agent probe read set.
- **Risk:** link migration; manual-drift noise; profile copies; no gate change
  means the old structure list still passes.

### Change 2 — `2026-10-23-on-demand-artifacts` (v8)

- **Scope:** `init` copies no phase real artifacts; scaffolds and the run-wide
  ledgers stay; `advance` does not fabricate artifacts; `structure` becomes
  phase-aware for v8; `frame` checks the RUN question for v8; test fixtures;
  docs. Legacy v7 gate unchanged.
- **Owner files:** `src/lib/init.mjs`, `src/lib/gates/structure.mjs`,
  `src/lib/gates/frame.mjs`, `src/lib/state.mjs` (version),
  `src/lib/navigation.mjs` (required-set helper), templates, tests, docs,
  `openspec` delta, spec-trace.
- **Evidence:** fresh intake has no later-phase real artifacts; `structure`
  passes at intake; `advance` gates unchanged; quick/long matrix; v7 passes;
  hollow artifact fails a content gate; test helper migrations.
- **Risk:** gate weakening; fixtures; placeholder outputs; version boundary.

The split is at the **schema/gate boundary**, not file ownership: change 1 is a
zero-schema read/manual change that can land and be probed first; change 2
changes what `init`/`structure`/`frame` do and needs v8. Change 1 alone improves
the read path but leaves 49 pre-filled files; change 2 alone leaves the agent
without the compass/skill route. Both are required for the issue's outcome.

## Landing plan

### Change 1 — entry + compass + skills

1. **Red tests.** `tests/lib/navigation.test.mjs`: resolver over every
   phase × status × route; `CURRENT` fields and byte-identical rewrite;
   `nextAction` at `simulated`/`reviewed`/`closed`; question parse; README map
   vs top-level paths; `AGENTS` ≤60 lines and invariant markers; reference table
   vs `phaseGates`; skill names/commands; v7 structure still passes; manual drift
   reference conditional.
2. **`src/lib/decisions.mjs`** (read-only parse) and **`src/lib/navigation.mjs`**
   (resolver, next action/gate, question, compass). `state.writeCurrent` calls
   `deriveCompass`; keep `deriveCurrent` as the state-only base.
3. **`CURRENT.md`** shape; `writeCurrent` on init/status/advance; question from
   RUN; status labels; FINAL path/existence; route-aware next.
4. **`AGENTS.md` router**, `README.md` map, `reference/*`, `NODES.md` shim,
   method/question shims; `init` copies reference.
5. **`agent-instructions`** candidate list + Lead persona read order.
6. **Skills.** Fix `<run>` in `intake`/`simulate`/`candidate`; make `intake`
   write the exact question into `RUN.md` at H0; remove the repo-only role
   reference or move the roster rule into the skill; make `simulate` hand off to
   `synthesize`; make `synthesize` branch when the run is already `reviewed` and
   `deliver` branch when it is already `closed`; update analyst/persona NODES
   pointers.
7. **`bsim`** question parse from navigation; no case-label change here (the
   case-workspace change owns labels/index title).
8. **`manual.mjs`** reference files; `status` warning remains.
9. **Docs/spec.** `run-protocol` delta (compass, resolver, question, map);
   `docs/design/50` CURRENT/PHASES; `61-run-playbook`; `CONTEXT`/`CONTEXT-MAP`;
   `packages/bizsim-pack/README.md`; `spec-trace`.
10. **Probe.** A fresh Lead session at a framed/basis case: record the injected
    chain, the catalog, the skill loaded, the files read, and whether it scans.
    If the compass is stale/skipped, fire T-012. This is controlled observation,
    not a regression gate.

### Change 2 — on-demand artifacts

1. **Red tests.** Fresh v8 `intake` file set; no later-phase real artifact;
   `structure` passes at intake; advance gates unchanged; phase matrix for
   quick/stress/decision; v7 old 19-file gate; blank real file still fails its
   content gate; `RUN.md` question check at v8.
2. **`init`.** Stop copying the 13 later-phase blank real artifacts; keep
   scaffolds/L0, the intake `frame/GOAL.md`, and the run-wide ledgers;
   remove the Basis seed; do not create `FINAL.md`.
3. **`structure`.** v8 phase/run-type required set; keep state/record/freeze/
   FINAL checks; v7 branch.
4. **`frame`.** v8 RUN-question non-placeholder check.
5. **Fixtures.** `tests/helpers/run.mjs` writes `panel/RUBRIC.md` where the panel
   gate needs it and the H0 question in `writeFrame`/`confirmFrame`; update the
   blank-vs-missing test; v8 cockpit/lifecycle fixtures.
6. **Docs/tests.** `50-run-state`, playbook, spec, spec-trace; no migration.

## 验收标准

- L0 is the injected repository `AGENTS.md` + case `AGENTS.md` + `CURRENT.md`
  (via `instructionFileCandidates` or a mandatory read); the case router states
  that the repository manual is dev context and the case manual governs.
- A fresh agent at a case can state, after L0 + L1, the question, phase,
  plain-language status, next action, entry skill (or `none`), and gate; it does
  not need `NODES.md`, `state.json`, or a tree scan.
- The resolver returns at most one entry skill for every reachable state,
  including `simulated` (`simulate` → `synthesize`), `reviewed` (finalize/
  candidates/stop, with and without an active candidate), `validated`, `closed`
  (before/after publish), `blocked`, `superseded`, and both return paths
  (`validated → reviewed`, `candidates → reviewed`); a test covers the matrix.
- `AGENTS.md` ≤ 60 lines / ≤ 500 words; `CURRENT.md` ≤ 40 lines; each skill body
  ≤ 120 lines; no per-case `phases/` directory exists.
- Every skill named by the resolver exists in `presets/lead/skills/*/SKILL.md`;
  every command in a skill passes its required `<run>` argument; no skill cites
  a file outside the case/pack; no skill instructs an advance or decision that is
  illegal in the phase where the resolver loads it; the catalog has unique names.
- `README.md` lists every top-level path with role/read/authority/created-at; a
  test fails if a top-level path is missing; no `MAP.md`/`bsim map` is required.
- `NODES.md`, `method-library.md`, and `question-patterns.md` are root shims;
  `reference/` holds the content; a v7 run passes the old structure gate; a v7
  run is byte-readable and not migrated.
- A v8 fresh `intake` has no later-phase **real** artifact; `structure` passes at
  intake; advancing to each phase requires that phase's set; `quick_review`
  excludes panel/PEV/candidates; a hollow/blank artifact still fails its
  content gate; v7 keeps the 19-file set.
- Tests cover the compass, resolver, AGENTS budget, reference table, README map,
  v7 shim/legacy, v8 on-demand set, and the fixtures; `pnpm verify`,
  `pnpm test` (300 and growing), and `pnpm openspec:check` pass.
- A fresh-agent probe is run and its injected chain/read set recorded; no model
  behavior is claimed from a static check.

## Open questions

| # | Question | Recommendation | Where resolved |
|---|---|---|---|
| Q1 | Skill prefix | Keep `intake|basis|simulate|synthesize|candidate|deliver`; `includeDefaultRoots: false`; add a uniqueness test; reopen only on an observed collision | this revision |
| Q2 | `reviewed`/`validated` mapping | Route-aware resolver; static phase map rejected; `simulate` names `synthesize` | change 1 design |
| Q3 | `CURRENT.md` fields | Question, phase, status label + raw, run type, iteration, schema, active decision/candidate, next action, entry skill, gate, FINAL; no machine-only fields | change 1 design |
| Q4 | Compass injection | `instructionFileCandidates: [AGENTS.md, CLAUDE.md, CURRENT.md]`; prompt section only if T-012 fires | change 1 design |
| Q5 | Reference move | Move + root shims; list in the migration matrix; legacy unaffected | change 1 design |
| Q6 | Version boundary | No bump in change 1; v8 only in change 2; no v9 | change 1/2 design |
| Q7 | Case map | Static `README.md` + test; no generated `MAP.md`; T-014 reopens if the probe scans | this revision |
| Q8 | Nested `AGENTS.md` | Pilot after change 1 for directory guardrails; not phase cards; touch-driven caveat | later |
| Q9 | Artifact creation | `init` copies scaffolds; the agent writes real artifacts; `advance` never fabricates one | change 2 design |
| Q10 | Question source | `RUN.md` `## Decision question`, written at H0; `CURRENT`/list read it; v8 frame check | change 1/2 design |
| Q11 | Portability | Product state portable; skills/CLI are host dependencies; `bin/bsim` wrapper caveat; `created_with` records the pack | change 1 docs |
| Q12 | Manual drift on old runs | Expected (CHARTER §9); reference files conditional; no migration | change 1 design |
| Q13 | Skill body fixes | `<run>` arguments, dangling role doc, `simulate`→`synthesize` | change 1 design |

## Definition of done (graduation gate)

This issue is `已完备` when:

- the L0 chain (repo AGENTS + case AGENTS + CURRENT) and the route-aware
  resolver are approved;
- the `CURRENT.md` field set and the question source are agreed;
- the reference content migration matrix is approved and the link/test sweep is
  enumerated;
- change 1 (no schema bump) and change 2 (v8) are approved for L2/L3;
- the phase-aware structure matrix and the init/scaffold ownership are drafted;
- the red tests, test-fixture changes, and the fresh-agent probe are named;
- no code is written under this card; the changes own the behavior.

## Review checklist (for the human and the agent reviewer)

1. Re-run the measurements in P1/P2. The file count (49/44), the word total
   (2,322), and the injected chain (repo AGENTS + case AGENTS) should reproduce;
   the line column should be the line count, not the word count.
2. Read the Lead preset and the six skills. Which rule exists only in
   `NODES.md`/`AGENTS.md` and would be lost if the router shrinks? Does the
   migration matrix cover it?
3. Check `dsh-agent-instructions` and `dsh-tool-skill`: does the injected chain
   include the repository `AGENTS.md` and the case `CURRENT.md` in this profile?
   Is the skill body loaded on demand, or is the catalog already too large?
4. Challenge the resolver: is `simulate` → `synthesize` the right hand-off, or
   should there be one combined skill? Is `reviewed` route-aware in every
   return path (`candidates → reviewed`, `validated → reviewed`)?
5. Challenge the split: change 1 has no schema bump. Does any change-1 item
   actually require a new artifact or gate? If not, keep it v7.
6. Find every link to `NODES.md`, `method-library.md`, and `question-patterns.md`
   in `presets/`, skills, docs, checks, and tests. Which break, and which move to
   `reference/` or the `README` map?
7. Challenge the static map: does the probe still scan without a generated
   `MAP.md`? If yes, fire T-014 rather than expanding change 1.
8. Red flags: a router that drops a hard rule; a skill that duplicates
   `NODES.md`; a resolver that drifts from `phaseGates`; a `CURRENT` treated as
   authority; a gate that only checks presence; a legacy run that silently
   changes behavior; dead links after the move; a v8 gate that makes a v7 run
   fail.
9. Produce a verdict (approve / revise / reject) with the three strongest
   objections and the evidence that would resolve them.

## Change map

- change_count: 2
- changes: `2026-10-23-agent-navigation`, `2026-10-23-on-demand-artifacts`
- why_this_many: change 1 is a zero-schema read-path/manual change that can land
  and be probed independently; change 2 changes `init`, the structure/frame
  gates, and the run schema. They are a prerequisite/dependent pair at the
  schema/gate boundary.
- not_split_because: one change would couple a reversible routing/manual edit
  with init/gate/schema behavior; the router can be probed before the artifact
  set changes. The split is not by file or layer.
- landing_order: 1/2 (entry + skills first)

## Trigger scan (2026-10-23)

At the A1/A2 closeout: T-004 remains active (no fresh real BP run); T-012 and
T-014 did not fire; T-013 did not fire (no cockpit home); **T-015 is resolved**:
the clean v8 intake and basis probes passed after a fresh Chrome profile. T-001,
T-003, T-005–T-011 have no trigger evidence in this program. The B change's
closeout printed the same active-trigger list; its only relevant deferred item
is T-013.

## 落地关联

- change: `2026-10-23-agent-navigation` (archived 2026-10-23);
  `2026-10-23-on-demand-artifacts` (archived 2026-10-23)
- verification: a clean v8 intake/basis probe passed on 2026-10-23
  (sessions `ab530481-…`, `28dcb47d-…`; six-skill catalog; no tool events);
  see the Review record. The code, tests, contracts, and probe are complete.

## References

- [Case workspace issue](../_archive/issues/2026-10-23-case-workspace.md) — the unit this carrier
  serves; D33 naming; the workspace view and the question column.
- [Cockpit projection card](2026-10-23-cockpit-projection-ui.md) — the UI unit
  and its no-root-scan contract; the workspace home is T-013.
- [Hygiene audit C2:127](../_archive/research/2026-10-22-repo-hygiene-audit.md)
  — the pre-filled finding.
- [CHARTER §9](../../CHARTER.md) — a run manual is a snapshot; drift is
  expected.
- [D20/D32/D33](../../docs/decisions.md) — flat runs, case as directory, prefix.
- [run-protocol spec](../../openspec/specs/run-protocol/spec.md) — single writer,
  list/index, legacy.
- [50-run-state](../../docs/design/50-run-state.md) — phases, state, advance
  gates, legacy.
- [DSH skills](../../vendor/dsh/docs/subsystems/skills.md) — catalog + on-demand
  body + provider roots.
- [DSH agent-instructions](../../vendor/dsh/packages/context/agent-instructions/README.md)
  — chain, candidates, budget, nested discovery, touch-driven refresh.
- [DSH tool-skill](../../vendor/dsh/packages/skill/tool-skill/README.md) —
  catalog + `skill` loader.
- [DSH system prompt](../../vendor/dsh/docs/subsystems/system-prompt.md) —
  `ctx.systemPrompt.section` for T-012.
- [T-012/T-013/T-014/T-015](../triggers.md) — compass refresh, workspace
  home, generated map, clean fresh-case probe.
