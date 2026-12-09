# Tasks

## 1. Carriers

- [x] 1.1 Red test first: `tests/contracts/kickoff-briefing.spec.ts` (.spec lane) fails 5/5 against the unchanged carriers
- [x] 1.2 `start` skill: opening line, kickoff briefing before the H0 card, plain H0 header, banned pre-case words, first todo with five stages
- [x] 1.3 `COMMUNICATION.md`: §0 briefing (zh), §8.0 (en), `n/5` phase header, banned words; `basis` skill no hash; Lead persona pointer
- [x] 1.4 Record the new surface (`pnpm surface:record`), list the suite in `tests/contracts/README.md`, add the spec-trace row

## 2. Sighting

- [x] 2.1 Real entry: read the shipped `start` skill and `COMMUNICATION.md` as the Lead would pre-case; record where the briefing sits relative to the H0 card
- [x] 2.2 Falsifier: remove one stage name from the `start` skill; `kickoff-briefing.spec.ts` must go red; restore it

## Delivery Record

- 外部行为: Lead 在第一张决策卡之前先说一句人话，再发 ≤12 行开场交底（决策、先看到的发现、五段路线与「需要你」标记）；H0 前不泄漏内部词，卡头用人话；建案后首个待办与阶段简报抬头用同一套五段名与 `n/5`。
- 影响面: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/README.md`, `checks/test/suite-census.json`, `snapshots/surface/assembled.json`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/COMMUNICATION.md`, `probes/analyze/surface-audit.ts`, `_backlog/issues/2026-12-09-kickoff-briefing-and-stage-spine.md`, `openspec/changes/kickoff-briefing-script/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt / rule drift
- 选层理由: the behaviour under change is shipped prose read by a model; a keyless `.spec` suite over the shipped files is the lowest rung that sees a missing or drifted instruction. The cheaper rung (no test) is blind to drift; the higher rung (live `probe:trajectory`) needs a signed-in model and is not collected here.
- 台阶: 1
- 实际跑了什么: `npx vitest run --project node tests/contracts tests/checks/analyze tests/evidence tests/lib/run/run-settings.spec.ts` (282/282 PASS, after re-recording `pnpm surface:record` and `BSIM_SNAPSHOT_REFRESH=1` on `recorded-turn-replay.e2e.ts`); `openspec validate --all --strict` (18/18 PASS); a full `pnpm test` before the carrier edits settled showed only settle-class failures (artifact cut-commit drift, mutants baseline, release carriers) plus the since-fixed budget/sidecar drift — a post-settle full `pnpm test` and `pnpm verify` were NOT run for this change alone: the client-project suites were not run here and a regression they caught (the dropped phrase "up to 3 plain-language questions" in the start skill) was repaired in change stage-spine-copy; that change's Delivery Record carries the full-run results
- 证据坐标: `tests/contracts/kickoff-briefing.spec.ts` (5 tests), `tests/contracts/presets.spec.ts` (resident byte budgets), `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/executive-language.spec.ts`, `tests/evidence/recorded-turn-replay.e2e.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`, `tests/checks/analyze/surface-audit.test.ts`
- 先红检查: `tests/contracts/kickoff-briefing.spec.ts` 对未改动的载体实测 5/5 红（缺 `开场交底`、`Kickoff briefing`、`n/5` 等）；改动后 5/5 绿；falsifier: 把 `start` 技能里的「推演测算」改成 `XX`，`the start skill opens with a human sentence and a kickoff briefing before the H0 card` 红（`start skill does not name the stage 推演测算`），还原后绿
- 未执行的检查: live `probe:trajectory` n≥3 真实运行（需要已登录模型）— 未采集；`pnpm test:coverage`、`pnpm test:mutants`（pre-push/CI 档）— 见下方登记

## Deviation Register

- 2026-12-09 | `probes/analyze/surface-audit.ts` audited ceilings raised: `COMMUNICATION.md` 8000 → 10400 B and `start/SKILL.md` newly allowlisted at 5400 B (was the 4096 B default). Basis: both are on-demand carriers (not resident prompt); R-015 resident ceilings (lead patch 6,200 B, total 16,500 B, catalog 2,200 B) are unchanged and still asserted by `presets.spec.ts`. The kickoff shape needs zh+en twins in COMMUNICATION and the pre-case rules in `start` (no reference file is readable before the case exists). Landing place: this change.
- 2026-12-09 | `workspace.expected/.../reference/COMMUNICATION.md` in the `lead-bsim-init` snapshot was edited by hand (copy of the shipped scaffold file) because refresh never rewrites `workspace.expected/` and the oracle must carry the new reference; the diff is exactly the COMMUNICATION change reviewed above.
- 2026-12-09 | `docs/reference/spec-trace.md` row for the new requirement is added in the archive commit, not here: the archive map guard runs before the delta merges, and the trace suite rejects a row whose requirement is not yet in `openspec/specs/`.
