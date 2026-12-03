# Design

## Context

- Owner: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs` (`setup` CLI command, deterministic software plane).
- Existing guard: `packages/bizsim-pack/src/lib/workspace.mjs` exports both `assertWorkspaceBoundary` (read-only boundary refusal on root/pack/DSH-home) and `assertWorkspace(..., { create })` (directory creation + non-bundle/non-run-set checks).
- Spec authority: `openspec/specs/platform/deployment/spec.md::Setup validates the profile and records an installed deployment` forbids leaving a created workspace on failure (including missing `dsh-bizsim-pack` or empty `SKILL.md` root).

## Goals / Non-Goals

- Goal: Ensure `bsim setup --create` never creates `<workspace>` until all preflight checks pass, while still rejecting protected roots before touching `$DSH_HOME`.
- Non-Goal: Do not alter `ensureWebProfile` DSH profile creation semantics or relax `deployment/spec.md`.

## Decisions

- Split workspace check in `setup.mjs` into two phases:
  1. Before `ensureDirectory(home)`: if `flags.create === true` and `!fs.existsSync(candidate)` (and no `lstatSync` entry such as a broken symlink), call `assertWorkspaceBoundary(canonicalPath(candidate), { packRoot: pack.root, home })` without `mkdirSync`; otherwise run `assertWorkspace(candidate, { packRoot: pack.root, home, create: false })` immediately.
  2. After `ensureWebProfile`, bundle, pack, `installedIdentity`, `profileManifest`, `cli`, and `skillRootCheck` all pass: call `assertWorkspace(wsCandidate, { packRoot: pack.root, home, create: true })` right before `writeSetup`.

## Alternatives

- Relax `deployment/spec.md` to allow leftover empty workspace directories on failed `setup --create`: rejected because partial side effects on failed CLI setup violate fail-before-write hygiene and contradict the spec's explicit negative requirement.

## Risks / Trade-offs

- If `BSIM_WORKSPACE` is passed to `ensureWebProfile` in `env`, it carries the canonical candidate path string without creating the directory on disk until preflight succeeds.

## Migration Plan

- none
