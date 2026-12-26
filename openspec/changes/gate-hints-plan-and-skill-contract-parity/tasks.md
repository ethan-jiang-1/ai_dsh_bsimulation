# Tasks

## 1. Wave 0.5 Gate Hints and Shipped Carrier Parity

- [x] 1.1 Add RED regression tests for BUG-1210 and BUG-1211 in `tests/contracts/preset-instruction-truth.spec.ts`
- [x] 1.2 Fix `gate-hints.ts:243` and align `method-library.md`, `simulate`/`synthesize`, Critic persona/skill, `journal.md`/`OWNERS.md`, and `start`/`intake`
- [x] 1.3 Run `pnpm build:pack && pnpm surface:record && pnpm probe:surface-audit && pnpm test:spec && pnpm test:e2e && pnpm test:checks && pnpm probe:eval -- --self-check`, commit together, run per-card `prove-red`, complete subagent review, and close out

## 2. Sighting

- [x] 2.1 Real entry: `deriveGateHints('plan', [...])` returns `candidates/C*/PLAN.md`, `surface-audit` reports `status=clean` (`violations: 0`), and `probe:eval --self-check` passes 29/29 slices
- [x] 2.2 Falsifier: per-card `pnpm backlog:prove-red` reverts each fix in a detached worktree, observes each card's named regression fail RED, then pass GREEN on HEAD

## Delivery Record

- 外部行为: `deriveGateHints('plan')` 修正为 `candidates/C*/PLAN.md`；补齐 `method-library.md`、对齐 `simulate`/`synthesize` PEV-A 草稿顺序、Critic 可选输入、`journal.md`/`OWNERS.md` 底部追加与 Lead/`bsim` 归属、`start`/`intake` 参数与开场交底一致性
- 影响面: `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `tests/contracts/preset-instruction-truth.spec.ts`, `snapshots/surface/assembled.json`, `docs/reference/extension-catalog.generated.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/journal.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OWNERS.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/method-library.md`
- 验收面: L0, L1, L3
- 证据等级: deterministic test
- 失败类: doc-runtime-parity-gap (repair hint path mismatch and shipped skill/scaffold contract drift)
- 选层理由: `tests/contracts/preset-instruction-truth.spec.ts` asserts real `deriveGateHints()` output and cross-carrier invariants; `probe:surface-audit` verifies byte ceilings and `probe:eval --self-check` verifies 29 slices
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack`, `pnpm surface:record` (profile/shared/standalone smoke PASS), `pnpm probe:surface-audit` (clean, `start/SKILL.md` 6109B/6270B, 0 violations), `pnpm catalog:gen` + `extension-catalog.spec.ts` (4/4 PASS), `snapshot-scenarios.e2e.ts` (4/4 PASS), `pnpm test:checks` (63s PASS), `pnpm probe:eval -- --self-check` (PASS 29 slices), per-card `pnpm backlog:prove-red` for BUG-1210 and BUG-1211 (full `test:spec`/`test:e2e`/`test:checks` re-run by `closeout --apply`)
- 证据坐标: `runtime/logs/wave05-test-checks.log`, `evalSetSha=379e291b98cb`, `_backlog/bugs/BUG-1210..1211`
- 先红检查: `preset-instruction-truth.spec.ts` failed 2/10 RED (`'candidates/C*/CANDIDATE.md' !== 'candidates/C*/PLAN.md'` and missing `domain-analysis` in `method-library.md`) before fixes
- 未执行的检查: credentialed live model eval slices (`--live`) not run in this environment because no live provider key is configured; deterministic carrier parity, surface budgets, and keyless 29-slice `self-check` verified only (static prose checks do not prove live model compliance)
- 删除项: 移除 `gate-hints.ts` 中不存在的 `CANDIDATE.md` 提示及 `journal.md`/`OWNERS.md` 中过时的 `newest on top` / `any role` 描述，替换为与运行时一致的 `PLAN.md` 与底部追加/Lead-`bsim` 归属
- 归属文件: `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `tests/contracts/preset-instruction-truth.spec.ts`, `snapshots/surface/assembled.json`, `docs/reference/extension-catalog.generated.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/journal.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/OWNERS.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/reference/method-library.md`

## Deviation Register

- `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, and 3 template files in `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/` refreshed to match the updated scaffold templates and Critic byte count (`2862` -> `2880`)
