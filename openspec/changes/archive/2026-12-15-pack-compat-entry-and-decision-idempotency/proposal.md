# Proposal: pack-compat-entry-and-decision-idempotency

## Why

Cross-minor same-schema cases (such as `0.6.1` opened under `0.6.5`) are deadlocked at the case-local `bin/bsim.mjs` entrypoint before `accept-pack`, `migrate-case`, or read-only `status` can even run; meanwhile `appendDecision` / `bsim decide` lacks `call_id` idempotency against retried checkpoint recordings and `shared/contracts.ts` carries stale `RunPhase` / `RunStatus` union values out of sync with `state.ts`.

## 可观察断言

- 入口: Case-local `./bin/bsim accept-pack|migrate-case|status` on a cross-minor same-schema case under `$DSH_HOME/profiles/*`, and `bsim decide --call-id <id>`
- 看到: `accept-pack`, `migrate-case`, and `status` resolve cleanly via the installed profile pack while non-allowlisted writes remain exit-127 refused before acceptance; repeating `bsim decide --call-id <id>` returns the existing `DEC-*` id without duplicating rows or mutating `state.json`; `RunPhase` and `RunStatus` in `shared/contracts.ts` match `state.ts` verbatim.
- 反例: Invoking `./bin/bsim decide` or `./bin/bsim advance` before `accept-pack` exits 127; reusing `--call-id` with a different `(type, option)` or passing a malformed `call_id` fails closed; removing the `status`/`accept-pack`/`migrate-case` allowlist in `bin/bsim.mjs` fails `tests/cli/pack-compat-fallback.e2e.ts`.

## What Changes

- Allowlist `accept-pack`, `migrate-case`, and `status` in `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` to fall back to the installed `$DSH_HOME/profiles/*` pack when the exact recorded same-schema version is absent, keeping all non-allowlisted commands strictly refused on exact-version miss.
- Add optional `--call-id` (`callId` in `appendDecision`) machine-first idempotency in `packages/bizsim-pack/src/lib/ledger.ts` and `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` without changing the 8-column `DECISIONS.md` table schema.
- Align `RUN_PHASES`/`RunPhase` and `RUN_STATUSES`/`RunStatus` in `packages/bizsim-pack/src/shared/contracts.ts` with `packages/bizsim-pack/src/lib/state.ts` (`PHASES`/`STATUSES`) as the single source of truth.
- 明确不做：不修改 `vendor/dsh/`（`R-001`），不放松常规写命令精确包版本要求（`R-028`），不改变 `human/FEEDBACK.md` / `FINAL*.md` 写围栏或 `ask_user_question` 守卫（留待变更 2/2），不引入跨进程崩溃恢复 `commit_id`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: Allow case-local `bin/bsim.mjs` compatibility fallback strictly for `accept-pack`, `migrate-case`, and `status` when exact recorded pack version is absent under `$DSH_HOME/profiles/*`.
- `run/protocol`: Add machine-first `--call-id` idempotency to `bsim decide` / `appendDecision` and align shared `RunPhase`/`RunStatus` enums with `state.ts`.

## Impact

- Owner files: `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/state.ts`
- Compatibility: Zero new runtime dependencies; backward compatible with all existing `v7..v12` cases and existing 8-column `DECISIONS.md` ledgers without `--call-id`.
- Acceptance: `tests/cli/pack-compat-fallback.e2e.ts`, `tests/lib/run/decision-idempotency.spec.ts`, `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm verify --strict-warnings`, `pnpm test`.

## Decomposition

- source_issue: `2026-12-15-case-pack-recovery-and-hitl-boundary-guards`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Case entrypoint compatibility resolution + decision ledger idempotency (`run/lifecycle` + `run/protocol`) and host egress write fences + checkpoint ask guards + Lead skill alignment (`agent/orchestration` + `run/protocol`) cross distinct CLI/ledger and host egress boundaries; splitting into 2 protected changes stays within `<= 2` capabilities per change (`R-049`) with independent verification and rollback.
- not_split_because: `bin/bsim.mjs` compat recovery allowlist, decision `call_id` idempotency, and `RunPhase`/`RunStatus` union sync all belong to the single-writer CLI recovery and state identity contract.
- landing_order: 1. pack-compat-entry-and-decision-idempotency -> 2. feedback-write-fence-and-checkpoint-ask-guard

## Change Focus

- primary owner: `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/shared/contracts.ts`
- seam: protocol
- bounded question: How can a cross-minor same-schema case recover via `accept-pack`/`migrate-case`/`status`, deduplicate retried `decide` calls via `call_id`, and align shared `RunPhase`/`RunStatus` types without weakening exact-version write protection or mutating the 8-column `DECISIONS.md` schema?
- adjacent contracts: `run/gates`, `platform/host-boundary`
- evidence seam: `tests/cli/pack-compat-fallback.e2e.ts`, `tests/lib/run/decision-idempotency.spec.ts`, `pnpm verify --strict-warnings`, `pnpm test`
- not in scope: `human/FEEDBACK.md` write fence, `FINAL*.md` draft guard, `ask_user_question` checkpoint prefix guard, and Cockpit UI changes
- triggered policies: `CHARTER.md`, `openspec/policies/simple-reliable-control.md`, `docs/engineering/code-discipline.md`

## Approval

- approver: human: user
- date: 2026-12-15
- decision: approved
- conditions: Keep `vendor/dsh/` untouched (`R-001`), keep non-allowlisted writes fail-closed on unaccepted pack drift (`R-028`), preserve single `state.json` writer (`R-019`) and 8-column `DECISIONS.md` grammar, and pass all repo gates.
- rejected_impact: R-001, R-019, R-027, R-028, R-049

## Routing

- class: protected
- single home: `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` & `packages/bizsim-pack/src/lib/ledger.ts` & `packages/bizsim-pack/src/shared/contracts.ts`
- discovery entry: `pnpm build:pack && pnpm verify --strict-warnings && pnpm test`
- earliest capture layer: `tests/lib/run/decision-idempotency.spec.ts` & `tests/cli/pack-compat-fallback.e2e.ts`
