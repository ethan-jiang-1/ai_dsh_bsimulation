# Design

## Context

- Touched plane: deterministic software plane (repository verification tooling, gate concurrency, and test suites; zero shipped pack or model-visible changes).
- Current owners: `tools/dev/pre-push.ts` holds path routing for pushes, `package.json#scripts.verify:closeout` hardcodes `pnpm verify && pnpm test:coverage`, `tools/openspec/archive-change.ts` always runs `assertDocMapsGreen`, and `checks/gates/index.ts` spawns all `ASYNC_FIRST_GATES` subprocesses without a concurrency bound.
- Checked rejected: R-049, R-051, R-052, R-053, R-055 (repo domain via `pnpm openspec:rejected --domain repo`). R-053 forbids reusing stale cross-commit `pack-install` smoke reports or relaxing baselines; content-addressed byte-digest receipts invalidated by a single changed byte and always bypassed under `CI` or `--no-cache` honor R-053. R-052 forbids dropping or weakening assertions; all four compute deduplications preserve every check and assertion.

## Goals / Non-Goals

- Goals:
  - One path-routing SSOT (`tools/dev/lane-router.ts`) shared by `pre-push.ts` and `verify-closeout.ts`.
  - Byte-exact content-addressed receipts in `runtime/cache/closeout-receipts/<codeDigest>.json` separating `codePassed` and `${docsDigest}::${commandKey}` `fullPassed`, with strict `doc-maps` stamping semantics.
  - Eliminate four duplicated compute costs while keeping every assertion intact and capping `ASYNC_FIRST_GATES` concurrency.
- Non-Goals:
  - No edits to `vendor/dsh/` or `packages/bizsim-pack/`.
  - No relaxation of `coverage-baseline.json`, `mutants/baseline.json`, `complexity-budget.json`, or `lint-ruleset.baseline.json`.
  - No cross-commit caching or CI bypass of full verification.

## Decisions

1. **Single lane router (`tools/dev/lane-router.ts`)**: Move `PrePushProfile`, `PrePushPlan`, `selectPrePushPlan`, `changedBase`, `changedPaths`, `packageJsonScriptsOnly`, `runPlan`, and path regexes out of `tools/dev/pre-push.ts` (re-exporting them from `pre-push.ts` for full backward compatibility). Add `selectCloseoutPlan(changedPaths, options)` so:
   - `empty` / `docs` -> `verify:fast`, `test:docs`
   - `checks` -> `verify:fast`, `test:checks` (+ `test:docs` if docs moved)
   - `tests` -> `verify:fast`, `test`
   - `release` -> `verify --strict-warnings`, `test:checks`
   - `pack` -> `verify --strict-warnings`, `test:spec`, `test:e2e` (+ `test:evidence` if scaffold or `tests/evidence/` moved; + `test:checks` if checks/tools/probes/release/scriptsOnly moved; + `test:client:whole` & `page: true` if UI moved)
   - `full` (`--full`, build/vendor/lock/vitest/tsconfig/non-script `package.json`/unknown) -> `verify --strict-warnings`, `test:coverage`.
