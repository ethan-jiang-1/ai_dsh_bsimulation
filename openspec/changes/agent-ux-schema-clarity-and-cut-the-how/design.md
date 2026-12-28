# Design

## Context

- Touched plane(s): model-visible agent plane (`presets/`, `SKILL.md`) + deterministic calc error formatting (`src/lib/calc.ts`).
- Checked rejected: `R-014` (5-role roster unchanged), `R-015` (resident `lead <= 6200 B`, total `<= 16500 B`, concise on-demand skills), `R-017` (no dangling goal on pure Q&A/summaries; one card per checkpoint), `R-054` (live `repeat=3` `--compare` with byte-identical `evalSetSha`), `R-062` (evidence-backed changes grounded in Wave 1 transcripts, zero blind guardrail stripping).

## Goals / Non-Goals

- Goals: eliminate all 6 Disease-B transcript bottlenecks revealed by Wave 1's clean baseline and measure net delta via strict `--compare` (`evalSetSha=1d2876260729...`).
- Non-Goals: modify eval cases/fixtures (would break strict `evalSetSha` parity for `--compare`); change host guards or `vendor/dsh/`.

## Decisions

1. Tighten Lead routing in `preset.patch.yml` to distinguish (a) pure conceptual Q&A (0 tools, no goal), (b) plain-English BP takeaway / status lookup (minimal read, no `intake`/`GOAL`/`RUN`/H0/goal), and (c) substantive intake/modeling/stage work. Also prohibit reading `node_modules/dsh-bizsim-pack/{src,scripts}/` and parent directories.
2. Make `basis/SKILL.md` self-contained with the exact minimal `basis/basis.json` example, 3-step command order (`advance --to basis` -> `--seed-sources` -> write JSON/MD + `basis --write`), and explicit `FC-*`/`DP-*`-only `frame_ref` rule.
3. Add pre-H0 `check --gate frame` timing warning in `intake/SKILL.md` and existing-verdicts direct `read` + `panel tally --write` path in `simulate/SKILL.md`.
4. Clarify zero-touch `EXECUTE.md`/`panel/verdicts/*` (even existence checks) and `iter-1` starting lane in `validator/preset.patch.yml` and `pev-validate/SKILL.md`.
5. Append registered formula IDs to `computeMetric`'s `unknown formula_ref:` error in `src/lib/calc.ts` while preserving the existing error prefix.

## Alternatives

- Edit `organic-panel-disagreement/case.json` to expand toy verdict stubs: deferred because modifying `cases-organic/` changes `evalSetSha` and breaks strict apples-to-apples `--compare` against Wave 1.
- Raise `leadPatchBytes` ceiling above `6200 B`: rejected per `R-015`; trimmed phrasing keeps Lead strictly under ceiling.
- Promote to openspec/rejected/: no (transcript-calibrated prompt/schema/error clarity updates inside existing contracts)

## Risks / Trade-offs

- Shorter routing prose in `lead/preset.patch.yml` must preserve all `carrier-consistency.spec.ts` anchor phrases and `lead-short` L2 replay parity (verified immediately by `presets.spec.ts`, `carrier-consistency.spec.ts`, and `tests/evidence/`).

## Migration Plan

none
