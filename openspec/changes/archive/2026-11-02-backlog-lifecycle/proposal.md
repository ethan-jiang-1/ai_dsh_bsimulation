# Proposal: backlog-lifecycle

## Why

The repository keeps intent in `_backlog` and the contract in `openspec`, but the
handoff between them is prose with three unrelated status vocabularies. A card's
`已完备` means both "understood" and "change open"; a bug's fix status tracks a
different ladder; a research thread has no state at all. The root `AGENTS.md`
names two ledgers and a minimal change set, but not the path from a card to a
landed change and an archived card. Review is implicit: the method reviews the
proposal before handoff, but nothing records an independent pass over what
landed. Downstream rules live in the root, the method, `openspec/config.yaml`,
and wrapper code at once.

## What Changes

- `_backlog` cards and research title pages carry YAML frontmatter; `status` is
  the only lifecycle field. The three tracks keep their own names and share five
  gates: issue `推敲中 → 待落地 → 已结`, bug `调查中 → 修就绪 → 已落修 → 已修`
  (plus `不修` as the won't-fix terminal), research `调研中 → 已定性`; `需要人`
  is the side state.
- `ready ≠ authorization`: `待落地` / `修就绪` select the change set; the
  OpenSpec change and its `class` / Approval authorize. `openspec:new` links the
  change (and the bug `fix`) but does not move the card.
- Review becomes a recorded guard, not a state: `review: agent | user | skipped`
  with `reviewed`, `reviewer`, and `review_note`. Mechanical checks never skip;
  a protected change requires a human, a contract change an independent pass,
  and a `skip_specs` / 0-change card may skip with a reason.
- A card and its carrier archive in one closeout:
  `openspec:archive <id> --issue <card> --close --review ...` archives the
  change, applies the delta to `openspec/specs/`, closes the card, and archives
  it (or `已修` for a bug). No "card closed, change alive".
- New local manuals: `_backlog/AGENTS.md` owns the upstream state machine and
  `openspec/AGENTS.md` owns the downstream change lifecycle. The root becomes a
  bus; the method becomes the bridge only.
- `pnpm backlog:new` scaffolds issue/bug/research cards from
  `checks/backlog/templates/`; `backlog:move` and `backlog:status` understand
  the new states and print the next action.
- 明确不做：product behavior, `openspec/specs/<capability>/spec.md` clauses,
  a notes layer, a second change tracker, or rewriting archived cards.

## Capabilities

### New Capabilities

- none: process/tooling change; no product behavior delta.

### Modified Capabilities

- none: the dev workflow and documentation change; no capability spec changes.

## Impact

- Owner files: `_backlog/AGENTS.md` (new), `openspec/AGENTS.md` (new),
  `AGENTS.md`, `_backlog/README.md`, `_backlog/{issues,bugs,research}/README.md`,
  `_backlog/methods/issues-to-openspec.md`,
  `checks/backlog/{frontmatter,card,move,new}.mjs`,
  `checks/backlog/templates/`, `checks/audit/backlog.mjs`,
  `checks/gates/{openspec,research,process}.mjs`,
  `checks/openspec/{new-change,archive-change}.mjs`,
  `docs/{design/60-intent-carriers.md,guides/60-dev-loop.md,00-index.md}`,
  `CONTEXT-MAP.md`, `CHARTER.md`, `openspec/config.yaml`, `package.json`.
- Compatibility: archived cards and archived research threads are not rewritten;
  the parser keeps a legacy header fallback and the gate enforces frontmatter on
  live cards only. The two live cards migrate once.
- Acceptance: a missing frontmatter, an illegal status, an unready `待落地`, a
  `修就绪` without root cause/criteria, a terminal card without a review, a
  protected skip, a live `已结`/`已修`, or a card/change archive mismatch all
  make `pnpm openspec:check` red. `pnpm verify` and `pnpm test` stay green.

## Decomposition

- source_issue: `2026-11-02-backlog-lifecycle`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: the state machine, both local manuals, the scripts, and the
  gates must change in one landing; a docs-only or code-only split leaves a
  window where the documented states and the gate disagree.
- not_split_because: splitting by file or layer would repeat edits to the same
  wrapper and gate surface and produce an unverifiable intermediate.
- landing_order: backlog-lifecycle

## Change Focus

- primary owner: `_backlog/AGENTS.md` + `openspec/AGENTS.md`
- seam: gate
- bounded question: how does an intent card become a reviewed, archived OpenSpec
  change without a second tracker or a second status vocabulary?
- adjacent contracts: `openspec/config.yaml`, `openspec/schemas/bizsim/templates/`,
  `docs/guides/60-dev-loop.md`
- evidence seam: `checks/gates/openspec.mjs`, `checks/gates/research.mjs`,
  `checks/gates/process.mjs`, and their negative tests
- not in scope: product runtime behavior, capability specs, archived history
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `_backlog/AGENTS.md` (upstream) + `openspec/AGENTS.md` (downstream)
- discovery entry: root `AGENTS.md` entry chain and Workflow
- earliest capture layer: a `_backlog` card before a change exists
