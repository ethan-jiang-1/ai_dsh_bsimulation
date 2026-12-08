# Design

## Context

- Checked rejected: R-001, R-030, R-046, R-049, R-051, R-052, R-053, R-055, R-058
- Owners: the operate plane (`tools/`), the show plane (`probes/`, `snapshots/`), the shared test helpers (`tests/helpers/`), and the single test runner (`checks/test/run.ts` + `checks/test/lanes.ts`). Touched plane: deterministic software plane only; no model-visible carrier and no shipped package file changes.
- Constraints measured in this session, not assumed:
  - A one-shot rename of all 193 legacy files produces 3967 `tsc` errors across 182 files, and `typecheck` is a commit gate, so the tree cannot be committed until every renamed file is typed. Waves must therefore rename only what they type.
  - `tests/helpers/` carried JSDoc types while it was `.mjs`; as `.ts` those annotations stop typing anything, so the helpers degrade to implicit `any` and the loss cascades into `tests/contracts/` and `tests/lib/`.
  - Node's `--experimental-test-coverage` accounts for child processes; the Vitest v8 provider does not. One `bsim --help` spawn covers 89 lines of `packages/bizsim-pack/scripts/bsim/args.ts`, 90 of `cli-main.ts`, 123 of `env.ts` under Node and zero under Vitest.

## Goals / Non-Goals

- Goals: every remaining legacy file becomes strict erasable TypeScript; every suite runs on Vitest 4; the dual runner and the two temporary `.mjs` exceptions are retired; coverage, case count, and mutant kills do not regress; each wave is independently green and committable.
- Non-Goals: no change to shipped behavior, no assertion rewrites, no browser probe restructuring, no Tier B coverage implementation, no baseline relaxation.

## Decisions

- **Wave order follows the dependency graph, not the directory listing.** Helpers are typed before the suites that import them; scripts are migrated in small slices so `typecheck` stays satisfiable at every commit. Each wave registers its retired paths in `docs/reference/surface-redirects.md` and prunes `checks/quality/mjs-legacy-baseline.json` in the same commit.
- **Child-process coverage bridge.** Product CLI children keep running under plain `node`, which strips TypeScript types in place and preserves byte offsets. The Vitest `node` project setup exports `NODE_V8_COVERAGE` into a per-run directory so children inherit it. After the run, the collector reads those V8 JSON files, reproduces the executed text with `stripTypeScriptTypes` from `node:module`, converts it with `ast-v8-to-istanbul` (already present through `@vitest/coverage-v8`), and feeds the result into the existing LCOV union merge in `checks/test/run.ts`. Because stripping preserves line positions, the emitted `SF:` records point at the original `.ts` paths without a source-map remap.
- **No `tsx` in the coverage-mapped child path.** `tsx` transpiles through esbuild, so V8 offsets would refer to text the collector cannot reproduce exactly; mapping against the original source would misattribute coverage silently. `tsx` remains the executor for repo scripts that are not coverage subjects.
- **One statement per line.** The `@stylistic/semi: never` autofix merges two statements onto one line when the original had them inline, which is a syntax error. Every `--fix` pass is followed by a `tsc` pass that repairs such sites.
- **Assertions are carried over verbatim.** Suites keep `node:assert/strict`; only the runner import and the `node:test`-specific context API (`t.after`, `t.skip`, `t.mock`) are ported, per R-030/R-046.

## Alternatives

- One-shot bulk rename of all 193 files: tried and reverted; it leaves 3967 errors and no committable state, so it loses the ability to land verified progress.
- Keeping the `node --test` runner alive for coverage while running suites on Vitest: rejected because the suites would have to satisfy two runners at once, which is the dual standard this change exists to remove.
- Mapping child coverage from `tsx`-transpiled text: rejected because a mismatch shifts offsets without failing any gate, producing a silently wrong coverage number.
- Promote to openspec/rejected/: no (local design decision for this change; no demonstrated cross-change repeat yet)

## Risks / Trade-offs

- [A wave renames a file whose frozen references are unregistered] -> register the redirect row in the same commit and run `surface --strict-warnings` before committing.
- [Child coverage is lost when a domain moves to Vitest] -> land the bridge before the first suite domain moves, and compare per-file LCOV against `checks/quality/coverage-baseline.json` after each domain.
- [Autofix syntax damage] -> mandatory `tsc` pass after every `oxlint --fix`.
- [Case count silently drops during a port] -> regenerate `checks/test/suite-census.json` per wave and diff per-file counts against the previous commit.
- [Long red window] -> waves are sized so each one ends green; if a wave cannot finish, revert that wave only.

## Migration Plan

none: no run, profile, or spec identity changes; the two permanent `.mjs` shells and the `.sh` entry points keep their paths and behavior.