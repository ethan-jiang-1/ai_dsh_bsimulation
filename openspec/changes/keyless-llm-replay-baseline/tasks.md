# Tasks

## 1. Replay test

- [x] 1.1 Replay test: `tests/evidence/recorded-turn-replay.e2e.mjs` boots the vendored source CLI, mounts `llm-replay` over `lead-short`, drives one Lead turn, and asserts the regenerated surface + `BIZSIM-LEAD-RECORD-OK` (spike: `pnpm dsh` path, ~7s, 23 tools).
- [x] 1.2 Negative control: the same boot with the replay mount removed must NOT produce the recorded answer (spike: answer empty when the adapter is gone).
- [x] 1.3 Static guard labeled: `recorded-turn.spec.mjs` marked as the fixture-shape guard (runtime replay lives in the e2e suite); snapshot README documents the automated replay + vendored-source-CLI requirement.

## 2. Sighting

- [x] 2.1 Real entry: `node --test tests/evidence/recorded-turn-replay.e2e.mjs` — 2 pass, ~5.7s (positive + negative control).
- [x] 2.2 Falsifier: spike removed `tool-present` from `packages/bizsim-pack/presets/lead/preset.patch.yml`; live tool face dropped 23→22 and the surface assertion went red; restored, `git status` clean.

## Delivery Record

- 外部行为: a keyless e2e test now replays the recorded Lead turn through the real host and asserts the regenerated lead surface; the static fixture test is labeled as a shape guard.
- 影响面: `tests/evidence/recorded-turn-replay.e2e.mjs`, `tests/evidence/recorded-turn.spec.mjs`, `snapshots/session/lead-short/README.md`, `checks/test/suite-census.json`, `openspec/changes/keyless-llm-replay-baseline/*`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/evidence/recorded-turn-replay.e2e.mjs` (2 pass); `pnpm test`; `DSH_BIN="$(type -P dsh)" pnpm verify`; `pnpm test:mutants` (see commit).
- 证据坐标: `tests/evidence/recorded-turn-replay.e2e.mjs` :: the recorded turn replays through the real host with today lead preset and answer; :: breaking the replay mount goes red (negative control)
- 先红检查: committed replay-mount-removal negative control (test 2) goes red without the mount; spike additionally removed `tool-present` from the lead preset → live surface 22 tools, `present` missing → `assertLeadSurface` red (parallel-test-unsafe, kept as spike evidence).
- 未执行的检查: `with-key` real-model turn (not collected; the replay is keyless plumbing, not a model-quality proof); `pnpm test:coverage` floor re-check deferred to the full gate run.

## Deviation Register

- none: the landed negative control breaks the replay mount (profile-patch level, parallel-test safe); the pack-level control (removing `tool-present`) is spike evidence because a committed test mutating `packages/bizsim-pack/` would race parallel suites.
