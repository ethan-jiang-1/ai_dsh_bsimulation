# Glossary

> Read when: a product term is ambiguous or you are naming a new artifact.

Terms owned by this repository. DSH host terms live in `vendor/dsh`; governance
terms live in `openspec/config.yaml` and `_backlog/methods/`. The ledger at the
end is the single home for words this repo coined or retired; a term that is not
in it is a host term or a mistake.

## Distribution vocabulary (发行版词汇)

These are the words the delivery is described in. They are defined once here and
used by [68-distribution](guides/68-distribution.md); do not coin a variant.

| Term | English | Definition | Carrier |
|---|---|---|---|
| 发行版 | distribution | the delivered Harness composition: bundle + profile + runtime source + app surface + home policy + lifecycle | [68](guides/68-distribution.md) |
| 发行方 | distributor | the party that ships that distribution; for this repo, the pack maintainers | [68](guides/68-distribution.md) |
| 六轴 | six axes | the six owned decisions above; a checklist, not an object model | [68](guides/68-distribution.md) |
| 存储通道 | storage channel | the five mechanisms a fact can live in (content, session history, state, derived, client); a view, not a category per dataset | [26](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/architecture.md), [80](design/80-case-data.md) |
| 资产 owner | asset owner | who owns a fact's lifecycle: bundle content, user project, plugin state, runtime settings; a view, not an object model | [80](design/80-case-data.md) |
| 数据卡 | data card | one row per persistent fact with owner, authority, source, mechanism/path, scope/key, readers, writers, rebuildability and retention | [80](design/80-case-data.md) |
| 发布物 | release artifact | one downloadable artifact (tarball, wheel, installer); not the distribution | [65](guides/65-release.md) |
| 部署 | deployment | one installed instance: a Harness home + a named profile + a workspace | [66](guides/66-standalone.md) |
| 独立部署 | standalone | a deployment that uses its own Harness home and profile, from a copied pack or tarball; not a second runtime | [66](guides/66-standalone.md) |
| 推演包 | run bundle | one case: `state.json` plus artifacts under `runs/case-<slug>/` | [10](design/10-architecture.md) |
| 推演集 | run set | the `runs/` directory inside a workspace: a collection and a derived index, never a state holder | [10](design/10-architecture.md) |

## Domain terms

| Term | English | Definition | Carrier | Avoid |
|---|---|---|---|---|
| 商业推演 | Business Simulation | What-if reasoning over a BP, not a forecast | product capability | prediction, simulator engine |
| 工作区 | Workspace | The user's project directory; the product creates only `runs/` in it | `<workspace>/` (user-owned) | case root, data root |
| 推演集 | Run Set | The `runs/` directory inside a workspace: a collection and a derived index, never a state holder | `<workspace>/runs/` | workspace |
| 推演包 | Run Bundle | One business question's simulation instance: state plus artifacts | `<workspace>/runs/case-<slug>/` | workspace, project folder |
| 推演依据 | Simulation Basis | Declared-use ledger of BP claims, numbers, assumptions, gaps | `basis/BASIS.md` + `basis.json` | evidence source, truth source |
| 依据条目 | Basis Item (B-*) | One row: role, value, materiality, use_mode, status, revisit route | `basis/BASIS.md` | fact, assumption |
| 证据缺口 | Evidence Gap | A missing input that blocks or conditions a conclusion | B-* `status: missing` | guess, default |
| 有界假设 | Bounded Assumption | A human-authorized conditional posture with a revisit route | B-* / decisions | confirmed fact |
| 推演情景 | Scenario (S-*) | Driver values + outputs + sensitivity + trigger + human owner | `scenarios/SCENARIOS.md` | forecast, story |
| 决策判断条目 | Decision ID (D-*) | A traceable judgment with evidence, confidence, impact, review status | `assessment/DECISIONS.md` | raw evidence |
| 专家评审团 | Expert Panel | 3–5 independent expert lenses; structured verdicts; no averaging | `panel/` | roundtable, vote |
| 红队 | Red Team | Adversarial failure modes and kill criteria | `work/red-team.md` | second critic |
| 候选方案 | Candidate (C-*) | A comparable, verifiable plan proposal | `candidates/C*/PLAN.md` | final plan |
| PEV | Planner / Executor / Validator | Bounded validation lanes; PEV-A assessment, PEV-C candidate | `pev/` | business execution |
| 决策简报 | Decision Brief (FINAL) | Sole terminal deliverable | `deliverables/FINAL.md` | report, assessment |
| 推演轮次 | Iteration | One material cycle in a run | `state.json#iteration` | chat turn |
| 人类决策 | Human Decision | Business choice or adoption, recorded append-only | `decisions/DECISIONS.md` | agent conclusion |
| 硬停止 | Hard Stop | A protected invariant is invalid or uncertain | `bsim` status / issue | ordinary uncertainty |
| 智能体包 | Agent Pack | The installed pack identity (name, version, full/behavior/assets digest) a run was created under; a same-schema drift needs `bsim accept-pack` | `state.json#agent_pack` + `RUN_RECORD.md` + `bsim accept-pack` | plugin, code copy |
| 未发布关闭 | Closed Unpublished | A closed case whose FINAL has no present evidence yet: a readable session log record, or a receipt that reconciles to it (or stands alone when no log is reachable) | `state.json#status` + `logs/present.jsonl` | published, accepted |
| 发布物 | Release Artifact | The tarball produced from one commit and installed into a profile | `dsh-bizsim-pack-<version>.tgz` | npm only |
| 独立部署 | Standalone | An own-home deployment: a copied pack plus its own home/profile, installed through the Plugins page or CLI, keeps runs in the user's project workspace | `bsim setup --workspace` / `bsim doctor` / `bsim clean` | plugin-as-app |
| 数据卡 | Data Card | One row per persistent fact naming owner, authority, source, mechanism/path, scope/key, readers, writers, rebuildability and retention/deletion | [80](design/80-case-data.md) + `bsim doctor --data` | a category label per dataset |

