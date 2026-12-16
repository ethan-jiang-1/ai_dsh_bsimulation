# Tasks: pack-upgrade-recovery-and-shim

## 1. RED regression proofs

- [x] 1.1 Add failing regression tests matching each card's `## 修好判据`:
  - `BUG-795`: `tests/contracts/cockpit-client-interactions.spec.ts` :: `a drifted case exposes an accept-pack action that records pack_accept and unlocks writes`
  - `BUG-798`: `tests/cli/pack-compat-fallback.e2e.ts` :: `a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade`

## 2. Shared accept-pack writer, host route, shim refresh & UI button

- [x] 2.1 Create `packages/bizsim-pack/src/lib/pack-accept.ts` (`acceptPackForRun`, `refreshCaseCliShims`, `refreshWorkspaceCliShims`) and delegate `scripts/bsim/commands/compat.ts`
- [x] 2.2 Add host route `POST /bizsim/case/accept-pack` in `src/cockpit/routes.ts`; wire `refreshCaseCliShims` in `enterSession(bind)` (`src/host/workspace.ts`) and `bsim setup` (`scripts/bsim/commands/setup.ts`); update `pack-id.ts` & manual text (`AGENTS.md`, `OPERATIONS.md`)
- [x] 2.3 Add `acceptCasePack` + store invalidation + `CompatBreakerBanners` interactive Accept pack button with bilingual `zh`/`en` dictionary keys (`dossier.compatAcceptAction`, `dossier.compatAcceptPending`, `dossier.compatAcceptFailed`)
- [x] 2.4 Verify both regression tests + full client/CLI checks pass, plus `pnpm build && pnpm typecheck && pnpm lint && pnpm dup && pnpm openspec:check`

## 3. Sighting & Closeout

- [ ] 3.1 Run `pnpm backlog:prove-red` on `BUG-795` and `BUG-798`
- [ ] 3.2 Run independent `research` reviewer subagent (`seam: protocol`) and record reviewer ID in archive
- [ ] 3.3 Archive change `pack-upgrade-recovery-and-shim` and close `BUG-795` & `BUG-798`

## Delivery Record

- 外部行为: 处于 `compatible_drift`/`legacy` 的非只读案件在横幅显示「接受当前版本继续 / Accept current pack」按钮，点击后调用 `POST /bizsim/case/accept-pack` 经 `acceptPackForRun` 写入 `pack_accept`、刷新投影并解锁写命令；旧案件自带不含 `COMPAT_FALLBACK_VERBS` 的 `bin/bsim*` 在 `enterSession(bind)` / `bsim setup` / `acceptPackForRun` 自动刷新后可直接通过 `./bin/bsim status` 与 `./bin/bsim accept-pack` 恢复（未接受前写命令仍 exit 127 拒绝）。
- 影响面: `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/scripts/bsim/commands/compat.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/client/contract/actions.ts`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / ui / distribution
- 选层理由: `cockpit-client-interactions.spec.ts` verifies the real React button + read-only suppression, while `pack-compat-fallback.e2e.ts` runs real `./bin/bsim` subprocesses and host route `/bizsim/case/accept-pack` against drifted cases without `BSIM_PACK`.
- 台阶: 2
- 实际跑了什么: npx vitest run tests/contracts/cockpit-client-interactions.spec.ts tests/cli/pack-compat-fallback.e2e.ts tests/contracts/cockpit-cases-client.spec.ts tests/contracts/cockpit-client-surfaces.spec.ts (64/64), pnpm test:client:whole (45/45), npx vitest run tests/lib/run/, pnpm build, pnpm typecheck, pnpm lint (0 errors), pnpm dup (0 clones), pnpm openspec:check
- 证据坐标: tests/contracts/cockpit-client-interactions.spec.ts (BUG-795), tests/cli/pack-compat-fallback.e2e.ts (BUG-795 route & BUG-798)
- 先红检查: 两条回归均先跑确认 FAIL（BUG-795 缺失 `dossier.compatAcceptAction`; BUG-798 `./bin/bsim status .` 返回 exit 127），实装后全绿
- 未执行的检查: full repo `pnpm test` & `pnpm verify:fast` deferred to final end-of-goal full verification after BUG-806 closes

## Deviation Register

- none: fixed directly under `pack-upgrade-recovery-and-shim`
