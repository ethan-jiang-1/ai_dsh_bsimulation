# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`posture.ts`, `egress.ts`, `commands/research.ts`, `gates/panel.ts`).
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-014` (5-role roster intact), `R-028` (`v7–v13` exempt from new `checkPanel` rules), `R-029` (ledger approval remains sole research authority), `R-049` (`<= 2` caps, `<= 4` reqs).

## Goals / Non-Goals

- Goals: single `readEvidencePosture` reader shared by `webEgressDecision`, `bsim research plan|approve` (and Change 3/3 `gates/sources.ts`); `v14+` `checkPanel` verifies `basis_refs` existence and rejects anchoring conclusions/enums in `panel/brief.md`.
- Non-Goals: no changes to `gates/sources.ts`, `rerun.ts`, or `SKILL.md` (Change 3/3 owns them); no edits to `vendor/dsh/` or `preset.patch.yml`.

## Decisions

1. **`readEvidencePosture(runDir)`**: uses `caseFiles(runDir)` (symlink/contained aware). Absent `frame/GOAL.md` or absent `## Run posture` table or placeholder `evidence` value returns `{ status: 'ok', evidence: null }` so unfilled intake runs do not false-fail; symlink/non-file/read-throw/grammar-error/missing-or-duplicate-`evidence`-row/invalid-enum returns `{ status: 'unreadable', error }`.
2. **Enforcement order in `webEgressDecision`**: preserve existing `unreadable` workspace, unbound case, `restricted`/`secret` source check, and `run_schema_version < 2` legacy pass-through first; then check `readEvidencePosture(runDir)` so `WEB_POSTURE_UNREADABLE` / `WEB_BP_ONLY` deny even with an approved plan.
3. **`checkPanel` anti-anchoring (`v14+`)**: derive leaked conclusion enums from `RECOMMENDATIONS` (`../brief-core.ts`) excluding bare `go` (to avoid false positives on neutral prose) plus `PANEL_VERDICTS` (`strong_support`, `strong_oppose`), and reject labeled conclusion lines (`recommendation`, `recommended`, `verdict`, `panel verdict`, `chair verdict`, `final verdict`, `decision`, `conclusion`, `建议`, `推荐`, `结论`, `最终结论`, `裁决`, `推荐结论`) without matching `Decision question` or `Question`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `readEvidencePosture` / `webEgressDecision` / `research` | absent GOAL or placeholder -> `null` (delegates to plan guard) | grammar/enum/missing-evidence -> `unreadable` deny | unversioned legacy passes through | `bp_only` denies `web_fetch` and `research plan\|approve`; `public_research` allowed | run-scoped | updating GOAL.md to `public_research` unblocks |
| `checkPanel` (`v14+`) | missing `basis/basis.json` -> fail closed | non-`B-*` or non-string `basis_refs` -> fail | `v7–v13` exempt | `v14+` requires existing `B-*` and neutral `brief.md` | run-scoped | fixing `brief.md` / `basis_refs` passes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `readEvidencePosture` | symlinked `frame/GOAL.md` -> `unreadable` | dir / read throw -> `unreadable` |

## Alternatives

- Block bare `go` in `panel/brief.md`: rejected because neutral questions like `Should we go ahead or stop?` or `go/no-go` would false-fail.
- Promote to openspec/rejected/: no (reuses existing R-028, R-029, R-035)

## Risks / Trade-offs

- Existing research tests that use `writeFrame(runDir)` defaulted to `evidence: 'bp_only'`; updating `writeFrame` to accept optional `{ evidence?: string }` (default `'bp_only'`) and explicitly passing `'public_research'` in `research.e2e.ts` and `concurrency.e2e.ts` proves the real posture contract.

## Migration Plan

none
