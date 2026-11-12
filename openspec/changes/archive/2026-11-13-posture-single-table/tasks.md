# Tasks

## 1. Parser and gate

- [x] 1.1 Red test first: a valid v11 frame with a second `## Run posture` table
      fails `runGate(runDir, 'frame')` with a duplicate-table error; the compass
      shows `posture: none`.
- [x] 1.2 Count `## Run posture` headings in `parsePosture` and return the
      duplicate error before `sectionTable`.
- [x] 1.3 Keep the single-table and v10 behavior unchanged.

## 2. Verification

- [x] 2.1 `node --test tests/lib/gates/frame-binding.test.mjs tests/lib/state/navigation.test.mjs`
- [x] 2.2 `pnpm test` (1080 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: a v11 frame with a second `## Run posture` table fails the `frame`
  gate (`appears more than once`); `CURRENT.md` shows `posture: none`. A single
  valid table and a v10 frame are unchanged.
- 影响面: `src/lib/posture.mjs`; frame-gate and compass tests.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1080 pass, 0 fail); `pnpm verify:fast` (15 gates PASS); targeted `node --test
  tests/lib/gates/frame-binding.test.mjs
  tests/lib/state/navigation.test.mjs` (23 pass); `node
  runtime/tmp/explore/round2-posture.mjs` now returns `ok:false` with the
  duplicate error.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify:fast`.

## Deviation Register

- none: the duplicate check is in the single posture reader; no second parser.
