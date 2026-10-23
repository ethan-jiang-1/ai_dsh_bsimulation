# Tasks

## 1. Brief module and fixtures

- [ ] 1.1 Red tests: parse/validate `decision-brief/1`; the per-type depth
  matrix; `not_ready` vs `ready_with_gaps` vs `ready`; `legacy` only for schema
  < 9; a v9 run with no file is `not_ready` with `missing: ["brief"]`.
- [ ] 1.2 Red test: the digest covers the JSON (with `brief_digest` omitted)
  plus the latest `candidate_disposition`; changing the disposition without a
  render makes it stale.
- [ ] 1.3 Implement `packages/bizsim-pack/src/lib/brief.mjs`: parse, validate,
  `readiness`, `briefDigest`, and the field paths from the issue.
- [ ] 1.4 Add the fixtures: a valid v9 brief, the four hollow probes, a circular
  `gaps[].route`, and a v8 legacy run. Keep `runs/sample-1` unmodified as the
  legacy fixture.

## 2. Renderer and CLI

- [ ] 2.1 Red tests: `bsim brief --write` replaces only the marked
  `## Decision brief` region; outside it, the document is byte-identical; a
  missing marker or an invalid brief is refused and writes nothing; a v8 run is
  refused; the output is deterministic across two runs.
- [ ] 2.2 Implement the renderer in `brief.mjs` and
  `scripts/bsim/commands/brief.mjs` (`brief <run> [--write]`), register the
  command in `scripts/bsim/cli.mjs`, and document its usage.
- [ ] 2.3 Red test + implementation: a v9 FINAL template carries the region;
  `synthesize` writes the ASSESSMENT region before `bsim advance --to reviewed`.

## 3. Brief gate and v9 integration

- [ ] 3.1 Red tests: the four hollow fixtures fail `bsim check --gate brief`
  with a named field; the positive v9 fixture passes; a `not_verified` crux
  without owner/route fails; a `not_computed` row without a reason fails.
- [ ] 3.2 Implement `packages/bizsim-pack/src/lib/gates/brief.mjs` and register
  it in `check.mjs` with a minimum schema of 9; `--gate all` includes it.
- [ ] 3.3 Red tests + implementation: `RUN_SCHEMA_VERSION = 9`; `structure`
  requires `assessment/DECISION.json` at `simulated`+; `final.mjs` requires
  `## Decision brief` for v9 and keeps the twelve sections for v8; v7's
  19-file gate is unchanged.
- [ ] 3.4 Red test: a stale region digest fails `--gate brief` and `--gate
  final` after H2; a matching digest passes.

## 4. Producer contract

- [ ] 4.1 Update the run template: `FINAL.template.md` gains the v9 region;
  `decisions/DECISIONS.md` header changes `evidence_ref` to `note` (no parser
  change).
- [ ] 4.2 Update `presets/lead/skills/synthesize/SKILL.md` and
  `deliver/SKILL.md`, `presets/lead/agent.cordis.yml`, and
  `workspace/templates/run/reference/OPERATIONS.md`: the brief before the
  reviewed advance; the H1/H2 one-card shape; untimed, no `(Recommended)` tag;
  the decision note.
- [ ] 4.3 Contract tests: the template carries the region; the skills name the
  brief; the persona keeps the one-card rule; the ledger header is `note`.

## 5. Docs, verification, and closeout

- [ ] 5.1 Update `docs/design/50-run-state.md`, `docs/spec-trace.md` (a proof
  row per new requirement), and add `docs/decisions.md` D38 for the v9 boundary.
- [ ] 5.2 Run the cold read: dump only the rendered region to a fresh
  subagent; six questions, ≥5/6, one `change` item; record the transcript.
- [ ] 5.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record with what actually ran and the Deviation Register.
- [ ] 5.4 Archive the change with `openspec archive --yes`; update the issue's
  `## 落地关联`; close it with `pnpm backlog:move ... --status 已结 --archive`;
  scan `_backlog/triggers.md` and record why T-004/T-013 do not fire.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
