# Proposal: round7-harness-gates-and-runners

## Why

Round 7 found 14 repository-side verification and tooling defects (`BUG-1114..1127`: 2 P0, 12 P1) where quality gates, test runners, backlog ledgers, and dev scripts failed open or corrupted state: numeric ESLint severities (`0`/`[1]`) coerced to `'error'` in `lint-ruleset.ts`, corrupt `_backlog/_archive/ledger.json` silently reset to empty and overwritten by `gc --apply` / `nextBugId()`, `hygiene.ts` running `git ls-files` without `-z` (skipping `_dist/安装手册.md`), `headless.sh` `..` traversal bypassing `runtime/` containment, `prove-red.ts` accepting unrelated `ENOENT` or passing named tests as RED, `checks/test/run.ts` wiping coverage on 0-`DA:` runtimes and ignoring skips on unresolved lanes, `coverage-gate.ts` skipping `NaN` floors and overwriting duplicate `SF:` records, `pack.ts`/`handoff.ts`/`vendor.ts` unanchored `.includes()` substring checks, `surface.ts` sibling-prefix wildcard escapes, `terms.ts` global `<!-- term-policy -->` bypass, `lint.ts` dropping native Rust rules co-located with `jsPlugins`, and `runtime-clean.ts` coercing empty `--ttl-days ""` / `--keep-logs ""` to `0`.

## 可观察断言

- 入口: `pnpm verify:fast`, `checks/quality/lint-ruleset.ts`, `checks/quality/coverage-gate.ts`, `checks/test/run.ts`, `tools/backlog/gc.ts`, `tools/backlog/new.ts`, `tools/backlog/prove-red.ts`, `tools/dev/headless.sh`, `tools/dev/runtime-clean.ts`
- 看到: 全部 14 类 fail-open / 强转 / 子串绕过 / 路径逃逸 / 假红判定均被确定性拦截，存量门禁与 `tests/checks/` 全绿
- 反例: 任一修复反向回退后，其对应的 `tests/checks/**/*.test.ts` 回归测试立刻变红

## What Changes

- Map numeric ESLint severities (`0`/`1`/`2`/`[1]`) and reject unknown severities in `checks/quality/lint-ruleset.ts`.
- Add `readBacklogLedgerStrict` / `readBacklogEscapeStatsStrict` in `tools/backlog/archive-ledger.ts` and call them from `tools/backlog/gc.ts` and `tools/backlog/new.ts`.
- Scan tracked files with `git -c core.quotePath=false ls-files -z` in `checks/gates/hygiene.ts`.
- Canonicalize `DSH_HOME` before checking `runtime/` containment in `tools/dev/headless.sh`.
- Tighten `matchesFailure` in `tools/backlog/prove-red.ts` to require `title` match and reject passing named Vitest runs.
- Ignore 0-`DA:` runtime entries in `combineLcovRuntimes` and fail closed on unresolved lane skips in `checks/test/run.ts`.
- Reject non-finite branch floors and duplicate `SF:` records in `checks/quality/coverage-gate.ts`.
- Add exact semver/token-boundary `rangeIncludesVersion` in `checks/gates/lib.ts` and use it in `checks/gates/pack.ts` and `checks/release/handoff.ts`; parse exact `submodule` section `url` in `checks/gates/vendor.ts`.
- Require trailing `/` boundary in `checks/gates/surface.ts` (`exceptionCovers`).
- Restrict `term-policy` marker exemption to `docs/glossary.md` in `checks/terms.ts`.
- Strip only `jsPlugins` and plugin-prefixed rules in `checks/gates/lint.ts` (`ensureNativeOxlintConfig`), preserving native Rust rules.
- Require strict non-negative integer strings for `--ttl-days` / `--keep-logs` in `tools/dev/runtime-clean.ts`.
- 明确不做：不改动 `packages/bizsim-pack/` 产物或 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/quality/lint-ruleset.ts`, `checks/quality/coverage-gate.ts`, `checks/gates/hygiene.ts`, `checks/gates/lib.ts`, `checks/gates/pack.ts`, `checks/gates/vendor.ts`, `checks/gates/surface.ts`, `checks/gates/lint.ts`, `checks/release/handoff.ts`, `checks/terms.ts`, `checks/test/run.ts`, `tools/backlog/archive-ledger.ts`, `tools/backlog/gc.ts`, `tools/backlog/new.ts`, `tools/backlog/prove-red.ts`, `tools/dev/headless.sh`, `tools/dev/runtime-clean.ts`
- Compatibility: strictly tighter repo checks; zero shipped pack edits.
- Acceptance: `tests/checks/` targeted suites + `pnpm verify:fast` + `pnpm openspec:check` + independent subagent review.

## Decomposition

- source_issue: `BUG-1114-lint-ruleset-numeric-severity-coerced-to-error`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1115-backlog-corrupt-ledger-folded-to-empty-and-overwritten`, `BUG-1116-hygiene-ls-files-quotepath-skips-non-ascii`, `BUG-1117-headless-sh-dsh-home-dotdot-traversal`, `BUG-1118-prove-red-matches-failure-false-positive-red`, `BUG-1119-test-runner-lcov-zero-line-runtime-drops-file`, `BUG-1120-test-runner-skip-errors-unknown-lane-fail-open`, `BUG-1121-coverage-gate-nan-floor-and-dup-sf-overwrite`, `BUG-1122-pack-and-handoff-version-substring-match`, `BUG-1123-vendor-gitmodules-url-substring-bypass`, `BUG-1124-surface-exception-covers-sibling-prefix`, `BUG-1125-terms-marker-global-html-comment-bypass`, `BUG-1126-lint-native-config-drops-rust-rules-with-js-plugins`, `BUG-1127-runtime-clean-empty-numeric-flag-coerces-to-zero`
- why_this_many: All 14 defects share the repository-side harness/gate/runner/tooling seam (`checks/` + `tools/`) with zero shipped `packages/bizsim-pack/` edits.
- not_split_because: Fixing the verification and runner stack first ensures subsequent Round 7 pack changes run under honest gates and `prove-red`.
- landing_order: 1 of 4 in Round 7 remediation.

## Change Focus

- primary owner: `checks/` and `tools/`
- seam: gate
- bounded question: Harden fail-open, coercion, path-escaping, and unanchored substring defects in repo-side gates and runners.
- adjacent contracts: `packages/bizsim-pack/` untouched.
- evidence seam: `tests/checks/**/*.test.ts` + `pnpm verify:fast`.
- not in scope: product runtime defects (`BUG-1062..1113`, `BUG-1128..1129`).
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round7-harness-gates-and-runners`
- discovery entry: `pnpm verify:fast`
- earliest capture layer: `checks`
