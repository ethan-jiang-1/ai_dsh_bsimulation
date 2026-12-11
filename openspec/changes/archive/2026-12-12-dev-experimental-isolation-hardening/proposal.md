# Proposal: dev-experimental-isolation-hardening

## Why

The pinned `vendor/dsh` (`dsh-v0.2.2-rc.5`) ships 63 packages under `vendor/dsh/packages/experimental/`, of which 21 (one third) do **not** include `experimental` in their npm package name (e.g. `@deepseek-ai/dsh-cua`, `@deepseek-ai/dsh-tool-ralph`, `@deepseek-ai/dsh-action-cards`, `@deepseek-ai/dsh-terminal-panel`, `@deepseek-ai/dsh-webhook`). Today:

1. `checks/gates/pack.ts` only blocks `/^@deepseek-ai\/dsh-experimental-.*agent-team/`, skips `optionalDependencies`, and allows any of the other 62 experimental packages through `dsh.bundle.patch` (`cordis.patch.yml` + 5 `presets/*/preset.patch.yml`), `dsh.client.inject`/`external`, `package.json` dependency sections, and root `package.json`.
2. `checks/gates/host-boundary.ts` only regex-blocks `vendor/dsh` relative paths and misses TypeScript/JS imports of experimental packages (or subpaths) from `packages/bizsim-pack/{src,scripts}/**`.
3. `tools/dev/gui.sh` only checks `--inspector` in one direction (`0 -> 1`), so a plain `pnpm dev:gui` silently reuses a prior `--inspector` server carrying `inspector-profile` (`captureFetch: true` plaintext request-header capture); `--overlays` is not recorded in `runtime/gui.state` at all (bidirectional silent reuse); `read_state()` omits resetting `GUI_INSPECTOR`; and explicit `--permission-mode` / `--dsh-bin` mismatches silently reuse the old server.
4. `docs/engineering/dev-environment.md` tells engineers to type `/export` without noting that `packages/bizsim-pack/cordis.patch.yml` disables `session-log-download` by default, and `tools/dev/README.md` P6 omits `--inspector` and its plaintext capture boundary.

## 可观察断言

- 入口: `pnpm verify:fast`（`pack` / `host-boundary` 门禁）与 `bash tools/dev/gui.sh [--inspector|--overlays] --json`
- 看到: 任意上游实验包（含非 `experimental` 前缀包）进入发行包清单、patch、client inject/external、根 `package.json` 或 `packages/bizsim-pack/{src,scripts}/**` 导入时门禁立即报红；`tools/dev/gui.sh` 在 `--inspector`/`--overlays`/显式 `--permission-mode`/`--dsh-bin` 切换时双向拒绝复用并重建干净实例，而同配置普通启动继续命中热复用。
- 反例: 临时把 `@deepseek-ai/dsh-cua` 加入 `packages/bizsim-pack/package.json#optionalDependencies` 或 `packages/bizsim-pack/src/index.ts` 导入，或回退 `gui.sh` 的反向 `--inspector` 拒绝分支，对应门禁与 `tests/checks/dev/fresh-start.test.ts` 立即变红。

## What Changes

- Add shared `collectVendorExperimentalPackages(root, opts?)` in `checks/gates/lib.ts` scanning `vendor/dsh/packages/experimental/*/package.json` as the single dynamic source of truth, with fail-closed empty-corpus guard and safe fallback for minimal synthetic test fixtures lacking `vendor/dsh/`.
- Harden `checks/gates/pack.ts` to forbid any dynamically discovered experimental package across `packages/bizsim-pack/package.json` (`dependencies`, `optionalDependencies`, `devDependencies`, `peerDependencies`), `dsh.bundle.patch` (all 6 YAML patches, skipping comments and YAML block-scalar prose), `dsh.client.inject`/`external`, and root `package.json`.
- Harden `checks/gates/host-boundary.ts` using `checks/gates/ts-ast.ts` (`parseTsSourceFile`) to forbid static `import`/`export ... from`, dynamic `import()`, `require()`, and `import('...')` type imports referencing any experimental package or subpath from `packages/bizsim-pack/**`, while keeping duck-typed `hostService(ctx, 'inspector')` and string constants like `AGENT_TEAM_PROFILE_BUNDLE` false-positive-free.
- Fix `tools/dev/gui.sh` to reset `GUI_INSPECTOR`/`GUI_OVERLAYS` in `read_state()`, persist `GUI_OVERLAYS` in `runtime/gui.state` (and emit `overlays: true` in `--json` when `1`), enforce bidirectional symmetric reuse checks on `--inspector`, `--overlays`, and explicit `--permission-mode` / `--dsh-bin`, preserve backward compatibility with legacy `gui.state`, and preserve the plain-start hot-reuse fast path.
- Align `docs/engineering/dev-environment.md` (`/export` requires re-enabling `session-log-download` via profile patch; `--inspector` enables plaintext `captureFetch: true`) and `tools/dev/README.md` (`P6` includes `--inspector`).
- 明确不做：不修改 `vendor/dsh/`；不改动发包运行态代码 `packages/bizsim-pack/{src,scripts,presets,cordis.patch.yml,package.json}`；不自建拆包 `debug.overlay.yml`；不把 `runtime/gui.state` 重写成 JSON 账本（遵守 `R-055`）；不新增独立门禁文件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: Widen manifest, patch, client inject/external, and root mirror exclusion from only `experimental-*agent-team*` to all packages dynamically discovered under `vendor/dsh/packages/experimental/*/package.json` (with fail-closed empty-corpus guard).
- `platform/host-boundary`: Forbid importing any package (or subpath) dynamically discovered under `vendor/dsh/packages/experimental/*/package.json` from `packages/bizsim-pack/**` via TS AST inspection, without false-positiving on runtime optional `hostService` probes or string constants.

