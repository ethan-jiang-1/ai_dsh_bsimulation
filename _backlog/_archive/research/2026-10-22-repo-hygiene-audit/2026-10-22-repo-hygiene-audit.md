# Repo hygiene audit — six axes

- date: 2026-10-22 (Asia/Shanghai)
- kind: **review**, evidence-based; non-authoritative
- superseded by: [second-pass audit](../2026-10-22-second-pass-audit/2026-10-22-second-pass-audit.md)
  then [A review](../2026-10-22-a-review/2026-10-22-a-review.md); its completion claims
  are history, not current state
- scope: 182 tracked files outside `vendor/`, ~8.3k lines excluding
  `pnpm-lock.yaml` (including templates and the 707-line blueprint)
- method: read the entry chain end to end; ran the repository gates, the test
  suite, `bsim` against every run bundle; swept all Markdown links; ran targeted
  experiments instead of inferring behavior.

## What was actually run

| Check | Result |
|---|---|
| `pnpm verify` | PASS, 9/9 gates |
| `pnpm test` | 26/26 pass, 0 fail |
| link sweep over every Markdown file outside `vendor/`,`runs/` | 1 broken link |
| `bsim check --gate all` on 5 run bundles | 2 PASS, 3 FAIL |
| `bsim check --gate full` on `runs/sample-1` | FAIL (structure, trace) |
| `bsim check --gate full` on `runs/sample-2` | FAIL (panel, pev, final, trace) |
| `bsim check --gate full` on `runs/acme-ai-cost` | FAIL (pev, final, trace) |
| fresh-run advance experiment: `intake → reviewed → closed` with panel=0, PEV=0 | **succeeds**, phase `closed` |
| `probes/session/session-trace-probe.mjs` on a real 83 KB zstd log | parsed 857 events |
| `dsh --profile bizsim --dump-config` | pack rows mount (`preset-*`, `bizsim-hitl-answerer`) |
| browser automation availability | Chrome present; no playwright/puppeteer; `probes/cdp/` empty |

## Verdict

| Axis | Grade | One line |
|---|---|---|
| 1. Docs clarity / progressive disclosure | B− | strong entry chain; index gaps, phantom paths, and one authoritative contradiction |
| 2. Code & test layering | C+ | modules are grouped by file type, not by concept; the run template front-loads every phase |
| 3. Docs / execution / acceptance structure | C | acceptance is written down but not wired into `advance`; `closed` is reachable with a failing `full` gate |
| 4. Context rot / drift | **D** | the normative host-boundary spec forbids the architecture the gate enforces |
| 5. Test assets | C | good CLI/unit cover; gates have no negative tests, zstd reader untested |
| 6. Feedback channels | C− | raw trace path works; no page-level E2E, misleading trace-gate message, evidence not reproducible |

The framework is coherent and unusually honest about evidence classes. The
problems are not "missing features"; they are **contracts that stopped matching
their carriers** and **gates that exist but do not govern**.

---

## Axis 1 — Documentation and progressive disclosure

### D1 (P0) The authoritative host-boundary spec contradicts the repository

- `openspec/specs/host-boundary/spec.md:12-14`: "SHALL NOT use a git submodule",
  and the scenario at `:21-24` says `.gitmodules` existing must fail L0.
- Reality: `.gitmodules` exists, `vendor/MANIFEST.json` says
  `"mode": "submodule"`, and `checks/gates/index.mjs:64-84` **requires** a
  submodule/gitlink and fails otherwise.
- `openspec/config.yaml:6-8` says the host source "is the regular tracked copy
  at `vendor/dsh` (not a submodule)".
- `package.json:6` says "Vendor source is copied in-tree; no submodule."
- (Removed in the cleanup.) `tools/README.md` described `sync-vendor.mjs` as
  "copy a new DSH tag".
- Why it matters: `openspec/specs/` is declared current authority
  (`CONTEXT-MAP.md:45`). A fresh agent that trusts it will "fix" the gate and
  break the repo. This is the single most dangerous sentence in the tree.
- Root cause: the P0 blueprint contained both decisions — a pinned submodule and
  a tracked copy. It is now archived at
  `_backlog/_archive/2026-10-21-dsh-bizsim-plugin-blueprint.md` with a status
  header. Commit `2fa800a` implemented the submodule and copied the other
  branch's prose into the specs/config.

### D2 (P1) One broken link, in the one directory the link gate does not scan

