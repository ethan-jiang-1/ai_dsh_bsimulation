# Tasks

## 1. The surface asset

- [x] 1.1 Red test first: `tests/contracts/surface.spec.mjs` fails before `snapshots/surface/assembled.json` exists (missing pack half / composition), and its diff cases fail if `surfaceDiff` stops naming the part.
- [x] 1.2 `checks/evidence/surface.mjs`: `surfaceOf` (host, pack, client, presets, composition) and part-level `surfaceDiff`; CLI `--record` / `--check` / `--stdout` / `--home`.
- [x] 1.3 Record `snapshots/surface/assembled.json` from the clean tarball install (5 presets, 197 composition rows); add `snapshots/surface/README.md`.
- [x] 1.4 `checks/release/profile-smoke.mjs`: compare the installed surface after `--dump-config`; `--record-surface` is the only recorder.
- [x] 1.5 `package.json`: `surface:record`; docs in `docs/testing.md`, `tests/README.md`, `snapshots/README.md`.

## 2. Sighting

- [x] 2.1 Real entry: `node checks/release/profile-smoke.mjs` — the clean install writes no drift and passes all three smokes; `node --test tests/contracts/surface.spec.mjs` — 3 pass; `node checks/evidence/surface.mjs --home runtime/harness-home --check` — `surface: unchanged (5 presets, 197 rows)`.
- [x] 2.2 Falsifier: append `(drift probe)` to `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`'s description; `surface.mjs --home runtime/harness-home --check` exits 1 with `preset lead: skill catalog changed`; restore it and the check is green.

## 3. The conversation half

- [x] 3.1 `recorded-turn-baseline` is opened as a separate card and set to `需要人` with `blocked_by: human:owner`; the blocker is recorded verbatim (`MISSING_CREDENTIAL: llm-deepseek`, no `DEEPSEEK_API_KEY`, no stored credential). No authored fixture substitutes for the real turn.

## Delivery Record

- 外部行为: the pack's assembled model-visible surface is one recorded JSON (`snapshots/surface/assembled.json`): host/pack versions, client inject list, five preset patch texts, every skill description, and the 197-row clean-install composition. `pack-install` fails on drift and names the part; `tests/contracts/surface.spec.mjs` compares the pack half on every test run. The recorded model turn is explicitly deferred to `recorded-turn-baseline` (needs a credential).
- 影响面: `checks/evidence/surface.mjs`, `snapshots/surface/{assembled.json,README.md}`, `tests/contracts/surface.spec.mjs`, `checks/release/profile-smoke.mjs`, `package.json`, `docs/testing.md`, `tests/README.md`, `snapshots/README.md`, `_backlog/issues/2026-11-13-recorded-turn-baseline.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node checks/release/profile-smoke.mjs` — profile/shared/standalone smokes PASS, surface unchanged (clean temp home); `node checks/release/profile-smoke.mjs --record-surface` — recorded 5 presets / 197 rows; `node --test tests/contracts/surface.spec.mjs` — 3 pass; `pnpm test` — 153 files, 1,135 pass, 0 skipped; `pnpm test:coverage` — 97.17 / 86.02 / 98.27, `coverage: PASS (87 product file(s))`; `pnpm verify:fast` — 15 gates PASS.
- 证据坐标: `snapshots/surface/assembled.json`, `runtime/reports/test/junit.xml`, `runtime/reports/test/lcov.info`, `runtime/reports/verify/latest.json`, `runtime/reports/test/*` for the smoke run.
- 先红检查: skill description drift → `surface:check` exit 1, `preset lead: skill catalog changed`; restore → `surface: unchanged (5 presets, 197 rows)`. The clean-install check fails on the same drift after `--dump-config`; the unit diff cases fail if the part name is lost.
- 未执行的检查: the recorded replay turn (card `recorded-turn-baseline`, 需要人: no model credential — `MISSING_CREDENTIAL` recorded); no live page/model run; `pack-artifact`/`pack-install` were not run by the fast gate, but `profile-smoke` (the install half) ran directly and passed. No authored fixture was used as a substitute.

## Deviation Register

- deviation: the change lands the keyless assembled surface, not the recorded turn its source issue names. Basis: no model credential on this machine (`dsh headless` → `MISSING_CREDENTIAL`, 2026-11-13); a synthetic fixture would not prove a real turn. Landing place: card `2026-11-13-recorded-turn-baseline` (需要人, blocked_by human:owner).
