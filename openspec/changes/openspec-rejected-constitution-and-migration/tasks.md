# Tasks

## 1. Rejected Corpus & Gate

- [ ] 1.1 Write red-first negative gate tests in `tests/checks/gates/<rejected>.test.mjs` covering missing/extra domain parity, duplicate/non-contiguous `R-NNN`, empty/placeholder fields, `> 35 KB` domain cap, invalid `Superseded` rows, `_backlog` citation refusal, and resurrected `docs/reference/decisions.md` / `decision-homes.md` failure
- [ ] 1.2 Extract `splitLedgerRow` to `checks/gates/lib.mjs`, implement `checks/gates/<rejected>.mjs` (`parseRejectedVolume`, `loadRejectedCorpus`, `checkRejected`), and replace `ledger-routing` with `rejected` in `checks/gates/index.mjs`
- [ ] 1.3 Author `openspec/rejected/<README>.md` constitution and all 6 domain volumes (`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`) distilled from `D1..D153`, 16 retired anti-examples, and recent unindexed load-bearing archive `Alternatives`

## 2. Control Plane, Atomic Retirement & Carrier Sync

- [ ] 2.1 Update `checks/gates/openspec.mjs` (`x-schema-rev: 4` `protected` `Approval.rejected_impact` while keeping v1/v2/v3 archives compatible), `checks/gates/archive-status.mjs`, `checks/gates/surface.mjs`, `checks/gates/docs-links.mjs`, `checks/terms.mjs`, `tools/openspec/archive-index.mjs`, and `tools/openspec/archive-change.mjs`
- [ ] 2.2 Atomically retire `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `checks/gates/ledger-routing.mjs`, and `tests/checks/gates/ledger-routing.test.mjs`; update `docs/reference/surface-redirects.md`, `openspec/changes/archive/STATUS.md`, regenerate `openspec/changes/archive/INDEX.md`, and sync all active constitution/doc carriers (`CHARTER.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `docs/`, `openspec/`, `_backlog/`)
- [ ] 2.3 Update `tests/contracts/{doc-contract,doc-structure,archive-authority}.spec.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/openspec/{archive-index,status-audit}.test.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `tests/checks/README.md`, `checks/README.md`, and refresh `checks/test/suite-census.json`; upgrade this change's `.openspec.yaml` to `x-schema-rev: 4` and `Approval.rejected_impact`

## 3. Sighting & Full Verification

- [ ] 3.1 Real entry: run `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit`, and `openspec validate --all --strict`; record actual results
- [ ] 3.2 Falsifier: prove negative fixtures in `tests/checks/gates/<rejected>.test.mjs` fail on resurrected `decisions.md`, missing domain, duplicate `R-NNN`, and oversized volume, and pass once clean

## Delivery Record

- 外部行为: none (governance, gate, and documentation cutover; zero `packages/bizsim-pack/**` changes)
- 影响面: `openspec/rejected/<domain>.md`, `checks/gates/lib.mjs`, `checks/gates/index.mjs`, `checks/gates/openspec.mjs`, `checks/gates/archive-status.mjs`, `checks/gates/surface.mjs`, `checks/gates/docs-links.mjs`, `checks/terms.mjs`, `tools/openspec/archive-index.mjs`, `tools/openspec/archive-change.mjs`, `CHARTER.md`, `AGENTS.md`, `docs/`, `openspec/`, `tests/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift (dual decision ledger resurrection, broken `R-NNN` / domain parity, stale `STATUS.md` / `INDEX.md`, or broken doc/archive links)
- 选层理由: repository policy gates (`tests/checks/**/*.test.mjs`) and doc/contract suites (`tests/contracts/*.spec.mjs`) plus `pnpm verify --strict-warnings` and `openspec validate --all --strict` are the lowest deterministic seam that directly exercises the gate parsers, OpenSpec CLI, and live Markdown tree; browser/model layers cannot observe repository governance rules.
- 台阶: n/a (repo governance change; zero pack runtime changes)
- 实际跑了什么: birth open shape validation (`pnpm openspec:check`, `pnpm verify:fast`)
- 证据坐标: `openspec/changes/openspec-rejected-constitution-and-migration/proposal.md` (open birth record; landing test outputs recorded at apply)
- 先红检查: `tests/checks/gates/<rejected>.test.mjs` to be written red-first in task 1.1 before implementing the `rejected` gate
- 未执行的检查: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:audit`, `openspec validate --all --strict` (deferred to landing tasks 1.1–3.2)

## Deviation Register

- none: no deviations at change creation
