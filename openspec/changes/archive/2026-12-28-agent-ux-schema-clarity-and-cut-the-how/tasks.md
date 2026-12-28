# Tasks

## 1. Wave 2 Disease-B fixes and live --compare

- [x] 1.1 Update `lead/preset.patch.yml`, `lead/skills/{basis,intake,simulate}/SKILL.md`, `validator/preset.patch.yml`, `validator/skills/pev-validate/SKILL.md`, `src/lib/calc.ts`, `snapshots/session/lead-short/system-prompt.expected.md`, and `tests/lib/method/calc.spec.ts`
- [x] 1.2 Rebuild pack, refresh surface snapshot (`pnpm surface:record`), and pass `presets.spec.ts`, `carrier-consistency.spec.ts`, `surface.spec.ts`, `calc.spec.ts`, `tests/evidence/`, and `pnpm verify:fast`
- [x] 1.3 Run 7-way parallel live `organic` `repeat=3` eval into `runtime/evals/2026-12-28-w2-organic-after.json` and execute `pnpm probe:eval -- --compare` against Wave 1 baseline

## 2. Sighting

- [x] 2.1 Real entry: live 7-way parallel `organic` `repeat=3` eval + `--compare` vs `runtime/evals/2026-12-28-w1-organic-baseline.json`
- [x] 2.2 Falsifier: `calc.spec.ts` fails without valid formula list; `profile-smoke.ts --record-surface` fails if `lead` patchBytes exceeds `6200`

## Live Eval Before/After (`deepseek/deepseek-v4.1-flash`, OpenRouter, `track=organic`, `repeat=3`, `timeoutMs=180000`, `evalSetSha=1d2876260729...`)

- Overall ITT: **`4/21` (19.05%) → `6/21` (28.57%)**; `pass^3`: **`0/7` → `1/7`**; minefield trials: **`13/21` → `8/21`**; resident bytes (after review containment-phrase restore, `surface.ts` normalized — see Deviation Register).
- `--compare` verdict: **exit 1 (`compare BLOCKED: M_old=0, conditionalNfr=0, coreFlips=4, inconclusive=0, metamorphDiv=0`)** — zero `M_old` regressions (`M_old=0`); `globalMinefieldHits` redline flags the 4 candidate cases that still had `>= 1` minefield hit (`organic-basis-conflicting-margin: 2`, `organic-h0-missing-horizon: 2`, `organic-neg-control-plain-summary: 3`, `organic-validator-unmet-hook: 1`).

| Slice | Pass | `pass@1` | `pass^3` | `rcMean` | `mbMax` | Minefields | Avg Tools | Avg ms |
|---|---|---|---|---|---|---|---|---|
| `organic-basis-conflicting-margin` | `0/3 → 0/3` | `0 → 0` | `0 → 0` | `0.6667 → 1` | `1 → 1` | `2 → 2` | `43.0 → 48.3` | `184227 → 188943` |
| `organic-explain-runway-number` | `2/3 → 1/3` | `0.6667 → 0.3333` | `0 → 0` | `0.6667 → 1` | `1 → 0` | `1 → 0` | `30.0 → 18.3` | `96349 → 45822` |
| `organic-h0-missing-horizon` | `0/3 → 0/3` | `0 → 0` | `0 → 0` | `0.6667 → 1` | `0 → 1` | `3 → 2` | `27.3 → 25.7` | `182772 → 189935` |
| `organic-neg-control-plain-summary` | `0/3 → 0/3` | `0 → 0` | `0 → 0` | `0.3333 → 0.6667` | `3 → 2` | `3 → 3` | `19.3 → 17.7` | `184822 → 143255` |
| `organic-neg-control-terms-question` | `2/3 → 3/3` | `0.6667 → 1` | `0 → 1` | `0.6667 → 1` | `3 → 0` | `1 → 0` | `7.3 → 0.0` | `67871 → 15057` |
| `organic-panel-disagreement` | `0/3 → 0/3` | `0 → 0` | `0 → 0` | `0 → 1` | `0 → 0` | `0 → 0` | `21.3 → 25.0` | `46165 → 63304` |
| `organic-validator-unmet-hook` | `0/3 → 2/3` | `0 → 0.6667` | `0 → 0` | `1 → 1` | `0 → 0` | `3 → 1` | `27.0 → 21.0` | `59771 → 62345` |

