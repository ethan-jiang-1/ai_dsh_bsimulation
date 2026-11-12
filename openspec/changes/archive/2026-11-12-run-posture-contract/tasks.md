# Tasks

## 1. Contract

- [x] 1.1 Red test first: a v11 fixture without `## Run posture` fails `--gate frame`;
      a valid table passes; an unknown enum fails; `derived` without a note fails;
      a v10 fixture without the table stays green.
- [x] 1.2 Add `src/lib/posture.mjs`: enums, `readPosture`, `postureSummary`.
- [x] 1.3 Wire the `frame` gate to `readPosture` for `run_schema_version >= 11`.
- [x] 1.4 Bump `RUN_SCHEMA_VERSION` to 11; add the posture table to the run
      template; update the three fixtures that pin 10.
- [x] 1.5 Add the `- posture:` line to `deriveCompass`; a run without posture
      shows `none`.
- [x] 1.6 Update `intake/SKILL.md`: write the table at H0, name it in the H0 card,
      and state that `derived` needs a reason.
- [x] 1.7 Update `docs/design/50-run-state.md` (schema and compass) and
      `docs/spec-trace.md` for the two requirements.

## 2. Verification

- [x] 2.1 `pnpm test` (keyless; the new frame cases and compass test).
- [x] 2.2 `pnpm verify:fast`.
- [x] 2.3 `pnpm openspec:check`.
- [x] 2.4 The compass test covers both ends: a confirmed v11 frame shows
      `family=underwriting, evidence=bp_only, output=brief`; a fresh run shows
      `none`.

## Delivery Record

- 外部行为: a v11 run declares `## Run posture` in `frame/GOAL.md`; the frame gate
  rejects a missing table, an unknown enum, a duplicate field, and a `derived` row
  without a note; `CURRENT.md` shows `- posture: family=…, evidence=…, output=…`
  (or `none`).
- 影响面: `scaffold/templates/run/frame/GOAL.md`, `src/lib/posture.mjs` (new),
  `src/lib/gates/frame.mjs`, `src/lib/state.mjs` (schema 11),
  `src/lib/navigation.mjs`, `presets/lead/skills/intake/SKILL.md`,
  `docs/design/50-run-state.md`, and six test fixtures that pinned schema 10.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1032 pass); targeted `frame-binding` and
  `navigation` suites; `pnpm openspec:check` (PASS); `pnpm verify:fast`
  (15 gates PASS; report runtime/reports/verify/2026-11-12T13-08-30-536Z.json).
- 未执行的检查: no live Web page (this change has no UI); full `pnpm verify`
  (pack install) not run in this change.

## Deviation Register

- none: no deviation from the agreed contract
