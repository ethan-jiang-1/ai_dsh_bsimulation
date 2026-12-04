# Tasks

## 1. PAX Long Path Support

- [x] 1.1 Add red regression test for >100-byte CJK paths in `tests/lib/case/case-tar.spec.mjs` (and update extreme limit guard to >4096 bytes); confirm RED first.
- [x] 1.2 Implement PAX `'x'` emission in `buildTar` and PAX `'x'` / GNU `'L'` decoding in `readTar` inside `packages/bizsim-pack/src/lib/case-tar.mjs`.
- [x] 1.3 Run `case-tar.spec.mjs`, `case-export.spec.mjs`, `export.e2e.mjs`, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red`, and independent review.

## 2. Sighting

- [x] 2.1 Real entry: `writeTar`/`readTar` round-trips 50-character Chinese filename (`>150` UTF-8 bytes) inside `work/`.
- [x] 2.2 Falsifier: restore USTAR-only `splitName` rejection; `case-tar.spec.mjs` and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: `bsim export` / `bsim import` (`case-tar.mjs`) seamlessly archives and extracts >100-byte UTF-8/CJK filenames via PAX `'x'` headers while keeping short USTAR compatibility and >4096-byte / unsafe-path guards.
- 影响面: `packages/bizsim-pack/src/lib/case-tar.mjs`, `tests/lib/case/case-tar.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / TAR path UTF-8 byte-length overflow
- 选层理由: `tests/lib/case/case-tar.spec.mjs` exercises `writeTar`/`readTar` directly and `case-export.spec.mjs` + `export.e2e.mjs` verify end-to-end case export/import.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/case/case-tar.spec.mjs tests/lib/case/case-export.spec.mjs tests/cli/export.e2e.mjs`, `pnpm verify:fast`
- 证据坐标: `tests/lib/case/case-tar.spec.mjs`
- 先红检查: `buildTar and readTar round-trip long single-segment CJK filenames via PAX extended headers` confirmed RED (`tar path is too long`) before `case-tar.mjs` fix
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped cleanly to `case-tar.mjs`.
