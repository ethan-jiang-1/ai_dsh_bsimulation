---
topic: evaluation-history
intent: 把 docs/evaluation.md 里 2026-10-25..28 的 dated 观察移出当前契约，保留为历史证据。
---

# Evaluation observations — dated history (2026-10-25..28)

> 这不是当前验收契约；当前契约在 [docs/evaluation.md](../../../../docs/evaluation.md)。
> 这些段落原样保留为历史，引用前先复跑。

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
- **Evidence**: [npm DSH page turns](../2026-10-27-npm-dsh-page-turns/2026-10-27-npm-dsh-page-turns.md);
  screenshots and session logs are local under `runtime/`, not tracked.

## L4 clean single-session observation (2026-10-28)

A synthetic Nordic Desk `decision_review` was driven by **one** case-cwd Lead
session (`session-…`) from H0 to closed; the
session used four explicitly **simulated-operator** decisions, not a human
review. FINAL was presented in that session, `bsim publish` PASSed, and the
trace gate PASSed after `turn/end`. The case is local under
`runs/l4-lead-20261028`; the evidence note records the boundary and commands:
[2026-10-28 L4 clean single-session observation](../2026-10-28-l4-clean-single-session/2026-10-28-l4-clean-single-session.md).
