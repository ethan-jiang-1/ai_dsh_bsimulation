# AGENTS.md — BizSim on DSH

DSH-native BizSim plugin: a BP goes in; a governed what-if simulation, expert panel, and decision brief come out. **DSH is the skeleton.** The pinned `vendor/dsh` submodule is the host authority; BizSim is a domain pack.

## Entry chain

| When | Read |
|---|---|
| every task | this file — layout, commands, rules |
| start / open / show the plugin (wants a URL) | [dev-environment — Launch protocol (agents)](docs/engineering/dev-environment.md#launch-protocol-agents) |
| about to change behavior or accept a change | [CHARTER.md](CHARTER.md) — invariants, owners, detectors · [openspec/rejected](openspec/rejected/README.md) — forbidden routes (`R-NNN`) |
| about to claim a face done or close | [evaluation.md](docs/engineering/evaluation.md) — evaluation faces, minimum checks, evidence classes |
| publishing or changing delivery / package form | [distribution/contract.md](docs/distribution/contract.md) + [pack-conformance.md](docs/distribution/pack-conformance.md) |
| ambiguous product term or locating a fact | [CONTEXT-MAP.md](CONTEXT-MAP.md) + [docs/glossary.md](docs/glossary.md) + [docs/README.md](docs/README.md) |
| backlog / OpenSpec / change set / bug-fix | [_backlog/AGENTS.md](_backlog/AGENTS.md) · [openspec/AGENTS.md](openspec/AGENTS.md) · [CAPABILITIES](openspec/CAPABILITIES.md) · [issues-to-openspec](openspec/methods/issues-to-openspec.md) · [bug-fix](openspec/methods/bug-fix.md) |
| editing code, choosing tests, or dev GUI | [dev-loop](docs/engineering/dev-loop.md) · [code-discipline](docs/engineering/code-discipline.md) · [testing](docs/engineering/testing.md) · [dev-environment](docs/engineering/dev-environment.md#start-the-isolated-dev-gui) |
| running or installing the product | [run-playbook](docs/distribution/run-playbook.md) · [README#install](README.md#install-in-five-minutes) · [standalone](docs/distribution/standalone.md) (inside one case: `scaffold/AGENTS.md`) |

## Layout & workflow

`vendor/dsh/` pinned submodule · `packages/bizsim-pack/` only publish unit (presets/skills/scaffold/bsim/client) · `_dist/` tarball + tracked `安装手册.md` · `tools/` (operate) · `checks/` (judge) · `probes/` (show) · `tests/` · `snapshots/` · `docs/` · `_backlog/` (intent) · `openspec/` (contract) · `runtime/` (gitignored dev home; the repo root is not a workspace).
The tracked root is frozen: a new top-level entry needs a human decision ([registry](docs/engineering/repo-hygiene.md)). No `notes/`, `_backlog/plans/`, or parallel `docs/` decision ledger. `openspec/` is the single four-quadrant authority (`specs/`, `rejected/`, `triggers.md`, `policies/`); single-change reasoning lives in `openspec/changes/<id>/design.md`, and surfaces are declared in [surfaces](docs/engineering/surfaces.md).

```text
研究 → 定性/ready (`待落地`) → 落地 (system change + evidence) → 审查/验收 → 归档
```

Tracks: `issue` (`推敲中 → 待落地 → 已结`), `bug` (`调查中 → 修就绪 → 已落修 → 已修`), `research` (`调研中 → 已定性`). Ready card + decided `## Change map` → `openspec:new`; archive together (`openspec:archive <change> --issue <card> --close --review ...`). Landing is an outcome, not a gate. Upstream: [_backlog/AGENTS.md](_backlog/AGENTS.md); downstream: [openspec/AGENTS.md](openspec/AGENTS.md).

## Commands
```sh
nvm use                            # Node ^24.22.3 || >=26.13.1 (.nvmrc pins 24.23.0)
git submodule update --init --recursive
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore   # before the root install (BUG-715)
pnpm install
pnpm bootstrap                    # runs sequence above + build + verify:fast
source tools/dev/env.sh            # DSH_HOME=runtime/harness-home; hooks + bare dsh
pnpm vendor:build                  # once on fresh clone; before pnpm test/verify
pnpm build:pack                    # once on fresh clone; before pnpm verify
pnpm verify / verify:fast / verify:commit / verify:ci / test / test:spec / test:docs / openspec:check / lint / dup / typecheck
bash tools/dev/run-silent.sh <label> <cmd...>   # 1-line pass; tail<=40 stderr; log runtime/logs/<label>.log
pnpm probe:eval -- --self-check / probe:escape-rate / probe:surface-audit / probe:trajectory / probe:dev-incident
pnpm backlog:status / backlog:new / backlog:move / openspec:rejected / openspec:new / openspec:archive
pnpm dev:gui / tools/dev/gui.sh --dsh-bin dsh / export-dist / handoff / bsim --help
pnpm runtime:status / runtime:clean -- --apply   # inventory/prune runtime/ per repo-hygiene slots
```

## Rules

- **Vendor is strictly read-only (iron law).** Never edit, patch, fork, cherry-pick, stage gitlink drift, or leave dirty/untracked files in `vendor/dsh/` (record host gaps in `_backlog/issues/`). Any adjustment to `vendor/dsh/` (including version/commit bumps) is permitted **only** upon an explicit, deterministic human instruction, and **only** via clean upstream sync (enforced by `checks/gates/vendor.ts` + pre-commit hook).
- **DSH-first & native launch order.** Use preset/bundle/session/tools/client slots (`vendor/dsh` owns the install/profile/launch order, wrapped by `tools/dev/gui.sh`); see [distribution/contract](docs/distribution/contract.md).
- **Isolated dev home.** Run with `source tools/dev/env.sh` (`DSH_HOME=runtime/harness-home`). Never write `~/.dsh`, run global `dsh plugin` installs, or bind port `3080` without explicit user authorization ([dev-environment](docs/engineering/dev-environment.md)). E2E sandbox: `runtime/workspaces/e2e-sandbox/`.
- **Zero approval cards, launch through runtime.** BizSim-driven steps stay inside the bound workspace and isolated home so no host approval card reaches the user ([CHARTER §17](CHARTER.md) · [policy](openspec/policies/zero-approval-runtime.md)); launch/restart never calls `plugin_manager` — read `runtime/gui.state`/profile files or `bash tools/dev/gui.sh --json` ([dev-environment](docs/engineering/dev-environment.md#launch-protocol-agents)). Extreme host situations ask in conversation (bilingual, named, recorded, metabolized), never as designed escalation.
- **Portable by default.** Track only fresh-clone build/test/review needs; keep `runtime/`, a workspace's `runs/`, `.dsh/`, `.agents/`, `.pi/`, logs, and evidence local; never hardcode one OS/shell/Chrome path ([repo-hygiene](docs/engineering/repo-hygiene.md)).
- **One handoff, version, and tag.** Only `_dist/安装手册.md` tracked in `_dist/`. `packages/bizsim-pack/package.json` owns version (root mirrors it; release tag omits `v`; `--at-head` required at release). See [release](docs/distribution/release.md).
- **One state writer.** `bsim` owns `<workspace>/runs/case-<slug>/state.json`; Lead runs on the project workspace bound to the run.
- **One vocabulary & bilingual UI copy.** Coined/retired words live in [docs/glossary.md](docs/glossary.md) (`terms` gate). Client strings ship `zh` + `en` together ([cockpit-copy](docs/architecture/cockpit-copy.md)).
- **No notes layer or second decision ledger.** Single-change reasoning lives in `openspec/changes/<id>/design.md`; durable rejected routes and forbidden seams live in [openspec/rejected/](openspec/rejected/README.md) (`R-NNN`, `rejected` gate). Never duplicate `openspec/specs/` or revive `docs/` decision ledgers.
- **Gates, tiers, and lanes.** `bsim check` is product-side; `pnpm verify` / `pnpm test` are repo-side (`lint:staged` + `verify:commit` per commit; path-scoped `tools/dev/pre-push.ts` fast proof per push; CI runs full `verify --strict-warnings` + `test:coverage` + `test:mutants`, or locally via `pnpm verify:ci`; `pack-install` in `verify`). Test lanes by suffix: `.spec.ts` / `.e2e.ts` / `.entry.ts` / `tests/checks/**/*.test.ts` (CHARTER §11). Bug `已落修` requires `pnpm backlog:prove-red`. New defensive `catch`/guard branches must ship with fault-injection tests (or remove dead alternatives); `pnpm export-dist` and `pnpm test:mutants --record-baseline` settle at release/tag/handoff (`--strict-release`).
- **Report only checks actually run.** Never infer model behavior from static checks; status: [README](README.md#status).