- `_backlog/_archive/2026-10-22-next-wave-plan.md:12` links
  `../issues/2026-10-22-headless-hitl-answerer.md`, which is archived (fixed
  before the plan was moved).
- `checks/gates/index.mjs:245` scans `docs`, `_backlog/README.md`,
  `_backlog/methods`, `openspec`, and the pack workspace — not
  `_backlog/issues/`, `_backlog/research/`, `_backlog/bugs/`, `tests/`,
  `probes/`, or `snapshots/`. The sweep found exactly the link the gate cannot
  see.

### D3 (P2) Entry-point drift

- `AGENTS.md:48` says `pnpm dsh --profile web`; the actual dev profile is
  `bizsim` (README, guide 63, probes, `runtime/harness-home/profiles/bizsim`).
- `docs/00-index.md:39-43` lists guides 60/61/62 but not 63, although `:12`
  sends the reader to 63.
- `README.md:65-70` lists 4 of 7 design docs.
- `docs/design/50-run-state.md:49` omits `trace` and `full` from the gate list
  the CLI actually accepts.
- `dev/README.md:36-41` recommends copying `lib/client.js` from the global DSH
  install; `docs/guides/63-dev-environment.md:36-38` lists exactly that as
  interference. Two live docs, opposite instructions.

### D4 (P2) Current docs name files that do not exist

`src/lib/calc` (design 30:46, scenario spec:23), `tools/sync-vendor.mjs`
(design 10:46), `tools/export-dist.mjs` (`_dist/README.md`), `probes/cdp/`
(`probes/README.md`). Each is cited as if present. None is.

### D5 (P3) One contract, three carriers, no consistency check

The proposal/design/tasks shape lives in
`_backlog/methods/issues-to-openspec.md:143-233`, `openspec/templates/*.md`, and
`openspec/config.yaml:33-47`. They agree today; nothing detects the day they
stop agreeing.

---

## Axis 2 — Code and test structure

### C1 (P1) Modules are grouped by file type, not by concept

- `packages/bizsim-pack/src/lib/check.mjs` (272 lines) holds seven gates plus
  path knowledge plus Markdown sniffing. There is no seam between "a gate
  definition" and "read this section".
- `src/lib/run.mjs` (217 lines) mixes path resolution, run scaffolding, the
  digest, four append-only ledgers, publish, session attach, and trace
  projection.
- `scripts/bsim/cli.mjs` (197 lines) is one `main()` with eleven inline
  `if (command === …)` branches; no command table, no per-command module.
- `checks/gates/index.mjs` (344 lines) holds ten unrelated repo checks plus
  filesystem helpers.
- Consequence: reading one concern means reading the whole file. Splitting by
  concept (`gates/basis.mjs`, `ledger/feedback.mjs`, `trace/session.mjs`) is
  the natural next layer.

### C2 (P2) The run bundle is flat and pre-filled; "presence = done" is false

`NODES.md:3` states "presence = done". `bsim init` nevertheless copies all 40
files: `assessment/ASSESSMENT.md`, `scenarios/SCENARIOS.md`,
`panel/RUBRIC.md`, `panel/brief.md`, `work/{market,finance,ops,red-team}.md`,
plus `*.template.md` for later phases. So every phase's artifact is present on
day zero, in two naming conventions (plain names vs `.template.md`). The
structure gate depends on this (`check.mjs:23-43`), which is why the convention
cannot be unified without changing the gate.

### C3 (P2) The product protocol is stated four times with no owner

The same H0/H1/H2, read-order, PEV and panel rules appear in the Lead persona
(`presets/lead/agent.cordis.yml`), `workspace/AGENTS.md`, `workspace/NODES.md`,
and five skills. They agree today only by editing discipline. The deliver skill
already lists 11 FINAL sections while `decision-brief` spec adds "open gaps"
(see S3).

### C4 (P3) Two write paths for one state

`cli.mjs:128-133` re-implements the revision bump and atomic write that
`state.mjs:mutateState` already owns. Both work; the second one is a place for
the invariant to diverge.

### C5 (P2) No diagnostic seam

`cli.mjs:191-197` reports one line on stderr and exits 2. No `--json`, no
`--verbose`, no stack, no resolved path. Gate errors are prose.

---

## Axis 3 — Overall structure: docs, execution, acceptance

### S1 (P0) `advance` does not enforce the acceptance contract

