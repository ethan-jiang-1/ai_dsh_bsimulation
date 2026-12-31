<div align="center">

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
    <img alt="BizSim on DSH" src="docs/assets/hero-light.svg" width="100%">
  </picture>

  <p><strong>Turn a business plan (BP) into governed evidence checks, deterministic math, an independent expert panel, and a traceable decision brief.</strong></p>

  <p>
    <a href="#install-in-five-minutes"><img src="https://img.shields.io/badge/DSH-%3E%3D0.3.0--rc.4%20%3C0.4.0--0-0f766e?style=flat-square" alt="DSH Compatibility"></a>
    <a href="#status"><img src="https://img.shields.io/badge/release-0.7.5-0284c7?style=flat-square" alt="Release 0.7.5"></a>
    <a href="https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/workflows/release-canary.yml"><img src="https://github.com/ethan-jiang-1/ai_dsh_bsimulation/actions/workflows/release-canary.yml/badge.svg" alt="CI Status"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-16a34a?style=flat-square" alt="MIT License"></a>
  </p>

  <p>
    <a href="README.md">中文</a> | <b>English</b>
    &nbsp;·&nbsp;
    <a href="#preview">Preview</a> ·
    <a href="#why-bizsim">Why BizSim</a> ·
    <a href="#how-it-works">How It Works</a> ·
    <a href="#install-in-five-minutes">Install</a> ·
    <a href="#status">Status</a> ·
    <a href="#working-on-this-repo">Development</a>
  </p>

</div>

> **Unofficial community project**: **BizSim** is an independently maintained overlay for DeepSeek Harness (**Overlay, not a fork**) — not reviewed, endorsed, or supported by DeepSeek. It runs inside your DSH instance, writes case artifacts strictly into your project folder, and leaves the business decision to you.

---

## Preview

All screenshots below were captured from the live Web UI using the bundled, redacted read-only specimen (`packages/bizsim-pack/specimens/cafe-payback/`, a neighborhood café expansion payback review):

<p align="center">
  <img src="docs/assets/readme-decision-brief.png" alt="Full-width Decision Desk showing verdict, evidence coverage bar, and read-only sensitivity controls" width="100%">
</p>

- **① Verification strip & stage rail**: Separates deterministic calculation, evidence coverage, blind review, and human sign-off receipts instead of hiding uncertainty inside prose.
- **② Verdict & reliability bar**: Surfaces a conditional verdict, reopen trigger, owner, clock, and exact usable / conditional / missing evidence proportions.
- **③ Key driver & read-only sensitivity lab**: Highlights the variable most likely to flip the call (`B-02` daily cups) with in-memory sensitivity controls that never mutate case files.

| Executive Intake Desk (unified new session) | Cases Hub (Master-Detail preview) | Right-sidebar Process & dissent view |
|---|---|---|
| ![Executive Intake Desk](docs/assets/readme-first-screen.png) | ![Cases Hub](docs/assets/readme-cases-hub.png) | ![Process cockpit view](docs/assets/readme-process-cockpit.png) |
| Import a multi-file folder, start from an idea, or inspect the built-in café specimen with zero setup. | Browse cases grouped by project workspace with instant read-only Brief previews and drift alerts. | Track every stage from framing to close while preserving independent CFO, CMO, and Ops dissent. |

## Why BizSim?

One-shot chat replies tend to echo a plan's optimistic storyline and mix guesses, mental math, and facts. **BizSim** turns business-plan review into a governed, auditable, human-owned workflow:

| Dimension | Ad-hoc Cloud AI Chat | Unstructured Multi-Agent | **BizSim** |
|---|---|---|---|
| **Assumptions & math** | Narrative summary; mental math drifts | Agents echo unchecked estimates | **`Basis` ledger (`B-*`/`SRC-*`) + deterministic `bsim calc`** |
| **Critique & dissent** | Single context agrees with the prompt | Often averages views into consensus | **Role-isolated tool faces; panel dissent preserved verbatim** |
| **Decision ownership** | Blurs advice with a final call | No enforced human checkpoints | **Explicit `H0 / H1 / H2` checkpoints stay human-owned** |
| **Data & privacy** | Scattered across cloud chat logs | External databases or services | **Local `<project>/runs/case-<slug>/`; kept on uninstall** |
| **State integrity** | No canonical state record | Concurrent edits corrupt context | **`bsim` is the sole `state.json` writer; cockpit is read-only** |
| **Dependencies & friction** | SaaS lock-in | Extra runtimes or approval prompts | **Zero third-party runtime npm deps; zero approval cards by design** |

