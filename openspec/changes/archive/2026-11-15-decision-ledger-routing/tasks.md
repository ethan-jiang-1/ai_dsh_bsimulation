# Tasks

## 1. Shared parser and gate (red first)

- [x] 1.1 Add `tests/checks/ledger-routing.test.mjs` covering a >160-char cell, a fourth cell/unescaped pipe, an absent or broken home, a missing/duplicate/out-of-order `<a id>`, an Active row containing `superseded by`/`is void`/`~~`, prose over budget, a stray `- **Dxx**` patch, and a `#d999` anchor; run `node --test tests/checks/ledger-routing.test.mjs` and record it red before the gate exists. (Red: `ERR_MODULE_NOT_FOUND` for `checks/gates/ledger-routing.mjs`; green after 1.2.)
- [x] 1.2 Implement `parseDecisionLedger(text)` and `checkLedgerRouting(root)` in `checks/gates/ledger-routing.mjs`, wire `ledger-routing` into `GATE_LIST`, and rerun the suite green. (13/13 pass.)
- [x] 1.3 Add `<a id="...">` collection to `checks/gates/docs-links.mjs`; the suite's `#d1` case passes and `#d999` fails. (11/11 pass; `docs-links` gate green.)

## 2. Consumers of the single parser

- [x] 2.1 Switch `checks/gates/openspec.mjs` (`Approval.decision_id`, Active only), `checks/openspec/status-audit.mjs` (both tables), and `checks/openspec/archive-index.mjs` (both tables, numeric related-D order) to `parseDecisionLedger`; run `node --test tests/checks/archive-index.test.mjs tests/checks/openspec-flow.test.mjs` and confirm green after the ledger rewrite. (65/65 pass across archive-index, openspec-flow, status-audit.)
- [x] 2.2 Replace the single-table assertions in `tests/contracts/doc-contract.spec.mjs` and `tests/contracts/doc-structure.spec.mjs` with the two-table contract; run `pnpm test:spec` and record the result. (526 pass, 0 fail.)

## 3. Ledger content and upstream rule

- [x] 3.1 Move the unique negative knowledge of the orphan rows into its owner page (`docs/design/70-feedback-and-traces.md`, `docs/design/80-case-data.md`, or `docs/guides/63-dev-environment.md`) without an inventory count; prove each owner page's `Read when:` and `## See also` survive. (No new prose was needed: `D70`/`D73`/`D77`/`D78` already have live owners in the deployment/distribution specs, `80-case-data`, and `67`; `D66`'s pre-0.4.0 hardening is void per `66-standalone`, so it moved to the retired table instead of asserting a dead contract.)
- [x] 3.2 Rewrite `docs/decisions.md` into `## Active decisions` + `## Superseded / Void`, move the 13 retired rows, link all 44 unlinked rows, delete the tail patches, and confirm `node --test tests/checks/ledger-routing.test.mjs` plus `pnpm verify:fast` are green and the file is ≤20,480 bytes (the 15,360 target is recorded as a deviation). (20,449 bytes; 126 active + 13 retired; gate green with the target warning.)
- [x] 3.3 Write the new-D rule into `openspec/AGENTS.md` (51 non-empty lines, budget 60), `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, and `openspec/schemas/bizsim/templates/proposal.md`; run `pnpm openspec:check` and `node --test tests/checks/openspec-config.test.mjs`. (`openspec:check` green after the Delivery Record; config test green in the checks lane.)
- [x] 3.4 Run `pnpm openspec:index`, then `pnpm openspec:check`; confirm `openspec/changes/archive/INDEX.md` is current and related Ds are numeric. (Index regenerated; only D81's issue-based back-reference on `new-simulation-entry` no longer appears; the decision text is not lost.)

## 4. Sighting

- [x] 4.1 Real entry: read `docs/decisions.md` in one call (≤46,080 bytes) and follow a `#dN` link from a retired row; record the path and the observed size. (`docs/decisions.md` is 20,449 bytes and reads in one call; the D4 row's `#d115` anchor resolves through `docs-links`' new anchor set.)
- [x] 4.2 Falsifier: add one unescaped pipe to a decision row and delete one home link; `pnpm verify:fast` must fail at `ledger-routing`; restore and rerun green. (Red: `D1 has 4 cells; the routing table must have 3`, then `D1 has no resolvable relative link in its home cell`; restored: `ok=true`.)

