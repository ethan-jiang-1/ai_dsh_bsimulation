# Tasks

## 1. Surface Gate & Reference Splits

- [x] 1.1 Move pure surface budget & KV-Cache prefix helpers into `checks/gates/surface-source.ts`, call `surfaceBudgetAndPrefixProblems(root)` inside `surfaceSourceProblems(root)` (zero new gate), and have `probes/analyze/surface-audit.ts` reuse and re-export them.
- [x] 1.2 Split `COMMUNICATION.md` and `OPERATIONS.md` into `<4 KB` topic files behind 1-hop indexes, delete their `SURFACE_HOTSPOT_CEILINGS` entries, and update `checks/README.md` + contract specs referencing moved sections.
- [x] 1.3 Add `instructionFileCandidates: [AGENTS.md, CURRENT.md]` to `analyst`, `critic`, `panelist`, and `validator` `preset.patch.yml` (verified against `vendor/dsh/packages/context/agent-instructions/src/config.ts`), tighten redundant worker language parentheticals to stay under `16500 B`.
- [x] 1.4 Relax `panelist` hard `(3)/(3)/(3)/(2)` padding quota in preset and `panel-review/SKILL.md`; add legacy (`>=3`) + relaxed (`1–3`, empty `kill_criteria`) + empty-required negative tests in `tests/lib/gates/artifact-gates.spec.ts`.
- [x] 1.5 Add H0 `Stop / 补充材料 (Recommended)` (on unusable material, preserving `Confirm option (recommended first)`) in `start/SKILL.md`, `COMMUNICATION-ZH.md`, `COMMUNICATION-EN.md`, and `OPERATIONS-HITL.md`, and concise slug naming rule in `start/SKILL.md`, `COMMUNICATION-ZH.md`, and `COMMUNICATION-EN.md`.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm surface:record`, `pnpm probe:surface-audit`, and `surface-source` gate run against the live worktree (results recorded in Delivery Record after verification).
- [x] 2.2 Falsifier: `tests/checks/gates/surface-source.test.ts` proves Pass -> Fail -> Pass on >4096 B unbudgeted file, volatile runtime expression, ISO timestamp, volatile prefix variable, `AGENTS.md` >100 lines, and `COMMUNICATION.md` >4096 B.
- [ ] Final verification & archive on master

## Delivery Record

- 外部行为: `surface-source` gate now enforces surface byte ceilings and KV-Cache prefix hygiene alongside snapshot diffing (32 gates unchanged); `COMMUNICATION*.md` and `OPERATIONS*.md` split into `<4 KB` topic files; worker presets auto-discover `AGENTS.md` and `CURRENT.md`; `panelist` drops padding quotas compatibly; H0 allows `Stop / 补充材料 (Recommended)` on unusable material and states a slug naming principle.
- 影响面: `_backlog/issues/2026-12-27-shape-agent-delivery.md`, `checks/README.md`, `checks/gates/surface-source.ts`, `docs/reference/extension-catalog.generated.md`, `probes/analyze/surface-audit.ts`, `packages/bizsim-pack/presets/analyst/preset.patch.yml`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/panelist/preset.patch.yml`, `packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-RULES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-COMMANDS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-HITL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS-STATE.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `snapshots/surface/assembled.json`, `tests/checks/gates/surface-source.test.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/executive-language.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/preset-instruction-truth.spec.ts`, `tests/contracts/presets.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt budget drift / KV-Cache prefix invalidation / broken doc reference / preset schema / verdict compatibility
- 选层理由: `tests/checks/gates/surface-source.test.ts`, `tests/contracts/*.spec.ts`, and `tests/lib/gates/artifact-gates.spec.ts` exercise the real gate/surface/preset contracts directly; live model compliance still requires `probe:trajectory` (not claimed here).
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm surface:record` (profile/shared/standalone smokes PASS), `pnpm probe:surface-audit` (`status=clean`, 68 files, 117035B, 4 hotspots, 0 violations, 0 kv-cache risks), targeted vitest (`14 passed / 200 tests`), `pnpm typecheck` PASS, `pnpm lint` PASS, `openspec validate agent-surface-budget --strict` PASS, `pnpm verify:fast` PASS (`30 gates; skipped pack-artifact, pack-install`)
- 证据坐标: `tests/checks/gates/surface-source.test.ts`, `tests/checks/analyze/surface-audit.test.ts`, `tests/checks/gates/dependency-direction.test.ts`, `tests/contracts/{presets,preset-instruction-truth,doc-contract,surface,spec-trace,carrier-consistency,kickoff-briefing,executive-language,template-skill-gate-conformance}.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/run/on-demand.e2e.ts`, `snapshots/surface/assembled.json` (on branch `feat/agent-surface-budget`)
- 先红检查: `tests/checks/gates/surface-source.test.ts` Pass -> Fail -> Pass fixture exercises all 6 failure classes before returning clean.
- 未执行的检查: full `pnpm test`, `pnpm verify:closeout`, `review-packet`, `openspec:archive`, live model trajectories (`probe:trajectory`) — deferred to master archive per task scope.
- 删除项: deleted duplicated file-walking / ceiling / prefix-risk code in `probes/analyze/surface-audit.ts` and deleted the `COMMUNICATION.md` (11440 B) and `OPERATIONS.md` (12320 B) exception entries from `SURFACE_HOTSPOT_CEILINGS`.

## Deviation Register

- `docs/reference/spec-trace.md` intentionally NOT updated pre-archive (`map-guard` checks delta merge state). Exact proof row to add at archive time for the ADDED `run/gates` requirement:
  `| run/gates | Surface-source gate enforces model-surface byte ceilings and KV-Cache prefix hygiene | \`tests/checks/gates/surface-source.test.ts\` :: surface-source enforces byte ceilings and KV-Cache prefix redlines (Pass -> Fail -> Pass) |`
