# Design

## Context

- Touched DSH plugin plane(s): **model-visible agent plane** (`presets/`, `scaffold/templates/run/reference/`) and repo-side **judge/show** (`checks/gates/surface-source.ts`, `probes/analyze/surface-audit.ts`).
- `vendor/dsh/packages/context/agent-instructions/src/config.ts` (lines 33, 45) declares `instructionFileCandidates?: string[]` on `@deepseek-ai/dsh-agent-instructions`, defaulting to `['AGENTS.md', 'CLAUDE.md']`. Worker presets previously omitted this key, so `CURRENT.md` was not auto-discovered by `dsh-agent-instructions` for subagents.
- `GATE_LIST` currently holds 32 gates (`checks/gates/index.ts`); no 33rd gate is permitted.
- Checked rejected: `R-014`, `R-015`, `R-016`, `R-017`, `R-018` (domain `agent` — kept 5-role roster and worker tool isolation, kept resident budgets, kept one-way messaging, kept single-card H0/H1/H2 checkpoints, kept English structural headings/IDs with localized prose).

## Goals / Non-Goals

- Goals:
  - Enforce surface byte ceilings and KV-Cache prefix rules in the existing `surface-source` gate by reusing one pure predicate shared with `probes/analyze/surface-audit.ts`.
  - Split `COMMUNICATION.md` and `OPERATIONS.md` into cohesive `<4 KB` topic files behind stable 1-hop indexes, and delete their inflated ceiling exceptions.
  - Add `instructionFileCandidates: [AGENTS.md, CURRENT.md]` to all four worker presets while staying within `sizes.totals.patchBytes <= 16500`.
  - Relax `panelist` padding quotas without breaking legacy `>=3`-item verdicts in `checkPanel`.
  - Permit H0 `Stop / 补充材料 (Recommended)` on unusable material and state one concise slug naming principle.
- Non-Goals:
  - Adding a 33rd gate or modifying `vendor/dsh/`.
  - Changing `checkPanel` or H0 gate allow/deny semantics.
  - Modifying `openspec/changes/agent-projection-levers/` or `docs/reference/spec-trace.md` prior to archive.

## Decisions

1. **Pure predicate placement (judge owns predicate, show imports it)**: Put `DEFAULT_SURFACE_THRESHOLD_BYTES`, `SURFACE_HOTSPOT_CEILINGS`, `inspectSurfaceBudgetAndPrefix`, and `surfaceBudgetAndPrefixProblems` in `checks/gates/surface-source.ts`. `probes/analyze/surface-audit.ts` imports and re-exports them, keeping CLI `show` semantics (`exit 0`, `status: 'clean' | 'warn'`) while `surface-source` fails closed on violations. Direction matches `docs/engineering/surfaces.md` (no `checks/` -> `probes/` inversion, no circular imports).
2. **Cohesive `<4 KB` reference splits**:
   - `COMMUNICATION.md` (1-hop index + `§0` kickoff) + `COMMUNICATION-ZH.md` (`§2–§3`) + `COMMUNICATION-RULES.md` (`§1, §4–§7`) + `COMMUNICATION-EN.md` (`§8.0–§8.6`).
   - `OPERATIONS.md` (1-hop index + `Decision brief (v9+)` + `Failure and control` + `Do not`) + `OPERATIONS-HITL.md` (`Human checkpoints`, `Run goal`, `Worker roster`, `Headless HITL`) + `OPERATIONS-STATE.md` (`State and decisions`) + `OPERATIONS-COMMANDS.md` (`Commands`, `Export and archive`, `Feedback, traces, logs`).
   - Remove both files from `SURFACE_HOTSPOT_CEILINGS` so future growth above `4096 B` fails immediately.
3. **Worker `instructionFileCandidates` verified against upstream**: Use inline YAML `instructionFileCandidates: [AGENTS.md, CURRENT.md]` (valid `z.array(z.string())` schema on `@deepseek-ai/dsh-agent-instructions`) and compress the redundant parenthetical in the four worker delivery-language lines so `sizes.totals.patchBytes <= 16500` without dropping any required rule or touching `lead/preset.patch.yml` (preserving `snapshots/session/lead-short/`).
4. **Panelist quota relaxation (prompt-only, backward-compatible)**: `panel.ts` already enforces non-empty content (not `>= 3` items) for `top_strengths`/`top_risks`/`must_answer`/`basis_refs` and allows empty `kill_criteria`. Prompt/SKILL drop hard `(3)/(3)/(3)/(2)` counts in favor of "at most 3 decision-impacting items (no padding quota; `kill_criteria` optional)".
5. **H0 copy**: Preserve `Confirm option (recommended first)` verbatim in `start/SKILL.md` (matching existing regression test in `surface-source.test.ts`), add guidance to lead with `Stop / 补充材料` `(Recommended)` if material is unusable, and add one concise slug naming rule (`slug names the decision object, not filename/date`), echoed in `COMMUNICATION-ZH.md` and `COMMUNICATION-EN.md`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `surfaceSourceProblems` (budget & KV-Cache) | Missing `AGENTS.md` / `presets/` / `scaffold/` skipped safely without throw | Non-integer or `<1` `thresholdBytes` throws `RangeError`; caught and surfaced as data error in `surfaceSourceProblems` | Existing `COMMUNICATION.md`/`OPERATIONS.md` >4096 B now fail (ceiling exceptions deleted) | Split `<4 KB` files and clean presets pass | Stateless pure filesystem inspection | Re-running after trimming file or removing volatile token returns `[]` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `surfaceSourceProblems` (budget & KV-Cache) | `walkSurfaceFiles` checks `entry.isFile()` so symlinks are not followed outside the tree | Unreadable live surface file caught in `surfaceSourceProblems` and returned as explicit error string (fail closed) |

## Alternatives

- Keep `inspectSurfaceBudgetAndPrefix` in `probes/analyze/surface-audit.ts` and import it from `checks/gates/surface-source.ts`: rejected because judge depending on a `show` CLI entry blurs surface direction; placing the pure predicate in `checks/gates/surface-source.ts` matches `probes/analyze/runs.ts` importing `checks/gates/lib.ts`.
- Add a 33rd gate `surface-audit`: rejected by hard cap `GATE_LIST.length <= 32` and the change design.
- Enforce an upper cap `<= 3` items inside `checkPanel`: rejected because legacy `>= 3` verdicts must remain valid.
- Promote to openspec/rejected/: no (local contract tightening reusing existing `R-014..R-018` guardrails)

## Risks / Trade-offs

- Splitting `COMMUNICATION.md` and `OPERATIONS.md` requires updating contract tests that previously read those two monolithic files; each test now reads the owning topic file while verifying the 1-hop index names it.
- `manualDrift` dynamically enumerates `scaffold/templates/run/reference/`; existing pre-change runs will show the new reference topic files as drift warnings/missing until accepted/migrated, matching the established `run/gates` manual-drift contract.

## Migration Plan

none (`snapshots/surface/assembled.json` refreshed via `pnpm surface:record`).
