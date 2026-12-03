# Tasks

## 1. Shared ingest kernel & pure-Node format extractors

- [x] 1.1 Write red-first unit tests in `tests/lib/run/ingest.spec.mjs` covering DOCX (headings + tables), PPTX (ordered slides + speaker notes), PDF (deflate + CJK `/ToUnicode` CMap + scanned-PDF + encrypted-PDF), MD/TXT, standalone `.xlsx`/`.doc`/`.ppt` refusals, symlink/sensitive-root refusals, budget caps, multi-file directory assembly, and fault-injection on corrupt ZIP/XML/PDF inputs.
- [x] 1.2 Implement pure-Node ZIP/OOXML/PDF extractors and shared ingest kernel in `packages/bizsim-pack/src/lib/` (`ingest-zip.mjs`, `ingest-ooxml.mjs`, `ingest-pdf.mjs`, `ingest.mjs`) with zero third-party dependencies and complexity well under budget.

## 2. CLI `bsim ingest` and hardened `bsim init` (`--bp` binary guard + `--inbox`)

- [x] 2.1 Write red-first CLI tests in `tests/cli/ingest-init.spec.mjs` covering `bsim ingest` (file + directory + refusals), `bsim init --bp` binary fail-closed guard, `bsim init --inbox` atomic freeze into `input/BP.md` + `input/materials/` + `_inbox-*` cleanup, `structure` gate compliance, and `bsim list`/`index` invisibility of `_inbox-*`.
- [x] 2.2 Implement `packages/bizsim-pack/scripts/bsim/commands/ingest.mjs`, register `ingest` in `packages/bizsim-pack/scripts/bsim/cli.mjs`, and update `packages/bizsim-pack/src/lib/init.mjs` + `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`.

## 3. Authenticated Host route `POST /bizsim/intake/import` & docs/trace

- [x] 3.1 Write red-first route tests in `tests/lib/cockpit/intake-import.spec.mjs` covering caller-auth 401/403 fence, 405 method check, 400 payload/workspace/source refusals, and 201 directory staging returning workspace-relative paths; update route-list assertions in `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, and `tests/contracts/dsh-plugin-lifecycle.spec.mjs`.
- [x] 3.2 Implement `POST /bizsim/intake/import` in `packages/bizsim-pack/src/cockpit/routes.mjs` under `observeRouteErrors(..., () => true)`.
- [x] 3.3 Update `docs/architecture/cockpit.md`; sync `docs/reference/spec-trace.md` 1:1 proof rows with archive commit.

## 4. Sighting

- [x] 4.1 Real entry: ran `bsim ingest` on real DOCX/PPTX/PDF/multi-file directory fixtures into workspace `runs/_inbox-<id>/`, verified `manifest.json` & `BP.md`, ran `bsim init --inbox` + `bsim check --gate structure`, and invoked `POST /bizsim/intake/import` through `registerCockpitRoutes`.
- [x] 4.2 Falsifier: verified before implementation that `bsim init --bp <docx>` exited 0 (silently corrupting `input/BP.md`), `--inbox` failed as unknown flag, and `/bizsim/intake/import` was unregistered; after implementation all 10 new tests + full repo suites pass.

## Delivery Record

- 外部行为: Added `bsim ingest <source> --workspace <dir> [--json]`, binary fail-closed guard on `bsim init --bp`, atomic `bsim init --inbox <dir>` freeze into `input/BP.md` + `input/materials/` with `_inbox-*` cleanup, and authenticated Host write route `POST /bizsim/intake/import` backed by one zero-dependency pure-Node ingest & OOXML/PDF extraction kernel.
- 影响面: `packages/bizsim-pack/src/lib/ingest-zip.mjs`, `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`, `packages/bizsim-pack/src/lib/ingest-pdf.mjs`, `packages/bizsim-pack/src/lib/ingest.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ingest.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `docs/architecture/cockpit.md`, `checks/test/suite-census.json`, `tests/lib/README.md`, `tests/lib/run/ingest.spec.mjs`, `tests/cli/ingest-init.spec.mjs`, `tests/lib/cockpit/intake-import.spec.mjs`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: format extraction corruption, scanned-PDF silent empty output, binary BP pollution, symlink/sensitive-root escape, unauthenticated host write route, partial staging residue
- 选层理由: Unit tests over real ZIP/OOXML/PDF bytes plus in-process CLI (`runCliInProcess`) and Cordis `registerCockpitRoutes` route tests are the lowest seam that catches format parsing, containment, atomic rename, and caller-auth failures deterministically without mock shortcuts.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/run/ingest.spec.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/intake-import.spec.mjs`, `pnpm openspec:check`, `pnpm test`, `pnpm verify:fast`.
- 证据坐标: `tests/lib/run/ingest.spec.mjs`, `tests/cli/ingest-init.spec.mjs`, `tests/lib/cockpit/intake-import.spec.mjs`
- 先红检查: Before implementation, `node --test tests/lib/run/ingest.spec.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/intake-import.spec.mjs` failed 5/5 (`ERR_MODULE_NOT_FOUND` on `ingest.mjs`, `bsim init --bp clinic-plan.docx` exited `0` instead of `2`, unknown `--inbox`, unregistered `/bizsim/intake/import`); after implementation, all 10 tests pass.
- 未执行的检查: `pnpm export-dist` and `pnpm test:mutants --record-baseline` deferred to final Change 2 settlement commit after both changes land.

## Deviation Register

- none: Implemented pure-Node.js OOXML and PDF text-layer extractors with zero runtime npm dependencies, preserving `packages/bizsim-pack/package.json`'s zero-dependency contract.
