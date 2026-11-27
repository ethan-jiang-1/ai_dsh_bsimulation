# Design: e2e-probes-post-r2-alignment

## Context

Wave 2 landed security and UX fixes across `BriefTab`, `AskOptions`, `FinalLink`, and `Cases`:
- Read-only evidence buttons now render inside `.bsim-doc-actions`, and `AskOptions` renders a fold toggle (`aria-expanded`) inside `.bsim-doc`.
- Symlinked `FINAL.md` deliverables are omitted by `FinalLink` (`BUG-292`) while `/bizsim/final?run=<runPath>` still refuses them with `400` (`symlink-final`).
- Pace radio choices in `SettingsGroup` render `label.bsim-choice` wrapping `<input type="radio" name="pace">` and two spans separated by `' — '`.
- `cockpit-shot.mjs` accepts `--workspace runs/<slug>` (or `<project>/runs/<slug>`), which requires picking `<project>` in DSH's workspace switcher while locating `<slug>` in the Cases hub, and must fail loudly rather than writing misleading exit-0 screenshots when navigation fails.

## Goals / Non-Goals

- Align `J4`, `J5`, `J9`, and `J13` in `probes/e2e/journey.mjs` with HEAD.
- Align `probes/e2e/cockpit-shot.mjs` workspace resolution and non-zero failure exits.
- Non-Goal: altering product behavior (`packages/bizsim-pack/`) or adding new product specs (`--no-spec`).

## Decisions

- Exclude `.bsim-doc-actions`, `.bsim-link`, and `[aria-expanded]` inside `.bsim-doc` when counting interactive HITL answer controls in `J4`/`J5`.
- Assert `!href` on `case-symlink` in `J9` AND probe `/bizsim/final?run=<case-symlink>` directly for HTTP `400` (`symlink-final`).
- Match pace choice by normalized `label.bsim-choice` text paired with `input[name="pace"]` in `J13`.
- Detect `path.basename(path.dirname(workspace)) === 'runs'` in `cockpit-shot.mjs` to split `wantedWorkspace` (`path.basename(path.dirname(path.dirname(workspace)))`) from `wantedCase` (`path.basename(workspace)`), and throw errors when any required DOM/picker step fails.

## Alternatives

- Relaxing `cockpit-shot` failures to warnings: rejected because probe exit 0 on missing workspace masks regressions.

## Risks / Trade-offs

- If `--workspace` is passed as a bare project path (without `/runs/<slug>`), `wantedWorkspace` equals `wantedCase` (`path.basename(workspace)`), preserving project-level `cases`/`brief`/`decision` captures.
