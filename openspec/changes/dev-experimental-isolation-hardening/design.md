# Design

## Context

Deterministic software plane only (repo gates `checks/gates/`, dev launcher `tools/dev/gui.sh`, tests `tests/checks/`, and engineering docs `docs/` + `tools/dev/README.md`). Zero changes to shipped `packages/bizsim-pack/**` or read-only `vendor/dsh/`.

- Checked rejected: `R-001`, `R-003`, `R-004`, `R-055`, `R-057`, `R-059` (`pnpm openspec:rejected --domain platform` + `--domain repo`). None are reopened; this change strengthens `R-003`/`R-004`/`R-057`/`R-059` and explicitly obeys `R-055` by preserving `runtime/gui.state` in place.

## Goals / Non-Goals

- **Goals**:
  1. Dynamically discover all experimental packages from `vendor/dsh/packages/experimental/*/package.json` with fail-closed empty-corpus protection.
  2. Block experimental packages across every release-pack leak vector: `packages/bizsim-pack/package.json` (`dependencies`, `optionalDependencies`, `devDependencies`, `peerDependencies`), `dsh.bundle.patch` (all 6 YAML patches), `dsh.client.inject`/`external`, root `package.json`, and `packages/bizsim-pack/**` JS/TS/TSX module imports.
  3. Eliminate bidirectional/reverse dev GUI instance contamination (`--inspector`, `--overlays`, explicit `--permission-mode`, explicit `--dsh-bin`) while keeping plain-start hot reuse and legacy `gui.state` compatibility intact.
  4. Align `docs/engineering/dev-environment.md` (`/export` & `captureFetch: true`) and `tools/dev/README.md` (`P6`).
- **Non-Goals**:
  - Editing `vendor/dsh/` or changing any shipped pack runtime files.
  - Replacing `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` with a hand-split overlay.
  - Rewriting `runtime/gui.state` into a JSON ledger or relocating it (`R-055`).
  - Adding a new standalone gate module to `GATE_LIST`.

## Decisions

1. **Dynamic Single Source of Truth (`checks/gates/lib.ts#collectVendorExperimentalPackages`)**:
   - Scans `<experimentalRoot>/*/package.json` and extracts non-empty string `name` values (currently 63 packages in `dsh-v0.2.2-rc.5`, including 21 packages without `experimental` in their name).
   - **Zero-side-effect fixture resolution**:
     - If `options?.experimentalRoot` is explicitly supplied, scan strictly that path and fail closed if missing/empty.
     - Else if `<root>/vendor/dsh/packages/experimental` exists, scan it and fail closed if empty.
     - Else if `<root>/vendor/dsh` exists OR `path.resolve(root) === repoRoot()`, fail closed (broken/uninitialized vendor tree must never pass green).
     - Else (`root` is a synthetic minimal test fixture without `vendor/dsh/`, as in existing `framework.test.ts` and `repo-gates.test.ts`), fall back to `<repoRoot>/vendor/dsh/packages/experimental` (which still fails closed if empty/missing).
   - Helper `toRootPackageName(spec)` normalizes subpath specifiers (`@deepseek-ai/dsh-cua/foo` -> `@deepseek-ai/dsh-cua`) so subpath leaks cannot bypass exact-name lookup.

2. **YAML Patch Scanning Without Build-Artifact Coupling (`checks/gates/pack.ts`)**:
   - `checks/gates/pack.ts` runs in `pnpm verify:fast` on fresh clones before `pnpm vendor:build`, so it must not depend on compiled `vendor/dsh/vendor/include/lib/index.js`.
   - Extract `name:` entries from every file in `dsh.bundle.patch` while skipping `#` comment lines and YAML block-scalar payloads (`|`, `>`, `|-`, `>-`, etc., tracked by indentation depth) so prompt prose inside `presets/*/preset.patch.yml#prefix: |-` never causes false positives while nested rows (`insert:`, `plugins:`, `entries:`) are all inspected.
   - Keep existing `retired` `experimental-*agent-team*` error messages intact so existing test assertions (`framework.test.ts:70`) never break, and emit explicit `forbids experimental package <pkg>` errors alongside existing unmounted-peer checks (`framework.test.ts:58`).

3. **TypeScript AST Import Boundary (`checks/gates/host-boundary.ts`)**:
   - Reuse `checks/gates/ts-ast.ts#parseTsSourceFile` to walk every `.ts`/`.tsx`/`.js`/`.mjs` file under `packages/bizsim-pack/`.
   - Inspect module specifiers from: `ImportDeclaration`, `ExportDeclaration` (`moduleSpecifier`), dynamic `import('...')`, `require('...')`, and `ImportTypeNode` (`type T = import('...').X`).
   - Non-import expressions — including `packages/bizsim-pack/src/host/trace-log.ts`'s duck-typed `hostService(ctx, 'inspector')`, `packages/bizsim-pack/scripts/bsim/env.ts`'s `AGENT_TEAM_PROFILE_BUNDLE` string constant, and prose comments — are ignored by construction.

