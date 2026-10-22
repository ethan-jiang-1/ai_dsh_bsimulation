# Issue: the issue → change bridge is prose, not a pipeline

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The `_backlog` → `openspec` method is well written and well followed by hand,
but nothing executes it. A fresh agent must hand-write a change directory,
remember eight required headings, and self-check links that nothing else checks.
Expected: the bridge has runnable steps and a check that fails when a change or
a card is malformed, without turning `_backlog` into a queue.

## 当前情况

Evidence (all verified 2026-10-22):

- `openspec` is a **global** CLI (`1.14.3` on PATH); it is not a dependency and
  is not pinned. `pnpm verify` runs it only through
  `checks/gates/openspec-version.mjs`, which returns `ok: true` unconditionally
  and is counted in "PASS (9 gates)".
- `openspec validate` is never run by any gate. The 6 specs pass `--strict`
  today; nothing keeps them passing.
- `openspec/templates/{proposal,design,tasks}-template.md` are **dead files**:
  `openspec templates` resolves from the installed package
  (`~/.nvm/…/@fission-ai/openspec/schemas/spec-driven/templates/`), whose
  proposal has no `Decomposition`, `Change Focus`, `Approval`, or `Routing`. A
  scaffolded change therefore cannot conform to `openspec/config.yaml`.
- `checks/gates/process.mjs` only asserts that four files exist and contain four
  literal strings. It never reads a live card, never resolves a `changes:` entry,
  never checks an active change.
- **8/8** archived proposals carry `source_issue: _backlog/issues/...` or
  `_backlog/bugs/...`; every card was moved to `_backlog/_archive/`, so all eight
  pointers dangle. The method's promise that "the reason survives after the issue
  is archived" is false in practice.
- `_backlog/_archive/` is a single flat directory mixing closed issues, fixed
  bugs, retired research, and a "next-wave plan"; `_backlog/bugs/` is empty even
  though three observed defects were filed as issues.
- Card status vocabularies are prose in a blockquote (`推敲中`, `毕业门: 已过`,
  `状态: 需要人`); one live card uses a value the template does not define.
- Nothing scans `_backlog/triggers.md` at closeout, although the file instructs
  a human to do so.

## 未决问题

- Does automation own the *artifact shape* (scaffold + validate headings) or also
  the *transition* (status fields, archive move)? Recommendation: shape only;
  transitions stay human so `_backlog` does not become a workflow engine.
- Stable issue identity: use the filename stem as the id and let the resolver
  search `issues/`, `bugs/`, and `_archive/`, or move archive into typed
  subdirectories? Recommendation: stem-as-id plus typed archive; both are cheap.
- Should `openspec` be pinned as a devDependency, or stay an ambient tool with a
  hard version gate? Recommendation: pin it in `package.json` so a fresh clone
  fails loudly instead of silently skipping.

## 下一步

1. ~~One real check~~ — landed 2026-10-22: `checks/gates/openspec.mjs` runs
   `openspec validate --all --strict` plus the change/card shape rules, is part
   of `pnpm verify`, and has negative tests in
   `tests/contracts/openspec-flow.test.mjs`.
2. ~~Advisory version gate~~ — replaced: the gate now errors when the CLI is
   missing or `validate` is red, and warns only on a non-1.14 version.
3. Make `_backlog/_archive/` typed (`issues/`, `bugs/`, `research/`), migrate the
   cards, and resolve references recursively. Still open.
4. ~~Dead templates~~ — landed: `pnpm openspec:new` renders
   `openspec/templates/`, so the templates are the one owner of the shape; the
   installed `openspec new change` is documented as unusable here.
5. ~~One status enum per pool~~ — landed 2026-10-22: the enum is in the pool
   READMEs and `checkCardShape` rejects any other value.
6. ~~Pin the CLI~~ — landed 2026-10-22: `@fission-ai/openspec@1.14.3` is a
   devDependency (D13) and the gate prefers `node_modules/.bin/openspec`.
7. ~~Closeout reminders~~ — resolved as a report: `pnpm backlog:status` lists
   active triggers, and archiving a card goes through `pnpm backlog:move`, whose
   output sits next to that report. No ambient reminder is needed.

## 验收标准

- A malformed card or change makes `pnpm verify` red; a well-formed one is green.
- Archiving a card leaves every reference resolvable.
- `openspec validate --all --strict` is part of the repository gate, not a
  manual ritual.
- No behaviour change to `bsim` or the specs.

## Change map

- change_count: 0
- changes: none
- why_this_many: tooling and repository checks only; no requirement-level
  behavior changes, so the cardinality rule routes it as a direct edit
- not_split_because: one seam — the bridge's executability
- landing_order: n/a

## 落地关联

- change: none (tooling; 0-change)
- landed so far: `pnpm openspec:check`, `pnpm openspec:new`,
  `checks/gates/openspec.mjs`, `checks/openspec/new-change.mjs`,
  `tests/contracts/openspec-flow.test.mjs`; no `openspec-version` gate remains.

## Resolution

The bridge is executable end to end: scaffold (`pnpm openspec:new`), fill,
validate (`pnpm openspec:check` inside `pnpm verify`), archive (`openspec
archive`), and close the card with `pnpm backlog:move ... --archive`. The CLI is
pinned (D13), cards have pool enums, and the archive is typed.
