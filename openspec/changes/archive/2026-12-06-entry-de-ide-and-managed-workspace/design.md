# Design: entry-de-ide-and-managed-workspace

## Context

- Checked rejected: R-001, R-003, R-009, R-040, R-049, R-059 (`openspec/rejected/platform.md`, `openspec/rejected/cockpit.md`)
- Touched planes: deterministic software plane (`packages/bizsim-pack/cordis.patch.yml` composition + `packages/bizsim-pack/src/host/default-workspace.mjs` workspace bootstrap/ensure). No prompt/agent changes.

## Goals / Non-Goals

- Goals:
  - Disable developer permission preset UI (`ui-permission`) by default via `cordis.patch.yml` while letting user profile patches re-enable it.
  - Set `ui-settings` (`@deepseek-ai/dsh-client-ui-settings`) `config.enabled: false` by default via `cordis.patch.yml` so developer code Diff / HTML preview views stay off while keeping `ui-open-in-app` enabled and letting user settings / profile patches override.
  - Set the dedicated default BizSim workspace title to `'BizSim'` (`DEFAULT_BSIM_WORKSPACE_TITLE`) through public `entity.setTitle('BizSim')` during creation/bootstrap when no sibling workspace already holds `'BizSim'`, keeping disk directory paths untouched (`default-bsim-workspace` / `config.defaultWorkspace.directoryName`).
- Non-Goals:
  - Never edit `vendor/dsh/` (`R-001`), mutate `~/.dsh` or hijack `default-workspace` (`R-009`), or hide `WorkspaceChip` via CSS/DOM tricks (`R-040`).

## Decisions

1. **Bundle defaults over fork**: Mirror `@deepseek-ai/dsh-client-ui-settings` in `packages/bizsim-pack/package.json#peerDependencies` and root `devDependencies`, and declare `- id: ui-settings` with `config: { enabled: false }` and `- id: ui-permission` with `disabled: true` in `packages/bizsim-pack/cordis.patch.yml`. Keep `ui-open-in-app` un-disabled so business users can open `FINAL.md` and deliverables natively.
2. **Safe workspace naming via `entity.setTitle('BizSim')`**: In `packages/bizsim-pack/src/host/default-workspace.mjs`, add `applyDefaultWorkspaceTitle(ctx, registry, entity)` called when creating/ensuring the dedicated default workspace (when `source === 'default'` on bootstrap, or inside `ensureDefaultBsimWorkspace`). Check `registry.list()` first for any other workspace whose `title === 'BizSim'` to avoid uniqueness collisions in host `workspace-controller`, and catch `entity.setTitle` errors with `ctx.logger.warn` so title naming never blocks workspace creation. On existing default workspaces whose `title` still equals the raw disk leaf `leaf`, apply `'BizSim'` idempotently unless duplicate exists.

## Alternatives

- CSS/DOM rewrite or removal of `WorkspaceChip` in `ui-workspace` — rejected by `R-040` and brittle against upstream layout refactors; public `entity.setTitle('BizSim')` propagates natively everywhere (`WorkspaceChip`, sidebar header, `Cases`).
- Disabling `ui-open-in-app` alongside `ui-settings` — removes one-click Finder/Word/Excel opening of `FINAL.md`, harming non-technical executive workflows.
- Promote to openspec/rejected/: no (local host composition and workspace naming follow existing `R-009` / `R-040` / `R-059` guardrails)

## Risks / Trade-offs

- If an older workspace on the same DSH home was manually named `BizSim`, the duplicate-title guard skips `setTitle` and leaves the raw leaf intact rather than throwing. Logged cleanly and completely reversible.
- Adding `ui-permission` and `ui-settings` rows updates the assembled bundle surface snapshot (`snapshots/surface/assembled.json`), handled via `--record-surface` in the same landing.

## Migration Plan

none
