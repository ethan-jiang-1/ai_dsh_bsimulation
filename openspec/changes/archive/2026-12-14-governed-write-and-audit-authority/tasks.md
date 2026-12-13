# Tasks

## 1. Declared authority: the product owns these artifacts (BUG-754, BUG-763, BUG-755)

- [x] 1.1 Red: `tests/hitl/egress.spec.ts` three cases — `state.json`/`CURRENT.md`/`RUN_RECORD.md`, `logs/checks.md`, `logs/present.jsonl` were all `ALLOW` for `write`.
- [x] 1.2 `BIZSIM_STATE_WRITE_DENIED` + five rows in `PROTECTED_WRITE_FILES`; the derived basename/dir indexes follow from the same list.
- [x] 1.3 Refuse a re-pointed `DSH_HOME`/`BSIM_HOME` before the case CLI (`envDoctoredCaseCli`).

## 2. Attribution: one resolver, fail closed on what it cannot resolve (BUG-752, BUG-762, BUG-772)

- [x] 2.1 Red: glob/variable write, `find` output primaries, and the three false denials.
- [x] 2.2 `writesUnresolvableTarget` — a write-shaped statement with a glob/variable/brace target fails closed; reads keep their wildcards.
- [x] 2.3 `find -fprint0`/`-fprintf` are writes; `gitSubcommand` skips `-C`'s value; `cp -t` treats operands as sources; `cd`/`pushd`/`popd` are navigation.
- [x] 2.4 One `redirectTargets` owner in `lib/shell.ts`, used by the fence and the resolver (deletes a duplicated loop).

## 3. One door for a human-only approval (BUG-771)

- [x] 3.1 Red: `bsim decide --type research_approve` was a read while `bsim research approve` was denied.
- [x] 3.2 `caseCliVerdict` + `shellMutationOf` deny both spellings; the intake skill stops instructing the denied command.

## 4. Scope cannot be lost (BUG-753)

- [x] 4.1 Red: a case that loses `state.json` (outside the fence) dropped out of every decision.
- [x] 4.2 `runsIn` reports `unreadable` for a `runs/case-*` directory it cannot prove; erasing the marker is itself a state write now.

## 5. PEV audit: every form, every round (BUG-750, BUG-751, BUG-756)

- [x] 5.1 Red: normalized write-tool path (and the unrelated-mention false positive), heredoc/variable/`xargs`, older-iteration tamper.
- [x] 5.2 `writeToolTargets` (case-insensitive target keys + patch headers) and target-only attribution; the payload substring test is deleted.
- [x] 5.3 `shellWriteTargets` resolves heredoc bodies, `NAME=value`, and pipeline consumers.
- [x] 5.4 The tamper check runs for every iteration, not only the newest.

## 6. Sighting

- [x] 6.1 Real entry: a Lead session bound to a case calling `write`/`bash` through `tools/pre-execute`, and `bsim check --gate pev` over a readable Lead log with the forged calls a recorded session carries.
- [x] 6.2 Falsifier: the reverse patch on each card's hunk makes its named case fail (see each card's `## 红绿证据`).

## Delivery Record

- 外部行为: the agent can no longer write the run's state authority, compass, identity record, gate audit, or present receipt; a shell statement that could resolve to a protected file is refused while ordinary reads (including wildcards) stay allowed; a re-pointed product home cannot choose publish evidence; the research approval has one door; a case that loses an existence marker stays fenced; the PEV audit attributes every mutation of every iteration's `VALIDATE.md`.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `snapshots/surface/assembled.json`, `tests/hitl/egress.spec.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/gates/pev-contract.e2e.ts`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a declared authority narrower than the rule it enforces, and a shared resolver re-implemented per consumer.
- 选层理由: the fence decision only exists inside a real `tools/pre-execute` call with a bound session (`.spec` in-process over the real service), and the PEV audit only exists after a session log is written and read (`.e2e`); the pure gate matrix cannot produce either.
- 台阶: n/a (no model-visible prompt claim moved beyond the skill text)
- 实际跑了什么:
  - `vitest run tests/hitl/egress.spec.ts` → 29 passed
  - `vitest run tests/hitl/hitl.spec.ts` → 13 passed
  - `vitest run tests/lib/gates/pev-contract.e2e.ts` → 11 passed
  - `pnpm test` → 303 files / 2859 tests passed
  - `pnpm verify --strict-warnings` → PASS (32 gates; `pack-artifact` + `pack-install` included)
  - `pnpm backlog:prove-red` per card → each card's own RED/GREEN
- 证据坐标: the eleven `- 永久回归:` lines, one per card.
- 先红检查: every red named the asserted behavior (`allowed` where a deny was required, or the missing lane attribution), not a missing module or a broken fixture.
- 未执行的检查: `pnpm verify:ci` (`--full`: coverage + mutants) — CI/release own it.

## Deviation Register

- **BUG-763 and BUG-755 changed their enforcement point** from what the cards proposed (a read-model rewrite / a publish-side check) to the write boundary, because neither artifact carries an authenticated author: a row in `logs/checks.md` and a row in `logs/present.jsonl` are indistinguishable once written. The boundary that can hold is that the agent cannot write them. Basis: `openspec/policies/human-decision-boundaries.md` (the fence is a guardrail over concrete targets). Landing place: this change; the host-signed alternative is an issue, not a bug fix.

## Review round

`reviewer: subagent:reviewer2` returned REQUEST CHANGES. Two findings were defects and are fixed in this change:

1. `pipelineConsumers` attributed a *read* pipeline (`cat VALIDATE.md | sed -n 1p`, `| tee work/copy.md`) to the Lead, which would keep `--gate pev` permanently red because the audit source is an immutable session log. Now only `xargs` adopts its left-hand paths; the read-pipeline boundary is asserted in the 751 regression.
2. `writesUnresolvableTarget` refused ordinary local work (`rm -rf work/tmp-*`, `chmod +x scripts/*.sh`, `tar -czf work/out.tgz work/*`) and reported the protected-directory reason. It now fails closed only when the token keeps enough literal text to name a protected basename, or when nothing literal is left; the 752 regression asserts both the deny and the allow boundary.

Accepted as documented limits, not fixed here: the `logs` directory joining `PROTECTED_DIRS` makes `mkdir -p work/logs` denied; the five new `shellTarget` regexes remain a per-entry restatement rather than derived from `rel`; `BUG-763`/`BUG-755` assert the write boundary rather than a read-model/publish-side check (no authenticated author exists); eight cards' `## 复现` still cite local `runtime/explore/` scripts; `BUG-751`'s documented xargs repro was abbreviated. Each is a card or issue-sized follow-up, not a defect in this diff.