## Delivery Record

- 外部行为: `docs/decisions.md` is now two routing tables (`Active decisions` + `Superseded / Void`) with one `<a id="dN"></a>DN`, one ≤160-character present-tense conclusion, and one resolving home link per row; `pnpm verify:fast` fails at `ledger-routing` on a fourth cell, a missing home, a 161st character, a gap/duplicate, an Active retirement marker, or a stale `#dN`, and `docs-links` resolves row anchors.
- 影响面: `docs/decisions.md`, `docs/design/60-intent-carriers.md`, `checks/gates/ledger-routing.mjs`, `checks/gates/index.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`, `checks/openspec/status-audit.mjs`, `checks/openspec/archive-index.mjs`, `tests/checks/ledger-routing.test.mjs`, `tests/checks/openspec-flow.test.mjs`, `tests/checks/status-audit.test.mjs`, `tests/checks/archive-index.test.mjs`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `openspec/AGENTS.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `openspec/schemas/bizsim/templates/proposal.md`, `openspec/changes/archive/INDEX.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:spec` (526 pass, 0 fail); `pnpm test:checks` (319 pass, 0 fail); `node --test tests/checks/ledger-routing.test.mjs` (13 pass); `node --test tests/checks/archive-index.test.mjs tests/checks/openspec-flow.test.mjs tests/checks/status-audit.test.mjs` (66 pass); `node --test tests/contracts/doc-contract.spec.mjs tests/contracts/doc-structure.spec.mjs` (31 pass); `pnpm openspec:index` (INDEX regenerated); `pnpm verify:fast` (green, with the 15,360 target warning); `pnpm openspec:check` (green).
- 证据坐标: `docs/decisions.md:10` (Active table), `docs/decisions.md:141` (Superseded / Void table), `checks/gates/ledger-routing.mjs` (`parseDecisionLedger`, `checkLedgerRouting`), `tests/checks/ledger-routing.test.mjs`, `openspec/changes/archive/INDEX.md`.
- 先红检查: before `checks/gates/ledger-routing.mjs` existed, `node --test tests/checks/ledger-routing.test.mjs` failed with `ERR_MODULE_NOT_FOUND`; after it existed, an unescaped pipe in D1 made `checkLedgerRouting()` return `D1 has 4 cells; the routing table must have 3`, and deleting D1's home returned `D1 has no resolvable relative link in its home cell`; both were restored green.
- 未执行的检查: full `pnpm verify` (pack-artifact/pack-install) was not run; `pnpm test:e2e` and `pnpm test:entry` were not run — no product runtime, tarball, or host surface changed. The 15,360-byte AC1 target is not met; the measured deviation is recorded below.

## Deviation Register

- AC1 size: landed at 20,449 bytes, above the 15,360 target and under the 20,480 hard cap. Basis: 139 home links plus 14 successor anchors (153 link instances, 114 unique home paths; 96 archive home links over 88 unique paths, average 59.9 bytes). A reference-style index would save only ~0.8 KB, so reaching 15,360 would still require cutting ~4.3 KB from the summaries, which would weaken the live route; the one-read ceiling (46,080) is met and the gate warns above 15,360 before it fails above 20,480. Landing place: `checks/gates/ledger-routing.mjs` (`MAX_BYTES`, `TARGET_BYTES`) and this register.
- D66 is retired rather than migrated: 0.4.0 removed the pre-0.4.0 install hardening, and `docs/guides/66-standalone.md` records the removal as history; moving those facts into a live owner page would assert a contract the code no longer has. Landing place: the `Superseded / Void` row D66.
- `openspec/changes/archive/INDEX.md` no longer shows D81 on `2026-10-29-new-simulation-entry`: D81's old link was the issue, not the change, and D80 still names it. The other three D81 associations are restored by naming the three landings; D84 is restored by naming `bizsim-question-checkpoints`; `bizsim-question-checkpoints` now also lists retired D31, which is the row that links it.
