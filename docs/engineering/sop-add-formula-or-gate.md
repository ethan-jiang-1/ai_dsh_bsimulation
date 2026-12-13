# SOP: Add a Closed Formula or Product Run Gate

> Read when: you are adding or updating a deterministic closed formula or a product run gate in BizSim.

Deterministic metrics and phase gates must remain single-source, audit-reproducible, and fail-closed on unit or domain violations.

## A. Adding a Closed Formula

1. **Edit the single source**: update `packages/bizsim-pack/src/shared/what-if.ts` ONLY (never re-declare formula tables inside `packages/bizsim-pack/src/lib/` or `packages/bizsim-pack/src/client/`):
   - Register the formula in `SHARED_FORMULAS` (`params`, `unit`, `decimals`, `compute`).
   - Add parameter domain bounds in `SHARED_DOMAIN_CHECKS` and `DRIVER_DOMAIN_RULES`.
   - Add the default English label in `SHARED_METRIC_LABELS`.
   - Add any currency, scale, or count unit invariant in `UNIT_MONEY_PIN` / `UNIT_COUNT_PIN` or `formulaUnitError` per [R-033](../../openspec/rejected/artifacts.md#r-033).
2. **Add bilingual Cockpit labels (`zh` + `en`)**: add `studio.metric.<formula_ref>` entries in both `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts` and `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`.
3. **Tests & spec conformance**:
   - Add positive + physical-domain negative + unit-mismatch tests in `tests/lib/method/calc.spec.ts` and Studio label/isomorphism checks in `tests/contracts/cockpit-studio.spec.ts`.
   - Update `openspec/specs/artifacts/scenarios/spec.md` when external supported formulas expand.
4. **Rebuild & refresh catalog**:
   ```sh
   pnpm build:pack
   pnpm catalog:gen
   pnpm typecheck && pnpm test:spec && pnpm verify:fast
   ```

## B. Adding or Changing a Product Run Gate (`bsim check`)

1. **Implement one gate per file**: create `packages/bizsim-pack/src/lib/gates/<gate-name>.ts` returning `GateCheckResult` (`{ ok, errors }`), respecting read-only lock-free `check` ([R-026](../../openspec/rejected/run.md#r-026)) and AST/JSON readers over ad-hoc Markdown regex ([R-024](../../openspec/rejected/run.md#r-024)).
2. **Register once**: add the gate to `CHECKS` (and `PHASE_LOG_GATES` / phase map if phase-bound) in `packages/bizsim-pack/src/lib/check.ts` and `packages/bizsim-pack/src/lib/gates/phase-gates.ts`.
3. **Sync documented `--gate` lists & coverage baseline**:
   - `tests/contracts/doc-contract.spec.ts` checks documented gate tables against `GATES`.
   - Update `checks/quality/coverage-baseline.json` when adding a new product source file.
4. **Add red-first gate tests**: add `tests/lib/gates/<gate-name>.spec.ts` and register it in `tests/lib/README.md`.
5. **Rebuild, refresh catalog, and verify**:
   ```sh
   pnpm build:pack
   pnpm catalog:gen
   pnpm typecheck && pnpm test && pnpm verify:fast
   ```

## See also

- [Customization architecture](customization-architecture.md)
- [SOP: Add a Simulation Method](sop-add-simulation-method.md)
- [Extension catalog](../reference/extension-catalog.generated.md)
- [Simulation method & artifact specs](../architecture/simulation-method.md)
