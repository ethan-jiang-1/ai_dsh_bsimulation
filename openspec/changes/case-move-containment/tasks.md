# Tasks

## 1. One guard, five call sites

- [ ] 1.1 Red: `tests/lib/case/case-archive.spec.mjs` :: `archive refuses a symlinked .archive destination`
- [ ] 1.2 Red: `tests/lib/case/case-archive.spec.mjs` :: `archive refuses a symlinked source`
- [ ] 1.3 Red: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a symlinked target parent`
- [ ] 1.4 Red: `tests/lib/case/case-export.spec.mjs` :: `import refuses a symlinked target parent`
- [ ] 1.5 Red: `tests/cli/commands-errors.e2e.mjs` :: `migrate-case refuses a symlinked target parent`
- [ ] 1.6 Red: `tests/cli/archive.e2e.mjs` :: `archive leaves the case in place when .archive is a symlink`,
  `archive leaves a symlinked source untouched`, `restore does not move through a symlinked parent`
- [ ] 1.7 Red: `tests/cli/export.e2e.mjs` :: `import does not write through a symlinked parent`,
  `migrate-case does not write through a symlinked parent`
- [ ] 1.8 `assertRealPath` in `lib/paths.mjs` (G18 walker + `requireDirectory`); call it in
  `archiveCase` (source, `.archive`), `restoreCase`, `importCase`, `migrateCase`
- [ ] 1.9 Update `checks/test/suite-census.json`; re-cut `_dist/安装手册.md` (`pnpm export-dist`)

## 2. Sighting

- [ ] 2.1 Real entry: the five `bsim` commands on a run set whose `.archive`, case
  source, target parent, or workspace is a symlink refuse, name the link, and leave
  the case and the outside directory untouched; the plain-path forms still work
- [ ] 2.2 Falsifier: delete the `assertRealPath` call in `archiveCase`; the named
  archive regression goes red and the case lands outside the run set

## Delivery Record

- 外部行为: 五个 case 移动/创建命令在被点名的路径分量是 symlink 时拒绝（`G18`，点名链接与目标），不写出点名边界；普通路径行为不变。
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `tests/lib/case/case-archive.spec.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/cli/archive.e2e.mjs`, `tests/cli/export.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：10 个新 case 在未修树上失败，失败原因已记录；实现后同 10 个 case 与所在文件全绿（`case-archive.spec` 13/13、`case-export.spec` 8/8、`paths.spec` 31/31、`archive.e2e` 10/10、`export.e2e` 10/10、`commands-errors.e2e` 19/19），真实 CLI 五个入口的 sighting 见 2.1。
- 证据坐标: `tests/lib/case/case-archive.spec.mjs` :: `archive refuses a symlinked .archive destination`；`tests/lib/case/case-export.spec.mjs` :: `import refuses a symlinked target parent`；`tests/cli/commands-errors.e2e.mjs` :: `migrate-case refuses a symlinked target parent`
- 先红检查: 未修树上 `archiveCase`/`restoreCase`/`importCase`/`migrateCase` 都成功返回并跟随链接；断言“必须 throw”失败，e2e 断言 exit 0 且 run set 外出现案件。
- 未执行的检查: 全量 `pnpm test` 待 re-cut 后执行（当前两条 artifact-record 检查因 pack 源变化而红，re-cut 是它要求的手续）。

## Deviation Register

- BUG-224 是诊断时扫出来的同 guard 活体兄弟（migrate-case），按“一个 guard、一个 hunk”的同一契约并入本 change 并单独开卡，不是顺手修。
