# Tasks

## 1. Brief module and fixtures

- [x] 1.1 Red tests: parse/validate `decision-brief/1`; the per-type depth
  matrix; `not_ready` vs `ready_with_gaps` vs `ready`; `legacy` only for schema
  < 9; a v9 run with no file is `not_ready` with `missing: ["brief"]`.
- [x] 1.2 Red test: the digest covers the JSON (with `brief_digest` omitted)
  plus the latest `candidate_disposition`; changing the disposition without a
  render makes it stale.
- [x] 1.3 Implement `packages/bizsim-pack/src/lib/brief.mjs`: parse, validate,
  `readiness`, `briefDigest`, and the field paths from the issue.
- [x] 1.4 Add the fixtures: a valid v9 brief, the four hollow probes, a circular
  `gaps[].route`, and a v8 legacy run. Keep `runs/sample-1` unmodified as the
  legacy fixture.

## 2. Renderer and CLI

- [x] 2.1 Red tests: `bsim brief --write` replaces only the marked
  `## Decision brief` region; outside it, the document is byte-identical; a
  missing marker or an invalid brief is refused and writes nothing; a v8 run is
  refused; the output is deterministic across two runs.
- [x] 2.2 Implement the renderer in `brief.mjs` and
  `scripts/bsim/commands/brief.mjs` (`brief <run> [--write]`), register the
  command in `scripts/bsim/cli.mjs`, and document its usage.
- [x] 2.3 Red test + implementation: a v9 FINAL template carries the region;
  `synthesize` writes the ASSESSMENT region before `bsim advance --to reviewed`.

## 3. Brief gate and v9 integration

- [x] 3.1 Red tests: the four hollow fixtures fail `bsim check --gate brief`
  with a named field; the positive v9 fixture passes; a `not_verified` crux
  without owner/route fails; a `not_computed` row without a reason fails.
- [x] 3.2 Implement `packages/bizsim-pack/src/lib/gates/brief.mjs` and register
  it in `check.mjs` with a minimum schema of 9; `--gate all` includes it.
- [x] 3.3 Red tests + implementation: `RUN_SCHEMA_VERSION = 9`; `structure`
  requires `assessment/DECISION.json` at `simulated`+; `final.mjs` requires
  `## Decision brief` for v9 and keeps the twelve sections for v8; v7's
  19-file gate is unchanged.
- [x] 3.4 Red test: a stale region digest fails `--gate brief` and `--gate
  final` after H2; a matching digest passes.

## 4. Producer contract

- [x] 4.1 Update the run template: `FINAL.template.md` gains the v9 region;
  `decisions/DECISIONS.md` header changes `evidence_ref` to `note` (no parser
  change).
- [x] 4.2 Update `presets/lead/skills/synthesize/SKILL.md` and
  `deliver/SKILL.md`, `presets/lead/agent.cordis.yml`, and
  `workspace/templates/run/reference/OPERATIONS.md`: the brief before the
  reviewed advance; the H1/H2 one-card shape; untimed, no `(Recommended)` tag;
  the decision note.
- [x] 4.3 Contract tests: the template carries the region; the skills name the
  brief; the persona keeps the one-card rule; the ledger header is `note`.

## 5. Docs, verification, and closeout

- [x] 5.1 Update `docs/design/50-run-state.md`, `docs/spec-trace.md` (a proof
  row per new requirement), and add `docs/decisions.md` D38 for the v9 boundary.
- [x] 5.2 Run the cold read: dump only the rendered region to a fresh
  subagent; six questions, ≥5/6, one `change` item; record the transcript.
- [x] 5.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record with what actually ran and the Deviation Register.
- [x] 5.4 Archive the change with `openspec archive --yes`; update the issue's
  `## 落地关联`; close it with `pnpm backlog:move ... --status 已结 --archive`;
  scan `_backlog/triggers.md` and record why T-004/T-013 do not fire.

