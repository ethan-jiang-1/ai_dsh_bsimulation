# Design

## Context

- Touched plane: deterministic software plane (repo build & judge gates).
- Checked rejected: `R-053` (keep `test:coverage` disabled in CI/local verify pipelines; manual opt-in and `release:preflight` default), `R-051` (keep `tools/` operating and `checks/` judging).

## Goals / Non-Goals

- Goals:
  - Detect stale `lib/index.js`, `lib/bsim-cli.js`, and `lib/types/**` in `pack.ts --check`, `checks/gates/pack.ts`, and `tools/dev/gui.sh`.
  - Move `MAX_PACK_LINT_ALLOW` and `ERROR_SWALLOW_CEILINGS` into a `baseline-guard`-protected JSON ledger (`checks/quality/document-debt.baseline.json`).
  - Sync all missing host/client product files into `checks/quality/coverage-baseline.json` and align contradictory `test:coverage` prose.
- Non-Goals:
  - Adding a 33rd gate to `GATE_LIST` (kept at 32).
  - Including `package.json` in `.build-manifest.json` `inputsDigest` (breaks `framework.test.ts` manifest-mutation fixtures).
  - Shipping `.build-manifest.json` in the npm tarball.

## Decisions

1. **Host/CLI/dts freshness manifest (`tools/build/pack.ts`)**:
   - Store `version: 1`, `inputsDigest`, and `outputsDigest` in `packages/bizsim-pack/lib/.build-manifest.json`.
   - `inputsDigest` hashes `src/**/*.ts` (excluding `src/client/**`), `scripts/**/*.ts`, `scripts/bsim/cli.mjs`, `tsconfig.host.json`, and `host-env.d.ts`.
   - `outputsDigest` hashes `lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, and `lib/types/**/*.d.ts`.
   - `checks/gates/pack.ts#checkPackStatic` calls `verifyPackFreshness(pack)` once all 4 core output files exist so missing-file diagnostics stay crisp.
   - `tools/dev/gui.sh#ensure_pack_lib` invokes `node "$ROOT/tools/build/pack.ts" --check --quiet >/dev/null 2>&1`.
2. **Unified document debt ledger (`checks/quality/document-debt.baseline.json`)**:
   - `checks/gates/document-only.ts` reads and strictly validates `document-debt.baseline.json` at module load (fail closed).
   - `checks/quality/baseline-guard.ts` adds `documentDebt` to `BASELINE_PATHS`, checks schema statically, blocks raising `maxPackLintAllow` / any `errorSwallowCeilings` key or deleting keys, and skips the delta ONLY for `documentDebt` when `effectiveBase` is a valid commit whose git tree predates that file (bootstrap safety without breaking `--strict-warnings`).
3. **Coverage baseline scoping & doc alignment**:
   - Observed `pnpm test:coverage` (`task-530`, 396 files / 3759 tests passed, lines 97.44%, branches 85.52%, functions 98.83%) surfaced 36 host errors and 12 client errors (33 missing files + 24 drifted files). Full zero-relaxation closure is sequenced right after Wave 3 (`coverage-ledger-zero-relaxation-parity`) so `routes.ts`/`publish.ts`/`state.ts` are covered in one pass.
   - Clarify `test:coverage` prose in `archive-change.ts`, `repo-hygiene.md`, and `evaluation.md` to match `R-053` and `checks/release/preflight.ts:74`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `verifyPackFreshness` | Missing `.build-manifest.json` fails with `run pnpm build:pack` | Non-JSON, non-object, or `version !== 1` fails closed | Stale `inputsDigest` after `src/index.ts` or `cli-main.ts` edit fails closed | Rebuilding regenerates matching manifest and passes | Pure deterministic SHA-256 over disk tree; identical across runs | Rebuilding with `pnpm build:pack` clears error cleanly |
| `baseline-guard` (`documentDebt`) | Missing local file fails closed; missing only at a valid pre-bootstrap git base skips only `documentDebt` delta | Bad `format`, negative/non-int ceiling, or missing key fails closed | Raising `maxPackLintAllow` / any swallow ceiling or removing a key fails against git base | Equal or lower values pass | Deterministic against git ref | Reverting loosened value passes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `verifyPackFreshness` / `baseline-guard` | Non-file entries are excluded/rejected rather than trusted | Invalid JSON or unreadable git ref fails closed (`errors.length > 0`) |

## Alternatives

- Including `package.json` in `inputsDigest`: rejected because `framework.test.ts` mutates `package.json` on copied pack trees to test manifest validation independently of built JS/d.ts.
- Adding a 33rd gate in `GATE_LIST`: rejected to keep the gate budget at 32 by reusing `pack` and `baseline-guard`.
- Promote to openspec/rejected/: no (enforces existing R-053 and pack-freshness contracts)

## Risks / Trade-offs

- Any edit to `src/**/*.ts` (non-client) or `scripts/**/*.ts` now requires `pnpm build:pack` before `pnpm verify` or `gui.sh` passes, preventing stale-dist false confidence.
- First commit introducing `checks/quality/document-debt.baseline.json` uses the bootstrap skip when diffed against `HEAD~1`; all subsequent commits enforce strict monotonic deltas.

## Migration Plan

none
