# Tasks

## 1. Definition and detector

- [x] 1.1 Red test first: a change whose `影响面` is only `` `_backlog/issues/2026-11-13-landing-means-change.md` ``
      fails `checkChangeShape` with a message naming the rule; the same record
      with `- delivery: docs (wording only)` passes.
- [x] 1.2 Implement `landingEvidenceErrors` and call it from `checkChangeShape`.
- [x] 1.3 Write the definition in `AGENTS.md` (Workflow), `_backlog/AGENTS.md`
      (five gates note), and `docs/guides/60-dev-loop.md` (§1).
- [x] 1.4 Keep the current fixtures green: the shared `TASKS`/`tasksWith`
      `影响面` names a real system path.

## 2. Verification

- [x] 2.1 `node --test tests/checks/openspec-flow.test.mjs`
- [x] 2.2 `pnpm test`
- [x] 2.3 `pnpm verify:fast`
- [x] 2.4 `pnpm openspec:check`

## Delivery Record

- 外部行为: a change whose `Delivery Record.影响面` names no path outside
  `_backlog/`, `openspec/changes/`, and `runtime/` fails `checkChangeShape` and
  the archive door, and the error names the rule; an explicit
  `- delivery: docs` line in the record passes. The definition is in the root
  `AGENTS.md`, `_backlog/AGENTS.md`, and `60-dev-loop`.
- 影响面: `checks/gates/openspec.mjs`, `tests/checks/openspec-flow.test.mjs`,
  `AGENTS.md`, `_backlog/AGENTS.md`, `docs/guides/60-dev-loop.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/openspec-flow.test.mjs` (45 pass, 0
  fail); mutation spot-check — disabling the `landingEvidenceErrors` call turns
  the negative fixture red (`not ok 43`) and restoring it turns it green;
  `pnpm test` (1098 pass, 0 fail); `pnpm verify:fast` (15 gates PASS);
  `pnpm openspec:check` PASS. Two gate budgets moved during apply: the
  `_backlog/AGENTS.md` line budget (58 over 55) and the `AGENTS.md` disclosure
  budget (141 over 140); both were compressed, not raised.
- 未执行的检查: none for this change's face. The pack gates were not run —
  `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- none: definition plus one exclusion-based check; no rename, no commit policing,
  no second evidence section.
