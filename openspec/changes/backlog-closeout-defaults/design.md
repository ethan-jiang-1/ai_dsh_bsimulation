# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Context

`_backlog/AGENTS.md` owns the three-track state machine; `openspec/methods/issues-to-openspec.md` owns the card → change bridge; `openspec/methods/bug-fix.md` owns diagnosis and grouping; the issue/research READMEs own their gates. The rules for closeout and research archiving exist but are stated as lookup material, not as the default path an agent takes unless reminded. This is a repo-side instruction and validation change only; no product plane, spec, or runtime behavior moves.

- Checked rejected: R-047, R-048, R-049, R-050 — no active route is reopened. No new ledger/runner is added; repo workflow rules stay out of product specs; one issue stays one change; bug RED→GREEN evidence is unchanged.

## Goals / Non-Goals

**Goals**

- Make research-first, explicit issue intent, contract-family bug grouping, atomic change/card closeout, research archive after the last consumer, and the "收口 = sweep" reading the agent's default path.
- Make the issue's OpenSpec seed concrete and mechanically required at `待落地`, with one reader shared by the transition guard and the repository gate.
- Keep the rules in the existing owners: no new directory, ledger, CLI, or spec capability.

**Non-Goals**

- No automatic research-archive runner or new `backlog:*` command; the owner docs specify the action, existing closeout/`git mv` remain the tools.
- No product behavior or spec delta; no change to bug proof requirements, change cardinality boundaries, or `protected`/`需要人` gates.

## Decisions

1. **Always-loaded summary, owner detail.** Root `AGENTS.md` gains a short Work defaults block because agents must not depend on remembering which owner doc to open. Detailed state, commands, and exceptions stay in `_backlog/AGENTS.md` and the two methods so the root does not become a second lifecycle manual.
2. **Issue seed = proposal inputs.** The issue template gains `## OpenSpec 落点` with `capability`, `入口`, `看到`, `反例`, `证据面`, and `明确不做`. These are the proposal's existing observable-claim fields plus its capability/evidence/non-scope inputs; the change's design/tasks stay change-scoped.
3. **One reader, two callers.** Add `openSpecSeedErrors` to `tools/backlog/card.ts`. `guardReadyIssue` in `tools/backlog/move.ts` rejects a bad transition and `checkCardShape` in `checks/gates/openspec.ts` reports the same errors, so direct edits cannot drift from the writer. Reject a missing section and missing/placeholder field values; accept `capability: none: …` for a skip_specs seed.
4. **Closeout stays unchanged mechanically.** `pnpm closeout -- --apply` / `openspec:archive … --close` already archive the change and card atomically and close carried cards with evidence. The change only makes that the documented default and states that the last consumer's research thread is archived in the same sweep by the research README's `git mv` step; the command itself does not move research.
5. **Words as the trigger.** "收口 / 告一段落" is documented as a request for a backlog sweep: live landed cards whose changes are archived, then research with no live consumer. The sweep reports remaining cards with their blockers rather than archiving unfinished work.
6. **Sequential active changes, with a visible warning.** The owner docs state the default: one active change at a time, and the N in a Change map is landing cardinality, not permission to open them concurrently. `openspec:new` lists any other active change on stderr as a non-blocking warning, preserving a deliberate exception without letting the overlap go unnoticed.

No new DSH seam, host dependency, runtime state, or schema field is added.

## Rule metabolism

| Clause | Failure it prevents | Detector | Retire when |
|---|---|---|---|
| research first, issue explicit | opening an issue/change for an unanswered question | owner-doc contract marker | fresh agents follow the default without the reminder |
| `## OpenSpec 落点` at `待落地` | a ready issue that cannot seed a proposal | `openSpecSeedErrors` in both move and shape gate, positive/negative tests | the issue template alone reliably carries the fields |
| one active change at a time | concurrent deltas whose merge order is unclear | `openspec:new` warning + `new-change` test | OpenSpec owns a native concurrent-change merge guard |
| closeout + research archive + `收口` sweep | landed cards and orphaned research left for the user to remind | owner-doc contract marker + doc-contract test | the default is followed without a written reminder |
| default bug clustering | one change per bug, paying the change tax repeatedly | `bug-fix` contract marker | the method can state the boundary without a default label |

The root `AGENTS.md` stayed inside its 7,900-byte surface ceiling (7,889 bytes) by compressing duplicated layout prose; no budget was raised.

<!-- UI/UX Contract (required when touching packages/bizsim-pack/src/client/** or src/cockpit/**):
## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | | | | | |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| e.g. @deepseek-ai/dsh-client-ui-primitives / sessions / conversation.blocks | | |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified
-->

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `openSpecSeedErrors` on a `待落地` issue | missing `## OpenSpec 落点` → error naming the required fields; move refused | missing field, empty value, angle placeholder, or pending/tbd → error naming the field | archived cards never read; no live pre-cutover card exists; `capability: none: skip_specs …` is valid | all six real fields → passes; change text is checked, not copied | pure read of the card text; same result | failed move writes nothing; after filling the fields, rerun passes |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `openSpecSeedErrors` | n/a: not a path-safety guard; the existing contained card reader resolves the file | n/a: unreadable cards fail in the existing card reader before this guard |

## Alternatives

- **Only add prose to the methods.** Lost: an agent that does not open a method still misses the default, and a ready issue still lacks its seed. Rejected.
- **Make issue → OpenSpec a new automated command.** Lost: a second writer/runner around an already single-writer rollout; more surface to prove, no contract gain. Rejected.
- **Put repo workflow rules in `openspec/specs/` or a new policy ledger.** Lost: R-047/R-048 forbid a second repo ledger and repo-process rules in product specs. Rejected.
- Promote to openspec/rejected/: no (these are local workflow defaults, not a new evaluated rejected route)

## Risks / Trade-offs

- **Root summary drifts from owner detail.** Mitigation: the block points to the owners and repeats only the default action; a contract test asserts the default phrases stay present. Detailed exceptions (protected approval, `需要人`, method stop conditions) remain owned downstream.
- **The new guard makes a ready issue more expensive to write.** Mitigation: six plain fields copied from the proposal shape, no prose format enforcement; the shared reader reports field-level errors. The repo has no live issues to migrate.
- **"收口" behavior is still instruction-level, not a new automation.** Mitigation: the phrase is defined in the always-loaded defaults and owner docs, and the sweep reports what remains; the existing closeout command continues to do the atomic archive.
- **The sequential-change warning is ignored or blocks a legitimate parallel exception.** Mitigation: it is a warning, never an exit code; the loaded docs make sequence the default while leaving the exception visible to review.
- **Teaching text becomes another permanent rule.** Mitigation: retire this block when the defaults are obvious without reminders; the contract test makes the taught phrases visible if they are removed later.
## Migration Plan

None: there are no live issue/bug cards before this change; archived cards and their frozen headers are untouched. New `待落地` issues must carry the seed.
