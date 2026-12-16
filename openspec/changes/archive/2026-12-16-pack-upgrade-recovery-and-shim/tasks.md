# Tasks: pack-upgrade-recovery-and-shim

## 1. RED regression proofs

- [x] 1.1 Add failing regression tests matching each card's `## 修好判据`:
  - `BUG-795`: `tests/contracts/cockpit-client-interactions.spec.ts` :: `a drifted case exposes an accept-pack action that records pack_accept and unlocks writes`
  - `BUG-798`: `tests/cli/pack-compat-fallback.e2e.ts` :: `a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade`

## 2. Shared accept-pack writer, host route, shim refresh & UI button

- [x] 2.1 Create `packages/bizsim-pack/src/lib/pack-accept.ts` (`acceptPackForRun`, `refreshCaseCliShims`, `refreshWorkspaceCliShims`) and delegate `scripts/bsim/commands/compat.ts`
- [x] 2.2 Add host route `POST /bizsim/case/accept-pack` (with `symlinkedRunRefusal`) in `src/cockpit/routes.ts`; wire `refreshCaseCliShims` in `enterSession(bind)`, `enterDormantSession(bind)`, and `bsim setup`; update `pack-id.ts` & manual text (`AGENTS.md`, `OPERATIONS.md`)
- [x] 2.3 Add `acceptCasePack` + store invalidation + `CompatBreakerBanners` interactive Accept pack button (`busyRef` double-click guard) with bilingual `zh`/`en` dictionary keys
- [x] 2.4 Verify both regression tests + full client/CLI checks pass, plus `pnpm build && pnpm typecheck && pnpm lint && pnpm dup && npx tsx checks/verify/verify.ts --fast` (32/32 gates PASS)

## 3. Sighting & Closeout

- [x] 3.1 Run `pnpm backlog:prove-red` on `BUG-795` and `BUG-798`
- [x] 3.2 Run independent `research` reviewer subagent (`seam: protocol`) and record reviewer ID (`subagent:0b6c3135-f53a-43ba-a1fa-9da1cd55ca2a`)
- [x] 3.3 Archive change `pack-upgrade-recovery-and-shim` and close `BUG-795` & `BUG-798`

## Delivery Record

- 外部行为: 处于 `compatible_drift`/`legacy` 的非只读案件在横幅显示「接受当前版本继续 / Accept current pack」按钮，点击后调用 `POST /bizsim/case/accept-pack`（含符号链接父目录校验）经 `acceptPackForRun` 写入 `pack_accept`、刷新投影并解锁写命令；旧案件自带不含 `COMPAT_FALLBACK_VERBS` 的 `bin/bsim*` 在 `enterSession(bind)` / `enterDormantSession(bind)` / `bsim setup` / `acceptPackForRun` 自动刷新后可直接通过 `./bin/bsim status` 与 `./bin/bsim accept-pack` 恢复（未接受前写命令仍 exit 127 拒绝）。
- 影响面: `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/scripts/bsim/commands/compat.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/client/contract/actions.ts`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / ui / distribution
- 选层理由: `cockpit-client-interactions.spec.ts` verifies the real React button + read-only suppression, while `pack-compat-fallback.e2e.ts` runs real `./bin/bsim` subprocesses and host route `/bizsim/case/accept-pack` (including symlinked `runs/` negative control) against drifted cases without `BSIM_PACK`.
- 台阶: 2
- 实际跑了什么: pnpm build, pnpm typecheck, npx tsx checks/verify/verify.ts --fast (32/32 gates PASS incl. document-only/complexity/lint/dup/openspec), npx vitest run tests/contracts/cockpit-client-interactions.spec.ts tests/cli/pack-compat-fallback.e2e.ts tests/lib/host/host-workspace.spec.ts tests/lib/host/host-session-link.spec.ts (58/58), pnpm test:client:whole (45/45 prior to polish), pnpm backlog:prove-red BUG-795 (20ms RED->GREEN) & BUG-798 (945ms RED->GREEN), independent reviewer subagent:0b6c3135-f53a-43ba-a1fa-9da1cd55ca2a APPROVED on commit adae2c80
- 证据坐标: tests/contracts/cockpit-client-interactions.spec.ts (BUG-795), tests/cli/pack-compat-fallback.e2e.ts (BUG-795 route & BUG-798)
- 先红检查: 两条回归均先跑确认 FAIL，实装后并通过 `pnpm backlog:prove-red` 验证 RED -> GREEN
- 未执行的检查: full repo `pnpm test` deferred to final end-of-goal full verification after BUG-806 closes

## Deviation Register

- none: fixed directly under `pack-upgrade-recovery-and-shim`
