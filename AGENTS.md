# AGENTS.md — BizSim on DSH

DSH-native BizSim plugin: BP in; governed what-if simulation, expert panel, and decision brief out. **DSH is the skeleton.** Pinned `vendor/dsh` is host authority; BizSim is a domain pack.

## Entry chain

| When | Read |
|---|---|
| every task | this file — layout, commands, rules |
| start / open / show plugin (URL) | [dev-environment — Launch protocol](docs/engineering/dev-environment.md#launch-protocol-agents) |
| change behavior / accept change | [CHARTER.md](CHARTER.md) · [openspec/rejected](openspec/rejected/README.md) (`R-NNN`) |
| claim face done / close | [evaluation.md](docs/engineering/evaluation.md) |
| delivery / package form | [distribution/contract.md](docs/distribution/contract.md) + [pack-conformance.md](docs/distribution/pack-conformance.md) |
| ambiguous term / locate fact | [CONTEXT-MAP.md](CONTEXT-MAP.md) + [docs/glossary.md](docs/glossary.md) + [docs/README.md](docs/README.md) |
| backlog / OpenSpec / bug-fix | [_backlog/AGENTS.md](_backlog/AGENTS.md) · [openspec/AGENTS.md](openspec/AGENTS.md) · [CAPABILITIES](openspec/CAPABILITIES.md) · [issues-to-openspec](openspec/methods/issues-to-openspec.md) · [bug-fix](openspec/methods/bug-fix.md) |
| code / tests / dev GUI | [dev-loop](docs/engineering/dev-loop.md) · [code-discipline](docs/engineering/code-discipline.md) · [testing](docs/engineering/testing.md) · [dev-environment](docs/engineering/dev-environment.md#start-the-isolated-dev-gui) |
| run / install product | [run-playbook](docs/distribution/run-playbook.md) · [README#install](README.md#install-in-five-minutes) · [standalone](docs/distribution/standalone.md) (`scaffold/AGENTS.md`) |

## Layout & workflow

`vendor/dsh/` pinned submodule · `packages/bizsim-pack/` only publish unit · `_dist/` tarball + tracked `安装手册.md` · `tools/` · `checks/` · `probes/` · `tests/` · `snapshots/` · `docs/` · `_backlog/` · `openspec/` · `runtime/` (gitignored; root is not a workspace).
Tracked root is frozen ([registry](docs/engineering/repo-hygiene.md)); no `notes/`, `_backlog/plans/`, or parallel `docs/` ledger. `openspec/` is single four-quadrant authority; reasoning in `design.md`; surfaces in [surfaces](docs/engineering/surfaces.md).

```text
研究 → 定性/ready (`待落地`) → 落地 (system change + evidence) → 审查/验收 → 归档
```

Issue 推敲中→待落地→已结; bug 调查中→修就绪→已落修→已修; research 调研中→已定性. Ready card + `## Change map` → `openspec:new`; archive via `openspec:archive --issue --close --review`. Upstream: [_backlog/AGENTS.md](_backlog/AGENTS.md); downstream: [openspec/AGENTS.md](openspec/AGENTS.md).

## Work defaults

- **Backlog flow.** Unknown → research; settled → issue with `## OpenSpec 落点` + `## Change map`. One active change at a time. Group bugs by contract family with per-bug RED→GREEN.
- **Finish means archive.** Closeout archives change, issue/bug, carried cards; orphaned research uses `git mv`. "收口 / 告一段落" = sweep. Never ask to archive; pause only on method stops, `需要人`, or `protected` Approval.
- **Fast landing.** Targeted specs / `test:client:whole` + `verify:fast`; close via `verify:closeout` / `closeout -- --apply`; default 1 change. [dev-loop](docs/engineering/dev-loop.md#fast-landing-cadence).
- **Eval truth first.** Fix eval harness/oracle defects (Disease A) before tuning prompts/skills (Disease B); keyless runs never claim model behavior (`BLOCKED` if uncredentialed, [evaluation](docs/engineering/evaluation.md)).
- **Deep seams & dual-axis review.** Keep `src/lib/` acyclic and layered ([module-surface](tests/contracts/module-surface.spec.ts)); run fresh-context dual-axis review (`Spec` vs `Standards/Code Smells`) at closeout.

## Commands
```sh
nvm use # Node ^24.22.3 || >=26.13.1 (.nvmrc 24.23.0)
git submodule update --init --recursive
CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore # before root install (BUG-715)
pnpm install && pnpm bootstrap # setup + build + verify:fast
source tools/dev/env.sh # DSH_HOME=runtime/harness-home; hooks + dsh
pnpm vendor:build # fresh clone; before pnpm test/verify
pnpm build:pack # fresh clone; before pnpm verify
pnpm verify / verify:fast / verify:commit / verify:closeout / verify:ci / test / test:spec / test:docs / openspec:check / lint / dup / typecheck
bash tools/dev/run-silent.sh <label> <cmd...> # log runtime/logs/<label>.log
pnpm probe:eval -- --self-check / probe:escape-rate / probe:surface-audit / probe:trajectory / probe:dev-incident
pnpm backlog:status / backlog:new / backlog:move / openspec:rejected / openspec:new / openspec:archive / closeout
pnpm dev:gui / tools/dev/gui.sh --dsh-bin dsh / export-dist / handoff / bsim --help
pnpm runtime:status / runtime:clean -- --apply
```

## Rules

- **Vendor is strictly read-only (iron law).** Never edit, patch, fork, cherry-pick, stage gitlink drift, or dirty `vendor/dsh/` (host gaps → `_backlog/issues/`). Vendor changes/bumps require explicit human instruction via clean upstream sync (`checks/gates/vendor.ts` + pre-commit hook).
- **DSH-first & native launch order.** Use preset/bundle/session/tools/client slots (`tools/dev/gui.sh` wraps `vendor/dsh`); see [distribution/contract](docs/distribution/contract.md).
- **Isolated dev home.** Use `source tools/dev/env.sh` (`DSH_HOME=runtime/harness-home`). No `~/.dsh`, global `dsh plugin`, or port `3080` without user auth ([dev-environment](docs/engineering/dev-environment.md)). E2E: `runtime/workspaces/e2e-sandbox/`.
- **Zero approval cards.** Keep BizSim in workspace/isolated home ([CHARTER §17](CHARTER.md) · [policy](openspec/policies/zero-approval-runtime.md)); launch `bash tools/dev/gui.sh --json`, never `plugin_manager` ([dev-environment](docs/engineering/dev-environment.md#launch-protocol-agents)).
- **Portable by default.** Track fresh-clone needs only; local runtime; no OS/shell/Chrome hardcoding ([repo-hygiene](docs/engineering/repo-hygiene.md)).
- **One handoff, version, and tag.** Only `_dist/安装手册.md` tracked in `_dist/`. `packages/bizsim-pack/package.json` owns version (root mirrors; release tag omits `v`; `--at-head`). See [release](docs/distribution/release.md).
- **One state writer.** `bsim` owns `<workspace>/runs/case-<slug>/state.json`; Lead runs on bound project workspace.
- **One vocabulary & bilingual UI copy.** Terms in [docs/glossary.md](docs/glossary.md) (`terms` gate); client ships `zh` + `en` ([cockpit-copy](docs/architecture/cockpit-copy.md)).
- **One ledger.** Reasoning in `design.md`; rejected routes in [R-NNN](openspec/rejected/README.md).
- **Gates, tiers, and lanes.** `bsim check` is product-side; `pnpm verify`/`test` are repo-side (`lint:staged`+`verify:commit` per commit; `tools/dev/pre-push.ts` per push; CI runs `verify --strict-warnings`+`test`+`test:mutants`, locally `verify:ci`; `pack-install` in `verify`; `test:coverage` disabled in CI). Suffixes: `.spec.ts`/`.e2e.ts`/`.entry.ts`/`tests/checks/**/*.test.ts` (CHARTER §11). Bug `已落修` requires `backlog:prove-red`; new guards ship fault-injection tests; `export-dist` & `test:mutants --record-baseline` settle at release (`--strict-release`).
- **Report only checks actually run.** Never infer model behavior from static checks; status: [README](README.md#status).
