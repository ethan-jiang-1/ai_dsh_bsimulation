# Tasks

## 1. Red first: the three legal YAML shapes

- [ ] 1.1 Add `tests/checks/gates/pack-yaml-parser.test.ts` with the fixture mechanism of `round8-pack-gate-truth.test.ts`: multi-line flow config preserving `path`+`openAt` → `ok=true`; `"conf\u0069g"` config with only `path` → error drops `openAt`; anchor `&cfg` + alias `*cfg` → `ok=true`; these assertions must be RED on the current scanner.
- [ ] 1.2 Add structural tests: root `id` row = top-level; `insert` items are rows for vendor; a `config.plugins` entry whose object has `id` is NOT a row; last config row wins; a row without `config` leaves the previous config alone; invalid YAML / non-array top-level → gate error.
- [ ] 1.3 Run only the new test file → record failures (RED).

## 2. Implementation: `yaml` parser is the single owner

- [ ] 2.1 Add root devDependency `yaml` (`package.json`) and update `pnpm-lock.yaml` (`pnpm add -D yaml -w` or equivalent); confirm lockfile has no new package family and `pnpm install --frozen-lockfile` is consistent.
- [ ] 2.2 Rewrite `checks/gates/pack.ts`: delete `stripUnquotedComment`, `splitFlowEntries`, `flowEntryKey`, `flowMapKeys`, `blockScalarHead`, `isRowLevelEntry` and the indentation regexes; use `yaml.parseDocument` with `schema: 'core'` and a `!!js` custom tag to read rows/config keys; structural row definition (root array / `insert` arrays only); parse errors become gate errors.
- [ ] 2.3 Keep `collectPatchHostPackages` semantics (structural walk over `name` string values → `toRootPackageName`); keep SIGs of `collectRowIds` etc. unchanged.
- [ ] 2.4 Update `probes/analyze/defect-families.json` `handwritten-yaml-rewrite` owner (`checks/gates/pack.ts`) + asset (`tests/checks/gates/pack-yaml-parser.test.ts`); do not touch `roundDates`.
- [ ] 2.5 Run the new test file (GREEN), `tests/checks/gates/round8-pack-gate-truth.test.ts`, and the other pack gate suites.

## 3. Sighting

- [ ] 3.1 Real entry: `pnpm verify:fast` (pack gate) at HEAD → PASS; targeted vitest for the new file + round8 file → PASS.
- [ ] 3.2 Falsifier: restore the scanner (or revert the parser import) → the three new assertions go RED; restore → GREEN.

## Delivery Record

- 外部行为: `packages/bizsim-pack/cordis.patch.yml`/vendor loader patch 的 YAML 由宿主同款 `yaml` 解析器（core + `!!js`）结构化读取：多行 flow / 转义 key / anchor-alias 与宿主语义一致；hand-written scanner 删除；YAML 语法错成 gate error。
- 影响面: `checks/gates/pack.ts`, `tests/checks/gates/pack-yaml-parser.test.ts`, `package.json`, `pnpm-lock.yaml`, `probes/analyze/defect-families.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate 语义 / YAML 解析 drift / dependency lock
- 选层理由: `pack.ts` 是 repo gate，最小的可观察层是 gate 单测（fixture 树 + `checkPack`）+ `pnpm verify:fast`；没有更低的 seam 能看见解析结果。
- 台阶: n/a
- 实际跑了什么: pending
- 证据坐标: pending
- 先红检查: pending
- 未执行的检查: pending
- 删除项: pending
- 归属文件: `checks/gates/pack.ts`, `tests/checks/gates/pack-yaml-parser.test.ts`, `package.json`, `pnpm-lock.yaml`, `probes/analyze/defect-families.json`

## Deviation Register

- none