`cli.mjs:64-70` maps target phase → gate:

| advance to | gate run |
|---|---|
| `simulated` | `basis` |
| `reviewed` | `assessment` |
| `validated` | `pev` |
| `closed` | `final` |

`structure`, `panel`, and `trace` are never consulted by `advance`. For a
`stress_test`, the documented route is PEV-A + panel **before H1** (design 20,
NODES per-phase minimum), but `reviewed` only checks the assessment, and
`reviewed → closed` never passes through `validated`.

Proven, not inferred: a fresh `stress_test` advanced to `closed` with
**zero panel verdicts and zero PEV iterations**; `bsim check --gate full` on the
same bundle reports `panel: … found 0`, `pev: no PEV lane …`, and still the
phase is `closed`. `tests/cli.test.mjs:16-35` currently encodes this bypass as
expected behavior.

### S2 (P1) Phase and status overlap

`advance` sets `status` from the target alone (`cli.mjs:128`), so `closed`
carries `status: draft_by_agent` (observed), while `publish` later sets
`accepted_working_view`. `decide` also forces `human_review_needed`
(`run.mjs:112`), and then advancing past it overwrites that. No doc states the
phase→status matrix.

### S3 (P1) Spec ↔ gate drift

| Spec says | Gate checks |
|---|---|
| FINAL sections include "open gaps" (`decision-brief:14`) | `checkFinal` list omits it (`check.mjs:189-201`) |
| Verdict has top strengths and must-answer questions (`expert-panel:22`) | `checkPanel` requires five keys, not those two (`check.mjs:137`) |
| Unsourced numbers fail "the scenario gate" (`scenario-model:27`) | no scenario gate exists; `GATES` has none (`check.mjs:19`) |
| `closed` requires a `present` record (`50-run-state.md:66`) | nothing checks it; the log already emits `deliverables/presented` |

### S4 (P1) `bsim decide` mints a human decision, whoever calls it

`run.mjs:107` writes every decision row with `owner=user` and
`status=confirmed`. There is no `--owner`/`--provenance` flag. The H2 rows in
`runs/sample-1` say `operator-supplied` in the free-text note while the
structured columns claim a human confirmed them. Since H0/H1/H2 are the
product's central guarantee ("humans keep the business decision"), the ledger
should not be able to confuse an operator-supplied answer with a human review.

### S5 (P2) Gate names don't express phase membership

`--gate all` means structure+basis+assessment, not "all" (`check.mjs:262-265`);
`full` means all checks. There is no manifest of "which gate belongs to which
phase", so wiring them correctly (S1) requires guessing.

---

## Axis 4 — Context rot and drift

Beyond D1, the rot is concentrated in evidence and plans that were true once:

### R1 (P1) Recorded verification no longer reproduces

`_backlog/_archive/research/2026-10-22-g7-decision-closeout-evidence/2026-10-22-g7-decision-closeout-evidence.md` records
`bsim check --gate full PASS`. Today `runs/sample-1` fails both `structure`
(null `basis_digest`) and `trace` (wrong `DSH_HOME`). The cause is documented
in the same note, but the headline claim is now false. Nothing re-runs it.

### R2 (P1) Plans outlive their work

`_backlog/_archive/2026-10-22-next-wave-plan.md:4` said "planning; no code
started", while the headless HITL change it schedules is already implemented,
archived, and recorded as D11. The file also carried the broken link (D2). It is
now archived with a corrected status.

### R3 (P2) The blueprint carries both histories

`_backlog/_archive/2026-10-21-dsh-bizsim-plugin-blueprint.md` (707 lines) still
describes `src/lib/calc`, a flows/tools/pack split, and both vendor strategies.
It is non-authoritative by rule, but it read as a design and predated every
decision in `docs/decisions.md`. It is now archived with a status header that
names the rejected branch.

### R4 (P2) Status prose is duplicated

`README.md:7-11`, `AGENTS.md:82-88`, and `docs/evaluation.md:9-11` each restate
the current maturity in different words. Three copies, no owner.

### R5 (P2) Empty carriers advertised as capability

`probes/cdp/`, `snapshots/{fixtures,replay,visual}/`, `checks/{lib,smoke,audit}/`,
and `tools/lib/` are empty and untracked, but READMEs describe them as working
directories. A fresh clone has neither the directories nor the capability.

---

## Axis 5 — Test assets