## Delivery Record

- 外部行为: v9 runs author `assessment/DECISION.json`; `bsim brief --write`
  renders a marked region into ASSESSMENT/FINAL; `bsim check --gate brief`
  enforces the depth matrix, derived readiness, placeholder rules, and a digest
  over the JSON plus the H2 row; `structure` and `final` gate v9; v7/v8 keep
  their old gates and no run is migrated.
- 影响面: `src/lib/brief.mjs`, `gates/brief.mjs`, `gates/structure.mjs`,
  `gates/final.mjs`, `check.mjs`, `state.mjs`, `commands/brief.mjs`,
  `cli.mjs`, the v9 FINAL template, the ledger header, the Lead skills/persona,
  `reference/OPERATIONS.md`, docs, and tests. No vendor edit; no second writer.
- 实际跑了什么: `pnpm test` 318/318 pass; `pnpm verify` 9/9 gates pass;
  `pnpm openspec:check` PASS; the new tests cover the corpus, renderer, CLI,
  v9 structure/final, stale digest, and v8 compatibility. Cold read: a fresh
  subagent with text only answered 6/6 and named `starting cash`; it also
  exposed a fixture contradiction (`conditional_go` vs "Defer 12 months"),
  which was fixed to `no_go` + a reopen trigger before the final run.
- 未执行的检查: no real BP run (T-004 stays a trigger); no v7/v8 migration was
  attempted or needed; no browser/client work (C2).

## Deviation Register

- none: the v9 FINAL template is the only template change; existing v7/v8 run
  copies are untouched, and the v8 final path is covered by
  `tests/lib/brief.test.mjs` :: a v8 FINAL keeps the twelve-section list and
  needs no region.

## Cold read transcript

Prompt: the rendered region only; no files, no tools; six questions, then the
one `change` item most likely to change the call.

1. **Recommendation:** conditional_go — medium confidence, owner founder, decide
   before signing, two-way door, review 30 Nov. It holds only while starting
   cash stays at or above the €500k threshold (currently €600k) and B-002 cost,
   the named dependency, fits inside that. B-002 is never priced, so the
   condition is stated, not tested.
2. **Most likely to change it:** starting cash — the only quantified lever.
   €600k against a ≥€500k floor leaves €100k (about 17%) of cushion. The brief
   says the call depends on B-002 cost, but that line is undefined, so the cash
   floor is the only testable trigger.
3. **Why believe it:** BP + 24 B-* rows → stress test, three lenses, one red
   team → a "verified" 12-month net burn (B-001) as the crux. Challenged: cash,
   churn, DACH willingness to pay. Refused: primary research, actuals, the
   assessment itself ("assessment not run"); panel is model personas on a 1–5
   scale; source iteration 0, source basis digest null. Modeled inference, not
   market evidence.
4. **Dissent/red team:** CFO says the pilot needs external cash; the resolution
   is committed cash, which the brief never shows. Red team says churn is
   understated; the kill line is churn > 5%. One real datum settles each: a
   signed commitment, or measured churn against 5%.
5. **Decide now:** defer 12 months to protect cash, or run the capped pilot at
   €13.3k — before signing. Exposure is capped and the door is two-way; the
   price of deferral is twelve months of DACH position, unpriced here.
6. **Biggest gap:** the brief contradicts itself — "The call" says
   conditional_go, while "Your call" recommends "Defer 12 months." PEV-C-1 also
   leaves the cap period unexplained, so even €13.3k has no stated duration.

**Item most likely to change the call:** starting cash (the ≥€500k threshold) —
the sole row under "What would change the answer."

The contradiction in answer 6 was a fixture defect: the sample now uses `no_go`
with `call.trigger: reopen if external cash is committed and churn < 5%`, which
matches "Defer 12 months". The cold read's six answers and the named item are
the acceptance evidence; the fixture fix is recorded here, not a change to the
contract.
