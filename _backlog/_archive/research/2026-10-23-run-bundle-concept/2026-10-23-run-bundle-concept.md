---
topic: run bundle concept
intent: Establish whether a "run bundle" is a host (DSH) or plugin (BizSim) concept, what state it can and cannot carry, and where the DSH `bundle` name collides with it.
---

# Run bundle: plugin concept, not host carrier

- date: 2026-10-23 (Asia/Shanghai)
- kind: **research note**, not authority; every claim cites `path:line`; contract, implementation, and aspiration are marked
- evidence: read-only review of `docs/`, `openspec/specs/`, `packages/bizsim-pack/`, `CONTEXT-MAP.md`, `_backlog/`, `runs/` (two live bundles), and `vendor/dsh`. No product command was run; `runs/` was not modified.
- verdict: **a run bundle is BizSim vocabulary only.** DSH's `bundle` is an installable patch layer. No host object owns "all state of one run": business state is in `runs/<slug>/`, execution state is in the DSH session log, joined by a one-way pointer.

## 1. Direct answer

A run bundle is one simulation instance under `runs/<slug>/`, defined by the
plugin product, written by `bsim`, and portable as a directory
(`docs/CONTEXT.md:11`, `docs/design/10-architecture.md:23-28`). DSH owns none of
it. DSH's same-named concept is the installable unit declared by
`dsh.bundle.patch` (`CONTEXT-MAP.md:15`), which ships a `cordis.patch.yml`
configuration layer (`vendor/dsh/docs/architecture.md:17-21`,
`vendor/dsh/docs/user/develop/basic/publish.md:13-14`).

The user's framing ("all the states of one thing, outside the plugin") is
**half true**: everything the product calls state is outside the plugin package
but inside a directory the plugin owns. Execution state — messages, tool calls,
HITL questions, the `present` record — is outside both, in the host's session
log.

## 2. Definition and scope — who owns the contract

| Layer | Owner | Evidence |
|---|---|---|
| Term + carrier | "One simulation instance, all variables"; carrier `runs/<slug>/`; avoid "project folder" | `docs/CONTEXT.md:11` |
| Layering | the bundle sits *below* the host, joined by `session cwd`; `init` copies the template and overwrites state/RUN/CURRENT | `docs/design/10-architecture.md:11-28`, `packages/bizsim-pack/workspace/templates/run/README.md:3-5` |
| Mutable state + identity | `state.json` only, `bsim` only; `CURRENT.md` derived; `RUN_RECORD.md` write-once | `docs/design/50-run-state.md:5-6,177-181`, `openspec/specs/run-protocol/spec.md:19-22,268-270` |
| Membership | no dedicated spec requirement; the `structure` gate's list is the de facto contract | `packages/bizsim-pack/src/lib/gates/structure.mjs:10-30` |

Precision: **no OpenSpec requirement defines "a run bundle".** `run-protocol`
specifies behaviors (one writer, frozen digests, phases, publishing) and
`docs/design/` explains them; the closest thing to a membership contract is the
structure gate list plus the template README. That is contract-by-implementation,
not a spec'd object.

## 3. Carrier and layout — what is in, what is out

The bundle is a self-contained, self-describing directory. `bsim init` stages the
template and renames once, copies the run manual *in* (`AGENTS.md`, `NODES.md`,
`method-library.md`, `question-patterns.md`), and writes a run-local `bin/bsim`
wrapper so `./bin/bsim` works from inside the bundle
(`packages/bizsim-pack/src/lib/init.mjs:13-21,48-68`). The structure gate fixes
membership: `state.json`, `RUN.md`, the four copied manual files, `bin/bsim`,
`CURRENT.md`, `input/`, `basis/`, `scenarios/`,
`assessment/`, `decisions/`, `human/`, `logs/`, `journal.md`, `panel/`, plus
`frame/GOAL.md` at v3+ (`packages/bizsim-pack/src/lib/gates/structure.mjs:10-46`).

It also accumulates history: `bsim rerun` moves `assessment/ candidates/ pev/
panel/ work/ scenarios/ deliverables/` into `history/iter-<old>/` and resets to
`basis` (`packages/bizsim-pack/scripts/bsim/commands/rerun.mjs:11,28-40`), so a
bundle holds superseded generations, not only the current answer.

**What it deliberately does not hold** — the pointer/curation rule
(`docs/design/70-feedback-and-traces.md:8-23`): the raw DSH session log (never
copied), `state.json#session_id` (a pointer), `human/FEEDBACK.md` (curated rows),
`logs/checks.md` (append-only gate audit), `journal.md` (curated diary), and
`TRACE.md` (derived, needs `DSH_HOME`). The run manual states it twice: "The DSH
session log is the raw execution trace. Do not copy it into the run bundle"
(`packages/bizsim-pack/workspace/AGENTS.md:133-134`) and "the run bundle stores
only pointers and curated notes" (`packages/bizsim-pack/workspace/NODES.md:64-65`;
also `packages/bizsim-pack/README.md:77`).

Boundaries are testable: `runs/` is gitignored product data (`.gitignore:30`,
`docs/design/60-intent-carriers.md:17`); the audit calls a directory with a
parseable `state.json` a bundle and one without a "workspace", not a run bundle
(`checks/audit/README.md:10-12`); a run may live outside `runs/`
(`packages/bizsim-pack/workspace/AGENTS.md:3`).

## 4. Host side — what DSH's `bundle` and session actually mean

