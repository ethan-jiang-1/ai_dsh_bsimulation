# AGENTS.md — BizSim on DSH

DSH-native BizSim plugin: a business plan (BP) goes in; a governed what-if
simulation, expert panel, and decision brief come out. **DSH is the skeleton.**
The pinned `vendor/dsh` submodule is the host authority; BizSim is a domain pack.

## Entry chain

Start here; load the next doc only when the task needs it:

| When | Read |
|---|---|
| every task starts here | this file — layout, commands, rules |
| you are about to change behavior or accept a change | [CHARTER.md](CHARTER.md) — invariants, owners, detectors |
| you are about to claim a face is done or close a change | [docs/evaluation.md](docs/evaluation.md) — five faces, minimum checks, evidence classes |
| you are publishing or changing the delivery (profile, install, data, lifecycle) | [docs/guides/68-distribution.md](docs/guides/68-distribution.md) — six axes and the supported lifecycle |
| you are changing the package form (bundle/preset/skill/client) | [docs/guides/67-dsh-pack-conformance.md](docs/guides/67-dsh-pack-conformance.md) — the plugin-publish contract |
| a product term is ambiguous, or you are naming an artifact | [CONTEXT-MAP.md](CONTEXT-MAP.md) + [docs/CONTEXT.md](docs/CONTEXT.md) |
| you need to locate a fact | [docs/00-index.md](docs/00-index.md) |
| you are capturing, qualifying, landing, or closing a `_backlog` card | [_backlog/AGENTS.md](_backlog/AGENTS.md) — five gates, three tracks, commands |
| you are opening, applying, or archiving an OpenSpec change | [openspec/AGENTS.md](openspec/AGENTS.md) — change lifecycle, closeout, archive rules; artifact shapes: `openspec/schemas/bizsim/templates/` |
| you are deciding the change set for a ready card | [issues-to-openspec](_backlog/methods/issues-to-openspec.md) — capability, cardinality, intent carry |
| you are diagnosing, reproducing, or landing a bug | [bug-fix](_backlog/methods/bug-fix.md) — diagnosis ladder, causal claim, repair scope, stop conditions |
| you are about to edit code, tests, or docs; or choosing evidence | [60-dev-loop](docs/guides/60-dev-loop.md); lanes + change-class table: [docs/testing.md](docs/testing.md) |
| you are starting the **dev** Web GUI | [guides/63](docs/guides/63-dev-environment.md#start-the-isolated-dev-gui) — dev wrapper over the normal profile → plugin add → launch order, inside the isolated home |
| you are running the product | driving a run: [61-run-playbook](docs/guides/61-run-playbook.md); installing/starting it: [README#install](README.md#install-in-five-minutes) + [66-standalone](docs/guides/66-standalone.md). Inside one case, the run manual `scaffold/AGENTS.md` is the router, not a run guide |

The chain is a budget: reach a narrow, task-specific diff without reading every design doc.

## Layout

```text
vendor/dsh/                  pinned DSH submodule (gitlink; init before use)
packages/bizsim-pack/        the only publish unit: presets/skills/run scaffold/bsim/client
_dist/                      generated handoff: tarball (ignored) + tracked 安装手册.md
dev/                         面：operate（run+act）：env.sh / gui.sh / headless.sh / vendor-build.sh / hooks / overlays
runtime/                     gitignored dev DSH home and smoke residue
runs/                        this repo's gitignored dev run set (a workspace)
checks/                      面：mixed（待拆）：judge（verify/gates/quality/mutants）+ show（audit）+ operate（backlog/openspec/build/evidence/release act 半）
probes/                      面：show：cdp / e2e / session；dom-replay 是 CI judge 例外；setup/preflight/report/session-log 是非面
tests/                       keyless tests
snapshots/                   tracked observation fixtures (page, session log, assembled surface)
docs/                        current contracts, design, guides
_backlog/                    intent: issues / bugs / research / methods / triggers; manual `_backlog/AGENTS.md`
openspec/                    contract: specs / changes / templates; manual `openspec/AGENTS.md`
```
No `notes/` lifecycle directory. No `_backlog/plans/`. A change's design
reasoning lives in `openspec/changes/<id>/design.md`; cross-change decisions
get one line in [docs/decisions.md](docs/decisions.md). A maintenance surface（面）is declared, not inferred from a directory name: [surface-contract](docs/surface-contract.md).

## Workflow

Intent lives in `_backlog`, the contract in `openspec`, delivery in code. Three
tracks share five gates; `ready` selects a carrier, it does not authorize.

**Landing is an outcome, not a gate.** 落地 = a verifiable system change + real-run evidence; cards, research, moves, archives are not. `待落地` means "ready".

```text
研究 → 定性/ready → 落地 → 审查/验收 → 归档
```

| Track | States | Carrier |
|---|---|---|
| issue | `推敲中 → 待落地 → 已结` (+`需要人`) | `## Change map` → OpenSpec change |
| bug | `调查中 → 修就绪 → 已落修 → 已修` (+`不修`/`需要人`) | fix change |
| research | `调研中 → 已定性`; archive by directory | produced cards |

- A ready card plus a decided `## Change map` goes to the method; `openspec:new`
  creates the change and links it. The card stays in its gate until archive; a
  direct user assignment may execute without a card, but a change names its card.
- Review is a guard, not a state: mechanical checks never skip; `protected`
  needs a human; docs/tooling may skip with a recorded reason.
- The card and its carrier archive in one closeout:
  `pnpm openspec:archive <change> --issue <card> --close --review ...`.
- Upstream [_backlog/AGENTS.md](_backlog/AGENTS.md); downstream
  [openspec/AGENTS.md](openspec/AGENTS.md); change set
  [issues-to-openspec](_backlog/methods/issues-to-openspec.md).
## Commands
```sh
git submodule update --init --recursive  # fetch pinned vendor/dsh
pnpm install                 # install root + vendor workspace deps
source dev/env.sh            # DSH_HOME=runtime/harness-home; bare dsh is intercepted
pnpm dsh --version           # source CLI; fresh Web: --dsh-bin; one-shot: dev/headless.sh "…"
pnpm verify                  # full gates, incl. pack-install; verify:fast skips pack
DSH_BIN="$(type -P dsh)" pnpm verify  # fresh clone without a vendor Web build
pnpm test / test:spec        # every lane / the cheap lane (docs/testing.md)
pnpm openspec:check          # openspec validate + change/card shape
pnpm backlog:new issue|bug|research --slug <slug>   # scaffold a card
pnpm backlog:status          # live cards + next action
pnpm backlog:move <id> --status <state> [--review ...]
pnpm openspec:new <change> --issue <card>
pnpm openspec:archive <change> --issue <card> --close --review ...
pnpm bsim --help             # product CLI: setup/init/list/index/start/adopt/doctor/status/check/...
pnpm export-dist             # pack -> _dist/ tarball + generated 安装手册.md
pnpm dev:gui                 # dev Web surface: reuse-first, prints URL; never 3080
```
## Rules

- **DSH-first.** Use preset / bundle / session / tools / client slots. Do not
  invent a parallel runtime. The delivery unit is a distribution, not a plugin:
  the host owns install, profile writes and launch; see
  [68-distribution](docs/guides/68-distribution.md). If DSH lacks a carrier, record the gap in
  `_backlog/issues/` and use a public extension point.
- **Native launch order.** Start only as profile → install → launch
  (`dsh --profile bizsim`); `dev/gui.sh` wraps it and never adds a fourth path.
- **Vendor is read-only.** `vendor/dsh` is a pinned submodule; do not edit it.
  First clone: `git submodule update --init --recursive`.
- **Isolated dev home.** Run every agent/dev command with
  `DSH_HOME=runtime/harness-home` (source `dev/env.sh`). Never write `~/.dsh`,
  never install/enable/disable global plugins, and never bind or reconfigure the
  `3080` GUI. The global home is read-only; a global change needs explicit user
  authorization. See [guides/63-dev-environment.md](docs/guides/63-dev-environment.md).
- **Portable by default.** Track a file only if a fresh clone needs it to build,
  test, review, or continue the work. `runtime/`, `runs/`, `.dsh/`, `.agents/`,
  `.pi/`, build output, logs, and observation evidence stay local. Assume a
  different OS, shell, Chrome path, and no `~/.dsh`; branch on the platform
  instead of hardcoding one. See
  [guides/64-repo-hygiene.md](docs/guides/64-repo-hygiene.md).
- **One handoff directory.** `_dist/` holds the generated tarball and the generated install manual; only `_dist/安装手册.md` may be tracked. See [65-release](docs/guides/65-release.md).
- **One version, one tag.** `packages/bizsim-pack/package.json` is the canonical
  version; the root mirrors it; a release tag is the same string without `v`.
  `pnpm verify` rejects version drift, and a tagged version's artifact record must
  match the tag; `--at-head` refuses a non-HEAD tag; after release an ancestor passes. See [65](docs/guides/65-release.md).
- **One state writer.** Product state is `<workspace>/runs/case-<slug>/state.json`,
  written only by `bsim`. The DSH session log is the execution event source, not
  business state. The Lead session is created on the project workspace and bound
  to the run; a cwd-is-run session is legacy.
- **One vocabulary.** Coined and retired words live in [docs/CONTEXT.md](docs/CONTEXT.md);
  the `terms` gate fails a live carrier that reintroduces a retired word. Do not coin a second name for the same object.
- **Bilingual UI copy.** Every client string ships in `zh` + `en` in the same change; owner [45-cockpit-copy](docs/design/45-cockpit-copy.md), detector `cockpit-client.spec.mjs`.
- **No notes layer.** Decisions: `openspec/changes/<id>/design.md` + one-line
  `docs/decisions.md` entries. Cards graduate via the method; the change and the
  card archive together.
- **Product gate ≠ dev gate.** `bsim check` is a run gate; `pnpm verify` and `pnpm test` are repository gates.
- **Local gates are tiered.** Every commit → `pnpm verify:fast`; pre-push and CI → full. Install is `pack-install` in verify; tests do not re-run it.
- **A fix is a red→green change, not a state change.** `已落修` needs a re-runnable reverse mutation (`pnpm backlog:prove-red`); see [_backlog/AGENTS.md](_backlog/AGENTS.md).
- **A test file's name is its lane.** `.spec.mjs` / `.e2e.mjs` / `.entry.mjs`; `tests/checks/*.test.mjs` only (CHARTER §11).
- **Report only checks actually run.** Never claim a run or a model behavior
  from a static check. Status: [README](README.md#status).