## How It Works

```mermaid
flowchart LR
  BP["BP / Idea"] --> H0["H0 Frame & Goal"]
  H0 --> Basis["Simulation Basis<br/>B-* / SRC-*"]
  Basis --> Calc["Deterministic Math & Scenarios<br/>bsim calc"]
  Calc --> Panel["Independent Panel & Red Team<br/>dissent preserved"]
  Panel --> PEV["Independent PEV<br/>validator"]
  PEV --> H12["Human H1 / H2 Calls"]
  H12 --> Final["Decision Brief<br/>deliverables/FINAL.md"]
```

| Role | Responsibility | Isolation boundary (cannot) |
|---|---|---|
| `lead` | Intake, coordination, synthesis, `present` delivery | Decide the business or self-validate |
| `analyst` | Single domain lens (market, finance, or ops) & evidence | Search the live web directly or write FINAL |
| `critic` | Red-team failure modes, evidence quality, kill criteria | Ask the user directly or delegate |
| `panelist` | One independent structured verdict and countercase | See peer verdicts or ask the user |
| `validator` | Independent PEV-A / PEV-C verification | Edit upstream artifacts or replace human calls |

## Core Capabilities

- **Zero-friction intake desk**: Drop a Word / PDF / PPT / MD / TXT plan, import a multi-file folder, structure a rough idea through guided questions, or explore the bundled café specimen read-only.
- **Deterministic math & fail-closed checks**: Core unit economics and sensitivities run through `bsim calc`; missing inputs, unchecked claims, or tampered state surface visibly instead of passing silently.
- **Read-only Decision Desk & sandboxes**: The right-sidebar **BizSim** cockpit hosts Brief / Process / Run settings, while the full-width Decision Desk presents coverage bars, key drivers, panel spectrum views, and draft-only what-if controls.
- **Project-owned artifacts**: BizSim creates only `runs/case-<slug>/` inside your project folder — no separate runtime, no background database, and no hidden copy of your files.

## Install in five minutes

> **In this checkout:** run `source tools/dev/env.sh` first; the commands below are the recipient path. See [dev-environment](docs/engineering/dev-environment.md).

Needs: DSH `>=0.3.0-rc.4 <0.4.0-0`, Node `^24.22.3 || >=26.13.1`, and pnpm. A model credential is for running a simulation, not install (configure it in DSH Settings or the environment); this is a DSH plugin, not a separate app or runtime.

A **BP** is your business plan; **H0/H1/H2** are the goal, route, and adoption checkpoints; a **governed run** has stages and evidence.

