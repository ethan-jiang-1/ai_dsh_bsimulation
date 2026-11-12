# Tasks

## 1. H0 creation order

- [x] 1.1 Red test first: the `start` skill says to set the session working
      directory with the `working_directory` tool before `bsim session`, and
      names the resulting `working-directory/change`.
- [x] 1.2 Update `start/SKILL.md` step 6: cwd to the run, then bind; keep the
      existing init/language/inbox steps.
- [x] 1.3 Add D124 and the bug-card link in `docs/decisions.md`.

## 2. Verification

- [x] 2.1 `node --test tests/lib/cockpit/run-settings.test.mjs`
- [x] 2.2 `pnpm test` (1098 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: a fresh session follows the H0 creation step by setting its working
  directory to the new run, then recording `state.session_id`; the prescribed
  bind no longer fails with `no working-directory/change`.
- 影响面: `presets/lead/skills/start/SKILL.md`,
  `tests/lib/cockpit/run-settings.test.mjs`, `docs/decisions.md`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/run-settings.test.mjs` (9
  pass); `pnpm test` (1098 pass, 0 fail); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS. Live rerun: `case-alpine-robotics-de`, session
  `session-<redacted>`; the log records `working-directory/change` to the run at
  seq 119 and `./bin/bsim session .` at seq 129; the case reached `framed` with
  a session id.
- 未执行的检查: none for the skill path; the live rerun is recorded in the bug
  card (case-alpine-robotics-de, session-<redacted>).

## Deviation Register

- none: the proof remains; the skill now satisfies it instead of bypassing it.
