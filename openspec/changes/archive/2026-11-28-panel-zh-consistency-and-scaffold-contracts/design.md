# Design

## Context

`checkChairConsistency` in `packages/bizsim-pack/src/lib/gates/panel.mjs` enforces that `PANEL.md` neither averages away disagreement nor claims false unanimity. Previously, split checks matched only English `/\b(mixed|split)\b/` and empty dissent checked only `none|no dissent|n/a|—|-`. Simultaneously, `scaffold/templates/run/` omitted `assessment/ASSESSMENT.template.md` and `simulate/SKILL.md` omitted the 5-value verdict enum (`strong_support|support|conditional|oppose|strong_oppose`).

## Goals / Non-Goals

- **Goals**:
  - Accept genuine Chinese split-consensus phrasing (`分歧`, `分化`, `未达成一致`, `意见不一`, `保留意见`, `混合`, mixed support/oppose pairs) when verdicts differ.
  - Reject Chinese false unanimity (`全票一致`, `一致通过`, `完全一致`, `共识一致`, `无分歧`, `无异议` without split indicators) and reject empty Chinese dissent (`无`, `无分歧`, `无异议`, `暂无`, `没有分歧`) when verdicts differ.
  - Ship `scaffold/templates/run/assessment/ASSESSMENT.template.md` with brief region markers and state the 5-value verdict enum cleanly in `simulate/SKILL.md` without breaching prompt byte ceilings.
- **Non-Goals**:
  - Relaxing the 3-distinct-lens rule or weakening consensus/dissent contradiction detection.

## Decisions

1. **Dedicated predicates `isSplitConsensus` and `isNoDissent`**: Evaluate normalized lowercase strings safely in helper functions, checking negative false-unanimity patterns separately from split signals so contradictory phrasing (`存在分歧` vs `全票一致，无分歧`) is classified accurately.
2. **Scoped scaffold additions (`ASSESSMENT.template.md`)**: Keep `verdict.template.json` strictly valid JSON and document the 5-value verdict enum in `simulate/SKILL.md` right where the Lead prompts panelists. Keep skill edits within `presets/` SKILL files (zero growth in `preset.patch.yml` or catalog frontmatter).

## Alternatives

- Accepting any non-empty Chinese `## Consensus` string when verdicts differ: rejected because false unanimity ("一致通过") must still fail closed.

## Risks / Trade-offs

- Check `on-demand.e2e.mjs` and `shipped-surface.e2e.mjs` to ensure adding `scaffold/templates/run/assessment/ASSESSMENT.template.md` passes template seeding and pack surface tests cleanly.

## Migration Plan

- Pure additive/compatible contract improvement; existing valid `PANEL.md` reports remain green.