Create the dedicated DSH profile once; if `bizsim` already exists, skip step 1 (`--from-default-profile` is a destructive rebuild that discards the profile's configuration override):

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # 1) once; skip if it exists
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-0.7.5.tgz   # 2) local tarball
dsh --profile bizsim --port 3132   # 3) start; keep explicit --port (dsh default: 3080)
```

> **Install guardrails**:
> - Use the tarball you received (or `_dist/` after `pnpm export-dist` from a handoff commit). The **Plugins** page (before BizSim hides it on restart) accepts the same path.
> - After a CLI install, **restart the profile** and hard-refresh your browser (`Cmd/Ctrl + Shift + R`).
> - The pack is **not on npm yet**; the local tarball is the only current install path. `0.7.5` is the current cut for DSH `0.3.0-rc.4`; tagged releases are immutable and never re-cut in place.
> - In a source checkout, `pnpm handoff` verifies the four handoff values (commit, tarball, SHA-256, host range).

`dsh plugin add` may warn about peer dependencies; DSH supplies them in-box. A fresh DSH home inherits missing credential references from `~/.dsh` (or `$BSIM_CREDENTIALS_HOME`) once into `$DSH_HOME/.credentials.yaml` (`0600`); set `BSIM_INHERIT_CREDENTIALS=0` to disable inheritance.

**Installed signs**: Start page/right sidebar has **BizSim** cockpit tab (`Brief`/`简报`, `Process`/`过程`, and `Run settings`/`推演设置` segments), left sidebar has **Cases** (`案件`), and a session has the **Decision** (`决策`) view; a run's session shows the BizSim Lead role with no `did not activate` on stderr. (The **Plugins** sidebar item is hidden by default via `ui-plugin-manager: disabled: true`; set `disabled: false` in `<profile>/cordis.patch.yml` to restore it.)

Verify the registered rows (note: dump confirms composition, while startup confirms activation):

```sh
dsh --profile bizsim --dump-config
```

## First simulation & output layout

1. Start a **new session** in your project workspace (not its `runs/` directory).
2. Paste or attach the BP and decision question; pick quick review, stress test, or decision review.
3. Answer **H0** (question and goal), then wait for the Basis and scenarios.
4. Review the panel and evidence, then answer **H1** (route) and **H2** (adopt / revise / reject).
5. Read `deliverables/FINAL.md`, confirm, then `present` and `publish`.

You can also initialize a run from the CLI (`bsim` is not on `PATH`):

```sh
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review --question "East-China DC: build now or phase it?"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" list --workspace ~/projects/acme
```

All outputs stay inside your project folder:

```text
<project>/runs/case-<slug>/
  state.json             machine state, written only by bsim
  RUN_RECORD.md          write-once identity
  input/                 the BP and its provenance
  basis/                 B-* assumptions and SRC-* sources
  scenarios/             driver tree and scenarios
  panel/                 rubric, verdicts, dissent
  deliverables/FINAL.md  the decision brief
```

`bsim uninstall` removes the deployment record and `dsh plugin remove` removes the package; neither deletes your runs. To customize industry profiles, formulas, checks, or methods, see [customization-architecture](docs/engineering/customization-architecture.md).

## Common problems

`bsim` below refers to `node .../scripts/bsim/cli.mjs` above; it is not on `PATH`.

| Symptom | Fix |
|---|---|
| `bsim: command not found` | Use the `node .../scripts/bsim/cli.mjs` path above. |
| No BizSim Lead on the page | Start a new session in the project workspace; check `preset-lead` in `--dump-config`, restart the profile, and hard-refresh (Web surface only). |
| The first page is not my project | Open **Cases** and choose your project folder. |
| `no workspace resolved` | Name it to an entrance that accepts it: `bsim start --workspace <dir>`, `BSIM_WORKSPACE=<dir>`, or `bsim setup --workspace <dir>`. `bsim status` is run-local and takes no flags. |
| `workspace ... is inside the DSH home` | Choose a project outside `$DSH_HOME`. |

The full troubleshooting table, upgrade, uninstall, security, and limits live in the [Chinese install manual](_dist/安装手册.md).

## Status

<!-- release-status:start -->
`0.7.5` is the tagged release; `0.7.4` was the previous release.
<!-- release-status:end -->

- **Delivery**: Installs from the local tarball (`dsh-bizsim-pack-0.7.5.tgz`) or the in-app **Plugins** page; npm and `market-index.json` publication are pending. Web surface only.
- **Verification**: Release handoff is guarded by `pnpm handoff` and `page-evidence.json` bound to pinned host `0.3.0-rc.4`; live model turns remain controlled observations, and a full human end-to-end L4 walkthrough remains a release gate. See [evaluation](docs/engineering/evaluation.md) and [release](docs/distribution/release.md).
- **Non-goals & limits**: No forecast, no automatic decision, no Monte Carlo, no audit / legal / tax opinion; no Desktop app, no second launcher, no second installer, no second updater.

## Working on this repo

<details>
<summary><b>Contributor workflow & docs map (expand)</b></summary>

[AGENTS.md](AGENTS.md) is the agent entry; [dev-loop](docs/engineering/dev-loop.md) is the human dev loop; [docs/README.md](docs/README.md) is the architecture backbone.

- **Fresh clone**: `pnpm bootstrap` inits the pinned submodule, installs `vendor/dsh` before the root workspace, builds, and finishes with `verify:fast`. If it stops, run `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore` (BUG-715) before `pnpm install`.
- **Isolated dev home**: Run `source tools/dev/env.sh` (`runtime/harness-home` and a non-`3080` port); see [dev-environment](docs/engineering/dev-environment.md) and [local-only-material](docs/engineering/repo-hygiene.md#local-only-material).

| Entry | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) · [CHARTER.md](CHARTER.md) | Repo rules router and invariant index |
| [docs/README.md](docs/README.md) | Architecture, distribution, engineering, and reference index |
| [packages/bizsim-pack/README.md](packages/bizsim-pack/README.md) | Self-contained install contract & known limitations |
| [_dist/安装手册.md](_dist/安装手册.md) | Generated install manual with SHA-256 & baseline trace |
| [docs/distribution/contract.md](docs/distribution/contract.md) | Six-axis delivery contract |

</details>

---

**Acknowledgements & License**: Built on [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · Released under the [MIT License](LICENSE).
