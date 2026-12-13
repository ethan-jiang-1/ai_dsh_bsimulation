# SOP: Add an Industry Profile, Role Skill, or Scaffold

> Read when: you are adding industry guidance, domain checklists, role skills, or run scaffold templates to BizSim.

Follow this checklist to extend domain or industry guidance cleanly without inflating per-turn context or breaking worker isolation.

## 1. Choose the Right Carrier

- **Industry / analytical procedure**: add or refine an on-demand skill under `packages/bizsim-pack/presets/<role>/skills/<skill-name>/SKILL.md` (loaded on demand only when relevant, keeping resident patches lean per [R-015](../../openspec/rejected/agent.md#r-015)).
- **Standard case file structure / prompts**: update templates under `packages/bizsim-pack/scaffold/templates/` (`scaffold/`).
- **Never track repo-root `.agents/`**: tracked `.agents/` entries fail `checks/gates/hygiene.ts`.

## 2. Guardrails to Check Before Editing

1. **Resident prompt byte limits (`R-015`)**: `lead` patch `<= 6,200 B`, total patches `<= 16,500 B`, skill catalog `<= 2,200 B`. Keep bulky checklists inside `SKILL.md`, never in `preset.patch.yml` resident instructions.
2. **Strict role separation (`R-014`)**: `lead` owns `bash`, web, HITL (`ask_user_question`), goal, and `present`; never mount those tools on `analyst`, `critic`, `panelist`, or `validator`.
3. **English structural headings (`R-018`)**: localize prose explanations if bilingual, but keep Markdown headings, IDs (`B-*`, `D-*`, `SRC-*`), and field names in English.
4. **Basis purity (`R-032`)**: keep formulas and scenario ranges out of `basis/BASIS.md`.
5. **Runtime skill inventory limit**: check if any pack test pins role skill directories or tool parity (`tests/contracts/tool-parity.spec.ts`, `tests/contracts/presets.spec.ts`).

## 3. Execute & Sync Generated Artifacts

1. Author the skill `SKILL.md` with clear trigger conditions, inputs, outputs, and CLI commands matching live `COMMANDS` and `GATES`.
2. Update any impacted template or manual references while preserving `carrier-consistency.spec.ts` alignment.
3. Refresh generated repository snapshots and extension inventory:
   ```sh
   pnpm build:pack
   pnpm surface:record
   pnpm catalog:gen
   ```
4. Verify:
   ```sh
   pnpm test:spec
   pnpm catalog:check
   pnpm verify:fast
   ```

## See also

- [Customization architecture](customization-architecture.md)
- [Plugin authoring](plugin-authoring.md)
- [Extension catalog](../reference/extension-catalog.generated.md)
- [Roles and PEV architecture](../architecture/roles-and-pev.md)
