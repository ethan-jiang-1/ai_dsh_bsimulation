# Tasks

## 1. Red tests

- [ ] 1.1 `tests/lib/navigation.test.mjs`: resolver over phase × status ×
  `review_route` × `active_candidate` × `candidate_disposition`; `simulated`
  hand-off; `reviewed` finalize/candidates/stop; `validated → reviewed` and
  `candidates → reviewed`; `closed` before/after publish; blocked/superseded;
  `nextAction` at every phase; `nextGate` equals `phaseGates`.
- [ ] 1.2 `tests/lib/state.test.mjs` / `tests/lib/navigation.test.mjs`:
  `CURRENT` fields, question, status label, FINAL, byte-identical rewrite;
  machine-only fields absent; `deriveCurrent` remains the state-only base.
- [ ] 1.3 `tests/contracts/doc-contract.test.mjs`: `AGENTS` budget/invariant
  markers; `README` map equals the top-level path list; `reference/PHASES`
  table equals the resolver/`phaseGates`; NODES assertion moves to PHASES.
- [ ] 1.4 `tests/cli/runs.test.mjs` / `tests/cli.test.mjs`: question before/after
  H0; `CURRENT` on init/status/advance; manual drift reference conditional.
- [ ] 1.5 `tests/lib/run.test.mjs` / `tests/checks/repo-gates.test.mjs`:
  `init` copies reference + shims; v7 structure still passes; workspace gate
  catches a missing reference file.
- [ ] 1.6 `tests/contracts/presets.test.mjs`: Lead `instructionFileCandidates`
  includes `CURRENT.md`; skill names unique; skill commands use `<run>`.

## 2. Compass and resolver

- [ ] 2.1 Extract `src/lib/decisions.mjs`; re-export from `ledger.mjs`;
  update `module-surface` if its pinned surface changes.
- [ ] 2.2 Add `src/lib/navigation.mjs` (`phaseSkill`, `nextAction`, `nextGate`,
  `readQuestion`, `deriveCompass`); keep `deriveCurrent`; `writeCurrent` calls
  `deriveCompass`.
- [ ] 2.3 `CURRENT` shape and status labels; question from `RUN.md`; FINAL
  path/existence; route-aware next; no machine-only fields.
- [ ] 2.4 `bsim` question parse from `navigation.readQuestion`; no label change.

## 3. Router, reference, map

- [ ] 3.1 Rewrite `workspace/AGENTS.md` as the ≤60-line/≤500-word router; keep
  the eleven invariants; keep the `--gate` list.
- [ ] 3.2 Rewrite `workspace/templates/run/README.md` as the static case map;
  add the reference files (`PHASES`, `OWNERS`, `EVIDENCE`, `OPERATIONS`); move
  `method-library.md`/`question-patterns.md`; add root shims; `NODES.md` shim.
- [ ] 3.3 `init` copies `reference/` + shims; `manual.mjs` adds conditional
  reference checks; `checks/gates/workspace.mjs` requires the new files.
- [ ] 3.4 `RUN.md` question note; `AGENTS`/`NODES`/`README` links to reference.

## 4. Preset and skills

- [ ] 4.1 Lead `agent-instructions` candidates include `CURRENT.md`; persona
  read order uses `CURRENT` + the named skill.
- [ ] 4.2 Lead skills: add missing `<run>`, write the H0 question, make
  `simulate` hand off to `synthesize`, branch `synthesize` at `reviewed` and
  `deliver` at `closed`, remove the repo-only role reference.
- [ ] 4.3 Analyst persona/skill and other preset pointers stop naming `NODES.md`
  as the read path.

## 5. Docs and spec

- [ ] 5.1 `run-protocol` delta (compass, resolver, question, bounded entry, v7
  shims); `docs/spec-trace.md` rows.
- [ ] 5.2 `docs/design/50-run-state.md`, `docs/guides/61-run-playbook.md`,
  `docs/CONTEXT.md`, `CONTEXT-MAP.md`, `docs/design/10-architecture.md`,
  `packages/bizsim-pack/README.md`.
- [ ] 5.3 `docs/decisions.md` line for the durable choices (cover, resolver,
  question source, no schema bump) if the change lands.

## 6. Evidence and close

- [ ] 6.1 `pnpm verify`, `pnpm test` (281 + new), `pnpm openspec:check`,
  `git diff --check`; targeted tests green.
- [ ] 6.2 Fresh-agent probe at a framed/basis case: record injected chain, skill
  catalog, loaded skill, files read, scan/no-scan; if stale/skipped, fire T-012;
  no model-behavior claim from a static check.
- [ ] 6.3 Fill Delivery Record; archive with `openspec validate --strict` and
  `openspec archive --yes`; update the issue `落地关联`; scan triggers.

## Delivery Record

- 外部行为:
- 影响面:
- 实际跑了什么:
- 未执行的检查:

## Deviation Register

- none: no deviation yet.
