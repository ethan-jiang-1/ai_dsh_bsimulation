# Design

## Context

- Touched plane: deterministic software / repo governance plane (`tools/backlog/defect-class.ts`, backlog/method docs, `checks/gates/hygiene.ts`, `tests/checks/analyze/`).
- Checked rejected: `R-050` (frozen archived cards never rewritten), `R-063` (retire `roundN-*` files instead of adding new ones), `R-003` (zero deps in `packages/bizsim-pack`), `R-062` (concise HEAD-verifiable comments).
- `checks/gates/process.ts:130-132` enforces non-empty line budgets: `_backlog/AGENTS.md <= 55`, `openspec/methods/bug-fix.md <= 260`.
- `tests/contracts/doc-contract.spec.ts:516-522` enforces required needles in `_backlog/AGENTS.md`, `openspec/methods/bug-fix.md`, and `docs/engineering/dev-loop.md`.

## Goals / Non-Goals

- Goals:
  - Cap `input-space-matrix` at round 2 (`actual >= 3` refused).
  - Require `single-owner` `升格资产` to be a real source owner file under `packages/bizsim-pack/{src,scripts}/`, `checks/`, `tools/`, or `probes/`.
  - Keep `mutant` accepting a mutant runner source file or test file; keep `fault-matrix` / `pbt` / `differential-oracle` / round-2 `input-space-matrix` requiring a test file under `tests/`.
  - Codify the Observed-Failure Admission Bar in `openspec/methods/bug-fix.md` and `_backlog/AGENTS.md`.
  - Internalize 3 local fast-cadence lessons into `docs/engineering/dev-loop.md`.
  - Retire the redundant round8-defect-class-truth test file after migrating all 7 unique assertions into `tests/checks/analyze/defect-class.test.ts` (`ROUND_TEST_ALLOWLIST` -1, cumulative -2 for Issue 1).
- Non-Goals:
  - Rewriting archived cards (`R-050`).
  - Changing `defect-families.json` `roundDates` or adding a new gate.

## Decisions

1. **Closed-world escalation asset patterns in `tools/backlog/defect-class.ts`**:
   - `TEST_ASSET_RE = /^tests\/.+\.(?:spec|e2e|entry|test|vitest)\.(?:ts|tsx|mjs|cjs|js)$/i`
   - `OWNER_SOURCE_ASSET_RE = /^(?:packages\/bizsim-pack\/(?:src|scripts)|checks|tools|probes)\/.+\.(?:ts|tsx|mjs|cjs|js)$/i`
   - `ROUND3_ESCALATIONS = ESCALATIONS.filter(item => item !== 'none' && item !== 'input-space-matrix')`
   - Refusing `single-owner` on `tests/` prevents relabeling a round-3 test-only patch as `single-owner` to dodge the cap.
2. **In-place tightening of `_backlog/AGENTS.md`**: update the `修就绪:` and `family:` bullets in place so the non-empty line count stays within 55.
3. **Migration of all 7 unique tests** from the retiring round8-defect-class-truth suite verbatim into `tests/checks/analyze/defect-class.test.ts`, deleting the old file and shrinking `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts`.
4. **Fast-cadence internalization in `docs/engineering/dev-loop.md`**: add a concise bullet covering `env -u CI` (restores `NODE_COMPILE_CACHE` and `closeout-receipts`), `review-packet` before single `verify:closeout`, and `createRequire(package.json)` instead of `.pnpm` version-prefix scanning.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `classGateErrors` (`input-space-matrix` cap & `升格资产`) | `升格: null` at round>=2 → error (`needs - 升格:`); `升格资产: null` → error (`is empty`) | unknown `升格` → error (`is not one of`); doc/non-matching path → error | archived card (`R-050`) skipped; live round-2 `input-space-matrix` + `tests/` → allowed | live round-3 `input-space-matrix` → refused; `single-owner` + source owner file → allowed; `single-owner` + `tests/` or `docs/` → refused | stateless pure file-ledger read; identical across sessions | deterministic; fixing `升格`/`升格资产` clears error on re-run |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `assetFileProblem` (`升格资产`) | resolves via `fs.realpathSync`; target outside repo rejected | `statSync`/`realpathSync` throws → rejected (`does not exist`) |

## Alternatives

- Allowing `single-owner` to point at `tests/` files: rejected because it lets round-3 test-only patches relabel `input-space-matrix` as `single-owner` with zero structural fix.
- Allowing `input-space-matrix` at round 3+: rejected because 55/65 hot-window bugs abused that loophole.
- Promote to openspec/rejected/: no (local refinement of `tools/backlog/defect-class.ts` enforcement already owned by `openspec/methods/bug-fix.md`)

## Risks / Trade-offs

- Existing live cards? None exist in `_backlog/bugs/`; archived cards stay frozen (`R-050`).
- `docs/engineering/dev-loop.md` addition is recorded in `Deviation Register` as owner-approved internalization of Change 1 lessons.

## Migration Plan

none
