# dev — tracked developer environment

> 面：operate（run + act），是 `tools/` 下的组，不是第四个顶层面。**装**：起/复用进程的 run 入口（`gui.sh`、`headless.sh`）与改环境的 act（`vendor-build.sh`、hooks 安装、acceptance 案件准备）。**不装**：裁决（→ `checks/`）、证据报表（→ `probes/`）、run 产物（→ gitignored `runtime/`）。`env.sh` 与 `overlays/` 是 sourced 配置，非面。规则 = [surfaces](../../docs/engineering/surfaces.md)。

| File | Role |
|---|---|
| `env.sh` | `DSH_HOME` isolation, default `NODE_COMPILE_CACHE` when unset, and bare-`dsh` interception (source it) |
| `run-silent.sh` | output-backpressure wrapper (`✓ <label>` on pass; `<=40` lines stderr + `runtime/logs/<label>.log` on fail) |
| `gui.sh` | `pnpm dev:gui`: one-command dev GUI; same install/start path as a user, reuse-first, state in `runtime/gui.state`; guards against ghost `session.lock` holders (`--reap-ghosts` to clean verified isolated-home ghosts) and sandbox `ps` limits; `--e2e` switches to the disposable sandbox home/workspace/state under `runtime/workspaces/e2e-sandbox/` |
| `headless.sh` | canonical one-shot headless entry: mounts the local credential store into the isolated headless profile, then runs the pinned CLI; refuses a `DSH_HOME` outside `runtime/` |
| `acceptance-setup.ts` | prepares a real acceptance case (candidate-retry walkthrough) in `runtime/workspaces/acceptance` and prints the checklist; it writes persistent state, so it lives here, not under `probes/` |
| `bootstrap.ts` | `pnpm bootstrap`: Node guard, init `vendor/dsh` if the submodule is empty, install the vendored tree before the root workspace, build the pack/vendor Web if absent, then `verify:fast`; `--check` prints the same plan |
| `runtime-clean.ts` | `pnpm runtime:status` / `pnpm runtime:clean`: inventories `runtime/` slots, flags unregistered orphans and doc citations, and safely prunes `runtime/cache/`, stale `runtime/tmp/`, and old `runtime/logs/` (dry-run by default; pass `--apply`); `--e2e-sandbox` adds the marker-guarded E2E sandbox |
| `worktree.ts` | `pnpm wt create\|list\|clean`: creates coherent isolated git worktrees under `runtime/tmp/wt-<name>` with a detached `vendor/dsh` submodule worktree, CoW-cloned `lib`/`dist`/`bin`, and relative `@deepseek-ai/*` links (no `cp -al`, no TS dual-realpath conflict) |
| `lib/compile-cache.ts` | project-level default `NODE_COMPILE_CACHE` resolver (unset-only, bypassed on CI or `NODE_DISABLE_COMPILE_CACHE`) consumed by `bootstrap.ts` and `lane-router.ts`; tested by `tests/checks/dev/compile-cache.test.ts` |
| `lib/dev-instance.ts` | shared pure-Node helper for `runtime/gui.state` parsing, sandbox-safe `pid <-> port` attribution, and isolated `DSH_HOME` `session.lock` holder inspection/reaping; tested by `tests/checks/dev/dev-instance.test.ts` |
| `lib/headless-store.ts` | idempotently mounts `@deepseek-ai/dsh-credentials-local` into the isolated headless profile; tested by `tests/checks/dev/dev-headless.test.ts` |
| `vendor-build.sh` | full host/client build via upstream `build:artifacts` + manifest entry check (needs `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`; source CLI does not) |
| `hooks/pre-commit` | fast `<2s` commit gate: vendor check + `lint:staged` + `pnpm verify:commit` |
| `require-node.ts` | shared Node `^24.22.3 || >=26.13.1` guard: direct-node entry points exit 2 with the version and the `nvm use` fix; `preinstall` carries the same check |
| `lane-router.ts` | single path-routing SSOT consumed by `pre-push.ts` and `verify-closeout.ts` (`selectPrePushPlan` + `selectCloseoutPlan`) |
| `closeout-receipt.ts` | content-addressed local receipts in `runtime/cache/closeout-receipts/<codeDigest>.json` (`codeDigest` + `docsDigest` incl. `_dist/安装手册.md`, bypassed by `CI` or `--no-cache`, `doc-maps` stamped only by `test:spec`/`test`/`test:coverage`/`assertDocMapsGreen`) |
| `verify-closeout.ts` | `pnpm verify:closeout`: path-scoped closeout runner (`--print`/`--full`/`--no-cache`/`--base`/`--files`) with receipt reuse |
| `pre-push.ts` | push-time wrapper over `lane-router.ts` and `closeout-receipt.ts` (opt in to full CI matrix via `--full` / `pnpm verify:ci`) |
| `hooks/pre-push` | invokes `tools/dev/pre-push.ts`; CI still owns the full matrix |
| `overlays/` | one-off profile patches (not persisted); the permission default also has a launch switch: `gui.sh --permission-mode` / `runtime/dev-permission-mode` (see [dev-environment](../../docs/engineering/dev-environment.md#permission-mode-of-the-dev-host)) |
| `overlays/dev-fullaccess.yml` | dev-only permission default for this macOS Seatbelt failure; never for a real BP |
| `overlays/dev-openrouter.yml` | dev-only provider fallback; never part of the pack |

Run data lives in `runtime/` (gitignored); product runs live in a workspace's
`runs/`. Never put run output in `tools/dev/`. Manual E2E and probe data live in
`runtime/workspaces/e2e-sandbox/`, which is removed only on explicit request by
`pnpm runtime:clean -- --e2e-sandbox --apply`.

## Start

`bash tools/dev/gui.sh --json` (fastest) or `pnpm dev:gui` reuses a healthy recorded
server, else starts the pinned vendor tree. The built CLI gives ~1s cold starts;
`bash tools/dev/vendor-build.sh --clean` once after a pin change creates it. State:
`runtime/gui.state`; details:
[dev-environment](../../docs/engineering/dev-environment.md#start-the-isolated-dev-gui).

When the vendored Web build is absent, use the installed DSH instead:

```sh
bash tools/dev/gui.sh --dsh-bin dsh --verify  # page comes from the installed dsh on PATH
bash tools/dev/gui.sh --check                 # readiness; no server
```

## Local gate tiers

- **commit** — `lint:staged` + `pnpm verify:commit` (`<2s` instant structural guardrails).
- **push** — `tools/dev/pre-push.ts` (backed by `lane-router.ts` + `closeout-receipt.ts`) selects fast local proof: docs → `verify:fast` + `test:docs`; checks/tools/probes + `_backlog`/`openspec` → `verify:fast` + `test:checks` (+ `test:docs` when prose also moved); tests → `verify:fast` + `test`; pack → `verify --strict-warnings` + `test:spec` + `test:client:whole` (+ `test:page` for UI); build/vendor/lock/unknown → `verify --strict-warnings` + `test:spec` + `test:checks` + `test:client:whole` (`pnpm verify:ci` opts in to the full coverage+mutants+DOM matrix); CI owns the full matrix.
- **closeout** — `pnpm verify:closeout` (`tools/dev/verify-closeout.ts`, backed by `lane-router.ts` + `closeout-receipt.ts`) scopes local closeout to changed paths (`pack` runs `verify --strict-warnings` + `test:spec` + `test:e2e`, avoiding duplicate `test:entry` tarball install; `--full` runs `verify --strict-warnings` + `test`).
- **install** — the full tarball install gate is `pack-install` in `pnpm verify`;
  the test suite's own entry lane is described in [tests/README](../../tests/README.md).

## Isolation contract

- `DSH_HOME` is `<repo>/runtime/harness-home` (or the disposable
  `runtime/workspaces/e2e-sandbox/home` in `--e2e` mode / probes).
- Global `~/.dsh` is **read-only**: no profile/plugin/credential writes and no
  symlinks into it.
- The global GUI at `3080` is out of bounds: never start, stop, rebind, or
  reconfigure it. Dev servers use a non-3080 port.
- No global `dsh plugin add`, `pnpm add -g`, or edits to the global install.
- A global change requires explicit user authorization.
- Measure it with `pnpm verify` (`dev-isolation` gate). Full guide:
  [docs/engineering/dev-environment.md](../../docs/engineering/dev-environment.md).

## Dev/product parity

Dev installs the pack the way a user does (`dsh plugin add`), but six mechanism
points are deliberately different. **A difference outside this table is a defect,
not a preference**: the `dev-parity` gate keeps the table present and checks that
the documents still describe the product path first.

| # | Mechanism | Dev | Product | Allowed? | Evidence |
|---|---|---|---|---|---|
| P1 | run-local `bin/bsim` resolution | `BSIM_PACK`, then the pack installed under `DSH_HOME` whose version the case records, then the `bsim` on `PATH` | the same order (no checkout branch) | yes — a moved run resolves the pack its record names; both resolvers must pick the **same** branch | `tests/cli/resolver.e2e.ts`; `bsim --which` |
| P2 | install shape | `link:./packages/bizsim-pack` for edit-and-reload | `name@version` from a registry, or a tarball | **no** for release claims — a linked install exposes the checkout (including its `node_modules`); the tarball ships only `files` | `pack-artifact` + `pack-install` gates; `docs/engineering/plugin-authoring.md` |
| P3 | runtime and home | vendored tree: built `<dsh>/lib/bin.js` when present, tsx source fallback, or installed `dsh` via `--dsh-bin` when the vendor Web build is absent, under `runtime/harness-home` | installed `dsh`, the user's own `DSH_HOME` | yes — isolation requires it (63) | `dev-isolation` gate; `tools/dev/env.sh` |
| P4 | rebuild | `rm -rf runtime/harness-home/profiles/<p>` | `dsh plugin add/remove` then restart | yes — but the incremental path is what users hit, so `profile-smoke` exercises it | `checks/release/profile-smoke.ts` |
| P5 | `bsim setup --dsh` | an explicit wrapper path | the `dsh` on `PATH` | yes — CI has no installed CLI | `checks/release/profile-smoke.ts` |
| P6 | overlays | `tools/dev/overlays/*.yml` (`--overlays`) and upstream `inspector-profile/cordis.patch.yml` (`--inspector`, plaintext `captureFetch: true`) passed with `--patch`; `gui.sh` blocks cross-mode reuse | none | yes — a green run **with an overlay or `--inspector`** is not a product result; re-collect it without one | `docs/engineering/repo-hygiene.md` |

Two rules follow from the table:

- **A dev-green claim names the branch it exercised.** `bsim --which` prints
  `bsim: branch=<BSIM_PACK|INSTALLED_PACK|PATH|DIRECT> [recorded=<name@version>] cli=<abs path>`; quote it
  with the claim.
- **A pre-existing run keeps its resolver.** `bsim init` writes `bin/bsim` once,
  and the run's behaviour digest pins it. `--which` answers for runs created after
  2026-11-02; an older run can still be pointed with `BSIM_PACK`.

## Vendor full build (Web/preview)

```sh
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore
bash tools/dev/vendor-build.sh
CI=true pnpm --pm-on-fail=ignore --dir vendor/dsh --filter @deepseek-ai/dsh-web-frontend run build
```

`CI=true` makes the vendored root postinstall skip lefthook; the submodule's
`core.worktree` config is incompatible with worktree-local hooks. `vendor-build.sh`
uses the vendored `tsdown 0.22.2` to avoid root `tsdown 0.22.14` rolldown errors
(`Missing field code` on `ui-sidebar-documentpreview` / `ui-sidebar-terminal` /
`inspector`) and build all host/client artifacts cleanly. If you want to skip
the local Web build on a fresh clone, launch with an installed DSH (`--dsh-bin dsh`);
the page then comes from that installation, not from `vendor/dsh`.

Do **not** copy `<dsh>/lib/client.js` from the global DSH install:
`docs/engineering/dev-environment.md` lists that as interference. If a Web build is
required, fix the vendored toolchain or get explicit authorization to relax the
isolation contract first. A dev home that already has a built
`vendor/dsh/apps/web/dist` can still run the Web GUI and the CDP page probe.
