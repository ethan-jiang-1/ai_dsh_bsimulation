# Proposal: fix-case-tar-long-cjk-paths

## Why

`case-tar.mjs` only supports fixed USTAR `prefix` (<=155 bytes) + `name` (<=100 bytes), causing `bsim export` / `exportCase` to throw `tar path is too long` whenever a workspace document uses a UTF-8 basename > 100 bytes (e.g., 34+ Chinese characters in `work/`) (`BUG-451`).

## 可观察断言

- 入口: `bsim export <runDir> --out <archive.tar.gz>` / `writeTar` + `readTar`
- 看到: Cases containing >100-byte CJK filenames in `work/` / `deliverables/` export and re-import round-trip cleanly with exact filenames and bytes via POSIX PAX extended headers (`'x'`).
- 反例: removing PAX `'x'` emission/parsing in `case-tar.mjs` makes `tests/lib/case/case-tar.spec.mjs :: buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers` fail red.

## What Changes

- Emit POSIX.1-2001 PAX `'x'` extended headers (`<len> path=<rel>\n`) in `packages/bizsim-pack/src/lib/case-tar.mjs` whenever a relative path cannot split cleanly into USTAR `(prefix <= 155, name <= 100)`, up to `4096` UTF-8 bytes.
- Parse PAX `'x'` (`path` attribute) and GNU `'L'` long-link entries in `readTar`, enforcing `safeArchivePath` on resolved paths and refusing dangling/oversized headers.
- Update extreme-length guard test in `tests/lib/case/case-tar.spec.mjs` (>4096 bytes) and add CJK PAX round-trip regression test.
- 明确不做：不改变 100 字节内 USTAR 路径格式及不安全路径（`..`、`/`、`\`、`\0`）的拒绝逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-tar.mjs`
- Compatibility: backward-compatible with USTAR and standard tar tools supporting POSIX PAX `'x'` headers.
- Acceptance: `tests/lib/case/case-tar.spec.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/cli/export.e2e.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-451-case-export-tar-ustar-100-byte-cjk-filename-crash`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo TAR archival encoding fix under `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`
- not_split_because: writer (`buildTar`/`headerFor`) and reader (`readTar`) live in one self-contained module (`case-tar.mjs`)
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/case-tar.mjs`
- seam: protocol
- bounded question: Can `case-tar.mjs` round-trip >100-byte single-segment CJK filenames deterministically while keeping USTAR compatibility and `safeArchivePath` safety?
- adjacent contracts: `packages/bizsim-pack/src/lib/case-export.mjs`
- evidence seam: `tests/lib/case/case-tar.spec.mjs`
- not in scope: zip extraction (`ingest-zip.mjs`)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/case-tar.mjs`
- discovery entry: `bsim export <runDir> --out <path>`
- earliest capture layer: `tests/lib/case/case-tar.spec.mjs`