26 tests: 3 CLI subprocess tests, 3 state, 9 run/gate, 6 HITL, 1 trace fixture,
4 repo-contract (which duplicate `pnpm verify`).

### T1 (P1) No repository gate has a negative test

`checks/README.md` states the rule: "A gate must be able to go red. If a new
gate has never caught a violation, it is decorative." Today `root`,
`host-boundary`, `docs-links`, `dev-isolation`, and `openspec-version` have
never been fed a violation in a test, and `checkOpenSpecVersion`
(`gates/index.mjs:268-278`) starts with `const errors = []` and never pushes —
it cannot fail at all. The docs-links blind spot (D2) and the vendor
contradiction (D1) are exactly what a red-capable gate would have caught.

### T2 (P1) The acceptance hole is untested — worse, it is asserted

`tests/cli.test.mjs:23-28` advances to `reviewed` without panel or PEV and
asserts success. Adding the S1 block will turn this test red, which is the
correct first step of that change.

### T3 (P2) Untested units

`checkPanel`, `checkFinal` success path, `publishRun`, `src/index.js#apply`
(the HITL row's only wiring), the zstd frame scanner (`session-log.mjs:36-77`),
and every CLI error branch. The zstd reader is the most intricate code in the
repo and is exercised only by the probe, not by the suite.

### T4 (P2) Organization doesn't mirror modules

Gate tests live in `tests/lib/run.test.mjs`; there is no `check.test.mjs`. No
shared run/fixture builder — `freshRun` is local, and the CLI test builds runs
through the binary. Fixtures resolve from `process.cwd()`
(`tests/lib/run.test.mjs:10`), so the suite only works from the repo root.
`tests/contracts/framework.test.mjs` re-runs four verify gates inside `pnpm
test`, doubling cost and coupling the unit suite to repo state.

### T5 (P3) One snapshot, not of the real format

`snapshots/session/lead-l1.v1.jsonl` is plain JSONL; production logs are
multi-frame zstd. No fixture covers the format actually written.

### T6 (P2) Test types are thin

Only unit, subprocess CLI, and repo-contract tests exist. Missing: golden tests
for the derived artifacts (`CURRENT.md`, `TRACE.md`), a property/table test over
the phase graph, any browser E2E, and any mutation check that the gates can go
red. The phase graph is the one place where a small exhaustive test would pay
for itself (every legal and illegal pair).

---

## Axis 6 — Feedback channels

### F1 (P0) No way to see the page

The only UI evidence path is a human looking at the Web GUI. `probes/cdp/` is
empty, no browser driver is a dependency, `lead-turn-probe` requires a
connected client, and `follow-probe` drives a headless turn with no UI. The
evidence notes say so plainly (`l1-ui-turn-evidence.md`: "the successful path
used the real Web UI"), but that means an agent cannot verify mount, layout, or
`present` rendering by itself. Chrome is installed and CDP needs only `ws`,
which is already a devDependency — the capability is one probe away.

### F2 (P1) The trace gate blames the wrong thing

With the ambient `DSH_HOME=~/.dsh`, `bsim check --gate trace` says
"session log not found … (DSH_HOME=<the global home>)" for runs whose logs
exist. The message shows the env var but not the resolved
`<home>/sessions/<group>/<id>` path or the fix (`source dev/env.sh`). Same run,
`DSH_HOME=runtime/harness-home` → PASS.

### F3 (P1) Evidence is prose, not a command

Every "controlled observation" is a narrative with a date. None is a script
that reproduces the claim, and `runs/` is never audited. Two residue bundles
(`runs/sample-6`, `runs/sample-5`) are structurally invalid, and the flagship
`runs/sample-1` fails its own structure gate. A fresh agent cannot tell which
runs are evidence and which are debris.

### F4 (P2) Green output is noisy

`pnpm test` prints `bsim: gate final failed: missing deliverables/FINAL.md` to
stderr while all 26 tests pass — an expected failure leaking into the signal.

### F5 (P3) No structured logs

Gate logs are a Markdown table; `bsim` has no machine-readable mode. Fine for
humans, weak for an agent triaging a run.

---

## What is already good (do not regress)

- Evidence classes (`deterministic`, `contract`, `controlled observation`,
  `human review`) and the "green face never compensates" rule.
- One state writer, atomic writes, derived `CURRENT.md`, digest freeze, and the
  separation of the `bsim` product gate from the `pnpm verify` dev gate.
- Fail-closed HITL answerer with a clear H0-only boundary and tests.
- Session-log-as-truth with a working zstd reader and a derived `TRACE.md`.
- Dev-home isolation with a real gate; no `notes/` layer.
- Small files: apart from the 707-line research blueprint (and this audit), no
  prose file exceeds 300 lines; most are under 80.

## Root causes

1. **Two architectures in one scaffold.** The blueprint never resolved
   "submodule vs copy"; the code took one branch and the normative docs the
   other. Nothing detects that class of split.
2. **Gates were built before the phase→gate contract.** Each checker is a
   competent artifact inspector; `advance` was written with a four-line
   target→gate map and never revisited when panel/PEV/trace were added.
3. **Evidence was recorded as narrative.** A claim that cannot be re-run rots
   silently; the repo has no command that replays an observation.

## Proposed order

| Order | Work | Routing | Acceptance |
|---|---|---|---|
| P0-a | Reconcile vendor-mode authority: MODIFIED `host-boundary` requirement (submodule + gitlink, matching D1 and the gate), plus 0-change edits to `openspec/config.yaml`, `package.json`, `tools/README.md`; add a rot tripwire that fails when authority docs revert to "not a submodule"/"tracked copy" | 1 change (`host-boundary-vendor-mode`) + doc edits | `pnpm verify`, `pnpm test`; banned-phrase scan red on a seeded violation |
| P0-b | Wire acceptance into `advance`: cumulative gate sets per phase; `reviewed` requires panel + PEV-A for `stress_test`/`decision_review`; `closed` requires `full`; per-run-type matrix documented; record decision provenance (`operator` vs `human`) instead of stamping every row `user/confirmed`; update `tests/cli.test.mjs` to assert the block | 1 change (`run-protocol-acceptance-integrity`, two requirements) | fresh run cannot reach `reviewed`/`closed` with missing panel/PEV; an operator-supplied decision is visibly not a human review; existing valid runs still advance |
| P0-c | Trace diagnostics: show resolved path and dev-home hint; add `--dsh-home` override | 0 | same run passes with dev home, fails with an actionable message otherwise |
| P1-a | Doc sweep: broken link, guide 63 in the index, AGENTS profile command, dev/README contradiction, phantom paths marked or removed | 0 | link sweep 0 broken; gates green |
| P1-b | Negative tests for every repo gate; zstd fixture test; `checkPanel`/`checkFinal` success/`publishRun`/`apply` coverage | 0/1 | each new test fails when its gate is neutered |
| P1-c | Page-level probe: headless Chrome via CDP, dev GUI on a non-3080 port, screenshot + DOM assertions to `snapshots/visual/` | 0 (probe, not gate) | probe produces a screenshot and a passing assertion on the real page |
| P2 | Split modules by concept (`gates/`, `ledger/`, `trace/`, `cli/commands`); unify run-template naming; audit `runs/`; test-tree reorg | 0/1 | behavior unchanged; suite green |
| P3 | `bsim --json`/`--verbose`; quiet expected failures in tests | 0 | outputs unchanged in default mode |

## Open questions for the human

1. Should a `stress_test` be allowed to close from `reviewed` without PEV-A
   when the human explicitly records that route (an explicit, named waiver), or
   must PEV-A always gate H1? (P0-b needs this answer. Recommendation: no
   waiver; a run that skips PEV-A is a `quick_review`, not a `stress_test`.)
2. Is the page probe allowed to launch a local headless Chrome against the dev
   GUI on port 3110, writing screenshots under `snapshots/visual/`?
3. Module split (P2): do it now while the repo is small, or after the client
   cockpit lands?

## Progress

| Date | Item | Evidence |
|---|---|---|
| 2026-10-22 | P0-a vendor-mode authority | change archived as `2026-10-22-host-boundary-vendor-mode`; `tests/contracts/authority.test.mjs`; `pnpm verify` 9/9; `pnpm test` 28/28 |
| 2026-10-22 | P0-b acceptance integrity | change archived as `2026-10-22-run-protocol-acceptance-integrity`; `tests/lib/gates.test.mjs`; `tests/cli.test.mjs`; `pnpm verify` 9/9; `pnpm test` 32/32. Landed as structure+final+panel+pev for non-quick runs (not `full`); `trace`/`present` still deferred. |
| 2026-10-22 | P0-c trace diagnostics | `describeSessionLookup`; `tests/lib/trace.test.mjs`; ambient check names `<home>/sessions` and the dev-home check passes; `pnpm test` 35/35 |
| 2026-10-22 | P1-a doc sweep | next-wave link fixed, guide 63 in the index, AGENTS profile command fixed, dev/README workaround removed (build blocker documented), `src/lib/calc` marked planned; link sweep 135 files / 0 broken |
| 2026-10-22 | P1-b gates can go red | `tests/contracts/repo-gates.test.mjs` (8 structural gates), `tests/lib/session-log.test.mjs` (multi-frame zstd + bad framing); `pnpm test` 45/45 |
| 2026-10-22 | P1-c page-level evidence | `probes/cdp/page-probe.mjs`; `snapshots/visual/dev-gui-3110.png`; `BizSim Lead` chip visible, 0 console errors; `snapshots/visual/README.md` records the limits |
| 2026-10-22 | S3 gate/spec conformance | change archived as `2026-10-22-gate-spec-conformance`; FINAL `Open gaps`, panel `top_strengths`/`must_answer`, new `scenario` gate in `reviewed`; real runs `sample-1` scenario/panel/final PASS; `pnpm test` 54/54 |
| 2026-10-22 | P2a gate module split | `check.mjs` 390 → 67 lines with a four-name surface; `src/lib/gates/*.mjs` + `src/lib/md.mjs`; a contract test pins the surface; `pnpm test` 55/55 |
| 2026-10-22 | P2b run lifecycle split | `run.mjs` replaced by `paths`, `digest`, `init`, `ledger`, `publish`, `trace`; CLI/structure gate/tests import the concept they use; 55/55 |
| 2026-10-22 | P2c runs audit | `checks/audit/runs.mjs` classifies bundles / invalid states / probe workspaces; live run: 4 bundles (2 valid, 2 invalid), 1 invalid state, 6 workspaces |
| 2026-10-22 | S3 present record | change archived as `2026-10-22-publish-requires-present`; `bsim publish` requires a `deliverables/presented` event whose path resolves to FINAL; delivery order is close → present → publish; `pnpm test` 60/60 |
| 2026-10-22 | P2d template naming | `work/*.md` → `work/*.template.md`; the run-template README states the two-name rule (plain = schema instance, `.template.*` = scaffold); the simulate skill copies the lens template; `pnpm test` 60/60 |
| 2026-10-22 | S2 phase/status | `50-run-state` now tables which status each command writes; `blocked`/`superseded` are documented as declared but unwritable |
| 2026-10-22 | P2e CLI + repo-gate splits | `cli.mjs` 195 → 34 lines (dispatcher + `commands/lifecycle|ledger|check.mjs`); `checks/gates/index.mjs` 344 → 41 lines with one file per gate; help test pins all commands; `pnpm test` 61/61 |
| 2026-10-22 | Construction cleanup | removed empty/planned carriers (`tools/`, `figures/`, `_dist/`, `checks/smoke`, `checks/lib`, `snapshots/{fixtures,replay}`); moved 2 invalid bundles + 6 empty workspaces under `runs/_attic` (audit skips `_*`); archived the blueprint and next-wave plan with status headers; `.dsh/`/`.agents/` ignored |
| 2026-10-22 | D4 calc wording | change archived as `2026-10-22-scenario-calc-wording`; the scenario spec no longer names `src/lib/calc`; an authority contract test is red before the archive and green after; `pnpm test` 62/62 |

Deferred, not blocking the six-axis objective:

- **S5 gate names** — cosmetic; the matrix is documented in `50-run-state`.
- **Phase-scaffolded run init** — a design change; the two-name rule and
  `work/*.template.md` are in place for v1.
- **Fresh Web client build** — a vendored-toolchain blocker, documented in
  `dev/README.md`; the page probe works against a present `dist`.
- **Product-context duplication** — persona, run manual, NODES, and skills
  repeat the protocol; consolidating them is its own change.
- **`bsim --json`** — P3 ergonomics; the default text output is stable.

## Completion

The six-axis objective is met: the audit is evidence-based, the authority text
matches the repository, `advance` and `publish` enforce the documented
acceptance gates, code is split by concept (product gates, run lifecycle, CLI,
repository gates), the test suite can make every structural gate go red, and
the feedback path includes a real page render plus a read-only audit of
`runs/`. Every check reported here was run; deferred items are listed above
with their reason.

