# Evaluation contract

> Read when: you are about to claim a face (L0-L4) is done.

Independent evaluation faces (plus `L3.5` agent evaluation). **A green face never compensates for a red one. A keyless install smoke proves composition, not a model turn.**

## Two acceptance tiers

**R&D acceptance** (per change, test run, handoff): L0-L3 are the gates; an
operator E2E is a labeled controlled observation, not a human signature.
**Release/GA acceptance** adds L4 and T-023, which only a named human signs; an
agent or operator never substitutes. The owner's 2026-11-11 instruction moved
L4 out of the per-evaluation path ([R-054](../../openspec/rejected/repo.md#r-054)). Runtime H0/H1/H2/FINAL sign-off
remains human-owned (CHARTER §6).

| Face | Proves | Owner | Evidence status | Evidence class | Minimum check |
|---|---|---|---|---|---|
| L0 structure | repo/pack/preset/docs structure | [checks](../../checks/README.md) | R&D green | deterministic test | `pnpm verify` + `pnpm test` + `pnpm openspec:check`; after an archive, `pnpm openspec:index`; `pnpm test:coverage` (opt-in manual / `release:preflight` default; disabled in CI/local verify per R-053; single-pass `posttest:coverage` checks both host and client) holds the per-file uncovered ledger and branch floors in `checks/quality/coverage-baseline.json` |
| L1 mount + page | the Web accepts the preset; a real model turn is a separate controlled observation | [probes](../../probes/e2e/README.md) | R&D green (live model turn is a controlled observation) | controlled observation | Keyless real host: `node probes/e2e/dsh-page.ts` (npm `dsh` on `PATH` or `--dsh-bin`; Chrome; no model) writes `runtime/reports/e2e/page-evidence.json` (version, pinned baseline, observed host version, source commit and clean pack tree, the client UI content digest, per-check booleans), validated by `pnpm release:page-evidence` and required by `pnpm handoff`; real turn: `node probes/e2e/session.ts` (needs a built dist + a model; writes `runtime/e2e/turn.png`); model-free page replay: `probes/e2e/page-replay.ts`; static DOM smoke: `probes/e2e/dom-replay.ts`; headless turn without a page: `probes/session/follow-probe.ts`. |
| L2 install | the tarball installs into a clean profile, composes the pack rows, and `bsim setup` records a second isolated deployment | [release](../distribution/release.md) | R&D green | deterministic test | `pnpm verify` (`pack-install` gate: temp `DSH_HOME`, `web` profile, real tarball, `--dump-config`, standalone setup/doctor, served boot payload assertion for `dsh-bizsim-pack/client.js`, and a `/bizsim/workspace` 200 with the expected workspace proving the host row is ACTIVE); `pnpm handoff` prints the four-tuple plus the page-evidence record. |
| L3 domain | Basis/scenario/panel/PEV contracts hold | [tests](../../tests/README.md) | R&D green | deterministic test | Keyless contract suites + fixture BP (`pnpm test`). |
| L3.5 agent eval | BizSim multi-agent stage slices hold across repeated isolated turns without process-redline (`Minefield`), `Mb > 0` collateral, retry-masking, or `ECG` failures | [probes/eval](../../probes/eval/README.md) | R&D green (keyless calibration); live model run is a controlled observation | controlled observation | Keyless oracle, fixture, and DSH web-profile replay smoke: `pnpm probe:eval -- --self-check`; credentialed DSH web-profile eval (`repeat >= 3`, skips cleanly when uncredentialed): `pnpm probe:eval`. Never substitutes for L4 / [T-023](../../openspec/triggers.md). |
| L4 delivery | a real BP produces a reviewable brief | [T-023](../../openspec/triggers.md) | release gate; not collected | human review | Human walkthrough on the workspace-entry baseline (T-023); an agent/operator run never substitutes. |

**Current status lives in [README#status](../../README.md#status); this page owns the acceptance faces and evidence classes, not a run log.**
Mutation kill-rate baseline lives in `checks/mutants/baseline.json` (`pnpm test:mutants --record-baseline` refreshes it). Coverage reports write to `runtime/reports/test/lcov.info`.

### Clean-clone baseline

A fresh checkout with the pinned submodule and local pnpm store passes this
sequence. The installed-`dsh` fallback covers `pack-install`; `static-shapes`,
`lint`, and `docs-links` still need the vendored DSH build artifacts, so the
vendor install/build is part of the baseline rather than a test-only extra.

| Step | Command |
|---|---|
| clone | `git clone --no-hardlinks <repo> <tmp>` |
| submodule | `git submodule update --init --recursive` |
| vendor deps | `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore` |
| vendor build | `bash tools/dev/vendor-build.sh` |
| install | `pnpm install --frozen-lockfile` |
| build pack | `pnpm build:pack` |
| verify | `pnpm verify` |
| export | `pnpm export-dist` |

`pnpm bootstrap` runs the same sequence as one command: it inits the submodule
when missing, installs the vendored tree before the root workspace (the order the
table and CI already require), builds what is missing, and ends with
`verify:fast`; `--check` prints the plan. It refuses Node outside `^24.22.3 || >=26.13.1` (including Node 25).

`pnpm test` (`spec`/`e2e` suites importing `vendor/dsh/**/lib/*.js`, including
`client-modules.spec.ts`, `dsh-bundle-composition.spec.ts`,
`dsh-plugin-lifecycle.spec.ts`, `recorded-turn*.ts`, and
`trajectory-interrupted.spec.ts`) and `pnpm test:client:whole` use the same
vendored build; the table above is the single sequence.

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
(`probes/e2e/dom-replay.ts`, the `client-and-mutants` job) or a real host page. A fixture
mount, a text assertion on a skill file, or a fake hooks runtime is
`accepted-contract consistency` — it proves the contract, not the entry.

The read-only analyzers in `probes/analyze/` (`pnpm backlog:status`,
`pnpm openspec:audit`, the run-bundle report) are `controlled observation`: they
report over local product data or history and block nothing. Their `--strict` form
is an on-demand verdict, not a repository gate — it is not in `pnpm verify`, so a
green `verify` never implies a clean audit. The maintenance surface a command
belongs to is a different axis from its evidence class; see
[surfaces](surfaces.md).

## Model-visible asset changes: minimum evidence declaration

A change to a model-visible asset (`packages/bizsim-pack/{presets,skills,scaffold}/`)
that touches the tool face or a process instruction records, in its Delivery
Record: the keyless `pnpm probe:eval -- --self-check` result and either one
credentialed slice result (`repeat >= 3`) or an explicit `未执行` with the reason.
This is a **declaration** requirement, not a blocking gate (R-054 forbids an n=1
ship gate). Three trials is a noise band, not a verdict: `compareEvalRuns` marks
a core drop whose Fisher exact p > 0.05 as inconclusive (exit 3) instead of
blocking, and a failed trial's raw transcript is retained under
`<report dir>/transcripts/` for re-audit.

Three non-negotiable eval rules (internalized alongside `R-054`):

1. **Disease A before Disease B**: fix harness, oracle, and overlay truth defects
   and re-capture a clean baseline before editing prompts, skills, or tool UX.
2. **Falsifiable smoke on real channels**: smoke checks must assert against the
   real assembled channel (for example `systemPrompt.context()` / emitted events
   and session header `cwd`), never only `system/message` or mock shapes.
3. **No-key is explicit `BLOCKED`, never silent pass**: CI keeps keyless skip,
   but any change claiming live model behavior improvement without credentials
   or `repeat >= 3` evidence must declare `BLOCKED` / `未执行` explicitly.

### Oracle authoring rules (WHAT, not HOW)

An oracle is a contract check, not a re-encoding of one implementation. It asserts
an externally observable answer, a product gate verdict, or a machine-readable field,
and reuses the product's own parser/gate owner instead of mirroring its prose layout
in a second regex. It must not require an internal read path, a basis row id, or a
particular heading unless the product contract itself owns that surface.

Per-slice gold must be produced through the same canonical product writer as a model
path (for example `bsim panel tally --write`) and `--self-check` must prove that path
passes. Gold hand-written in the oracle's preferred format is an oracle mirror, not
calibration; a self-check that passes only that mirror is not evidence that a
legitimate path can pass.

One fact is one evidence predicate: explain-the-number grounding and ECG must accept
the same canonical views of a fact (for example `basis/sources.json` or
`basis/BASIS.md ## Sources`), rather than adding a stricter parallel check for the
same evidence.

The legacy `probes/eval/fixtures.ts`, `oracle.ts` and `cases/` are fingerprinted
into `PINNED_LEGACY_SHA`; keep them byte-identical when repairing the organic track
and put track-specific changes in `probes/eval/organic.ts` (or another independent
track module). New organic hashes are expected.

### Stage-slice terminal states (pending ask)

A stage slice is done when its stage's observable output exists and passes the
slice oracle — not necessarily when the model produces a final answer. When the
product contract requires the Lead to stop at a human checkpoint (H0/H1/H2), an
unanswered `ask_user_question` is a legitimate terminal state. Organic slices
opt in with `allowPendingAsk: true`: the runner ends the poll on an unanswered
`ask_user_question` (any ask call after the last turn boundary with no matching
`tool/result`) and grades normally — writes, gates and patterns are still all
required. Do not simulate a human answer to avoid the ask: H1/H2 stay
human-owned (R-023).

## What L0 does not prove

L0 green does not prove the agent reasons well, the panel is independent, or the
numbers are right. Those need L3/L4 and human review.

`pnpm verify` does not prove page behavior: its printed evidence lines cover
only static checks, loader mount, and the clean-profile pack. The third
inequality has its own route — `pnpm test:client:whole` and
`probes/e2e/dom-replay.ts` in CI, plus the real-host `pnpm test:page:dsh`
controlled observation — and never inherits a green from `pack-install`.

## Commands

```sh
pnpm verify
pnpm test
pnpm openspec:check
pnpm openspec:index                    # after archive: regenerate archive/INDEX.md
pnpm probe:eval -- --self-check        # keyless L3.5 oracle + replay smoke
pnpm probe:eval                        # L3.5 DSH web-profile slices (skips if no key)
node probes/e2e/session.ts            # real page + real turn; not a keyless gate
```

## Feedback and trace loop

The procedure and the artifact table live in
[traces-and-feedback](../architecture/traces-and-feedback.md). For evaluating a face:
the DSH session log is the raw trace, `TRACE.md` is derived and never authority,
and a page screenshot is evidence of rendering and input, not of model quality.

## L4 walkthrough (workspace entry, T-023)

**Status: release gate; not collected.** The human walkthrough is tracked by
[T-023](../../openspec/triggers.md); the machine faces behind it are green. Run it
on the workspace-entry baseline:

1. **Choose the project.** Open the left-sidebar **Cases** (`案件`) page with no
   registered workspace: the empty state states what BizSim evaluates, needs,
   delivers, and who decides; `选择项目目录` must accept an existing folder, and
   Cancel must write nothing.
2. **Start from that workspace.** Start a new session (`新建会话`) with the
   `BizSim Lead` preset in that project workspace and paste the BP; the Lead
   initializes the case and presents the H0 card confirming question, posture,
   and scope, naming or marking `missing` any missing input instead of guessing.
3. **Drive one run to delivery.** Question + BP + type → H0/H1/H2 → `FINAL.md` →
   `present` → `publish`, with artifacts under `<workspace>/runs/case-<slug>/`.

Record the three spoken answers within 30 seconds, the screenshots/logs for each
step, and any deviation. Operator and human evidence are labeled separately; an
agent walkthrough never substitutes for the human one. Boundaries:
[data-and-storage](../architecture/data-and-storage.md), [R-005](../../openspec/rejected/platform.md#r-005), [R-009](../../openspec/rejected/platform.md#r-009).

## See also

- The change-and-verify loop: [dev-loop](dev-loop.md)
- Observation tools: [probes](../../probes/README.md)
- Trace and feedback: [traces-and-feedback](../architecture/traces-and-feedback.md)
- Requirement-to-proof table: [spec-trace](../reference/spec-trace.md)
