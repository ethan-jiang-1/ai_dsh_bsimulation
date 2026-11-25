# Evaluation contract

> Read when: you are about to claim a face (L0-L4) is done.

Five independent faces. **A green face never compensates for a red one. A keyless install smoke proves composition, not a model turn.**

## Two acceptance tiers

**R&D acceptance** (per change, test run, handoff): L0-L3 are the gates; an
operator E2E is a labeled controlled observation, not a human signature.
**Release/GA acceptance** adds L4 and T-023, which only a named human signs; an
agent or operator never substitutes. The owner's 2026-11-11 instruction moved
L4 out of the per-evaluation path (D114). Runtime H0/H1/H2/FINAL sign-off
remains human-owned (CHARTER §6).

| Face | Proves | Owner | Evidence status (2026-11-11 baseline; faces re-run 2026-11-15 at `0.5.6`) | Evidence class | Minimum check |
|---|---|---|---|---|---|
| L0 structure | repo/pack/preset/docs structure | [checks](../checks/README.md) | R&D green | deterministic test | `pnpm verify` + `pnpm test` + `pnpm openspec:check`; after an archive, `pnpm openspec:index`; `pnpm test:coverage` holds the floor declared in `checks/test/run.mjs` |
| L1 mount + page | the Web accepts the preset; a real model turn is a separate controlled observation | [probes](../probes/e2e/README.md) | R&D green (keyless page re-ran 2026-11-15 at `0.5.6`; model turn 2026-11-15 at `0.5.5`, session `session-298877ff…`) | controlled observation | Keyless real host: `DSH_BIN="$(type -P dsh)" node probes/e2e/dsh-page.mjs` (npm `dsh` + Chrome; no model); real turn: `node probes/e2e/session.mjs` (needs a built dist + a model; writes `runtime/e2e/turn.png`); model-free page replay: `probes/e2e/page-replay.mjs` (a v9+ brief; refuses a legacy/error surface); static render: `probes/cdp/page-probe.mjs`; headless turn without a page: `probes/session/follow-probe.mjs`. If the vendored Web build is unavailable, add `--dsh-bin "$(type -P dsh)" --no-overlays`. |
| L2 install | the tarball installs into a clean profile, composes the pack rows, and `bsim setup` records a second isolated deployment | [65-release](guides/65-release.md) | R&D green (install/upgrade/uninstall re-ran 2026-11-15; `pack-install` re-ran at `0.5.6`) | deterministic test | `pnpm verify` (`pack-install` gate, which runs the keyless `release:smoke` path: temp `DSH_HOME`, `web` profile, real tarball, `--dump-config`, standalone setup/doctor, and the served-document assertion that the boot payload carries the pack client half); `pnpm handoff` prints the receiver's four-tuple; a model turn is a separate controlled observation. |
| L3 domain | Basis/scenario/panel/PEV contracts hold | [tests](../tests/README.md) | R&D green | deterministic test | keyless contract tests + the fixture BP; observed on a real BP: [sample-1 evidence](../_backlog/_archive/research/2026-10-21-sample-1-evidence/2026-10-21-sample-1-evidence.md) |
| L4 delivery | a real BP produces a reviewable brief | [T-023](../_backlog/triggers.md) | release gate; not collected | human review | **historical**: `runs/sample-1` now fails `structure` (null `basis_digest`) and is not re-runnable evidence. A clean single-session run was observed on 2026-10-28 with simulated-operator decisions; the human walkthrough is T-023. |

