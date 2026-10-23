# Issue: Case workspace — one question, one directory, one cover

> 立卡: 2026-10-23 | 状态: 推敲中 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## Contents

- [Reviewer's brief](#reviewers-brief)
- [Review record](#review-record)
- [问题与期望结果](#问题与期望结果)
- [当前情况](#当前情况)
- [范围与非目标](#范围与非目标)
- [方案与取舍](#方案与取舍)
- [Workspace shape](#workspace-shape)
- [Impact map](#impact-map)
- [What must not break](#what-must-not-break)
- [Risks](#risks)
- [Change map](#change-map)
- [Landing plan](#landing-plan)
- [验收标准](#验收标准)
- [Open questions](#open-questions)
- [Definition of done](#definition-of-done)
- [Review checklist](#review-checklist)
- [落地关联](#落地关联)
- [References](#references)

## Reviewer's brief

This is a **design issue** for the case as the product unit (D32/D33), not a UI
orchestration card. It answers: what is one case, what does the workspace show,
how is a case named, and where is the one cover? It does **not** add a second
cover file, a second writer, or a multi-run cockpit.

Review this revision on four axes:

1. **The cover is `CURRENT.md`, owned by the agent-navigation change.** The
   first draft offered "`CURRENT.md` or a new `CASE.md`" and also put a cover in
   this issue's first change. That duplicates the compass change and would give
   the same fields two owners. The revision consumes the compass/cover proposed
   by [the agent-friendly case bundle card](2026-10-23-agent-friendly-run-bundle.md);
   this issue owns the **workspace view** and the **workspace presentation of the
   question**; the question field itself is written by the navigation change.
2. **The cockpit cases home is deferred.** The current cockpit contract is one
   host projection per run, read-only, never scanning a root
   ([cockpit spec](../../openspec/specs/cockpit/spec.md); D28). Cockpit v2
   explicitly lists "no multi-run browser" as a program non-goal
   ([cockpit v2:227-236](2026-10-23-cockpit-v2-decision-surface.md)). A cases
   home is a **new workspace projection + client surface**, not a change under
   this card. It is recorded as T-013; until then `bsim list` / `INDEX.md` are
   the workspace view.
3. **The workspace view is smaller than the first draft implies.** `bsim list`
   already enumerates cases without a latest, and `bsim index` already writes a
   derived `INDEX.md`. What is missing is the **question** (stuck at `(H0
   pending)` unless someone hand-edits `RUN.md`), case language, and the link
   from the workspace to the cover.
4. **One change, not two.** The cover/index/naming is one run-protocol/CLI
   contract. The cockpit home is deferred, so the first draft's second change
   disappears.

Not decided here: the exact `INDEX.md` column labels and the portability wording
for the run-local `bin/bsim` wrapper. Those belong to the change design. The
`case`-label / `run_id` JSON split is recommended below and tested by the
change.

Read first (about 8 minutes):

- this card;
- [`docs/CONTEXT.md:27-36`](../../docs/CONTEXT.md) — workspace / case / run
  bundle terms;
- [D20/D32/D33](../../docs/decisions.md) — flat runs, the case directory, the
  prefix;
- [`runs.mjs:7-32`](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs) —
  the `question` column and `questionOf`;
- [`runs.mjs:99-139`](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs)
  — `bsim list` / `bsim index`;
- [`state.mjs:233-283`](../../packages/bizsim-pack/src/lib/state.mjs) — the
  current `CURRENT.md` (no question, static next action);
- [`init.mjs:82-92`](../../packages/bizsim-pack/src/lib/init.mjs) — `RUN.md` is
  seeded with `TBD in H0.` and never updated by code;
- [`projection.mjs:90-145`](../../packages/bizsim-pack/src/cockpit/projection.mjs)
  and [`cockpit/spec.md`](../../openspec/specs/cockpit/spec.md) — the one-run,
  no-root-scan contract;
- [run-protocol spec](../../openspec/specs/run-protocol/spec.md) — list without
  latest, derived index, legacy.

What would change the recommendation:

- the compass cannot carry the cover fields within 40 lines;
- `bsim list` cannot show a real question without a new state field;
- the workspace view needs a root write from every case to stay fresh;
- the cockpit contract can absorb a root-scanning cases home without a new
  decision (it cannot under D28/C2).

Out of scope: a `projects/` tree, shared BP/baseline, cross-case preferences
(T-006/T-010), in-place reopen of a closed case (T-011), a new state field or a
second writer, migrating existing runs, a cockpit home (T-013).

## Review record

- **Verdict:** revise (this revision supersedes the first draft). The case unit
  and the workspace view are right; the cover ownership, the cockpit home, and
  the question source were wrong or unmeasured.
- **Verified 2026-10-23** with two fresh temp cases and read-only code:
  - each case keeps its own `state.json` at revision 0; `bsim list` lists both;
    `bsim index` writes one root `INDEX.md`; the root has no `state.json`;
  - the `question` column is `(H0 pending)` for a fresh case: `init` seeds
    `RUN.md` with `TBD in H0.`
    ([init.mjs:82-92](../../packages/bizsim-pack/src/lib/init.mjs)), no command
    or skill updates it, and `questionOf` only reads `RUN.md`
    ([runs.mjs:23-32](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs)).
    The older fixtures show a real question because a human/agent edited
    `RUN.md` by hand; the workflow has no H0 step that does this;
  - `CURRENT.md` has no question and no plain-language status; its static next
    action is wrong at `simulated`, `reviewed` after the route, and `closed`
    ([state.mjs:233-242](../../packages/bizsim-pack/src/lib/state.mjs));
  - `bsim index` is manual and titled `# Runs index (derived)`
    ([runs.mjs:119-126](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs));
  - the cockpit reads one absolute run path and never scans a root
    ([projection.mjs:90-100](../../packages/bizsim-pack/src/cockpit/projection.mjs));
    D28 and the cockpit spec require that, and C2's non-goals exclude a
    multi-run browser;
  - the run-local `bin/bsim` wrapper contains an absolute pack CLI path
    ([init.mjs:13-21](../../packages/bizsim-pack/src/lib/init.mjs)); product state
    is portable, the CLI/skills are host dependencies.
- **Strongest objections to the first draft, and their resolution:**
  1. *The cover duplicates the agent-navigation compass.* Resolved: one carrier,
     `CURRENT.md`; this issue owns the workspace view and tests the cover.
  2. *The cockpit cases home contradicts D28/C2.* Resolved: deferred to T-013;
     `bsim list`/`INDEX.md` are the workspace view now.
  3. *The workspace question can never be filled.* Resolved: `RUN.md` `##
     Decision question` is written at H0; the compass/list read it; change 2 of
     the navigation issue adds the v8 frame check.
- **Reported checks:** `pnpm test` 281/281 pass; `pnpm verify` 9/9 gates pass.
  These prove the current tree, not the proposed change.

## 问题与期望结果

The product is about to hold many independent business questions. Each question
must have its own state, its own directory, and its own complete record; a user
must be able to open one question, work it, leave it, come back, and find every
input, judgment, decision, and output in the same place. The questions must not
share mutable state, and all of them must be visible in one workspace.

Expected:

- One business question = one **case** directory = one complete case under
  `runs/` (or a user-provided root).
- `runs/` is the **workspace**: a collection and a derived index, never a state
  holder.
- A case has one human **cover**: question, phase, plain-language status,
  iteration, next action, entry skill, and where the output is. The cover is
  `CURRENT.md` (owned by the planned navigation change), not a second file.
- The workspace lists every case with its question, phase, status, and last
  activity; it never picks a "latest".
- A closed case is final; revisiting it is a new case in the same workspace
  (T-011).
- No project tree, no cross-case mutable state, no second writer.

## 当前情况

The direction is recorded, but the product surface is incomplete:

- [D32](../../docs/decisions.md) and
  [10-architecture](../../docs/design/10-architecture.md) define workspace /
  case / iteration; [CONTEXT](../../docs/CONTEXT.md) names case as the product
  word and run bundle as the technical carrier.
- The carrier exists: `runs/<slug>/`, one `state.json` per case, only `bsim`
  writes it; `CURRENT.md` is derived; `bsim list` / `bsim index`; rerun archives
  `history/iter-N/`.
- Verified 2026-10-23: two fresh cases in one temp workspace
  (`case-dach-entry` stress_test, `case-pricing-reset` decision_review) each kept
  `state.json`, revision 0; `bsim list` listed both; `bsim index` wrote one root
  `INDEX.md`; no root `state.json`.
- Gaps:
  - `CURRENT.md` has no question, no plain-language status, no entry skill, and
    a static next action (the navigation issue fixes the carrier);
  - the `bsim list`/`INDEX.md` question is `(H0 pending)` for a fresh case
    because no command or skill writes `RUN.md`; the older fixtures were
    hand-filled;
  - `INDEX.md` is manual and titled "Runs index"; the human tables say `run_id`,
    not `case`;
  - no command opens a case from the workspace; the cover is a file path, not a
    link;
  - the cockpit is per-run and never scans a root (intentional; T-013);
  - closed cannot be revisited (T-011).

The **cover** and the **workspace view** are two different things. The first is
a case file; the second is a root view. The first draft conflated them.

## 范围与非目标

Scope:

- the **workspace view** in `bsim list` / `INDEX.md`: case language, question,
  phase, status, last activity, no latest;
- the **question source**: `RUN.md` `## Decision question` written at H0 and read
  by `bsim list`, `INDEX.md`, and `CURRENT.md` (joint with the navigation change);
- the **case cover acceptance**: the `CURRENT.md` from the navigation change
  shows question, status, phase, iteration, next action, entry skill, and FINAL
  path; this issue tests it from the workspace open path;
- the case directory naming convention `case-<slug>` in docs/templates (D33);
- the contract and tests that keep the root a non-state container;
- the index refresh decision (manual).

Non-goals:

- a second cover file (`CASE.md`) or a second `CURRENT.md` writer;
- a cockpit cases home / multi-run browser (T-013; D28/C2);
- in-place reopen (T-011);
- a new state field, a second authority, or a second writer;
- migrating existing runs or renaming legacy directories;
- a `projects/` tree, shared BP/baseline, cross-case preferences (T-006/T-010);
- enforcing the prefix with a hard `init` failure (legacy names must stay valid).

## 方案与取舍

- **A. Case is the directory (chosen).** One case = `runs/<slug>/`; the
  workspace is the root; the cover is derived from state + `RUN.md`; the index
  is derived. Keeps D20, portability, one writer, and the existing paths.
- **Cover carrier: `CURRENT.md` (chosen).** The navigation change proposes to
  make `CURRENT.md` the compass with question/status/next/skill/gate/FINAL.
  Adding `CASE.md` would duplicate every field and create a second derived file
  to keep in sync. The case cover and the agent compass are the same artifact
  read by two audiences; one owner is enough.
- **Question source: `RUN.md` `## Decision question` (chosen).** The template
  already has the field; `bsim list` already reads it. The missing link is H0:
  the `intake` skill must write the exact question into `RUN.md`, and the
  navigation change reads it for `CURRENT.md`. Change 2 of the navigation issue
  may add a v8 `frame` check that the field is not a placeholder. `frame/GOAL.md`
  remains the H0 frame authority; the question is a one-line identity, not a
  duplicate of the frame.
- **Workspace view: `bsim list` human table + `INDEX.md` (chosen).** Keep the
  `--json` `run_id` key (the technical carrier) and label the human table/INDEX
  column `case`. Renaming the state field or every JSON key is unnecessary and
  breaks consumers. `bsim list` is the live view; `INDEX.md` is a derived manual
  snapshot.
- **Index refresh: manual `bsim index` (chosen).** Regenerating a root file from
  every case would make the root a shared write path and race with other cases.
  The workspace view that must be current is `bsim list` (read-only); `INDEX.md`
  is a convenience snapshot, refreshed on demand. No auto-write from
  `init`/`advance`.
- **Naming: `case-<slug>` for new cases (chosen).** Lowercase ASCII kebab-case;
  the prefix is part of the case id (`state.run_id = case-dach-entry`), so there
  is no code change and no basename/id mismatch. `_*` stays workspace meta;
  legacy names (`sample-1`, `sample-3`, ...) stay and are not renamed.
  `bsim init` does not auto-prefix an explicit path; the convention lives in
  docs/templates and can become a workspace lint, never a silent rename or a hard
  failure (a legacy name must remain valid).
- **B. `cases/<case>/runs/<n>/` project-style tree.** Groups multiple runs per
  topic, but adds a second identity and a "which run is current" resolution
  path; D20 rejected it, and the user's unit is the question, not the execution.
  Rejected.
- **C. Database-backed case store.** Cross-case queries are easy, but it breaks
  portability, adds a second authority, and contradicts the file-carrier
  design. Rejected.
- **D. A separate `case_id` beside `run_id`.** Survives a directory rename, but
  two identities before rename is a real workflow; slug stays the id, and a
  rename is a future decision. Deferred.
- **E. In-place reopen now.** Would keep one directory for a repeated question,
  but changes the closed/publish/session semantics; defer to T-011 and keep
  "new question = new case" until it fires. Deferred.
- **F. Cockpit cases home now.** Contradicts D28 and C2's "no multi-run
  browser"; a new workspace projection is a separate capability with its own
  decision/spec. When T-013 fires, prefer the host workspace service
  (`ctx.workspace`) or a new read-only host projection over a client filesystem
  scan. Deferred.
- **G. Auto-refresh `INDEX.md` after every `init`/`advance`.** A root write from
  each case, race-prone and a second write path; `bsim list` is the live view.
  Rejected.
- **H. Enforce the `case-` prefix in `bsim init`.** Would reject legacy names
  and break the "no rename" rule; a convention + optional lint is enough.
  Rejected.

## Workspace shape

`bsim list` (human table; the JSON keeps `run_id`):

```text
case                 run_type        phase      status            schema  updated_at                question
-------------------  --------------  ---------  ----------------  ------  ------------------------  ------------------------------------------
case-dach-entry      stress_test     basis      draft_by_agent    7       2026-10-23T...            Should we enter the DACH market in 2027?
case-pricing-reset   decision_review reviewed   human_review...   7       2026-10-23T...            Should we raise seat price by 15% in Q1?
```

`INDEX.md` (derived; manual `bsim index`; no latest):

```markdown
# Cases (derived)

> Non-authoritative. Regenerate with `bsim index`. The current state is each
> case's `state.json`; this page is a view, not a second state.

| case | run_type | phase | status | schema | updated_at | question |
|---|---|---|---|---|---|---|
| case-dach-entry | stress_test | basis | draft_by_agent | 7 | ... | Should we enter the DACH market in 2027? |
```

The cover is `CURRENT.md` in the case (shape owned by the navigation issue); a
workspace row's `case` is the directory name, and opening the case shows the
cover. There is no `latest` column, no hidden "current case", and no root
`state.json`.

## Impact map

Rows marked **(nav)** are prerequisites delivered by
`2026-10-23-agent-navigation`; this issue tests them and owns the remaining rows.

| Area / file | Change | Why |
|---|---|---|
| `scripts/bsim/commands/runs.mjs` | question from `navigation.readQuestion`; `case` labels; `# Cases (derived)`; keep `--json run_id` | the workspace view + question |
| `src/lib/navigation.mjs` | question parse **(nav)** | one reader for cover/list |
| `workspace/templates/run/RUN.md` | question note; H0 fills it **(nav)** | question source |
| `presets/lead/skills/intake/SKILL.md` | write the question at H0 **(nav)** | the field is never filled today |
| `src/lib/gates/frame.mjs` | v8 question check **(nav change 2)** | make the cover trustworthy |
| `docs/CONTEXT.md`, `docs/design/10-architecture.md` | case/workspace wording; `INDEX` manual | product words |
| `README.md` | quick-start case example; list/index | first-run path |
| `docs/guides/61-run-playbook.md` | `case-` init examples; list/index | operator path |
| `docs/design/50-run-state.md` | list/index/cover wording | live design |
| `docs/spec-trace.md` | new requirement rows | proof table |
| `openspec/specs/run-protocol/spec.md` | delta: workspace view, question, index | contract |
| `tests/cli/runs.test.mjs` | two cases; question after H0; case labels; no latest; index only | the behavior |
| `tests/helpers/run.mjs` | H0 question helper if useful **(nav)** | fixtures |
| `checks/audit/runs.mjs` | no behavior change; verify list contract | audit |
| `_backlog/triggers.md` | T-013 workspace home (T-012 wording is **(nav)**) | deferred UI |
| cockpit cards/spec | **no change**; cross-reference T-013 | D28/C2 |

This is a one-change issue: the cover is owned by the navigation issue, the
workspace view is one CLI/derived contract, and the UI home is deferred.

## What must not break

- **One state writer:** `state.json` only by `bsim`; `CURRENT.md` derived; the
  workspace root has no state.
- **No latest:** `bsim list` and `INDEX.md` never choose or imply one.
- **Index is derived:** `bsim index` writes only `INDEX.md`; it never writes a
  case's state; `bsim status` writes only inside its case.
- **Legacy names:** existing `runs/<slug>/` keep their names and state; no
  rename, no migration.
- **Cockpit:** one host projection per run, known files only, no root scan, no
  write path; no cases home in this issue.
- **CLI JSON:** `bsim list --json` keeps `run_id`; the human labels may say
  `case`; a consumer that reads the JSON is not broken.
- **Portability:** product state is self-contained; the pack/skills and the
  absolute `bin/bsim` wrapper are host dependencies; the copy caveat is
  documented, not hidden.
- **Tests:** the keyless suite (281 tests) and `pnpm verify` stay green; a long
  `INDEX.md` or a malformed case is handled like today (invalid row, no crash).

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Cover drifts from the compass | M | H | One owner (`CURRENT.md`); this issue tests, does not implement, the cover |
| Question stays `(H0 pending)` | M | H | Intake writes `RUN.md`; list/compass read it; v8 frame check; test after H0 |
| `INDEX.md` goes stale | H | L | Manual by design; `bsim list` is live; doc says so |
| Cockpit scope creep | M | H | T-013; D28/C2 non-goals; no cockpit change here |
| Root write/race from auto-index | M | M | Manual `bsim index`; no write from `advance` |
| JSON/table labels break a consumer | L | M | Keep `run_id` in JSON; add `case` only in the human table/INDEX |
| Prefix enforcement breaks legacy | M | M | Convention + optional lint; no hard failure/rename |
| Copied case cannot run `./bin/bsim` | M | M | Document the host dependency/wrapper; product state remains portable |
| Test fixtures use `a`/`b` and "Runs index" | H | L | Update `tests/cli/runs.test.mjs`; add case-name fixture |
| `INDEX` malformed row handling regresses | L | M | Keep the invalid row path; test |

## Change map

- change_count: 1
- changes: `2026-10-23-case-workspace-view`
- why_this_many: the workspace view is one run-protocol/CLI contract. The cover
  is owned by `2026-10-23-agent-navigation`; the cockpit cases home is deferred
  to T-013 and is not a change under this issue.
- not_split_because: splitting the cover from the index would give the same
  derived source two owners; splitting the cockpit home would couple a new UI
  capability and a D28 change with a CLI view.
- landing_order: 2 (after `2026-10-23-agent-navigation`; change 1 of the
  agent-navigation issue owns the cover fields)

## Landing plan

1. **Red tests.** `tests/cli/runs.test.mjs`: two `case-*` cases; `bsim list` and
   `bsim index` show question/phase/status/updated_at after H0; no `latest`;
   the root has no `state.json`; `bsim index` writes only `INDEX.md`;
   `bsim status` writes only inside its case; a legacy `sample-1`-style name is
   not renamed; `--json` keeps `run_id`; a copied case keeps its state and list
   row.
2. **`runs.mjs`.** Read the question through `navigation.readQuestion`; label
   the human table/INDEX `case`; title `# Cases (derived)`; keep the JSON key and
   the invalid-row path.
3. **Question (navigation dependency).** The intake skill writes `RUN.md`
   `## Decision question` at H0 (navigation change); the navigation change reads
   it for `CURRENT`; change 2 of that issue adds the v8 frame check. This issue
   tests the workspace row after H0; it does not edit the intake skill.
4. **Docs.** `CONTEXT`/`10-architecture`/`50`/`61`/README quick start: `case-`
   examples, manual index, no latest, no cockpit home.
5. **Spec/trace.** `run-protocol` delta (workspace view/question/index), new
   `docs/spec-trace.md` rows, `openspec:check`.
6. **No cockpit change.** Record T-013; the cockpit projection/spec tests stay
   green unchanged.
7. **Verify.** `pnpm verify`, `pnpm test` (281), `pnpm openspec:check`; a
   two-case temp run; no model behavior claimed.

## 验收标准

- A fresh workspace with two `case-*` cases: `bsim list` and `INDEX.md` show
  both with question (after H0), phase, status, and last activity; neither is
  "latest"; the root has no `state.json`.
- Opening a case: the `CURRENT.md` from the navigation change shows the
  question, plain-language status, phase, iteration, next action, entry skill,
  and FINAL path; regenerating it twice is byte-identical.
- The question is the exact H0 question from `RUN.md`; before H0 the workspace
  row says `(H0 pending)`, after H0 it does not; a fresh case is not stuck at
  the placeholder.
- A copied case directory keeps its product state and lists as one case without
  a sibling; the pack/skills and the run-local `bin/bsim` wrapper are documented
  as host dependencies, not state.
- New case directories follow `^case-[a-z0-9]+(?:-[a-z0-9]+)*$`; `bsim list` and
  `INDEX.md` show them; legacy run directories keep their names and state.
- `bsim index` writes only `INDEX.md` and never a case's state; `bsim status`
  never writes outside its case; `bsim list --json` keeps `run_id`.
- The cockpit remains one run, read-only, no root scan; no cases home is added;
  T-013 records the deferred workspace home.
- Keyless tests cover the workspace view, the question after H0, the no-latest
  rule, the root non-state rule, legacy names, and the copied case;
  `pnpm verify`, `pnpm test` (281), `pnpm openspec:check` pass.

## Open questions

| # | Question | Recommendation | Where resolved |
|---|---|---|---|
| Q1 | Cover carrier | `CURRENT.md` from the navigation change; no `CASE.md` | this revision |
| Q2 | Index refresh | Manual `bsim index`; `bsim list` is live; no root write from a case | change design |
| Q3 | Cockpit home | Deferred to T-013; a new workspace projection/spec, not this card | this revision |
| Q4 | Question source | `RUN.md` `## Decision question` at H0; list/compass read it; v8 frame check | change design |
| Q5 | `case` vs `run_id` labels | Human table/INDEX `case`; JSON keeps `run_id`; no state rename | change design |
| Q6 | Prefix enforcement | Docs/templates convention; optional lint; no hard failure/rename | this revision |
| Q7 | Portability of `bin/bsim` | Document the host dependency; product state remains portable; a copy may need a new wrapper | change design |
| Q8 | Closed reopen | T-011; default new case in the same workspace | unchanged |
| Q9 | Workspace home root | Deferred with T-013; a user-provided case outside `runs/` has no obvious parent | T-013 |

## Definition of done

This issue is `已完备` when:

- the cover is agreed to be `CURRENT.md` owned by the navigation change;
- the workspace view (list/INDEX labels, question, no latest) is agreed;
- the question source (`RUN.md`, H0, v8 frame check) is agreed;
- the manual index policy and the no-root-state contract are agreed;
- the cockpit home is explicitly deferred to T-013;
- the change count is 1 and the change is approved for L2;
- the tests and docs in the impact map are named;
- no code is written under this card; the change owns the behavior.

## Review checklist

1. Re-run the two-case check in a temp workspace. Does `bsim list` show both?
   Is the question `(H0 pending)` before H0 and real after H0? Does `INDEX.md`
   write only the root file?
2. Read `CURRENT.md` from the navigation change. Does the cover answer the
   question/where/next/FINAL questions within 40 lines? Is the question source
   unambiguous?
3. Challenge the cover/compass merge: is one carrier enough, or does the
   workspace need a separate summary? If separate, who owns the sync?
4. Check the cockpit contract: does a cases home require a new workspace
   projection and a D28 decision? If yes, keep it in T-013.
5. Challenge the index policy: can `bsim list` stay live without a cache? Is
   manual `INDEX.md` honest, or does the UI need the root read?
6. Check legacy names and JSON consumers: does the case label break a test or a
   probe? Does any command assume `run_id` is a basename?
7. Check portability: copy a case, remove the sibling, run `bsim status` and
   `bsim list`; what breaks, and does the doc say so?
8. Red flags: a second cover file; a root `state.json`; an "latest" selection;
   a cockpit root scan; a prefix rename; an auto-index race; a question that
   stays `(H0 pending)`.
9. Produce a verdict (approve / revise / reject) with the three strongest
   objections and the evidence that would resolve them.

## 落地关联

- change: `2026-10-23-case-workspace-view` (archived 2026-10-23); the cover is
  delivered by `2026-10-23-agent-navigation` (archived 2026-10-23)

## References

- [Agent-friendly case bundle](2026-10-23-agent-friendly-run-bundle.md) — the
  compass/cover, question parse, reference layout, and v8 frame check this issue
  depends on.
- [Cockpit projection card](2026-10-23-cockpit-projection-ui.md) — one run,
  read-only, no root scan.
- [Cockpit v2 card](2026-10-23-cockpit-v2-decision-surface.md) — the "no
  multi-run browser" non-goal.
- [D20/D32/D33](../../docs/decisions.md) — flat runs, the case directory, the
  prefix.
- [run-protocol spec](../../openspec/specs/run-protocol/spec.md) — list/index,
  one writer, legacy.
- [50-run-state](../../docs/design/50-run-state.md) — list/index/run record.
- [10-architecture](../../docs/design/10-architecture.md) and
  [CONTEXT](../../docs/CONTEXT.md) — workspace/case vocabulary.
- [runs.mjs](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs) —
  `list`/`index` current behavior.
- [init.mjs:82-92](../../packages/bizsim-pack/src/lib/init.mjs) — the
  `TBD in H0.` question seed.
- [T-011/T-013](../triggers.md) — reopen and the deferred workspace home.