## Impact

- Owner files: `checks/gates/lib.ts`, `checks/gates/pack.ts`, `checks/gates/host-boundary.ts`, `tools/dev/gui.sh`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/dev/gui-permission-mode.test.ts`, `tests/checks/dev/fresh-start.test.ts`, `checks/test/suite-census.json`, `docs/engineering/dev-environment.md`, `tools/dev/README.md`, `openspec/specs/platform/distribution/spec.md`, `openspec/specs/platform/host-boundary/spec.md`.
- Compatibility: Zero runtime/tarball changes to `packages/bizsim-pack/**`; backward-compatible with legacy `runtime/gui.state` lacking `GUI_OVERLAYS` or `GUI_INSPECTOR`; backward-compatible with minimal test fixtures lacking `vendor/dsh/`.
- Acceptance: `AC1`–`AC5` from `_backlog/issues/2026-12-11-dev-experimental-isolation-and-zero-dep-guards.md`, plus full `pnpm verify`, `pnpm test`, `pnpm lint`, `pnpm dup`, `pnpm typecheck`, and real fake-DSH complementary A/B/C process tests.

## Decomposition

- source_issue: `2026-12-11-dev-experimental-isolation-and-zero-dep-guards`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 发行包实验包零依赖门禁（`platform/distribution` + `platform/host-boundary` delta）与 `tools/dev/gui.sh` 开发态实验插件防串用修复及排障文档对齐共同守卫同一核心不变量（实验包严格仅限开发态按需挂载、零泄漏进发行包与普通 dev 会话），改动紧凑且零触碰发包运行态代码，单件变更即可完整评审、验证与归档。
- not_split_because: 不按文件/目录机械拆分门禁与 dev 脚本（避免变更工厂），且两者共享同一独立复核边界（触及 `checks/gates/` 统一走独立复核）。
- landing_order: 1) dev-experimental-isolation-hardening

## Change Focus

- primary owner: `checks/gates/pack.ts`, `checks/gates/host-boundary.ts`, `tools/dev/gui.sh`
- seam: gate
- bounded question: How to block all 63 upstream experimental packages across every release-pack leak surface and prevent dev GUI state reuse from leaking `--inspector`/`--overlays` without breaking existing fixtures, hot reuse, or shipped runtime code?
- adjacent contracts: `docs/distribution/contract.md`, `docs/engineering/dev-environment.md`, `tools/dev/README.md`
- evidence seam: `tests/checks/gates/{framework,repo-gates}.test.ts` + `tests/checks/dev/{gui-permission-mode,fresh-start}.test.ts` + `pnpm verify` + `pnpm test`
- not in scope: Modifying `vendor/dsh/`, changing shipped pack runtime code or tarball contents, rewriting `runtime/gui.state` to JSON, or replacing upstream `inspector-profile/cordis.patch.yml` with a hand-split overlay.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/{lib,pack,host-boundary}.ts` + `tools/dev/gui.sh`
- discovery entry: `docs/engineering/dev-environment.md` + `openspec/specs/platform/{distribution,host-boundary}/spec.md`
- earliest capture layer: `tests/checks/gates/{framework,repo-gates}.test.ts` + `tests/checks/dev/{gui-permission-mode,fresh-start}.test.ts`
