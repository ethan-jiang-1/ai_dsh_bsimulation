# Evaluation contract

> Read when: you are about to claim a face (L0-L4) is done.

Five independent faces. **A green face never compensates for a red one. A keyless install smoke proves composition, not a model turn.**

| Face | Proves | Owner | Minimum check |
|---|---|---|---|
| L0 structure | repo/pack/preset/docs structure | repo gates | `pnpm verify` + `pnpm test` + `pnpm openspec:check`; after an archive, `pnpm openspec:index`; `pnpm test:coverage` holds the floor (90% lines / 75% branches / 90% functions) |
| L1 mount + page | the Web accepts the preset and a real turn completes on the real page | probes | `node probes/e2e/session.mjs` (needs a built dist + a model; writes `runtime/e2e/turn.png`); model-free page replay: `probes/e2e/page-replay.mjs` (a v9+ brief; refuses a legacy/error surface); static render: `probes/cdp/page-probe.mjs`; headless turn without a page: `probes/session/follow-probe.mjs`. If the vendored Web build is unavailable, add `--dsh-bin "$(command -v dsh)" --no-overlays` to exercise an installed npm DSH. Observed: [headless follow](../_backlog/_archive/research/2026-10-21-l1-headless-follow-evidence/2026-10-21-l1-headless-follow-evidence.md), [UI turn](../_backlog/_archive/research/2026-10-21-l1-ui-turn-evidence/2026-10-21-l1-ui-turn-evidence.md) |
| L2 install | the tarball installs into a clean profile, composes the pack rows, and `bsim setup` builds a second isolated home | release | `pnpm verify` (`pack-install` gate) and `pnpm run release:smoke` (keyless: temp `DSH_HOME`, `web` profile, real tarball, `--dump-config`, standalone setup/doctor); a model turn is a separate controlled observation, not part of the keyless claim. Historical 2026-10-22 evidence: [install evidence](../_backlog/_archive/research/2026-10-21-l2-install-evidence/2026-10-21-l2-install-evidence.md) |
| L3 domain | Basis/scenario/panel/PEV contracts hold | tests | keyless contract tests + the fixture BP; observed on a real BP: [sample-1 evidence](../_backlog/_archive/research/2026-10-21-sample-1-evidence/2026-10-21-sample-1-evidence.md) |
| L4 delivery | a real BP produces a reviewable brief | run | **historical**: `runs/sample-1` reached `closed` on 2026-10-21, before the current structure gate; it now fails `structure` (null `basis_digest`) and is not re-runnable evidence — [decision closeout](../_backlog/_archive/research/2026-10-22-g7-decision-closeout-evidence/2026-10-22-g7-decision-closeout-evidence.md). A fresh end-to-end BP run was exercised on 2026-10-26 (see the L4 observation below); a clean single-session run is still the stronger form |

## T-004 controlled run (2026-10-26)

- **What ran**: a fresh synthetic BP (Northstar Desk, EUR 250k DACH subscription
  pilot) in `runtime/t004-20261026` reached `closed` and was published as
  `accepted_working_view`; the case has H0, an authorized numeric Basis, three
  scenarios, an assessment with a no_go recommendation, FINAL, an H2 adopt, a
  present record, and a publish record.
- **Evidence**: `case-northstar2/state.json` (phase closed / accepted_working_view),
  `assessment/ASSESSMENT.md`, `deliverables/FINAL.md`, `decisions/DECISIONS.md`,
  `TRACE`/session log; all under the gitignored `runtime/t004-20261026`.
- **Two defects exposed and fixed**: (1) the headless H0 answerer was registered
  after the Web answerer, so a Web profile ignored `human/ANSWERS.json`; it now
  registers with `prepend: true`; (2) a Basis could be edited after
  `basis_authorize` without blocking `reviewed`/`closed` advances; the
  `authorize` gate is now part of both transitions. Regression tests cover both.
- **Honest limit**: the first case (`case-northstar`) mutated its Basis after
  authorization. The final case reuses the model-authored H0/Basis artifacts
  from that run after the freeze defect was fixed; simulated, assessment,
  delivery, present, and publish are continuous in the final case. A clean
  single-session rerun is the next T-004 form, not claimed here.

## Distribution observations (2026-10-25)

- **Keyless release smoke**: `pnpm run release:smoke` PASS (temporary
  `DSH_HOME`, `web` profile, current tarball, five BizSim rows).
- **Real Web page turn, standalone copied pack**: a copied pack installed with
  `bsim setup` opened a case (`case-live`) in the Web UI; the page showed
  `BizSim Lead`, the session cwd exactly matched the case, the last assistant
  text carried `BIZSIM-WEB-OK`, and the screenshot is local evidence under
  `runtime/live-closeout-20261025/e2e.png`.
- **Real Web page turn, fresh setup first-use workspace**: a second setup home
  opened DSH's default workspace under `<home>/workspace-documents`, not OS
  Documents; the answer was `BIZSIM-DEFAULT-HOME-OK` and the session cwd
  matched that default path.
- **Real RPC model turns**: a tarball-installed profile ran `./bin/bsim status`
  in a v10 case and returned `BIZSIM-TARBALL-CASE-OK`; a moved case copied
  outside its original data root ran `./bin/bsim status .` with `BSIM_PACK` and
  returned `BIZSIM-MOVED-OK`; the Lead preset and cwd were read from the
  product session log in both.
- **Handoff export**: `pnpm export-dist` produced `_dist/dsh-bizsim-pack-0.1.0.tgz`
  (ignored) and `_dist/安装手册.md` (tracked); the release gate pins the
  manual's version, tarball name, and DSH baseline.
