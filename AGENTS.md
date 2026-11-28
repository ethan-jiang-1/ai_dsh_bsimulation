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
| you are about to claim a face is done or close a change | [evaluation.md](docs/engineering/evaluation.md) — five faces, minimum checks, evidence classes |
| you are publishing or changing the delivery (profile, install, data, lifecycle) | [distribution/contract.md](docs/distribution/contract.md) — six axes and the supported lifecycle |
| you are changing the package form (bundle/preset/skill/client) | [pack-conformance.md](docs/distribution/pack-conformance.md) — the plugin-publish contract |
| a product term is ambiguous, or you are naming an artifact | [CONTEXT-MAP.md](CONTEXT-MAP.md) + [docs/glossary.md](docs/glossary.md) |
| you need architecture, code maps, or where a fact lives | [docs/README.md](docs/README.md) |
| you are capturing, qualifying, landing, or closing a `_backlog` card | [_backlog/AGENTS.md](_backlog/AGENTS.md) — five gates, three tracks, commands |
| you are opening, applying, or archiving an OpenSpec change | [openspec/AGENTS.md](openspec/AGENTS.md) — change lifecycle, closeout, archive rules; artifact shapes: `openspec/schemas/bizsim/templates/` |
| you are deciding the change set for a ready card | [issues-to-openspec](openspec/methods/issues-to-openspec.md) — capability, cardinality, intent carry |
| you are diagnosing, reproducing, or landing a bug | [bug-fix](openspec/methods/bug-fix.md) — diagnosis ladder, causal claim, repair scope, stop conditions |
| you are about to edit code, tests, or docs; or choosing evidence | [dev-loop](docs/engineering/dev-loop.md); lanes + change-class table: [testing.md](docs/engineering/testing.md) |
| you are starting the **dev** Web GUI | [dev-environment](docs/engineering/dev-environment.md#start-the-isolated-dev-gui) — dev wrapper over the normal profile → plugin add → launch order, inside the isolated home |
| you are running the product | driving a run: [run-playbook](docs/distribution/run-playbook.md); installing/starting it: [README#install](README.md#install-in-five-minutes) + [standalone](docs/distribution/standalone.md). Inside one case, the run manual `scaffold/AGENTS.md` is the router, not a run guide |

The chain is a budget: reach a narrow, task-specific diff without reading every design doc.

## Layout

```text
vendor/dsh/                  pinned DSH submodule (gitlink; init before use)
packages/bizsim-pack/        the only publish unit: presets/skills/run scaffold/bsim/client
_dist/                      generated handoff: tarball (ignored) + tracked 安装手册.md
tools/                       面：operate：dev（run）/ backlog / openspec / build / evidence / release act 半
runtime/                     gitignored dev DSH home and smoke residue
runs/                        this repo's gitignored dev run set (a workspace)
checks/                      面：judge：verify / gates / quality / mutants / release 裁决半；test 与 report 是管道件
probes/                      面：show：cdp / e2e / session / analyze；dom-replay 是 CI judge 例外
tests/                       keyless tests
snapshots/                   tracked observation fixtures (page, session log, assembled surface)
docs/                        architecture / distribution / engineering / reference + glossary.md
_backlog/                    intent: issues / bugs / research; manual `_backlog/AGENTS.md`
openspec/                    contract: specs / changes / methods / triggers; manual `openspec/AGENTS.md`
```
No `notes/` lifecycle directory. No `_backlog/plans/`. A change's design
reasoning lives in `openspec/changes/<id>/design.md`; cross-change decisions
get one line in [decisions.md](docs/reference/decisions.md). A maintenance surface（面）is declared, not inferred from a directory name: [surfaces](docs/engineering/surfaces.md).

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
  [issues-to-openspec](openspec/methods/issues-to-openspec.md).
## Commands
```sh
git submodule update --init --recursive  # fetch pinned vendor/dsh
pnpm install                 # install root + vendor workspace deps
source tools/dev/env.sh            # bash/zsh: DSH_HOME=runtime/harness-home; bare dsh intercepted
pnpm dsh --version           # source CLI; fresh Web: --dsh-bin; one-shot: tools/dev/headless.sh "…"
pnpm verify                  # full gates (auto-discovers PATH dsh if no vendor Web dist); verify:fast skips pack
pnpm --dir vendor/dsh install && bash tools/dev/vendor-build.sh  # once on fresh clone before pnpm test
pnpm test / test:spec        # every lane / the cheap lane (docs/engineering/testing.md)
pnpm openspec:check          # openspec validate + change/card shape
pnpm backlog:new issue|bug|research --slug <slug>   # scaffold a card
pnpm backlog:status          # live cards + next action
pnpm backlog:move <id> --status <state> [--review ...]
pnpm openspec:new <change> --issue <card>
pnpm openspec:archive <change> --issue <card> --close --review ...
pnpm bsim --help             # product CLI: setup/init/list/index/start/adopt/doctor/status/check/...
pnpm export-dist             # pack -> _dist/ tarball + 安装手册.md; pnpm handoff prints the four-tuple
pnpm dev:gui                 # dev Web surface: reuse-first, prints URL; never 3080
```
## Rules

- **Vendor is strictly read-only (iron law).** Never edit, write, patch, stage gitlink changes, or leave dirty/untracked files inside `vendor/dsh/` (record host gaps in `_backlog/issues/`). Enforced by `checks/gates/vendor.mjs` and `tools/dev/hooks/pre-commit`.
- **DSH-first.** Use preset / bundle / session / tools / client slots. Do not
  invent a parallel runtime. The delivery unit is a distribution, not a plugin:
  the host owns install, profile writes and launch; see
  [distribution/contract](docs/distribution/contract.md). If DSH lacks a carrier, record the gap in
  `_backlog/issues/` and use a public extension point.
- **Native launch order.** Start only as profile → install → launch
  (`dsh --profile bizsim`); `tools/dev/gui.sh` wraps it and never adds a fourth path.
- **Isolated dev home.** Run every agent/dev command with
  `DSH_HOME=runtime/harness-home` (source `tools/dev/env.sh`). Never write `~/.dsh`,
  never install/enable/disable global plugins, and never bind or reconfigure the
  `3080` GUI. The global home is read-only; a global change needs explicit user
  authorization. See [dev-environment](docs/engineering/dev-environment.md).
- **Portable by default.** Track a file only if a fresh clone needs it to build,
  test, review, or continue the work. `runtime/`, `runs/`, `.dsh/`, `.agents/`,
  `.pi/`, build output, logs, and observation evidence stay local. Assume a
  different OS, shell, Chrome path, and no `~/.dsh`; branch on the platform
  instead of hardcoding one. See
  [repo-hygiene](docs/engineering/repo-hygiene.md).
- **One handoff directory.** `_dist/` holds the generated tarball and the generated install manual; only `_dist/安装手册.md` may be tracked. See [release](docs/distribution/release.md).
- **One version, one tag.** `packages/bizsim-pack/package.json` is the canonical
  version; the root mirrors it; a release tag is the same string without `v`.
  `pnpm verify` rejects version drift, and a tagged version's artifact record must
  match the tag; `--at-head` refuses a non-HEAD tag; after release an ancestor passes. See [release](docs/distribution/release.md).
- **One state writer.** Product state is `<workspace>/runs/case-<slug>/state.json`,
  written only by `bsim`. The DSH session log is the execution event source, not
  business state. The Lead session is created on the project workspace and bound
  to the run; a cwd-is-run session is legacy.
- **One vocabulary.** Coined and retired words live in [docs/glossary.md](docs/glossary.md);
  the `terms` gate fails a live carrier that reintroduces a retired word. Do not coin a second name for the same object.
- **Bilingual UI copy.** Every client string ships in `zh` + `en` in the same change; owner [cockpit-copy](docs/architecture/cockpit-copy.md), detector `cockpit-client.spec.mjs`.
- **No notes layer.** Decisions: `openspec/changes/<id>/design.md` + one-line
  `docs/reference/decisions.md` entries. Cards graduate via the method; the change and the
  card archive together.
- **Product gate ≠ dev gate.** `bsim check` is a run gate; `pnpm verify` and `pnpm test` are repository gates.
- **Local gates are tiered.** Every commit → `pnpm verify:fast`; pre-push and CI → full. Install is `pack-install` in verify; tests do not re-run it.
- **A fix is a red→green change, not a state change.** `已落修` needs a re-runnable reverse mutation (`pnpm backlog:prove-red`); see [_backlog/AGENTS.md](_backlog/AGENTS.md).
- **A test file's name is its lane.** `.spec.mjs` / `.e2e.mjs` / `.entry.mjs`; `tests/checks/**/*.test.mjs` only (CHARTER §11).
- **Report only checks actually run.** Never claim a run or a model behavior
  from a static check. Status: [README](README.md#status).
