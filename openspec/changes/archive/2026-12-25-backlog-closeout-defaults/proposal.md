# Proposal: backlog-closeout-defaults

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

The backlog lifecycle is mostly written down, but its defaults are still scattered and partly unenforced: research-first is not stated, a ready issue does not carry the material an OpenSpec proposal needs, and "收口" does not mean a backlog sweep. In practice the user still has to remind the agent to archive landed issues, bugs, and the research thread that supported them. This change makes those defaults part of the instructions an agent reads and adds the one mechanically checkable issue-to-change seed.

## 可观察断言

- 入口: root `AGENTS.md` 的 Work defaults 与 `pnpm backlog:move <issue> --status 待落地`
- 看到: a ready issue cannot pass without its `## OpenSpec 落点` (capability, observable assertion, evidence seam, non-scope), and the owner docs make research-first, contract-family bug grouping, atomic closeout, research archive after the last consumer, and "收口 = sweep" the default.
- 反例: deleting the OpenSpec seed from an issue makes its `待落地` move and `checkCardShape` red; deleting the sweep/default clauses makes the doc assertions red.

## What Changes

- Add a short always-loaded Work defaults block to root `AGENTS.md`: research before issue when the answer is unknown; a ready issue carries its OpenSpec seed; one change per contract family (bugs included); OpenSpec changes are processed one active change at a time; closeout archives the change and its card, and the same sweep archives unconsumed research via `git mv`; "收口 / 告一段落" requests a backlog sweep; no routine approval stops.
- Put the same contract in the owner docs (`_backlog/AGENTS.md`, issue/research READMEs, `openspec/AGENTS.md`, `issues-to-openspec`, `bug-fix`, dev-loop) without creating a new ledger or directory.
- Add `## OpenSpec 落点` to the issue template and require its `capability` / `入口` / `看到` / `反例` / `证据面` / `明确不做` fields at `待落地`; one shared reader drives both `backlog:move` and `checkCardShape`.
- Make sequential change work the default in the owner docs (`Change map`'s N is landing cardinality, not parallel permission) and print a non-blocking warning from `openspec:new` when another active change exists.
- 明确不做：不新增自动归档 runner；不改产品 specs 或产品行为；不改变 bug 的逐卡 RED→GREEN 证据；不新增 `notes/` 或第二决策台账。

## Capabilities

### New Capabilities

- none: repo workflow docs/tooling; `skip_specs: true`

### Modified Capabilities

- none: no product capability changes

## Impact

- Owner files: `AGENTS.md`, `_backlog/AGENTS.md`, `_backlog/issues/README.md`, `_backlog/research/README.md`, `openspec/AGENTS.md`, `openspec/methods/issues-to-openspec.md`, `openspec/methods/bug-fix.md`, `docs/engineering/dev-loop.md`, `tools/backlog/templates/issue.md`, `tools/backlog/card.ts`, `tools/backlog/move.ts`, `tools/openspec/new-change.ts`, `checks/gates/openspec.ts`, `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/openspec/new-change.test.ts`
- Compatibility: no live backlog cards exist before this seed; archived cards stay frozen; new issues must carry the seed at `待落地`.
- Acceptance: AC1–AC4 on the source issue, backed by the targeted guard tests and `pnpm verify:fast`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `2026-12-25-backlog-closeout-defaults`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the default workflow prose, issue seed guard, and closeout/research sweep language are one backlog lifecycle contract family.
- not_split_because: splitting docs from the guard would leave the ready contract half stated and half enforced; one repo-only change is the minimum.
- landing_order: backlog-closeout-defaults

## Change Focus

- primary owner: `_backlog/AGENTS.md`
- seam: tooling
- bounded question: can the backlog defaults become always-loaded guidance plus one shared ready guard without a new ledger, runner, or product spec?
- adjacent contracts: `R-047`, `R-048`, `R-049`, `R-050`
- evidence seam: `tests/checks/backlog/backlog-move.test.ts`, `tests/checks/gates/openspec-flow.test.ts`
- not in scope: new CLI automation, product specs, bug evidence semantics
- triggered policies: none: repo workflow docs/tooling; no product policy change

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/backlog/card.ts`
- discovery entry: root `AGENTS.md` Work defaults
- earliest capture layer: L0 `tests/checks/backlog/backlog-move.test.ts`
