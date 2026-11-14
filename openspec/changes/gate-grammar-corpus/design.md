# Design

## Context

`2/3` `artifact-channel-strict` made every public document query fail closed and
made the write path emit `G17`–`G20`, but the assets did not prove it. The old
core copy had six invalid documents, one gate
target, and called `sectionTable`/`parseDocument` directly; the old
`checks/mutants/run.mjs` pointed all seven grammar mutants at the same internal
unit suite. A green run proved a helper, not the gate. The audit evidence is in
`_backlog/research/2026-11-14-governance-ratchet/2026-11-14-ratchet-evidence.md`.

## Goals / Non-Goals

- A corpus that enters through the public door: `runGate`, `publishRun`,
  `writeBrief`, and `assertCaseTarget`.
- Enough shape: five gates, six or more invalid documents per gate, runtime
  entries for `G17`/`G18`/`G20`, and the seven `BUG-068`..`074` symptoms.
- A kill-rate baseline where every mutant names a gate/CLI suite and a survivor
  is a red signal, not a footnote.
- Not a new gate rule, a product runtime change, or a second corpus.

## Decisions

1. **One directive per fixture.** The first line is
   `<!-- corpus: gate=<gate> target=<case file> expect=<Gnn|pass> [match="<re>"] [bug=BUG-nnn] -->`.
   The test reads the directive, builds a minimal valid run for that gate, writes
   the fixture at `target`, and calls the real entry. A fixture cannot claim a
   rule the gate does not report.
2. **The corpus is the canonical gate proof.** From the absorbed pointwise test,
   `artifact-gates.spec.mjs` keeps only the two residuals the corpus does not
   reach (`pev` header keys and `frame/RUN.md`). The absorbed
   frame/basis/assessment/panel/final assertions are deleted; `docs/spec-trace.md` moves its `run-gates` proof to
   the corpus.
3. **Runtime entries are fixtures too.** `tests/fixtures/grammar/runtime/invalid/`
   holds JSON cases for `publish`, `brief-write`, and `case-target`, so `G17`,
   `G18`, and `G20` are measured through the same harness instead of a separate
   test.
4. **Fourteen canonical mutants.** The ten existing defects stay; add panel
   fence-blind report, cross-workspace receipt, unchecked symlink segment, and
   skipped transaction rollback. Every new suite is
   `tests/lib/gates/grammar-corpus.spec.mjs`; no mutant points at
   `tests/lib/core/*`.
5. **The rollback fixture must observe a change.** `writeBrief` renders the same
   block on a rerun, so the G20 case first changes `DECISION.json`'s owner; a
   skipped rollback then leaves a different `ASSESSMENT.md` and the assertion
   fails. Without that setup the mutant would survive on identical text.
6. **The baseline runs at push/release, not per commit.** `pnpm test:mutants`
   needs a clean tree and rewrites a source file per mutant; it belongs to
   `dev/hooks/pre-push` and `release:smoke`, while the corpus stays in
   `pnpm test:spec` and `pnpm test:checks`.
7. **The lane map moves with the file.** `grammar-corpus` is a gate suite, so it
   lives under `tests/lib/gates/` and `tests/lib/README.md` lists it there.

## Alternatives

- Keep the old `artifact-gates` assertions and add the corpus: rejected. The
  pointwise test duplicates the fixtures and keeps the internal-helper proof
  alive, which is the failure the ratchet exists to stop.
- Add a `pev` and `RUN.md` fixture now and delete every old assertion: rejected
  for scope. The corpus already covers the five requested gates; the two
  residuals are cheaper and keep their coverage explicit.
- Run `test:mutants` on every commit: rejected. Fourteen mutants rewrite tracked
  source and take far longer than `verify:fast`; pre-push and release are the
  right gates.
- Generate the corpus from the grammar rules: rejected. A generated corpus
  cannot state the seven historical bug shapes; the fixtures are the case law.

## Risks / Trade-offs

- **Fixture drift.** A gate error message may change and the declared rule may
  stop matching. Mitigation: the corpus is the spec-trace proof, so a message
  change fails the spec lane immediately.
- **Symlinks on Windows.** Two G18 cases create symlinks. T-019 keeps Windows
  out of the supported release surface; the suite runs on the current macOS/Linux
  tree, and the trigger stays visible in `_backlog/triggers.md`.
- **Mutant site fragility.** Each `from` string must occur exactly once; the
  runner reports `INVALID` when a refactor moves it. Mitigation: the mutant file
  is part of the change and the runner's `--list` is the discovery surface.
- **Test time.** The corpus is ~2.5 s and the mutants are 14 × one suite; the
  cost is at push/release, not the commit hook.

## Migration Plan

No data or product migration. Remove the old core copy,
add the gate-suite copy, and update the map and `spec-trace` in the same commit.