2. **Content-addressed receipts (`tools/dev/closeout-receipt.ts`)**: Compute SHA-256 `codeDigest` over tracked + dirty + untracked non-ignored files in code/test/config/workflow paths plus gitignored `packages/bizsim-pack/lib/` (when present), `git ls-files --stage -- vendor/dsh`, `git status --porcelain -- vendor/dsh`, and `process.version`; compute `docsDigest` over `docs/`, `openspec/`, `_backlog/`, `_dist/` (tracked `_dist/安装手册.md` via `listGitPaths`), and root `*.md`. Non-git trees return `null` (fail open to running checks, never fake a hit). Atomic writes use PID+timestamp temp files with `renameSync` and `finally` unlink. Commands that never read docs/openspec/backlog (`test:client:whole`, `test:page`, `test:evidence`, `test:entry`) go in `codePassed`; all others (including `verify*`, `test:docs`, `test:spec`, `test:e2e`, `test:checks`, `test`, `test:coverage`, `doc-maps`) go in `fullPassed` keyed by `${docsDigest}::${commandKey}` (`tests/lib/cockpit/retired-entry-carrier.e2e.ts` reads `openspec/` and `docs/`). Static `verify*` and `test:docs` (which omits `spec-trace.spec.ts`) never stamp `doc-maps`; only `test:spec`, `test`, `test:coverage`, and `assertDocMapsGreen` itself stamp `doc-maps`. `verify --strict-warnings` implies `verify` and `verify:fast`; `verify` implies `verify:fast`.
3. **CLI & caller wiring**: `tools/dev/verify-closeout.ts` parses `--print`/`--dry-run`, `--full`, `--no-cache`, `--base <ref>`, `--files <csv>`, runs `selectCloseoutPlan`, skips hit commands, and records passing commands. `tools/dev/pre-push.ts` reads/writes receipts when `!CI`. `tools/openspec/archive-change.ts` skips `assertDocMapsGreen` only when `!CI` and `hasCommandReceipt(guardRoot, 'doc-maps')` is true, and stamps `doc-maps` after a green `assertDocMapsGreen` run.
4. **Four compute deduplications**:
   - Eval self-check: run `--self-check --self-check-timeout 120000 --json` once inside `eval-self-check.test.ts` with a poisoned `0o000` ambient `DSH_HOME` and assert all fields (`ok`, `sliceCount === 23`, `oracleCheck.ok`, `selfCompare.ok`, `replay`, per-slice `noopScore === 0`, `goldScore === 1`, `mb === 0`), removing the duplicate `runSelfCheck()` call from `eval-runner.test.ts`.
   - Contract TS caching: cache `baseHost`, `SourceFile` map, and pass `{ onlyVirtual: true }` on negative probes in `dsh-host-contracts.spec.ts` (full diagnostics remain on `okDiags`); memoize `collectDshClientServices()` in `dsh-client-contracts.spec.ts`.
   - Tarball deduplication: `selectCloseoutPlan` runs `verify --strict-warnings` (which includes `pack-install`) plus `test:spec` + `test:e2e`, avoiding a second tarball install (`pack-install.entry.ts`) during daily pack closeout while keeping `test:entry` in `pnpm test` / `test:coverage`.
   - Bounded async gate concurrency: `runAllGatesConcurrently` caps in-flight `ASYNC_FIRST_GATES` subprocesses at `Math.max(2, Math.min(4, os.availableParallelism()))` while keeping `SEQUENTIAL_GATES` ordered and results assembled in declaration order.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `closeout-receipt` | missing JSON file returns `null` / cache miss and runs command | corrupt JSON returns `null` / cache miss and runs command | receipt `version !== 1` or `codeDigest` mismatch returns `null` / miss | new `codeDigest` writes new file; new `docsDigest` misses `fullPassed` | deterministic byte digest works identically across processes | failed command never records a receipt; next run executes it |
| `isCacheBypassed` | `CI` unset and `--no-cache` absent enables receipts | non-boolean / `'1'` / `'true'` `CI` bypasses cache | n/a (env checked each call) | `CI='0'` or `'false'` or unset allows local receipts | env-driven per invocation | `--no-cache` forces clean run and leaves no false pass |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `computeCloseoutDigests` | `lstatSync` hashes `symlink:<rel>\0<target>\0` without chasing dangling links | git failure or unreadable file returns `null` (fail open to running checks, never false hit) |

## Alternatives

- Reusing receipts across commits keyed only by `git rev-parse HEAD`: rejected because uncommitted edits, untracked files, or rebuilt `packages/bizsim-pack/lib/` would produce false cache hits.
- Skipping `assertDocMapsGreen` after static `verify`: rejected because static `doc-maps` does not run `doc-structure.spec.ts` or `spec-trace.spec.ts`.
- Keeping unbounded `ASYNC_FIRST_GATES` fan-out: rejected because 8 simultaneous TypeScript/Oxlint/jscpd/tarball subprocesses thrash CPU and inflate `verify` tail latency.
- Promote to openspec/rejected/: no (local-only verification execution optimization; `R-053` already codifies the durable boundary)

## Risks / Trade-offs

- Digest hashing must stay fast (`<200ms` typical); using `git ls-files -z` avoids scanning `vendor/dsh` (only the gitlink stage entry is hashed) or `node_modules`.
- `codeOnly` classification must never include a suite that reads `docs/`, `openspec/`, `_backlog/`, or root `*.md`; verified by repo search before coding.
- Capping `ASYNC_FIRST_GATES` at `clamp(2..4, availableParallelism)` trades peak theoretical burst on high-core machines for predictable CPU contention and lower tail variance on developer laptops.

## Migration Plan

none
