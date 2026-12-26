# Tasks

## 1. Lead Start Skill Readability Disclosure

- [x] 1.1 Write RED contract assertion in `tests/contracts/kickoff-briefing.spec.ts` verifying `start/SKILL.md` checks `manifest.json` readability fields uniformly for single-file and folder intake, reads omitted `extracted/*.md`, forbids claiming full read on blind-spot/truncated/`raw_only` files, and discloses a plain-language receipt inside Step 4 (`我先看到的` / `What I see first`) without touching frontmatter.
- [x] 1.2 Edit ONLY the body of `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` (Step 1 + Step 4; leave frontmatter lines 1–4 and all `preset.patch.yml` untouched) and re-record `snapshots/surface/assembled.json` via `checks/release/profile-smoke.ts --record-surface`.
- [x] 1.3 Run `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/surface.spec.ts`, `pnpm build:pack`, `pnpm verify --strict-warnings`, `pnpm test:spec`, and `pnpm probe:eval -- --self-check`.

## 2. Sighting & Issue 01 Closeout Review

- [x] 2.1 Real entry: inspect `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` Step 1 and Step 4 alongside `kickoff-briefing.spec.ts`, `carrier-consistency.spec.ts`, and `snapshots/surface/assembled.json` (`patchBytes: 16463`, `skillCatalogBytes: 1853`, unchanged). Note: live LLM H0 turn behavior is not inferred from static checks.
- [x] 2.2 Falsifier: dropping `omittedFromBp`, `rawOnly`, or the Step 4 plain-language receipt requirement turns `kickoff-briefing.spec.ts` red; changing `SKILL.md` body without re-recording `snapshots/surface/assembled.json` turns `surface.spec.ts` red.
- [x] 2.3 Independent read-only `research` subagent reviews `ingest-receipt-cockpit` + `ingest-h0-skill-disclosure` commits against Issue `01` AC1–AC4 before closing Issue `01` (`subagent:6fcdd417-75f3-490a-b4f2-9ee848f4ec78`, `VERDICT: APPROVED`, 0 blocking findings).

## Delivery Record

- 外部行为: Updated `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` body (Step 1 + Step 4 only; frontmatter and `preset.patch.yml` untouched) so both single-file `bsim ingest` and folder `_inbox-*` intake inspect `summary.rawOnly`, `files[].signals`, `files[].notices`, `warnings`, `bpTruncated`, and `omittedFromBp`, read omitted `extracted/*.md` directly when truncated, forbid claiming a full read on blind-spot/`raw_only`/truncated files, and state a one-line plain-language material readability receipt (blind spots or clean-read confirmation) in Step 4 before the H0 card. Re-recorded `snapshots/surface/assembled.json` (`skillBodyBytes` +837 B; `patchBytes` 16,463 B and `skillCatalogBytes` 1,853 B unchanged).
- 影响面: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/surface/assembled.json`, `tests/contracts/kickoff-briefing.spec.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: prompt / carrier-drift / budget-ceiling
- 选层理由: `kickoff-briefing.spec.ts`, `carrier-consistency.spec.ts`, `surface.spec.ts`, and `probe:eval -- --self-check` verify exact skill instructions, order, banned words, registry/budget invariants, and pack smoke without consuming live LLM tokens.
- 台阶: 2
- 实际跑了什么: `npx vitest run tests/contracts/kickoff-briefing.spec.ts tests/contracts/carrier-consistency.spec.ts` (20/20 PASS); `pnpm build:pack` (PASS); `pnpm probe:eval -- --self-check` (PASS, 26 slices, `evalSetSha=5bbfe5ca42da`, `replay=dsh-web-replay`); `npx tsx checks/release/profile-smoke.ts --record-surface` (profile/shared/standalone smoke PASS); `npx vitest run tests/contracts/surface.spec.ts` (4/4 PASS); `pnpm test:spec` (186/187 prior to surface re-record, only `surface.spec.ts` red — fixed and re-run 4/4 PASS); `pnpm verify --strict-warnings` (PASS — see 证据坐标).
- 证据坐标: `runtime/reports/verify/2026-12-26T08-03-34-034Z.json` (32/32 `--strict-warnings` PASS), `snapshots/surface/assembled.json`, `runtime/logs/test-spec-u3.log`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `subagent:6fcdd417-75f3-490a-b4f2-9ee848f4ec78` (`VERDICT: APPROVED`).
- 先红检查: `npx vitest run tests/contracts/kickoff-briefing.spec.ts` failed `1 failed | 6 passed` (`Step 1 must inspect manifest field summary.rawOnly`); initial `pnpm test:spec` caught stale `snapshots/surface/assembled.json` (`186/187`), resolved via `--record-surface` (`surface.spec.ts` 4/4 PASS).
- 未执行的检查: live LLM H0 trajectory evaluation (`probe:trajectory` with keyed API — static carrier checks do not prove model adherence); `pnpm test:e2e`, `pnpm test:checks`, `pnpm test:client:whole` (no code or UI changes in this slice; ran in 2/3 `ingest-receipt-cockpit`).
- 删除项: 零可删除旧规则（在既有 on-demand `start/SKILL.md` 正文内补齐入库可读性核对与交底义务，`preset.patch.yml` 与 `skillCatalogBytes` 零字节增量）。

## Deviation Register

- none: scoped strictly to `start/SKILL.md` body, `snapshots/surface/assembled.json`, and `tests/contracts/kickoff-briefing.spec.ts`.