**Version and release status: [README#status](../README.md#status). This page owns the evidence classes, not a second status copy.** Re-run (2026-11-17, `0.5.6` working cut, `release-fact-gates` landing): `DSH_BIN="$(type -P dsh)" pnpm verify` passed every gate including `pack-install` (report `runtime/reports/verify/latest.json`); `pnpm test` passed every lane with none skipped (173 files, 42.4s); `pnpm run release:upgrade-smoke -- --ref 0.5.5` passed (accept-pack and migrate-case paths). New release-gate row: the hand-edited carriers (README install path, CHANGELOG section, 65-release current cut) are checked against the pack version (`tests/checks/release/install-literals.test.mjs`), and the README no-workspace row now names only entrances the CLI accepts (`tests/contracts/doc-contract.spec.mjs`). Handoff run (2026-11-15, `0.5.6` working cut): L0/L2 re-ran on the handoff commit — `pnpm verify` passed every gate including `pack-install` (23.3s); `pnpm test` passed every test with none skipped (168 files, 39–84s across two runs); `pnpm export-dist` produced `dsh-bizsim-pack-0.5.6.tgz` (`009e2e40…`, 2.9s). L1 re-ran keylessly at `0.5.6` (`probes/e2e/dsh-page.mjs`, surface `document`, 26.6s) and on a live model turn at `0.5.5` (`node probes/e2e/session.mjs --dsh-bin "$(type -P dsh)"`, completed, answer `BIZSIM-E2E-OK`, session `session-298877ff…`, preset `lead`, 1 turn, 0 tool errors); the turn is a controlled observation, not a keyless gate. The mutation baseline is `checks/mutants/baseline.json`: it names the run commit, the pack digest it measured, and every killed or surviving defect, so a count never ages in prose; `pnpm test:mutants --record-baseline` refreshes it. L1 re-ran keylessly on 2026-11-25 at `7e127cdd` (`node probes/e2e/dsh-page.mjs --dsh-bin "$(type -P dsh)"`, surface `document`): every page check green (`runtime/e2e/dsh-page/report.json`, `replay.png`), and the keyless `pack-install` smoke now also asserts that the served boot payload carries `dsh-bizsim-pack/client.js` — the client half is proved mounted, not merely unopposed. L4 is a release gate and still not collected (D114), so it does not block R&D acceptance. **The `runtime/` paths are local-only**: `runtime/e2e/dsh-page/report.json` (every check green, `replay.png`), `runtime/e2e/report.json` / `runtime/e2e/turn.png` (session `session-298877ff…`, preset `lead`, answer `BIZSIM-E2E-OK`), and the 2026-11-11 `turn-0.5.3.png` (session `session-1f28e057…`) sit under a gitignored directory, so a clean clone cannot read them; the shipped proof is the keyless suite, the gates, and the release record. The 2026-11-15 turn ran on the `0.5.5` Lead; the `0.5.6` preset adds one comment and no behavior. The pack mounts its fixed role tools and inserts no team rows. The observation ran on global `dsh 0.2.1-rc.5` with the pinned vendor `dsh-v0.2.1-rc.5`; record both versions with a future observation. These are controlled observations, not keyless CI. The model turn requires a signed-in local home; the keyless `dsh-page` probe does not, and `pnpm test:page:decision` and `probes/e2e/session.mjs` are controlled observations. Historical observations
(2026-10-25..28) moved to the
[history note](../_backlog/_archive/research/2026-11-03-evaluation-history/2026-11-03-evaluation-history.md);
they are evidence, not the current claim.

**Clean-clone check (2026-11-11, re-run 2026-11-13 at tag `0.5.4`):** a fresh git
checkout with the pinned submodule and local pnpm store, no `_dist` tarball and
no vendored Web build, ran `pnpm install --frozen-lockfile`; with `DSH_BIN` set
to installed `dsh 0.2.1-rc.5`, `pnpm verify` passed. `pnpm test` additionally
needs the vendor build because `tests/contracts/client-modules.spec.mjs` imports
the built loader: `pnpm --dir vendor/dsh install && bash tools/dev/vendor-build.sh`.
Without it the runner stops with that exact hint instead of a raw module error.
`pack-install` booted the temporary profile with that installed host. The 2026-11-13 re-run used
a local mirror of the pinned submodule: `pnpm install --frozen-lockfile` and
`DSH_BIN=... pnpm verify` passed on the clone, and `pnpm export-dist` reproduced
the tracked tarball digest byte for byte, leaving the clone clean. Without
`DSH_BIN`, the gate stops with an actionable error (set `DSH_BIN` or run
`pnpm vendor:build`) instead of a missing `clientModules` service. This closes the
clean-clone lifecycle gap; it is not a clean-machine or network claim.

**Clean-clone re-check (2026-11-15, current post-tag working tree patched into a
local clone):** `pnpm install --frozen-lockfile` passed; `DSH_BIN=... pnpm verify`
passed every gate; after `pnpm --dir vendor/dsh install && bash tools/dev/vendor-build.sh`,
`pnpm test` passed with no test skipped and the entry lane visibly empty. The
vendor build is the documented prerequisite, not a hidden step. This re-check is
local evidence, not a new tag or a clean-machine claim.

### Clean-clone baseline

| Step | Command | Wall |
|---|---|---|
| clone | `git clone --no-hardlinks <repo> <tmp>` | 0.96s |
| submodule | `git submodule update --init --recursive` (local mirror) | 19.7s |
| install | `pnpm install --frozen-lockfile` (warm store) | 19.8s |
| verify | `DSH_BIN="$(type -P dsh)" pnpm verify` | 24.9s |
| export | `pnpm export-dist` | 4.5s |

Measured 2026-11-15 at `76fdea2` (warm global pnpm store, local submodule
mirror): the five steps total ≈70s; `export-dist` produced the same
`009e2e40…` digest as the tracked manual and left the clone clean
(`git status --porcelain` empty). Handoff-tree re-run 2026-11-16 after the
artifact record started naming its cut commit: `pnpm test` passed with no
vendor build present, no case skipped, in 179s — with the entry lane on the
installed global dsh (`DSH_BIN`) instead of the vendored CLI source, which
otherwise stalls past its timeout. The suite set and case count are printed by
`pnpm test:census`; this page does not restate them. This is a local, warm-store
measurement — not a clean-machine, cold-store, or network claim.

Coverage: `pnpm test:coverage` passed its gate; the detailed report stays under
`runtime/reports/test/lcov.info`.

**Operator E2E attempt (2026-11-11, session `session-571a3bc9…`):** a headless
Lead reached `simulated`, then entered a Basis rerun to correct B-20 and was
stopped at `basis`; no FINAL/publish, so this is **not** L4 evidence. It exposed
one runbook trap: `human/ANSWERS.json` must select the card's exact label (the
Chinese H0 label is `确认（Recommended）`, not the example's `Confirm`). The
operator path stays U; T-023 stays human-only.

## Four inequalities

**mounts ≠ behaves ≠ installs ≠ approved.** Each is observed separately.

## Evidence classes

Every acceptance item declares one:

- `deterministic test` — keyless, repeatable;
- `accepted-contract consistency` — spec/contract matches implementation;
- `controlled observation` — manual run or probe; **not** a success claim;
- `human review` — a named human accepts a judgment.

A `ui`, `skill`, or `protocol` seam may claim `deterministic test` only when a
real-entry assertion runs in CI: the real client mounted in a browser
(`probes/e2e/dom-replay.mjs`, the `dom-smoke` job) or a real host page. A fixture
mount, a text assertion on a skill file, or a fake hooks runtime is
`accepted-contract consistency` — it proves the contract, not the entry.

The read-only analyzers in `probes/analyze/` (`pnpm backlog:status`,
`pnpm openspec:audit`, the run-bundle report) are `controlled observation`: they
report over local product data or history and block nothing. Their `--strict` form
is an on-demand verdict, not a repository gate — it is not in `pnpm verify`, so a
green `verify` never implies a clean audit. The maintenance surface a command
belongs to is a different axis from its evidence class; see
[surface-contract](surface-contract.md).

## What L0 does not prove

L0 green does not prove the agent reasons well, the panel is independent, or the
numbers are right. Those need L3/L4 and human review.

## Commands

```sh
pnpm verify
pnpm test
pnpm openspec:check
pnpm openspec:index                    # after archive: regenerate archive/INDEX.md
node probes/e2e/session.mjs            # real page + real turn; not a keyless gate
```

## Feedback and trace loop

The procedure and the artifact table live in
[70-feedback-and-traces](design/70-feedback-and-traces.md). For evaluating a face:
the DSH session log is the raw trace, `TRACE.md` is derived and never authority,
and a page screenshot is evidence of rendering and input, not of model quality.

## L4 walkthrough (workspace entry, T-023)

**Status 2026-11-03: release gate; not collected.** The human walkthrough is tracked by
[T-023](../_backlog/triggers.md); the machine faces behind it are green. Run it
on the workspace-entry baseline:

1. **Choose the project.** Open the BizSim tab with no registered workspace;
   `选择项目目录` must accept an existing folder, and Cancel must write nothing.
2. **Start from that workspace.** The new-simulation screen must state, before
   any field, what BizSim evaluates, needs, delivers, and who decides; a blocked
   submit must name the missing input.
3. **Drive one run to delivery.** Question + BP + type → H0/H1/H2 → `FINAL.md` →
   `present` → `publish`, with artifacts under `<workspace>/runs/case-<slug>/`.

Record the three spoken answers within 30 seconds, the screenshots/logs for each
step, and any deviation. Operator and human evidence are labeled separately; an
agent walkthrough never substitutes for the human one. Boundaries:
[80-case-data](design/80-case-data.md), D89, [D97](decisions.md).

## See also

- The change-and-verify loop: [60-dev-loop](guides/60-dev-loop.md)
- Observation tools: [probes](../probes/README.md)
- Trace and feedback: [70-feedback-and-traces](design/70-feedback-and-traces.md)
- Requirement-to-proof table: [spec-trace](spec-trace.md)