4. **Symmetric Reuse Guard in `tools/dev/gui.sh` (Zero Side-Effect Matrix)**:
   - Track `permission_mode_set=0` (set to `1` only when `--permission-mode` is explicitly passed on CLI).
   - `read_state()` resets `GUI_INSPECTOR=""` and `GUI_OVERLAYS=""` alongside existing `GUI_*` fields.
   - Persist `GUI_OVERLAYS=%s` (`0` or `1`) in `runtime/gui.state` and expose `"overlays": true` in `--json` when `GUI_OVERLAYS=1` (matching existing `"inspector": true`).
   - Symmetric reuse check inside `start_server()` when recorded host is healthy and matches port & workspace:
     - `--source` requested vs `${GUI_MODE:-source} != source` -> replace (existing)
     - explicit `--dsh-bin` requested vs `${GUI_MODE:-source} != external` -> replace (new)
     - `inspector` (`0|1`) != `${GUI_INSPECTOR:-0}` -> replace (widened from one-way `0->1` to bidirectional `0<->1`)
     - `overlays` (`0|1`) != `${GUI_OVERLAYS:-0}` -> replace (new bidirectional `0<->1`)
     - explicit `--permission-mode` (`permission_mode_set=1`) and `permission_mode != ${GUI_PERMISSION:-}` -> replace (new; when `--permission-mode` is NOT passed explicitly, a healthy recorded server keeps being reused as-is, preserving documented stable-URL reuse semantics)
   - Legacy `gui.state` files without `GUI_INSPECTOR`/`GUI_OVERLAYS` default both to `0`, so plain `gui.sh` reuses them seamlessly with zero migration breakage.

5. **Zero-Side-Effect Verification Plan**:
   - **Gate isolation & backward compatibility**: Run all existing `tests/checks/gates/framework.test.ts` and `tests/checks/gates/repo-gates.test.ts` untouched, plus new negative tests for every leak surface (all 4 dep sections incl. `optionalDependencies`, `cordis.patch.yml` + `presets/lead/preset.patch.yml`, `dsh.client.inject`/`external`, root `package.json`, static/re-export/dynamic `import()`/`require()`/subpath/type-import, empty/missing experimental dir fail-closed) AND positive non-false-positive tests (YAML comments, `prefix: |-` prose mentioning experimental pkg, `hostService(ctx, 'inspector')`, `AGENT_TEAM_PROFILE_BUNDLE` string constant).
   - **Dev launcher complementary A/B/C process tests**: In `tests/checks/dev/fresh-start.test.ts` (real spawned `fake-dsh` HTTP server) and `tests/checks/dev/gui-permission-mode.test.ts`, prove:
     - A (`--inspector`) -> B (plain) stops A and starts clean B without inspector patch;
     - B (plain) -> C (plain) reuses B (`status: "reused"`, identical PID — proves hot-reuse fast path intact);
     - plain <-> `--overlays` replaces in BOTH directions;
     - `--permission-mode danger-full-access` -> plain (no flag) still reuses; -> explicit `--permission-mode workspace-write` replaces;
     - legacy `gui.state` without `GUI_INSPECTOR`/`GUI_OVERLAYS` reuses on plain start and reports cleanly on `status --json`.
   - **Full repository floor**: `pnpm verify` (all 31 gates incl. `pack-artifact` & `pack-install`), `pnpm test` (full suite + census), `pnpm lint`, `pnpm dup`, `pnpm typecheck`, and `git -C vendor/dsh status --porcelain` empty.

## Alternatives

- **Hardcoded experimental package blocklist or `/dsh-experimental-/` regex**: Rejected because 21 of 63 packages in `vendor/dsh/packages/experimental/` lack `experimental` in their name, and a static list drifts on every upstream bump (`R-057`).
- **Rewrite `runtime/gui.state` into a JSON ledger under `runtime/state/`**: Rejected because `tools/dev/lib/dev-instance.ts`, `probes/analyze/dev-incident.ts`, and `tests/checks/dev/` already consume `runtime/gui.state`, and moving stable root slots violates `R-055`.
- **Replace upstream `inspector-profile/cordis.patch.yml` with a hand-split 3-package overlay**: Rejected because referencing upstream `inspector-profile/cordis.patch.yml` directly stays resilient to upstream subpackage refactors.
- Promote to openspec/rejected/: no (existing R-003, R-004, R-055, R-057, R-059 already own the durable rejected routes; experimental-package zero-dep enforcement is positive contract behavior owned by openspec/specs/platform)

## Risks / Trade-offs

- **Risk**: Minimal synthetic fixtures in existing gate tests lack `vendor/dsh/`. **Mitigation**: Fallback to `repoRoot()/vendor/dsh/packages/experimental` ONLY when `<root>/vendor/dsh` does not exist at all and `root !== repoRoot()`; explicit `experimentalRoot` or present-but-empty `vendor/dsh` always fails closed.
- **Risk**: Over-eager `gui.sh` permission-mode comparison breaking stable reuse when a server was started with `--permission-mode danger-full-access` and later inspected with plain `gui.sh --json`. **Mitigation**: Compare `GUI_PERMISSION` only when `--permission-mode` is explicitly passed (`permission_mode_set=1`).
- **Risk**: `fake-dsh` process leak in tests on assertion failure. **Mitigation**: Always stop recorded GUI in `finally` blocks and assert previous PID is dead after replacement.

## Migration Plan

none — zero breaking changes to shipped packs, profiles, runs, or legacy `runtime/gui.state` files.
