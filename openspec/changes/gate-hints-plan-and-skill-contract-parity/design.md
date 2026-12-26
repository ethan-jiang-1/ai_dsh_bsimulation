# Design

## Context

- Touched plane: runtime repair hints (`packages/bizsim-pack/src/lib/gate-hints.ts`) plus shipped presets, skills, and scaffold docs (`seam: gate`).
- Checked rejected: R-015, R-018

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md` | `deriveGateHints('plan', [...])` | Returns nonexistent `candidates/C*/CANDIDATE.md` | `tests/contracts/preset-instruction-truth.spec.ts :: deriveGateHints plan default names candidates/C*/PLAN.md and every default hint matches a real case artifact` |
| `BUG-1211-skill-and-scaffold-order-method-journal-drift` | Reading shipped skills/presets/scaffold templates | Method list, PEV-A/assessment order, Critic inputs, `journal.md` direction/owner, and `start`/`intake` parity drift from runtime | `tests/contracts/preset-instruction-truth.spec.ts :: shipped skills, method-library, simulate/PEV order, critic inputs, and journal ownership stay mutually consistent` |

## Goals / Non-Goals

- Goals: Restore parity between `gate-hints.ts`, `method-library.md`, `simulate`/`synthesize`, Critic persona/skill, `journal.md`/`OWNERS.md`, and `start`/`intake`, keeping every resident byte budget green.
- Non-Goals: Changing runtime gate logic, `role-guard.ts`, `ledger.ts`, or `vendor/dsh/`.

## Decisions

1. **Gate repair hints**: Point `GATE_DEFAULTS.plan.file` to `'candidates/C*/PLAN.md'`, matching `gates/plan.ts`.
2. **Method catalog**: Add `domain-analysis` and `multi-period-cashflow` rows to `reference/method-library.md` so both shipped analysis/simulation skills are discoverable.
3. **PEV-A / assessment order**: Clarify in `simulate/SKILL.md` that a draft `assessment/ASSESSMENT.md` and `assessment/DECISIONS.md` exist before independent `validator` PEV-A runs, and clarify in `synthesize/SKILL.md` that it finalizes the drafted assessment plus `DECISION.json`, brief, and H1.
4. **Optional Critic inputs**: Note in `critic/preset.patch.yml` and `critic/skills/red-team/SKILL.md` that `assessment/` and `panel/` are read when already drafted / if present.
5. **Journal truth**: Update `journal.md` and `OWNERS.md` to match `ledger.ts` (appended at bottom) and `role-guard.ts` (Lead / `bsim` only; workers cannot write `journal.md`).
6. **`start`/`intake` parity**: Add terse `--authorize-candidates` reminder in `start/SKILL.md` (staying strictly `<= 6,270 B`) and kickoff-briefing / plain-language H0 header (`确认问题` / `"Frame"`) note in `intake/SKILL.md`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `deriveGateHints('plan', ...)` | empty `errors` -> `[]` | unmatched error text -> falls back to `GATE_DEFAULTS.plan` | `CANDIDATE.md` never returned | returns `candidates/C*/PLAN.md` | stateless | deterministic |
| Shipped carrier parity test | missing file throws ENOENT | stale `newest on top` / `any role` / `CANDIDATE.md` fails test | missing `domain-analysis` or `multi-period-cashflow` fails | all 5 parity invariants pass | checked statically in CI | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `surface-audit` / `preset-instruction-truth.spec.ts` | reads canonical tracked pack files | throws on missing carrier file |

## Alternatives

- Raising `start/SKILL.md`'s `6,270 B` ceiling to copy verbose text from `intake/SKILL.md`: rejected per `R-015` (resident surface budgets stay tight).
- Promote to openspec/rejected/: no (local parity fixes enforcing existing R-015, R-018, and runtime contracts)

## Risks / Trade-offs

- Editing shipped presets/skills shifts `behaviorDigest`/`assetsDigest` and `snapshots/surface/*`; refresh via `pnpm surface:record` and verify with `pnpm probe:surface-audit` + `pnpm probe:eval -- --self-check`.
- Static carrier tests prove prose/path parity only — not live model compliance (explicitly recorded in `Delivery Record.未执行的检查`).

## Migration Plan

none (zero run schema migration; new runs receive updated scaffold templates automatically).