**Workspace, run set, and case.** The **workspace** is the user's project
directory; the product creates only `runs/` in it. The **run set** is
`<workspace>/runs/`: a collection and a derived index, never a state holder.
One business question is one **case**, carried by one **run bundle** directory
`runs/case-<slug>/`; the directory holds the case's product state. Execution
evidence (the DSH session log) stays in the DSH home and is not copied into the
case (D59). A new question is a new case; a rerun stays in its case (D20, D32).
Case is the product word; run bundle is the technical carrier. `_*` stays
run-set meta, and legacy names are not renamed (D33).

A new Lead session is created on the project workspace (`header.cwd`), then
bound to the run as its effective working directory through
`POST /bizsim/session/enter`; the run is never registered as a DSH workspace.
A session whose `cwd` is the run is legacy and rejected. Old case roots are not
a discovery source: `bsim adopt <case> --workspace <dir>` copies one run in
once (D90).

The case **compass** is `CURRENT.md`: question, phase, plain-language status,
next action, entry skill, gate, and FINAL path, derived by `bsim`. The question
is the one-line `RUN.md` `## Decision question`, written at H0; `frame/GOAL.md`
remains the frame authority. The case **map** is `README.md`; the phase contract
is `reference/PHASES.md`. The case manual `AGENTS.md` is a router, not a second
manual.

## Naming discipline

Package name, preset ids, tool wire names, event names, and slot names are
**identity**: decide once. Display names, panel titles, and UI copy are **skin**:
change freely.

## Terminology ledger

Words this repo coined are registered here so a rewrite cannot silently replace
them. The terms gate (`checks/gates/terms.mjs`) fails a live carrier that uses a
retired word; a line that registers a retirement carries the `term-policy`
marker and is skipped.

| Registered | English | Owner |
|---|---|---|
| 发行版 | distribution | this page / [68](guides/68-distribution.md) |
| 发行方 | distributor | this page / [68](guides/68-distribution.md) |
| 六轴 | six axes | this page / [68](guides/68-distribution.md) |
| 存储通道 | storage channel | [80](design/80-case-data.md) |
| 资产 owner | asset owner | [80](design/80-case-data.md) |
| 数据卡 | data card | [80](design/80-case-data.md) |
| 发布物 | release artifact | [65](guides/65-release.md) |
| 部署 | deployment | [66](guides/66-standalone.md) |
| 独立部署 | standalone | [66](guides/66-standalone.md) |
| 推演包 | run bundle | this page |
| 推演集 | run set | this page |

Retired (do not reintroduce): `plugin product`, `plugin-as-product` (and `插件产品`), `product profile` (and `产品 profile`), `workspace-as-product`, `data plane` / `six data layers` / `P2` / `P4` / `H-plane` as a classification, `L2 topology`, and the composite `产品形态`. <!-- term-policy: retirement register -->

## See also

- Vocabulary boundaries: [CONTEXT-MAP](../CONTEXT-MAP.md)
- The delivery contract: [68-distribution](guides/68-distribution.md)
- The data card: [80-case-data](design/80-case-data.md)
- The method these terms serve: [30-simulation-method](design/30-simulation-method.md)