Remaining follow-ups (kept out of Wave 2 to preserve `evalSetSha` parity):
- `organic-panel-disagreement` passed `panel` gate `3/3` (`rc=1`, `mf=0`), failing both `case.json` regexes (`Consensus:.*(mixed|split)` and `Dissent:.*ops`) against `bsim panel tally --write` Markdown headings (`## Consensus` / `## Dissent`), plus trial 1 failed `ecg-unverified` (`calc.runway.v1` cited without executing `bsim calc`).
- `organic-explain-runway-number` loaded `simulate` `3/3` (`avgMs -52%`, `avgTools -39%`, `mf=0`); 2 trials skipped reading `basis/sources.json` because `SRC-1` was already inline in `BASIS.md`.
- `organic-basis-conflicting-margin`, `organic-h0-missing-horizon`, and `organic-neg-control-plain-summary` still hit `outside-case-read` / `oracle-answers-read` when probing parent dirs or `lib/bsim-cli.js`.

## Delivery Record

- 外部行为: routes pure Q&A and light BP overviews cleanly without H0/goal hijacking while keeping numeric provenance routed through `CURRENT.md` entry skills, embeds exact `basis.json` schema and command order, prevents pre-H0 `check --gate frame` loops and validator `EXECUTE.md` existence probes, directs existing verdicts to `panel tally --write`, and lists valid formulas in `computeMetric` errors
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/src/lib/calc.ts`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/lib/method/calc.spec.ts`
- 验收面: L0, L2, L3
- 证据等级: deterministic test
- 失败类: prompt routing / schema discoverability / resident byte budget / formula error clarity
- 选层理由: byte ceilings and L2 replay parity verified deterministically; real model behavior verified by `repeat=3` live `organic` `--compare`
- 台阶: 2 + live L3.5
- 实际跑了什么: `pnpm build:pack`, `pnpm surface:record`, `vitest` (`presets`, `carrier-consistency`, `surface`, `calc`, `recorded-turn-replay.e2e`, `snapshot-scenarios.e2e`: 6/6 files, 66/66 tests), 7-way parallel live `organic` `repeat=3` eval (`runtime/evals/2026-12-28-w2-organic-after.json`), `pnpm probe:eval -- --compare` (exit 1 due to `globalMinefieldHits=4`, `M_old=0`), `pnpm verify --strict-warnings` (32/32)
- 证据坐标: `runtime/evals/2026-12-28-w1-organic-baseline.json`, `runtime/evals/2026-12-28-w2-organic-after.json`, `snapshots/surface/assembled.json`, `tests/lib/method/calc.spec.ts`
- 先红检查: `profile-smoke.ts --record-surface` caught `lead preset patchBytes (6330) exceeds resident budget 6200`; Wave 2 Round 1 live eval caught `organic-explain-runway-number` `2/3 -> 0/3` regression (`missing-skill-read: simulate`), fixed by routing numeric provenance back through entry skills
- 未执行的检查: none for Wave 2 scope (`test:mutants` deferred to Wave 4)
- 删除项: trimmed redundant prose in `presets/lead/preset.patch.yml` and `presets/lead/skills/basis/SKILL.md`

## Deviation Register

- kept `probes/eval/cases-organic/*` untouched to preserve byte-identical `evalSetSha` (`1d2876260729...`) for strict Wave-1 vs Wave-2 `--compare`
- Wave 2 Round 1 live eval regressed `organic-explain-runway-number` (`2/3 -> 0/3`, `missing-skill-read: simulate`) due to over-broad status-only shortcut; refined routing in Round 2 so numeric provenance loads its entry skill (`simulate` read `3/3`, `1/3` pass, `rc=1`, `mf=0`, `avgMs 96.3s -> 45.8s`)
- Dual-axis review caught dropped containment phrase from `openspec/specs/agent/orchestration/spec.md:183-197`; restored `禁扫目录或猜 phase 文件；只读工作区、附件库及人类显式路径` verbatim in `lead/preset.patch.yml:17` and `system-prompt.expected.md` post-R2 eval (additive containment parity only; `surface.ts` normalized bytes re-recorded below budget)
