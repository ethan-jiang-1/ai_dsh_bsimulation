# Design

## Context

- Touched plane: deterministic software plane (read-only telemetry probe, governance disclosure budgets, doc slimming, retired English counter, and `R-061`).
- Checked rejected: R-047, R-049, R-051, R-052, R-053, R-058 (repo domain via `pnpm openspec:rejected --domain repo`). R-051 requires `probes/analyze/closeout.ts` to stay strictly `show` (read-only, exit 0 by default, exit 1 only on `--strict`). R-058 caps `openspec/rejected/repo.md` at 35 KB (currently ~15.2 KB).

## Goals / Non-Goals

- Goals:
  - Surface closeout wall-clock, receipt hit rate, `verify` duration vs 25s soft budget, slow `.spec.ts` vs 15s soft budget, and pure-meta commit ratio via `pnpm probe:closeout`.
  - Enforce disclosure budgets on `openspec/methods/bug-fix.md` (`<= 260` non-empty lines) and `openspec/methods/issues-to-openspec.md` (`<= 200` non-empty lines) plus single-truth `lane-router.ts` parity.
  - Retire brittle spelled-out English suite count checking and slim duplicated governance prose.
  - Promote `R-061` into `openspec/rejected/repo.md`.
- Non-Goals:
  - No edits to `vendor/dsh/`, `packages/bizsim-pack/`, or baseline JSON files.

## Decisions

1. **`probes/analyze/closeout.ts`**: Reads `runtime/reports/closeout/history.jsonl`, newest full `runtime/reports/verify/*.json` (`skipped.length === 0`), `runtime/reports/test/junit.xml` (`.spec.ts`/`.spec.tsx`), and recent `git log --since=<days> days ago`. Soft budgets breach only on `--strict` (`exit 1`); default mode exits `0`; invalid `--days` exits `2`.
2. **Permanent guards**: `checks/gates/process.ts` caps `bug-fix.md` (`260`) and `issues-to-openspec.md` (`200`); `tests/checks/verify/verify-entry.test.ts` locks `pre-push.ts`, `verify-closeout.ts` (via `closeout-receipt.ts`), and `tools/openspec/closeout.ts` onto `tools/dev/lane-router.ts` and asserts `tools`-only closeout never includes `test:coverage`.
3. **Doc metabolism**: Delete `twenty`..`seventy` count test in `tests/contracts/doc-structure.spec.ts` (`doc-maps` already enforces 1:1 suite coverage) and make `tests/contracts/README.md` count-free. Slim `bug-fix.md`, `issues-to-openspec.md`, and `testing.md` while keeping every contract marker intact.
4. **Promote `R-061`**: Record durable ban on un-tiered local full-coverage closeout, cross-tree mutation locks blocking read-only checks, and hand-copied machine-derivable closeout facts in `openspec/rejected/repo.md`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `probe:closeout` (`--strict`) | missing history/verify/junit reports empty/null cleanly and exits 0 | malformed JSONL lines skipped safely; invalid `--days` exits 2 | fast/commit verify JSON (`skipped.length > 0`) skipped when finding latest full report | full report > 25s or `.spec` > 15s flags breach (exit 1 only on `--strict`) | pure read-only snapshot across runs | clears immediately when fresh green report drops under budget |
| `process.ts` method budgets | missing file caught by existing checks | n/a (UTF-8 line count) | old bloated docs (> 260 / > 200 non-empty) fail `checkProcess` | slimmed docs pass | deterministic | fails until compressed under budget |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `probe:closeout` | reads only local report files inside `runtime/reports/` | unreadable JSON/XML reports skipped safely with explicit `null` / `junitPresent: false` |

## Alternatives

- Making `probe:closeout` a blocking gate in `GATE_LIST`: rejected because wall-clock latency fluctuates under parallel load and `GATE_LIST` is capped at 32 (`R-051` keeps probes on `show`).
- Keeping spelled-out English suite counts in `tests/contracts/README.md`: rejected because `doc-maps` enforces exact 1:1 coverage and prose counts only create churn on every new test file.
- Promote to openspec/rejected/: yes (repo: R-061)

## Risks / Trade-offs

- Slimming `bug-fix.md` and `issues-to-openspec.md` must preserve all operational invariants and markers asserted by `process.ts` and `capability-guide.spec.ts`.

## Migration Plan

none
