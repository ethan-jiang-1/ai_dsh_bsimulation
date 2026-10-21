# Tasks

## 1. Guard

- [x] 1.1 Add process-gate assertions for the method, issue template, proposal
  template, and config (red first: `pnpm verify` failed before the helper fix)
- [x] 1.2 Keep the gate checks presence only; no judgment encoded

## 2. Method and entry points

- [x] 2.1 Add the 0/1/N table, split criteria, Change map, and `--skip-specs`
  correction to `_backlog/methods/issues-to-openspec.md`
- [x] 2.2 Add the rule to `AGENTS.md`, `CONTEXT-MAP.md`, `docs/00-index.md`,
  `docs/guides/60-dev-loop.md`, and `_backlog/README.md`
- [x] 2.3 Add `## Change map` to the issue template and `## Decomposition` to the
  proposal template
- [x] 2.4 Add the rule to `openspec/config.yaml`

## 3. Evidence and close

- [x] 3.1 Run `pnpm verify` and `pnpm test`
- [x] 3.2 Run `openspec validate backlog-change-cardinality --strict`
- [x] 3.3 Archive with `--skip-specs`; move the issue to `_backlog/_archive/`

## Delivery Record

- 外部行为: process/governance only; no runtime or pack behavior changed.
- 影响面: `_backlog` method and templates, OpenSpec config/template, repo entry
  docs, process gate.
- 实际跑了什么: `pnpm verify`, `pnpm test`, `openspec validate
  backlog-change-cardinality --strict`, `openspec archive --skip-specs`.
- 未执行的检查: no model run; not applicable to a process-only change.

## Deviation Register

- none: the capability table was initially misplaced during the edit and was
  restored before validation; no delivered deviation.
