# Issue: Decide whether the flat run model needs a project baseline

> 立卡: 2026-10-22 | 状态: 已完备 | 类型: Decision | 毕业门: 已过 | 可关闭: 否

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

## 决议

**A — keep flat runs.** A run is `runs/<slug>` and remains the complete,
portable variable set. A second question on the same BP is a **new run**; a
corrected BP is a new run with a new `bp_sha256`. No `projects/` tree, no shared
revision layer, no second “which BP is current”. T-006 remains the re-open
trigger.

Why A:

- One user, a small number of runs, and a product whose bundle is deliberately
  portable. A project layer adds a resolution path and a second place for “which
  BP is current”, without a second consumer.
- The old project runtime solved multi-run/multi-tenant problems; its own
  flagship run did not use most of it. Copying the layout would be ceremony.
- The run identity/record issue (I1) already gives continuation and an index; it
  does not need a project layer.
- The flat model makes a decision auditable after the fact: one folder, one BP
  hash, one question. A project tree would make “which revision did this use?”
  a second lookup.

What this changes: nothing in code. The playbook and run manual state “new
question = new run”; the triggers make a project layer a deliberate future
issue, not an accident.

## 方案与取舍

- **A. Keep flat (chosen):** add only run identity/index (I1); document that a
  new question is a new run.
- **B. Light project manifest:** `projects/<p>/project.yml` + an immutable
  `inputs/<rev>/BP.md` + optional `goal/<rev>/GOAL.md`; runs reference revisions
  and may override; an effective-context digest; no knowledge library, no 9
  domains, no override closure algebra. Rejected for now: no second consumer,
  and it trades portability for a resolution path the product does not need.
- **C. Full original runtime:** not recommended; it is multi-tenant ceremony and
  the original’s own flagship run did not use most of it. Rejected.
- A run index/record (I1) is useful even under A; do not couple it to the project
  decision. If B ever lands, the run record gains a revision reference; it does
  not become a second state writer.

## 未决问题

None blocking. A is chosen; B is the fallback only if T-006 fires. The card keeps
the light-manifest sketch so a future issue does not re-derive it.

## 下一步

0-change decision landing:

1. Add the next free `D-*` line to `docs/decisions.md`: “Runs stay flat; a new
   question or a corrected BP is a new run; no project tree until T-006 fires.”
2. Refine T-006 in `_backlog/triggers.md` to name the observable conditions: a
   second question on the same BP that must reuse or diff the baseline; a
   corrected BP that must be compared; a user asking to compare two runs on one
   BP.
3. Add the “new question = new run” line to `workspace/AGENTS.md` and the run
   playbook; I1 adds the continuation path. Do not create a project tree.
4. If T-006 fires, create one issue with the B change set (manifest + immutable
   revision + run reference), not a silent folder.

## 验收标准

- `docs/decisions.md` has a `D-*` line naming **A** and the “new question = new
  run” rule.
- `_backlog/triggers.md` T-006 names the observable conditions above and the
  re-open action “create a project-baseline issue; do not build before”.
- `workspace/AGENTS.md` and the run playbook state the rule; no `projects/`
  directory, no shared revision layer, no second baseline id.
- A second run on the same BP is created as a new `runs/<slug>` with the same
  `bp_sha256`; the flat model remains the contract.
- `pnpm verify` and `pnpm openspec:check` stay green after the landing.

## 依赖与顺序

- Depends on: none. This is a scope lock and runs before I1.
- Unlocks: I1’s run record does not need project/revision fields; I8’s rerun
  routing says “changed question = new run; changed context = new run”.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §1–§4.

## Change map

- change_count: 0
- changes: none
- why_this_many: this is a decision issue; no implementation until the flat-vs-
  project choice is made and a trigger fires
- not_split_because: n/a
- landing_order: n/a (decision first)

## 落地关联

- change: none yet (0-change decision; landing is the `docs/decisions.md` line
  plus the T-006 refinement and the run-manual line)