**`bundle` is composition, not storage.** A profile is a named composition in
`$DSH_HOME/profiles/<name>`; a bundle is "a distribution format for Cordis config
rows and the code they mount" (`vendor/dsh/docs/architecture.md:15-21`), i.e. an
npm package whose `dsh.bundle` points at a patch file
(`vendor/dsh/docs/user/develop/basic/publish.md:11-19`). This repo's own pack is
such a bundle (`packages/bizsim-pack/package.json:38-40`) — the concrete
collision: the same manifest that installs BizSim declares a host `bundle`, while
"run bundle" means a data directory.

**Sessions are the host's durable state.** A `Session` is "an append-only log of
typed `SessionEvent`s — the single source of truth for an agent's whole
interaction history" (`vendor/dsh/docs/subsystems/session.md:5`). Its header
carries version, id, `createdAt`, `cwd`, `parentSession`, `isSeeded`, `origin`,
`delegationDepth`, and `agentPreset` — nothing about a run or bundle
(`vendor/dsh/docs/subsystems/persistence.md:137-180`). Storage is one JSONL log per session under a deployment root
(`...session-persistence-jsonl/README.md:47,60-70`); the base profile sets it to
`dshHomePath('sessions')` (`.../bundle/base/cordis.patch.yml:138-141`), and BizSim
hard-codes that layout: `DSH_HOME/sessions/<group>/<sessionId>/session.v*.jsonl[.zstd]`
(`packages/bizsim-pack/src/lib/session-log.mjs:7-11`).

**No host-level run or workspace bundle exists.** A DSH workspace is "the
persistent record of a directory the user works in" — id, path, title, session
list — invisible to models (`vendor/dsh/docs/subsystems/workspace.md:5`). Storage
holds "everything that is not a session event log" through an optional KV seam
(`vendor/dsh/docs/subsystems/storage.md:5`). Both are indexes/facilities, not
containers for a run's business state. A plugin can rely on host carriers
(session events, `storageDomain`) only by inventing a schema on top; DSH
recommends extending `SessionEventMap` for durable session state
(`vendor/dsh/docs/architecture.md:158`).

## 5. What this means for "all states of one thing"

The run bundle is the complete state of **the business object**, not of **the
execution**. Three consequences:

1. **Closure is proven outside the bundle.** `bsim publish` reads the linked
   session log and requires a `deliverables/presented` event naming
   `deliverables/FINAL.md` (`packages/bizsim-pack/src/lib/publish.mjs:36-66`,
   `openspec/specs/run-protocol/spec.md:153-157`). A bundle alone cannot show
   that its FINAL was presented.
2. **The link is one-way and host-local.** `state.json` names the session
   (`docs/design/50-run-state.md:116`), but the session header has no run id
   (`vendor/dsh/docs/subsystems/persistence.md:147-180`). Copy the directory to
   another machine and `publish`/`trace` fail without the matching `DSH_HOME`
   (`packages/bizsim-pack/src/lib/publish.mjs:47-55`,
   `docs/design/70-feedback-and-traces.md:22`).
3. **Portability is a business-state property.** D20 chose flat, portable runs
   over a project tree for exactly this (`docs/decisions.md:29`); the rejected
   alternative was a BizSim-side project manifest, not a DSH carrier
   (`_backlog/_archive/issues/2026-10-22-project-baseline-decision.md:42-59`).

Accurate phrasing: **all *product* states live outside the plugin, in a directory
the plugin defines; *execution* states live in the host, keyed by a pointer the
plugin stores.**

## 6. Naming collision, misreadings, prior discussion

- The collision is documented once: `bundle` = installable unit (DSH) vs one
  simulation instance (BizSim); `state` = session log/runtime (DSH) vs
  `state.json` (BizSim) (`CONTEXT-MAP.md:13-20`). The "Common misreadings"
  section does **not** list it (`CONTEXT-MAP.md:29-42`).
- No live issue, bug, or research note besides `CONTEXT-MAP.md` addresses the
  collision; the blueprint names `dsh.bundle.patch` only as the host entry
  (`_backlog/_archive/research/2026-10-21-dsh-bizsim-plugin-blueprint/2026-10-21-dsh-bizsim-plugin-blueprint.md:179`).
- Prior host-carrier thinking went the other way: a multi-tenant Project Runtime
  and shared revisions were refused because "one user; portable bundles are an
  advantage; revisit only via T-006"
  (`_backlog/_archive/research/bizsim-harness-gap/borrowings.md:35`;
  trigger at `_backlog/triggers.md:13`). No note considers storing run state in
  DSH's `storageDomain` or session log.
- The aspiration that invites the misreading is `packages/bizsim-pack/workspace/AGENTS.md:3-5`
  ("the complete variable set … Conversation history is not state"). True for
  business variables, false for execution provenance; §3's pointer rule is the
  corrective.

## 7. Gaps and open questions

1. **No spec owns bundle membership.** The structure gate list is the contract
   (`structure.mjs:10-30`) but `run-protocol` never states it; a new required
   file lands code-first.
2. **No back-pointer from session to run.** `SessionHeader` could carry a
   `run_id` (like `agentPreset`) but does not (`persistence.md:147-180`); linking
   is a manual `bsim session` write.
3. **Portability vs proof is undocumented.** The bundle is advertised portable
   (`docs/CONTEXT.md:11`, D20), yet closure verification needs the host log.
   Decide: is a copied bundle "the run" or "the run's business record"?
4. **No detector for the word collision.** `CONTEXT-MAP.md:15` is prose; nothing
   in `checks/` gates a new doc that says "bundle" for the wrong object.
5. **The cockpit adds a second derived read path** (D28, `docs/decisions.md:37`).
   It is host-side and read-only, but another place "the state" is projected;
   worth one line in any future bundle contract.