- **Bundled skills**: a real Lead turn loaded `intake` with the `skill` tool;
  the tool result named the skill resource under the installed pack's
  `presets/lead/skills/intake`, proving `bundledSkillDir` resolution.
- **Display metadata**: the tarball now carries `icon.svg` and
  `locale/{en,zh}.json`; the pack and artifact gates check them.
- **No pack writes**: the install smoke hashes the pack tree before and after
  tarball install, standalone setup, init, and uninstall; the hashes match.
- **Mismatch and lifecycle**: a dirty copied pack produced a status warning,
  `check --gate pack` FAIL, and `advance` exit 2 with phase unchanged. Remove
  then reinstall of the pack left the case and `bsim status` working; the
  PATH-only wrapper resolved `bsim` after the source pack was moved away.
- **Not run**: clicking the workspace control to open a case in the page (the
  case-selection step is explicit and documented). A controlled H0-to-closed run
  was executed on 2026-10-26; its carried-Basis caveat is in the T-004 section.


## npm DSH page/model observations (2026-10-27)

- **Host**: installed npm `dsh 0.2.1-rc.3` (not the vendored source launcher),
  Chrome headless, `probes/e2e/session.mjs --dsh-bin ... --no-overlays`.
- **Dedicated profile**: `bsim setup` from the 0.1.5 tarball; the real page
  mounted `BizSim Lead`, completed a turn, and the session log's cwd exactly
  matched the case; 1 turn, 0 tool errors.
- **Case read**: a second turn called `read CURRENT.md`, got a successful tool
  result, and answered `BIZSIM-CASE-OK`; this proves the page/model path, not
  business quality.
- **Shared profile**: a user-authored `locale: en` / `default: lead` /
  `workspace-controller` profile installed in shared mode kept those rows and
  completed a Lead turn in the same case.
- **Reinstall**: uninstall/reinstall kept the case and a subsequent turn
  completed.
- **Upgrade**: a 0.1.2 → 0.1.3 experiment showed a direct profile package upgrade moves
  the bundle defaults away; `doctor` reports `WARN profile-defaults`; rerunning
  `bsim setup` (legacy record auto-detected as dedicated) restores `lead`/`zh`,
  after which a page turn completes. The final 0.1.5 artifact keeps the same
  legacy setup detection. The old case remains read-only on mismatch.
- **Evidence**: [npm DSH page turns](../_backlog/_archive/research/2026-10-27-npm-dsh-page-turns/2026-10-27-npm-dsh-page-turns.md);
  screenshots and session logs are local under `runtime/`, not tracked.

## Four inequalities

**mounts ≠ behaves ≠ installs ≠ approved.** Each is observed separately.

## Evidence classes

Every acceptance item declares one:

- `deterministic test` — keyless, repeatable;
- `accepted-contract consistency` — spec/contract matches implementation;
- `controlled observation` — manual run or probe; **not** a success claim;
- `human review` — a named human accepts a judgment.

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


## L4 clean single-session observation (2026-10-28)

A synthetic Nordic Desk `decision_review` was driven by **one** case-cwd Lead
session (`session-a7dc8521-3c6f-421a-a5a6-5a9545289a02`) from H0 to closed; the
session used four explicitly **simulated-operator** decisions, not a human
review. FINAL was presented in that session, `bsim publish` PASSed, and the
trace gate PASSed after `turn/end`. The case is local under
`runs/l4-lead-20261028`; the evidence note records the boundary and commands:
[2026-10-28 L4 clean single-session observation](../_backlog/_archive/research/2026-10-28-l4-clean-single-session/2026-10-28-l4-clean-single-session.md).

## L4 walkthrough on the workspace entry (2026-11-01 baseline)

**Status 2026-11-02: not collected.** The procedure below is ready and the machine
faces behind it are green (`pnpm verify`, `pnpm test`, the intake matrix and the
first-screen contracts). The human run is tracked by trigger
[T-023](../_backlog/triggers.md); the journey card
[2026-10-29-bizsim-product-journey](../_backlog/_archive/issues/2026-10-29-bizsim-product-journey.md)
is closed for its delivery, not for this face. Do not read the card's closure as
an L4 pass.

The entry moved: a review now starts from the user's project folder instead of a
pathless form. The human walkthrough for
[the journey card](../_backlog/_archive/issues/2026-10-29-bizsim-product-journey.md) runs
on this baseline:

1. **Choose the project.** Open the BizSim tab with no registered workspace; the
   Cases home offers `选择项目目录`. Pick an existing project folder. Canceling
   must write nothing (no workspace, no session, no file).
2. **Start the review from that workspace.** The new-simulation screen must still
   state, before any field, what BizSim evaluates, what it needs, what it
   delivers, and who decides; a blocked submit must name the missing input.
3. **Drive one run to delivery.** Question + BP + type → H0/H1/H2 → `FINAL.md` →
   `present` → `publish`, with the artifacts landing under
   `<workspace>/runs/case-<slug>/`.

Record: the three spoken answers within 30 seconds (item 1 of the journey card),
the screenshots or logs for each step, and any deviation. Operator evidence and
human evidence are labeled separately; an agent walkthrough never substitutes for
the human one. The delivery boundary (what the run may touch) is in
[80-case-data](design/80-case-data.md); the binding behind step 2 is described in
the [landing plan](../_backlog/_archive/research/2026-11-01-workspace-as-product/landing-plan.md).


## See also

- The change-and-verify loop: [60-dev-loop](guides/60-dev-loop.md)
- Observation tools: [probes](../probes/README.md)
- Trace and feedback: [70-feedback-and-traces](design/70-feedback-and-traces.md)
- Requirement-to-proof table: [spec-trace](spec-trace.md)
