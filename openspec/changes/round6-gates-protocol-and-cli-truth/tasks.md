# Tasks: round6-gates-protocol-and-cli-truth

## 1. Implementation

- [x] 1.1 Cluster 4A (`BUG-969..980`): panel negation/contradiction & `strong_oppose` H1-option check, `judgmentState` header resolution, bounded ID regexes, `FINAL` placeholder Evidence map rejection, `PLAN` vacuous `unknown` & multiline `Objective` checks, `basis` markdown ID initialization, `readQuestion` angle-bracket regex, `brief-core` hollow `crux.refs`/non-array `conditions`, `scanStructure` fence-after-comment-close, `isPlaceholderText` zero-width stripping.
- [x] 1.2 Cluster 4B (`BUG-997..1005`, `BUG-1007..1015`): `publishRun` receipt watermark/null-seq/status guards, `research accept` blocked/superseded/revoked approval check, `checkReview` parity, `validateManifest` pack/excluded preservation, `case-tar` trailing spaces + `buildTar` duplicate rejection, `digest.ts` sorted `sources.json` & non-swallowed `GrammarError`, `rotateRunIterationDirs` rollback ordering, `trace`/`brief` `--json` parity, `qualifiesAsWorkspace`/`resolveTarget` non-dir/symlink ancestor skip, staged `purgeCase` delete-then-audit with rollback, `routeExhausted` parity across `navigation.ts` and `gates/structure.ts`, `acceptedMatches` identity tuple check, `adopt` `case-*` prefix check, `runWithNewCaseReservation` symlink refusal, `withExternalCaseOutput` empty `out` refusal, CLI duplicate flags/`--`/`--flag=val`/unknown-before-`--help`.
- [x] 1.3 Cluster 4C (`BUG-1061`): validator preset/skill `validated_by: validator` + required headers (within 16500-byte ceiling), `decide.usage` includes `research_approve`, `EVIDENCE.md` multi-member `comparisonSet`, `start/SKILL.md` Confirm first / Stop last, `PHASES.md` `authorize`/`brief` gates; regenerated `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, and synced `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/{EVIDENCE,PHASES}.md`.
- [x] 1.4 Permanent regressions added for all 31 fixed cards (listed in `design.md` `## Bug cluster`); `BUG-1006` closed `不修` (pinned-contract conflict); `tests/helpers/raw-tar.ts` added strictly for negative `readTar`/`importCase` fixtures.

## 2. Sighting & Proofs

- [x] 2.1 Real entry: `pnpm build:pack && pnpm surface:record` passed (`profile smoke: PASS`, `shared smoke: PASS`, `standalone smoke: PASS`); `pnpm test:spec` passed (177/177, 1777/1777); `pnpm test:e2e` ran (643/648 + all 3 failed files re-run green: `adopt.e2e.ts`, `snapshot-scenarios.e2e.ts`, `round1-untrusted-input-containment.e2e.ts` 34/34).
- [x] 2.2 Per-card `pnpm backlog:prove-red` RED→GREEN evidence on all 31 fixed cards (25/31 passed in `task-1420`, 3/3 newline-preserved patches passed in `task-1437`, and final 3/3 sharpened regressions `BUG-973`/`BUG-976`/`BUG-998` passed in `task-1454` at `157759c1`).
- [x] 2.3 Independent `research` subagent review on `01bafe08..5510ba31`: `APPROVED` by `subagent:6833f269-72ba-4398-94c0-8b8a27ac917b` (resolved all 3 round-1 blockers: `BUG-1013` doc/test honesty, `BUG-969`/`BUG-980`/`UNANIMOUS_OPPOSE_CONTRADICT`, and `BUG-997` same-session `since_rerun` watermark).

## Delivery Record

- 外部行为: Change 4 (`round6-gates-protocol-and-cli-truth`) hardens 31 P0/P1 bugs across gates, document grammar, publish/protocol invariants, staged purge/rotation rollback, CLI flags/`--json`, and prompt/skill/scaffold parity; `BUG-1006` is closed `不修` per pinned tests.
- 影响面: `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/src/lib/gates/`, `packages/bizsim-pack/scripts/bsim/`, `packages/bizsim-pack/presets/`, `packages/bizsim-pack/scaffold/templates/run/reference/`, `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, `snapshots/session/lead-bsim-init/workspace.expected/`, `tests/`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate bypass / protocol drift / non-atomic rollback / CLI flag silent ignore / prompt-runtime drift
- 选层理由: unit/contract `.spec.ts`, CLI/process `.e2e.ts`, `surface-source.test.ts`, and `profile-smoke.ts` directly exercise each real owner seam.
- 台阶: 3
- 实际跑了什么: `pnpm build:pack`, `pnpm surface:record`, `pnpm typecheck`, `pnpm lint`, `pnpm test:spec` (177/177, 1777/1777), `pnpm test:e2e` (643/648 + all 3 failed files re-run green, 34/34), targeted re-run of 6 blocker-verification suites (135/135); full `pnpm verify --strict-warnings` and `pnpm test:mutants` run in post-Change-5 final sweep.
- 证据坐标: checkpoint `b5975d68`, review blocker fixes `5510ba31`, refreshed patches `5422ffdd`, sharpened tests `157759c1`; reviewer `subagent:6833f269-72ba-4398-94c0-8b8a27ac917b` (`APPROVED`)
- 先红检查: 31/31 fixed cards verified RED→GREEN via `pnpm backlog:prove-red <stem>` (`BUG-1006` closed `不修`)
- 未执行的检查: `pnpm test:mutants`

## Deviation Register

- `BUG-1006` (`不修`): `tests/lib/run/run-settings.spec.ts:109`, `tests/lib/run/round1-protocol-evidence.spec.ts:354`, and `tests/lib/cockpit/routes-adversarial.spec.ts:761` explicitly pin `writeRunSettings` preserving recorded `locale` on `null`/`''`/invalid direct calls while `routes.ts:694-705` already enforces HTTP `400` on invalid locales.
- `BUG-1011` (legacy compatibility branch): `tests/lib/case/pack-id.spec.ts:107` pins legacy `pack_accept` records that omit `assets_digest`; `acceptedMatches` enforces `name`, `version`, `assets_digest` whenever present (all real `acceptPackForRun` records emit them) and strict `behavior_digest` when present.
- `BUG-1013` item 1 (deferred): `tests/lib/cockpit/new-case.e2e.ts:149` explicitly pins that reclaiming a pre-existing empty `runDir` removes it on failure; item 2 (refusing symlinked empty `runDir` before `create()`) is fixed and regression-tested.
- `BUG-1003` test fixture helper: `tests/helpers/raw-tar.ts` constructs duplicate/case-colliding tar bytes purely for negative `readTar`/`importCase` tests (`case-export.spec.ts`, `round2-containment-residuals.spec.ts`, `round1-untrusted-input-containment.e2e.ts`) so `buildTar` strictly rejects duplicates.
