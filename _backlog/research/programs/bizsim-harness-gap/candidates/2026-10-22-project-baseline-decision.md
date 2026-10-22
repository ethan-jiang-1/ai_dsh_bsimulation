# Issue: Decide whether the flat run model needs a project baseline

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Decision | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness separated a read-only Harness Source, a Project Runtime with
immutable input/goal/knowledge revisions, overrides, and a digest, and many run
bundles. The archived blueprint deliberately dropped that layer for v1: one BP,
one `runs/<slug>`, portable copies. That was the right call for a one-off
simulation, but it means the current repo cannot relate two runs on the same BP,
show which baseline a decision used, or route a rerun/new run/new project
without ad-hoc folders.

Expected: a recorded decision on whether to keep the flat model or add a **light**
project baseline (not the original multi-tenant layer), with observable triggers
and a migration path. Do not build it before a second consumer exists.

## 当前情况

- `packages/bizsim-pack/src/lib/init.mjs` copies the BP into
  `runs/<slug>/input/BP.md`; `state.bp_sha256` is the only baseline id.
- `runs/sample-1` and `runs/sample-2` are the same BP bytes (`ed8bac82…`) yet
  unrelated; `runs/sample-2` and `runs/acme-ai-cost` share one session id.
- `state.iteration` is initialized to 0 and never incremented; there is no
  rerun/new-run/new-project routing.
- `docs/design/10-architecture.md` says "one run bundle", and
  `workspace/AGENTS.md` calls the bundle "the complete variable set"; the
  bundle is deliberately portable.
- The old evidence is
  `<old-harness>/charter/RUNTIME_LAYOUT.md`,
  `charter/RUN_STATE_SCHEMA.md` (input/goal/knowledge revisions, overrides,
  effective-context digest), and `CONTEXT.md`.
- The archived blueprint §1.2/§1.3 explicitly drops `_project-*`,
  `_simulation_runs/`, shared revisions, overrides, and the digest.
- Two comparison reports disagree: one calls the project layer a high-severity
  gap for multi-run; the other warns that a project tree adds a second
  resolution path for one user and that portability is a deliberate advantage.

## 未决问题

- Is there a real second consumer? Triggers: a second question on the same BP;
  a corrected BP that must be diffed; a second BP under one goal; a user asking
  "run another scenario on this project"; reusing a verified Basis/source set.
- If yes, what is the lightest layer?
  - **A. Keep flat** (status quo): add only run identity/index (separate issue);
    document that a new question is a new run.
  - **B. Light project manifest**: `projects/<p>/project.yml` + an immutable
    `inputs/<rev>/BP.md` + optional `goal/<rev>/GOAL.md`; runs reference
    revisions and may override; an effective-context digest; no knowledge
    library, no 9 domains, no override closure algebra.
  - **C. Full original runtime**: not recommended; it is multi-tenant
    ceremony and the original's own flagship run did not use most of it.
- Does the light baseline duplicate `state.bp_sha256`? No; the run records the
  project input revision id and digest, and the project owns the bytes.
- How does a run stay portable under B? It can export a snapshot at close; the
  live run references the project. This is a tradeoff to decide.

## 下一步

No change yet. Write a one-page decision + a `docs/decisions.md` line only after
a trigger fires. If B is chosen, the change set is:

1. a project manifest + immutable input revision (run-protocol / distribution);
2. run references revision ids + digest, with a migration path for flat runs.

Do not create a project layer merely to make the tree look like the old one.

## 方案与取舍

- The flat model is a feature: one run is self-contained, portable, and easy to
  audit. A project layer adds a resolution path and a second place for "which
  BP is current".
- The old project runtime solved multi-run/multi-tenant problems; this repo has
  one user and a small number of runs. The cost is not justified until a second
  run/project appears.
- If B is chosen, keep the original's *concept* (immutable baseline + revision
  id) but not its 9-domain layout, knowledge library, override algebra, or
  digest-version migration.
- A run index/record (separate issue) is useful even under A; do not couple it
  to the project decision.

## 验收标准

- A decision is recorded in this card + `docs/decisions.md`, naming A, B, or C.
- If A: the "new question = new run" rule is stated in the playbook and run
  manual; no project tree is added.
- If B: a project manifest, one immutable input revision, a run reference, and a
  migration note exist; a run can still be exported/archived.
- If C: the card is rejected with a written reason; no implementation.
- Triggers are recorded in `_backlog/triggers.md` (second run on the same BP, a
  corrected BP that needs a diff, a second BP under one goal).
- No code lands before the trigger/decision.

## Change map

- change_count: 0
- changes: none
- why_this_many: this is a decision issue; no implementation until the flat-vs-
  project choice is made and a trigger fires
- not_split_because: n/a
- landing_order: n/a (decision first)

## 落地关联

- change: none
