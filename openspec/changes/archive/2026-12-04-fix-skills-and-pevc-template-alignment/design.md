# Design: fix-skills-and-pevc-template-alignment

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-497` | Lead follows `candidate/SKILL.md` `## Route` verbatim | `advance --to candidates` precedes `decide --type candidate_selection`, failing `candidate_selection is recorded at reviewed` | `tests/contracts/presets.spec.mjs :: candidate skill orders candidate_selection decide at reviewed before advance to candidates` |
| `BUG-512` | Lead/Validator follow `candidate/SKILL.md`, `pev-validate/SKILL.md`, and `PEV-C` templates | Missing `## Execution Readiness Summary` and `comparison_round` fail `plan` and `pev` gates | `tests/contracts/presets.spec.mjs :: PEV-C templates pev-validate skill and candidate skill align comparison_round and Execution Readiness Summary` |
| `BUG-513` | Lead follows `deliver/SKILL.md` on multi-member comparison set | Omitting `--candidate` fails `resolveDispositionCandidate`, and `step 2b` does not exist | `tests/contracts/presets.spec.mjs :: deliver skill requires explicit candidate flag for multi-member comparison sets and drops missing step 2b ref` |

## Context

Model-visible agent plane: shipped Lead & Validator `SKILL.md` prompts and `PEV-C` scaffold templates (`packages/bizsim-pack/presets/`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/`).

## Goals / Non-Goals

- Goals: Align prompt command order, required section names, `comparison_round` template headers, and multi-member `--candidate <id>` instructions with deterministic gates.
- Non-Goals: Modifying gate implementations in `decisions.mjs`, `ledger.mjs`, `gates/plan.mjs`, or `gates/pev.mjs`.

## Decisions

1. In `presets/lead/skills/candidate/SKILL.md`, update `Execution Readiness` to `Execution Readiness Summary` and reorder `## Route` so `bsim decide <run> --type candidate_selection --option select --candidates <ids>` executes at `reviewed` before `bsim advance <run> --to candidates`.
2. Add `- comparison_round: <n>` to `PEV-C/PLAN.template.md` and `PEV-C/VALIDATE.template.md` and instruct `presets/validator/skills/pev-validate/SKILL.md` to propagate `comparison_round` when applicable.
3. In `presets/lead/skills/deliver/SKILL.md`, remove `(see step 2b)` and instruct passing `--candidate <id>` for multi-member comparison sets without a single `state.active_candidate` while allowing omission/matching only when `state.active_candidate` is already fixed.

## Alternatives

- Weakening `gates/pev.mjs` or `ledger.mjs` to infer missing comparison headers/candidates: rejected because those strict checks protect comparison-round integrity and explicit candidate disposition.

## Risks / Trade-offs

- Keeping PEV-C and skill wording compact preserves assembled prompt budget ceilings verified by `presets.spec.mjs`.

## Migration Plan

`none`
