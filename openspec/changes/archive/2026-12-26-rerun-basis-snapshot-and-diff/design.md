# Design

## Context

- Touched DSH plugin plane(s): both deterministic software plane (`write.ts`, `commands/rerun.ts`, `iteration-diff.ts`, `commands/diff.ts`, `cli-main.ts`, `gates/sources.ts`) and model-visible agent plane (`panel-review/SKILL.md`, `pev-validate/SKILL.md`).
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-015` (zero `preset.patch.yml` edits, stays `16,468 / 16,500 B`), `R-023` (H1 human sovereignty preserved), `R-024` (zero raw `fs.*` in `src/lib/`), `R-028` (`v7–v13` exempt), `R-049` (`<= 2` caps, `<= 4` reqs).
- Linked trigger: `T-036` (subagent `SKILL.md` delivery-language reinforcement).

## Goals / Non-Goals

- Goals: atomic `basis/{basis,sources}.json` snapshot inside `rotateRunIterationDirs` with full rollback; single read-only `iteration-diff.ts` powering `bsim diff` (and Issue 05 Studio projection); `v14+` `sources` `bp_only` URL refusal; 1-line language rule in subagent skill bodies.
- Non-Goals: no UI changes (Issue 05/06); no `preset.patch.yml` edits; no `bsim` state mutation from `bsim diff`.

## Decisions

1. **Snapshot instead of move for `basis/`**: `rerun` returns to `phase = 'basis'` where live `basis/{basis,sources}.json` stay editable for the new round. `options.snapshotFiles` copies them into `history/iter-<old>/basis/`, validates each with `assertRealPath`, checks collisions before moving any directory, and removes copied files + newly created subdirs (`history/iter-<old>/basis/`) inside `undo()`.
2. **Single contained read-only `iteration-diff.ts`**: uses only `caseFiles(runDir)` / `readJsonObject`, comparing `history/iter-<from>` against live run (when `to === state.iteration`) or `history/iter-<to>`. Covers `basis` (`value`/`unit`/`status`/`use_mode`), `metrics` (`model.json` `derived[]` and `timeseries.json` `strategies[].computed.summary`), `panel` (`verdicts/*.json` by normalized `lens`), and `decision` (`DECISION.json` `call.recommendation`/`call.confidence`).
3. **`v14+` `sources.ts` `bp_only` check**: reuses `readEvidencePosture(runDir)` from Change 2/3; rejects any `kind === 'url'` in `ledger.byId` and `## Sources` when `evidence === 'bp_only'`, and fails closed when `GOAL.md` is unreadable.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `rotateRunIterationDirs` (`snapshotFiles`) | missing source file skipped | symlink/dir fails closed before moving | omits `snapshotFiles` -> prior behavior | copies `basis/{basis,sources}.json` into `history/iter-<old>/basis/` | run-scoped | `undo()` removes snapshots + dirs so retry succeeds |
| `sources.ts` (`bp_only`) | absent/placeholder `GOAL.md` allowed | unreadable/symlink/invalid enum fails closed | `v7–v13` exempt | `v14+` rejects `kind: 'url'` under `bp_only` | run-scoped | remove `url` or change posture |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `rotateRunIterationDirs` | `assertRealPath` blocks symlinked `basis/basis.json` before moving | collision/copy error rolls back cleanly |
| `iteration-diff.ts` | `caseFiles`/`readJsonObject` contained reads | missing prior `basis/` degrades cleanly (`available: false`) |

## Alternatives

- Move `basis/` into `history/` and copy back: rejected because a failure leaves live `basis/` absent; snapshot copy keeps live `basis/` untouched throughout.
- Promote to openspec/rejected/: no (reuses existing R-001, R-015, R-023, R-028)

## Risks / Trade-offs

- None beyond registering the new `diff` CLI verb in `cli-main.ts`, `scripts/bsim/README.md`, and `tests/cli/surface.e2e.ts` (`doc-structure.spec.ts` checks parity).

## Migration Plan

none
