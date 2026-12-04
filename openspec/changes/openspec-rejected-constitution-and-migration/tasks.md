# Tasks

## 1. Rejected Corpus & Gate

- [x] 1.1 Write red-first negative gate tests in `tests/checks/gates/rejected.test.mjs` (16 cases) covering missing/extra domain parity, duplicate/non-contiguous/out-of-order `R-NNN`, empty/placeholder fields, unknown seams, `> 35 KB` hard cap, `> 30 KB` warning, malformed/placeholder `Superseded` rows, missing constitution, `_backlog` citation refusal, and resurrected retired decision ledger failure
- [x] 1.2 Extract `splitLedgerRow` to `checks/gates/lib.mjs`, implement `checks/gates/rejected.mjs` (`parseRejectedVolume`, `loadRejectedCorpus`, `checkRejected`), and replace `ledger-routing` with `rejected` in `checks/gates/index.mjs`
- [x] 1.3 Author `openspec/rejected/README.md` constitution and all 6 domain volumes (`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`; `R-001..R-058`, 5–14 KB per domain) distilled from `D1..D153`, 16 retired anti-examples, and recent unindexed load-bearing archive `Alternatives`

## 2. Control Plane, Atomic Retirement & Carrier Sync

- [x] 2.1 Update `checks/gates/openspec.mjs` (`protected` `Approval.rejected_impact` while keeping v1/v2/v3 archives compatible), `checks/gates/archive-status.mjs`, `checks/gates/surface.mjs`, `checks/gates/docs-links.mjs`, `checks/terms.mjs`, `tools/openspec/archive-index.mjs`, and `tools/openspec/archive-change.mjs`
- [x] 2.2 Atomically retire `decisions.md` (retired), `decision-homes.md` (retired), `ledger-routing.mjs` (retired), and `ledger-routing.test.mjs` (retired); update `docs/reference/surface-redirects.md`, `openspec/changes/archive/STATUS.md`, regenerate `openspec/changes/archive/INDEX.md`, and sync all active constitution/doc carriers (`CHARTER.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `docs/`, `openspec/`, `_backlog/`)
- [x] 2.3 Update `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/archive-authority.spec.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/surface.test.mjs`, `tests/checks/openspec/archive-index.test.mjs`, `tests/checks/openspec/status-audit.test.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `tests/checks/README.md`, `checks/README.md`, and refresh `checks/test/suite-census.json`; upgrade this change's `.openspec.yaml` to `x-schema-rev: 4` and `Approval.rejected_impact: R-001..R-058`

## 3. Sighting & Full Verification

- [x] 3.1 Real entry: ran `pnpm verify -- --strict-warnings` (23/23 gates PASS, 0 warnings), `pnpm test` (234 suites PASS), `pnpm openspec:check` (PASS), `pnpm openspec:audit --strict` (469/469 complete), and `openspec validate --all --strict` (18/18 PASS)
- [x] 3.2 Falsifier: `tests/checks/gates/rejected.test.mjs` verified RED before implementation (`ERR_MODULE_NOT_FOUND`), then live repo test RED while retired decision ledgers existed on disk, and 16/16 GREEN once retired ledgers were removed and corpus landed

## Delivery Record

- 外部行为: none (governance, gate, and documentation cutover; zero `packages/bizsim-pack/**` changes)
- 影响面: `openspec/rejected/`, `checks/gates/`, `checks/terms.mjs`, `checks/README.md`, `checks/test/suite-census.json`, `tools/openspec/archive-index.mjs`, `tools/openspec/archive-change.mjs`, `AGENTS.md`, `CHARTER.md`, `CONTEXT-MAP.md`, `docs/README.md`, `docs/glossary.md`, `docs/architecture/cockpit-copy.md`, `docs/architecture/traces-and-feedback.md`, `docs/engineering/dev-environment.md`, `docs/engineering/dev-loop.md`, `docs/engineering/evaluation.md`, `docs/engineering/surfaces.md`, `docs/reference/`, `openspec/AGENTS.md`, `openspec/CAPABILITIES.md`, `openspec/config.yaml`, `openspec/policies/simple-reliable-control.md`, `openspec/methods/issues-to-openspec.md`, `openspec/methods/bug-fix.md`, `openspec/schemas/bizsim/schema.yaml`, `openspec/schemas/bizsim/templates/proposal.md`, `openspec/changes/archive/README.md`, `openspec/changes/archive/STATUS.md`, `openspec/changes/archive/INDEX.md`, `_backlog/AGENTS.md`, `_backlog/issues/README.md`, `_backlog/issues/2026-12-04-openspec-rejected-and-retire-decisions.md`, `_backlog/research/README.md`, `_backlog/research/2026-12-04-adr-thickness-and-guardrails/`, `tests/checks/gates/`, `tests/checks/openspec/`, `tests/checks/README.md`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/archive-authority.spec.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (dual decision ledger resurrection, broken `R-NNN` / domain parity, stale `STATUS.md` / `INDEX.md`, or broken doc/archive links)
- 选层理由: repository policy gates (`tests/checks/**/*.test.mjs`) and doc/contract suites (`tests/contracts/*.spec.mjs`) plus `pnpm verify -- --strict-warnings` and `openspec validate --all --strict` are the lowest deterministic seam that directly exercises the gate parsers, OpenSpec CLI, and live Markdown tree; browser/model layers cannot observe repository governance rules.
- 台阶: n/a (repo governance change; zero pack runtime changes)
- 实际跑了什么: `pnpm verify -- --strict-warnings` (23 gates PASS, 0 warnings), `pnpm test` (234 suites PASS), `pnpm openspec:check` (PASS), `pnpm openspec:audit --strict` (469/469 complete), `npx openspec validate --all --strict` (18/18 PASS), `node checks/quality/baseline-guard.mjs --base HEAD` (PASS)
- 证据坐标: `tests/checks/gates/rejected.test.mjs` (16/16 PASS); `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/gates/surface.test.mjs`, `tests/checks/openspec/archive-index.test.mjs`, `tests/checks/openspec/status-audit.test.mjs`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/archive-authority.spec.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`; `runtime/logs/verify-c1-final.log`, `runtime/logs/test-c1-final.log`
- 先红检查: `node --test tests/checks/gates/rejected.test.mjs` failed RED before `checks/gates/rejected.mjs` existed (`ERR_MODULE_NOT_FOUND`), then failed RED on the live repo test while retired decision ledgers remained on disk (`retired ledger docs/reference/decisions.md must not reappear`), then passed 16/16 GREEN after corpus creation and atomic retirement; `baseline-guard` also went RED on initial 9-case suite drop and went GREEN once expanded to 16 cases
- 未执行的检查: none

## Deviation Register

- none: all planned scope landed atomically without deviation; `packages/bizsim-pack/CHANGELOG.md` dated 0.5.5 historical ledger mentions were preserved untouched via narrow `CHANGELOG_RETIRED_LEDGERS` exemption in `checks/gates/docs-links.mjs` so `packages/bizsim-pack/**` stayed strictly untouched.
