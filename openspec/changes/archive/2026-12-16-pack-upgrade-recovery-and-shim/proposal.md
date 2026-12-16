# Proposal: pack-upgrade-recovery-and-shim

## Why

Two upgrade-recovery defects strand existing cases when `dsh-bizsim-pack` advances across same-schema releases:
1. `BUG-795`: Cases with `compatible_drift` (or `legacy`) render `pack_compat` in the dossier/brief banner with text `"bsim accept-pack <run>"` only, giving users in the Web cockpit no clickable recovery action to invoke the single-writer acceptance flow and unlock writes.
2. `BUG-798`: Cases scaffolded prior to `COMPAT_FALLBACK_VERBS` carry a pre-upgrade `bin/bsim.mjs` snapshot that exits `127` even on read/recovery verbs (`status`, `accept-pack`, `migrate-case`), breaking the case manual's own documented recovery command `./bin/bsim accept-pack <this-dir>` right when a pack upgrade occurs.

## 可观察断言

- 入口: Cockpit `CompatBreakerBanners`（「接受当前版本继续」动作按钮 → `POST /bizsim/case/accept-pack`）、宿主 `enterSession`（`bind` 模式）、`bsim setup` 与旧案件目录 `./bin/bsim status` / `./bin/bsim accept-pack`。
- 看到: 处于 `compatible_drift` / `legacy` 且 `recoverable: true` 的案件在横幅中显示「接受当前版本继续」按钮，点击后经宿主单一事务写入 `pack_accept`、刷新投影并解锁后续写操作；带有旧版 `bin/bsim.mjs`（缺少 `COMPAT_FALLBACK_VERBS`）的案件经 `setup` / `enterSession(bind)` / `accept-pack` 刷新其 pack-owned `bin/bsim*` 后，运行 `./bin/bsim status .` 与 `./bin/bsim accept-pack .` 返回 0，而未接受前的写命令仍保持 exit 127 拒绝。
- 反例: 移除 `CompatBreakerBanners` 中的接受动作按钮或移除 `refreshCaseCliShims` 对旧 `bin/bsim.mjs` 的刷新，`cockpit-client-interactions.spec.ts` 与 `pack-compat-fallback.e2e.ts` 对应红灯测试立即失败。

## What Changes

- Extract `acceptPackForRun(runDir)` into `packages/bizsim-pack/src/lib/pack-accept.ts` so CLI `bsim accept-pack` and host route `POST /bizsim/case/accept-pack` share one atomic writer transaction (`withLock`, schema check, `pack_accept` + `logs/checks.md` audit, downgrade/already-accepted refusals), plus `refreshCaseCliShims(runDir)` for pack-owned `bin/bsim*` templates.
- Register authenticated host route `POST /bizsim/case/accept-pack` in `packages/bizsim-pack/src/cockpit/routes.ts` (admitted host connection, strict `isRunDir`/symlink refusal, zero automatic silent acceptance).
- Add bilingual `acceptCasePack` action & recoverable accept button in `CompatBreakerBanners` (`dossier-sections.tsx`, `brief.tsx`, `viewer-lock.ts`/`actions.ts`, `store.ts` invalidation, `dictionaries-{zh,en}.ts`), surfacing clean loading/error state and refreshing the projection store on success (read-only viewers do not expose the mutating action).
- Call best-effort non-symlink `refreshCaseCliShims` on stale (`!COMPAT_FALLBACK_VERBS`) cases during `acceptPackForRun`, `enterSession` (`mode: 'bind'`), and `bsim setup` (plus mention installed-profile CLI fallback alongside `./bin/bsim accept-pack` in `pack-id.ts` mismatch message and `scaffold/AGENTS.md` / `OPERATIONS.md`).
- 明确不做：不自动或静默写入 `pack_accept`（`R-028`）；不修改 `vendor/dsh/`（`R-001`）；不放松未接受案件的写命令拒绝；不在只读 `view` 模式触碰任何磁盘文件；不修改 `agent_pack` / `behaviorDigest` 跨主版本门禁；不引入第三方依赖（`R-003`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files:
  - `packages/bizsim-pack/src/lib/pack-accept.ts`
  - `packages/bizsim-pack/scripts/bsim/commands/compat.ts`
  - `packages/bizsim-pack/scripts/bsim/commands/setup.ts`
  - `packages/bizsim-pack/src/host/workspace.ts`
  - `packages/bizsim-pack/src/cockpit/routes.ts`
  - `packages/bizsim-pack/src/lib/pack-id.ts`
  - `packages/bizsim-pack/src/client/contract/actions.ts`
  - `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
  - `packages/bizsim-pack/src/client/decision/brief.tsx`
  - `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`
  - `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`
  - `packages/bizsim-pack/scaffold/AGENTS.md`
  - `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`
- Compatibility: Preserves `pack_accept` audit trail (`previous_digest`, `previous_version`, `logs/checks.md`), downgrade refusals, and blocked unaccepted writes.
- Acceptance: Regression tests in `tests/contracts/cockpit-client-interactions.spec.ts` and `tests/cli/pack-compat-fallback.e2e.ts`.

## Decomposition

- source_issue: `BUG-795-pack-drift-blocks-existing-cases`
- change_count: 1
- this_change: `pack-upgrade-recovery-and-shim`
- carried_issues: `BUG-798-stale-case-shim-refuses-compat-verbs`
- why_this_many: Both bugs block the exact same upgrade-recovery flow (`compatible_drift` / `legacy` -> explicit acceptance -> unlocked writes): `BUG-795` lacks the Web/host accept action and `BUG-798` breaks the pre-upgrade `./bin/bsim accept-pack` shim on disk.
- not_split_because: Sharing `acceptPackForRun` + `refreshCaseCliShims` across host route, CLI `accept-pack`, `setup`, and `enterSession(bind)` solves both halves cleanly with zero duplicate state writers.
- landing_order: 1) extract `acceptPackForRun` + `refreshCaseCliShims` in `src/lib/pack-accept.ts`; 2) wire host route `/bizsim/case/accept-pack` and `enterSession`/`setup` shim refresh; 3) add client banner button + bilingual strings + projection reload; 4) add RED/GREEN regression tests.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack-accept.ts`
- seam: protocol
- bounded question: How should a drifted/legacy case created by an older pack expose an audited accept-pack recovery path in Web & host while refreshing stale `bin/bsim*` shims safely without relaxing unaccepted write refusals?
- adjacent contracts: `run/lifecycle`, `cockpit/ui`, `cockpit/projection`
- evidence seam: `tests/contracts/cockpit-client-interactions.spec.ts` + `tests/cli/pack-compat-fallback.e2e.ts`
- not in scope: `vendor/dsh/`, schema cross-major auto-migration, silent `pack_accept`, `BUG-806`
- triggered policies: `openspec/rejected/cockpit.md`, `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack-accept.ts` & `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`
- discovery entry: `tests/cli/pack-compat-fallback.e2e.ts`
- earliest capture layer: `unit` / `e2e`
