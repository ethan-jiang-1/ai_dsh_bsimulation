# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/navigation.test.mjs`: resolver over phase × status ×
  `review_route` × `active_candidate` × `candidate_disposition`; `simulated`
  hand-off; `reviewed` finalize/candidates/stop; `validated → reviewed` and
  `candidates → reviewed`; `closed` before/after publish; blocked/superseded;
  `nextAction` at every phase; `nextGate` equals `phaseGates`.
- [x] 1.2 `tests/lib/state.test.mjs` / `tests/lib/navigation.test.mjs`:
  `CURRENT` fields, question, status label, FINAL, byte-identical rewrite;
  machine-only fields absent; `deriveCurrent` remains the state-only base.
- [x] 1.3 `tests/contracts/doc-contract.test.mjs`: `AGENTS` budget/invariant
  markers; `README` map equals the top-level path list; `reference/PHASES`
  table equals the resolver/`phaseGates`; NODES assertion moves to PHASES.
- [x] 1.4 `tests/cli/runs.test.mjs` / `tests/cli.test.mjs`: question before/after
  H0; `CURRENT` on init/status/advance; manual drift reference conditional.
- [x] 1.5 `tests/lib/run.test.mjs` / `tests/checks/repo-gates.test.mjs`:
  `init` copies reference + shims; v7 structure still passes; workspace gate
  catches a missing reference file.
- [x] 1.6 `tests/contracts/presets.test.mjs`: Lead `instructionFileCandidates`
  includes `CURRENT.md`; skill names unique; skill commands use `<run>`.

## 2. Compass and resolver

- [x] 2.1 Extract `src/lib/decisions.mjs`; re-export from `ledger.mjs`;
  update `module-surface` if its pinned surface changes.
- [x] 2.2 Add `src/lib/navigation.mjs` (`phaseSkill`, `nextAction`, `nextGate`,
  `readQuestion`, `deriveCompass`); keep `deriveCurrent`; `writeCurrent` calls
  `deriveCompass`.
- [x] 2.3 `CURRENT` shape and status labels; question from `RUN.md`; FINAL
  path/existence; route-aware next; no machine-only fields.
- [x] 2.4 `bsim` question parse from `navigation.readQuestion`; no label change.

## 3. Router, reference, map

- [x] 3.1 Rewrite `workspace/AGENTS.md` as the ≤60-line/≤500-word router; keep
  the eleven invariants; keep the `--gate` list.
- [x] 3.2 Rewrite `workspace/templates/run/README.md` as the static case map;
  add the reference files (`PHASES`, `OWNERS`, `EVIDENCE`, `OPERATIONS`); move
  `method-library.md`/`question-patterns.md`; add root shims; `NODES.md` shim.
- [x] 3.3 `init` copies `reference/` + shims; `manual.mjs` adds conditional
  reference checks; `checks/gates/workspace.mjs` requires the new files.
- [x] 3.4 `RUN.md` question note; `AGENTS`/`NODES`/`README` links to reference.

## 4. Preset and skills

- [x] 4.1 Lead `agent-instructions` candidates include `CURRENT.md`; persona
  read order uses `CURRENT` + the named skill.
- [x] 4.2 Lead skills: add missing `<run>`, write the H0 question, make
  `simulate` hand off to `synthesize`, branch `synthesize` at `reviewed` and
  `deliver` at `closed`, remove the repo-only role reference.
- [x] 4.3 Analyst persona/skill and other preset pointers stop naming `NODES.md`
  as the read path.

## 5. Docs and spec

- [x] 5.1 `run-protocol` delta (compass, resolver, question, bounded entry, v7
  shims); `docs/spec-trace.md` rows.
- [x] 5.2 `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`,
  `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `docs/design/10-architecture.md`,
  `packages/bizsim-pack/README.md`.
- [x] 5.3 `docs/decisions.md` line for the durable choices (cover, resolver,
  question source, no schema bump) if the change lands.

## 6. Evidence and close

- [x] 6.1 `pnpm verify`, `pnpm test` (281 + new), `pnpm openspec:check`,
  `git diff --check`; targeted tests green.
- [x] 6.2 Fresh-agent probe at a framed/basis case: record injected chain, skill
  catalog, loaded skill, files read, scan/no-scan; if stale/skipped, fire T-012;
  no model-behavior claim from a static check.
- [x] 6.3 Fill Delivery Record; archive with `openspec validate --strict` and
  `openspec archive --yes`; update the issue `落地关联`; scan triggers.

## Delivery Record

- 外部行为: `bsim` writes a case compass with question, phase, plain-language
  status, next action, one entry skill or none, next gate, and FINAL path; the
  skill resolves from phase/status/review_route/active_candidate/
  candidate_disposition. `bsim list` reads the H0 question from RUN.md (pending
  until H0). AGENTS.md is a 54-line/440-word router; README.md is the static map;
  run-wide detail is in `reference/`; root NODES/method/question are v7 shims.
  New runs copy the reference set; v7 runs keep their old 19-file gate.
- 影响面: `src/lib/{decisions,navigation,state,manual}.mjs`,
  `scripts/bsim/commands/runs.mjs`, Lead/analyst presets and six Lead skills,
  workspace router/reference/templates, checks/workspace, docs 10/50/61/CONTEXT,
  pack README, and the doc/preset/run/state/list tests. 291 keyless tests pass;
  `pnpm verify` 9/9; `pnpm openspec:check` PASS.
- 实际跑了什么: `pnpm test` (291/291), `pnpm verify` (9/9 gates),
  `pnpm openspec:check`, targeted navigation/state/run/doc/preset/list tests,
  and a controlled Lead session observation at `runs/sample-3`: the
  session log shows repo `AGENTS.md` + case `AGENTS.md` + `CURRENT.md` injected,
  the Lead persona/tools, and the model answered from `CURRENT.md` with no tool
  calls. The same observation exposed two invalid skill descriptions
  (`intake`, `basis`: unquoted `: ` in YAML), which were fixed; the presets test
  now rejects that class. A second page probe could not render the preset chip
  (`page preset chip did not render`), so the six-skill catalog and a fresh
  new-router case were not live-observed.
- 未执行的检查: a clean fresh-agent probe at a new `case-*` with the new router
  and the six-skill catalog; no model-behavior claim beyond the session-log
  observation. T-012 was not fired: the observed session read the injected
  CURRENT and did not skip it. Re-run this probe at CP2 before claiming the
  entry works for a fresh case.

## Deviation Register

- The live fresh-case probe is partial (`page preset chip did not render` on the
  retry); the code/docs/tests are green and the existing-session observation
  confirms the injection chain. Basis: the e2e probe needs a rendered Web
  client/model page, not a static gate. Landing place: CP2 verification and a
  follow-up probe; the issue keeps the probe acceptance open until then.
