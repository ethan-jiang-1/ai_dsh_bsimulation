# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1114` | Numeric ESLint severity (`0`, `[1]`, `9`) | Coerced to `'error'`, hiding downgrades | `tests/checks/gates/lint-ruleset.test.ts` :: `maps or rejects numeric ESLint rule severities instead of coercing to error` |
| `BUG-1115` | Corrupt `ledger.json` / `escape-stats.json` | Folded to empty; `nextBugId` resets to 1; `gc --apply` overwrites | `tests/checks/backlog/backlog-gc.test.ts` :: `fails closed when archive ledger.json or escape-stats.json is corrupt` |
| `BUG-1116` | Tracked non-ASCII path (`_dist/安装手册.md`) | `git ls-files` quotes path and skips checks | `tests/checks/gates/repo-gates.test.ts` :: `checks non-ASCII tracked files using git ls-files -z` |
| `BUG-1117` | `BSIM_DSH_HOME="$repo/runtime/../../escaped"` | Bypasses `runtime/*` prefix guard | `tests/checks/dev/dev-headless.test.ts` :: `rejects dotdot and symlink escapes in BSIM_DSH_HOME` |
| `BUG-1118` | Unrelated `ENOENT` or passing named Vitest test | Accepted as proving RED | `tests/checks/backlog/prove-red.test.ts` :: `rejects unrelated ENOENT and passing named tests in matchesFailure` |
| `BUG-1119` | Runtime LCOV entry with 0 `DA:` lines | Overwrites file executable lines to `LF:0` | `tests/checks/test/coverage-scope.test.ts` :: `ignores zero-DA runtime records when merging LCOV coverage` |
| `BUG-1120` | JUnit skipped case with unresolved lane | Silently ignored | `tests/checks/test/coverage-scope.test.ts` :: `fails closed on skipped cases with unresolved lane identity` |
| `BUG-1121` | `branchFloor: NaN` or duplicate `SF:` | Floor check skipped / uncovered lines overwritten | `tests/checks/quality/coverage-gate.test.ts` :: `rejects non-finite branch floors and duplicate SF records` |
| `BUG-1122` | `engines.dsh: ">=0.3.0-rc.40 <1.0.0"` vs `0.3.0-rc.4` | Unanchored `.includes()` passes | `tests/checks/gates/repo-gates.test.ts` :: `rejects non-matching prefix-overlapping engines.dsh ranges in checkPack` |
| `BUG-1123` | `.gitmodules` URL with `?orig=<urlStr>` | Unanchored `.includes()` passes | `tests/checks/gates/repo-gates.test.ts` :: `requires exact submodule URL equality in .gitmodules` |
| `BUG-1124` | `checks/foo/*` vs `checks/foobar` | Wildcard matches sibling prefix | `tests/checks/gates/surface.test.ts` :: `does not let wildcard exception cover sibling prefix directories` |
| `BUG-1125` | `<!-- term-policy -->` in non-glossary doc | Globally disables retired-term check on line | `tests/checks/gates/terms.test.ts` :: `the retirement register line in docs/glossary.md is the one allowed spelling` |
| `BUG-1126` | `.oxlintrc.json` override with `jsPlugins` + Rust rule | Entire override dropped in `verify:fast` | `tests/checks/gates/lint.test.ts` :: `preserves native Rust rules when stripping jsPlugins overrides` |
| `BUG-1127` | `--ttl-days ""` / `--keep-logs ""` / `1.5` | Empty string coerced to `0` | `tests/checks/dev/runtime-clean.test.ts` :: `rejects empty or non-integer --ttl-days and --keep-logs flags` |

## Context

- Deterministic software plane (repo-side checks, runners, backlog and dev tooling).
- Checked rejected: `openspec/rejected/` (`seam: gate`, `R-018`..`R-035`) — none prohibit tightening repo gates or runners.

## Goals / Non-Goals

- Eliminate 14 verified fail-open, coercion, path-escaping, and unanchored substring defects in repo-side tooling without modifying `packages/bizsim-pack/` or `vendor/dsh/`.

## Decisions

- Centralize semver/token-boundary matching in `checks/gates/lib.ts` (`rangeIncludesVersion`) shared by `pack.ts` and `handoff.ts`.
- Keep lenient `readBacklogLedger` / `readBacklogEscapeStats` for read-only cross-checks while routing write/allocation paths (`gc.ts`, `new.ts`) through strict readers.
- Canonicalize `DSH_HOME` via Node realpath walk in `tools/dev/headless.sh` so both existing and non-existent target subpaths are checked against `runtime/`.
- Default `retiredHits(text)` to disallow `term-policy` markers; opt in explicitly only for `docs/glossary.md`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `rangeIncludesVersion` | rejects `""` | rejects invalid tokens | rejects `<0.3.0` / `rc.40` vs `rc.4` | accepts exact pinned range | n/a | pure |
| `readBacklogLedgerStrict` | returns `null` | throws error | preserves watermark | validates schema | n/a | file left intact |
| `headless.sh` | defaults `runtime/harness-home` | rejects `..` escape | rejects outside `runtime/` | allows under `runtime/` | n/a | exit 2 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `headless.sh` | realpaths before prefix check | fails closed via `case` |
| `hygiene.ts` | scans `-z` non-ASCII paths | continues on unreadable stat |

## Alternatives

- Promote to openspec/rejected/: no (local bug fixes tightening existing contracts)

## Risks / Trade-offs

- `tests/checks/gates/terms.test.ts` updated where it previously asserted the buggy global `term-policy` exemption.

## Migration Plan

none
