# Design

## Context

Intent lives in `_backlog`; current behavior and pending changes live in
`openspec`; code/tests/docs are the delivery. The repository already has a bridge
method (`_backlog/methods/issues-to-openspec.md`) and a shape gate
(`checks/gates/openspec.mjs`), but the card state machine is written in three
READMEs, the downstream lifecycle has no local manual, and review is a prose step
with no record. D001 (`/tmp/D001-agent-work-item-lifecycle.md`) describes a
five-gate, three-track lifecycle whose downstream carrier is a note; this change
keeps the gates and swaps the carrier for an OpenSpec change.

## Goals / Non-Goals

Goals:

- One `status` field per card/research thread, in frontmatter; position agrees.
- Three tracks keep their own words; five gates are shared.
- `ready` selects a carrier; the change/Approval authorizes.
- Review is a recorded guard, not a state.
- The card and its carrier archive in one closeout.
- Root is a bus; `_backlog/AGENTS.md` upstream; `openspec/AGENTS.md` downstream;
  the method is the bridge only.

Non-goals:

- Product runtime behavior, capability specs, or a notes layer.
- Rewriting archived cards or research threads.
- A second change tracker or a `去途`/`去向` field beside `## Change map`.
- Unifying the three status vocabularies.

## Decisions

1. **Frontmatter is the only state.** `status` + `opened`; issue `type`; bug
   `severity` + `fix`; `review`/`reviewed`/`reviewer`/`review_note` at close;
   `blocked_by` only at `需要人`. No mirrored status line; the body records the
   carrier (`## 落地关联` / `## 修复关联`).
2. **Three tracks, five gates.** issue `推敲中 → 待落地 → 已结`; bug
   `调查中 → 修就绪 → 已落修 → 已修` plus `不修`; research `调研中 → 已定性`.
   `需要人` is the side state. No `落地中`, `待审`, `待定性`, `已归档`.
3. **`## Change map` is the destination.** 0/1/N/carried_by; a 0-change reason
   prefix (`direct:`, `deferred:`, `rejected:`, `none:`) replaces a separate
   `去向` field. A change proposal is the RFC equivalent; the archived change
   with its spec delta and Delivery Record is the implemented fact.
4. **`openspec:new` does not move the card.** It requires `待落地` (issue) /
   `修就绪|已落修` (bug), checks the map names the change, creates the change,
   and links it (sets a bug `fix`). The card stays in its gate until archive.
5. **Review is a guard recorded at close.** `review: agent|user|skipped` plus
   `reviewed`/`reviewer`/`review_note`. The level comes from the change class:
   protected → user; contract with a delta → agent or user; skip_specs/0-change
   → skip allowed with a reason. Mechanical checks never skip.
6. **Same closeout.** `openspec:archive <id> --issue <card> --close --review ...`
   archives the change, applies the delta, closes and archives the card (or
   `已修`); an already archived change is idempotent; carried cards close with
   the same review.
7. **Templates are code.** `checks/backlog/templates/` plus `backlog:new` is the
   one shape owner; pool READMEs own field semantics and guards.
8. **Three AGENTS, no more.** Root bus, upstream manual, downstream manual.
   Subdirectories use README/STATUS/INDEX; the method and templates are
   reference, not a fourth state machine.

## Alternatives

- **Unified six-rung ladder** (`起草 → 研究 → 定性 → 转化 → 复核 → 结`). It
  makes bug `修就绪` and research's positional archive lose their meanings; the
  gate would need a second per-track table anyway, and every legacy status would
  need a translation shim. Rejected.
- **A `review` state** (`待审`/`已复核`). It overlaps `需要人` and creates a
  second tracker beside the change's lifecycle; the card would move for the
  reviewer's convenience. Rejected; the record plus the next-action report is
  enough.
- **A `去向` field** beside `## Change map`. Two fields answer the same question
  and drift; 0/1/N/carried_by already encodes the carrier. Rejected.
- **Keep notes/RFC as the downstream carrier.** The repo's implementation
  channel is an OpenSpec change; a note would be a second tracker and would not
  update `openspec/specs/`. Rejected; the change proposal is the RFC.
- **Keep the method as the downstream manual.** The method would keep growing and
  the root would either duplicate it or point at a 326-line bridge for lifecycle
  rules. Rejected; the method stops at the change handoff.
- **Keep templates only in the three READMEs.** A generator would be a third
  owner or would parse prose; templates-as-code with README pointers keeps one
  shape owner. Rejected the README-only variant.
- **Migrate archived cards too.** It would rewrite history and break stems/links
  for no operational gain; the parser keeps a legacy fallback. Rejected.

## Risks / Trade-offs

- **Migration window.** The gate, docs, and live cards must land together; the
  two live cards are migrated in this change and the gate is run before archive.
- **Review honesty.** The gate can require a record but cannot prove a review
  happened; the class matrix, the note requirement, and the rule that `skipped`
  is never written as verified bound the damage. A false record is a process
  defect, not a shape the gate can detect.
- **Doc budgets.** Three manuals could still bloat; the process gate enforces
  root ≤140, upstream ≤55, downstream ≤60. Raising a budget needs a reason in the
  change.
- **Skill bypass.** Generic OpenSpec skills may create raw change directories;
  `openspec/AGENTS.md` says the wrappers are the local entry and the gate rejects
  hand-made/malformed changes.
- **Legacy parser.** Old archived cards have no frontmatter; `readCard` keeps a
  header fallback. A live card with a legacy header is red, by design.

## Migration Plan

1. Land the two local manuals and the three-track READMEs first (the contract).
2. Land the frontmatter parser, card model, templates, `backlog:new`, `move`,
   audit, gates, and wrappers.
3. Migrate `2026-11-02-distribution-conformance` to `待落地` (three active
   changes) and `2026-11-02-projection-404-empty-case` to `已修` with a fresh
   review and archive.
4. Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; then archive this change
   and its card in one closeout with `--review agent`.
5. Do not rewrite archived cards or archived research threads.
