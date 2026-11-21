# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/case/pack-id.spec.mjs` :: `shippedFiles expands a bare directory entry and keeps the manifest` / `normalises a ./ prefix` / `ships dotfiles and honours ordered ! exclusions and re-inclusions` (red: `shippedFiles` was not exported; the two copies diverged on `./` and bare directories)
- [x] 1.2 `tests/lib/gates/grammar-combinatorial.spec.mjs` :: fence × comment × inline-code × heading × escaped-pipe × table through `parseDocument` and real gates (red: comment-wrapped fence yielded G4+G21; inline `` `<!--` `` yielded G21)
- [x] 1.3 `tests/contracts/carrier-consistency.spec.mjs` :: every `TRANSITIONS` target is `advance --to`-reachable from shipped Lead skills, and every gate template heading matches its gate constant (red: `basis` unreachable; `FINAL.template.md` headings mismatched)
- [x] 1.4 `tests/lib/case/shipped-surface.e2e.mjs` :: `shippedFiles matches pnpm pack --dry-run --json` (real packager differential)

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/lib/pack-id.mjs`: export one `shippedFiles`; `checks/terms.mjs` imports it and drops its own walk/glob/shipped copy
- [x] 2.2 `packages/bizsim-pack/src/lib/document.mjs`: combined structure scan (comment precedence + inline-code awareness); `scanFences`/`scanComments` keep signatures
- [x] 2.3 `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`: `advance --to basis` before authorize, then `--to simulated`
- [x] 2.4 `packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md`: align `Key judgments` / `Expert panel` / `Red team` headings
- [x] 2.5 `packages/bizsim-pack/src/lib/gates/{final,plan,frame,panel,basis}.mjs`: export the section constants the contract test derives from
- [x] 2.6 `checks/mutants/run.mjs`: repair `M1`/`M2` (`lines[index]` → `visible[index]`) and add `M16` (`shippedFiles` wiring) and `M17` (inline-code/comment interaction)
- [x] 2.7 `_backlog/methods/bug-fix.md` + `docs/testing.md`: class-graduation self-check and exploratory-exit rule
- [x] 2.8 `node checks/test/census.mjs --write`, re-cut `_dist/` (`node tools/release/export-dist.mjs`); `docs/spec-trace.md` rows land in the archive closeout (after the delta merges into `openspec/specs/`)

## 3. Sighting

- [x] 3.1 Real entry: `pnpm pack --dry-run --json` and `packIdentity`/`terms` agree (`tests/lib/case/shipped-surface.e2e.mjs`); `runGate` reads comment-wrapped-fence and inline-`<!--` documents without G4/G21 (`grammar-combinatorial.spec.mjs`)
- [x] 3.2 Falsifier: `node checks/mutants/run.mjs --only M16` and `--only M17` kill their wiring mutants and restore cleanly

## Delivery Record

- 外部行为: 打包面现在只有一个 `shippedFiles` 拥有者（`pack-id.mjs`），`packIdentity` 与 `terms` 门禁同读同一实现并与 `pnpm pack --dry-run --json` 逐文件一致（裸目录、`./`、dotfile、`!` 排除/再纳入、node_modules/`.tgz` 残留均一致）；`document.mjs` 以单趟扫描解决注释/围栏/行内代码优先级——注释内围栏不再触发 G4/G21，行内 `` `<!--` `` 不再触发 G21；`basis` 技能先 `advance --to basis` 再授权；`FINAL.template.md` 三段标题与 `V9_FINAL_SECTIONS` 对齐；门禁导出其节常量供契约测试派生。
- 影响面: `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/terms.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md`, `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `tests/lib/case/pack-id.spec.mjs`, `tests/lib/case/shipped-surface.e2e.mjs`, `tests/lib/gates/grammar-combinatorial.spec.mjs`, `tests/contracts/carrier-consistency.spec.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `_backlog/methods/bug-fix.md`, `docs/testing.md`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut)
- 验收面: L0, L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/case/pack-id.spec.mjs tests/lib/gates/grammar-combinatorial.spec.mjs tests/contracts/carrier-consistency.spec.mjs tests/lib/case/shipped-surface.e2e.mjs`; `DSH_BIN="$(command -v dsh)" env -u OPENROUTER_API_KEY pnpm test`; `DSH_BIN="$(command -v dsh)" pnpm verify`; `node checks/mutants/run.mjs`
- 证据坐标: `tests/lib/case/pack-id.spec.mjs :: shippedFiles normalises a ./ prefix`; `tests/lib/case/shipped-surface.e2e.mjs :: shippedFiles matches pnpm pack --dry-run --json for the live manifest`; `tests/lib/gates/grammar-combinatorial.spec.mjs :: an HTML comment takes precedence over a fence marker inside it`; `tests/contracts/carrier-consistency.spec.mjs :: every phase reachable from the state model is reachable from a shipped Lead skill`; `checks/mutants/run.mjs` (`M16`, `M17`); independent review `subagent:03a855de-e9ae-4a03-9820-c64ce3a9a4a7` (no blocking findings)
- 先红检查: 实现前运行 `node --test tests/lib/case/pack-id.spec.mjs tests/lib/gates/grammar-combinatorial.spec.mjs tests/contracts/carrier-consistency.spec.mjs` 观察真红（`shippedFiles` 未导出；注释内围栏报 G4+G21、行内 `<!--` 报 G21；`basis` 不可达且 `FINAL.template.md` 标题不匹配）。
- 未执行的检查: none: 不涉及 Web/LLM 会话面；打包面通过 `pnpm pack` 实跑对照，文法走真实门禁 `runGate`。

## Deviation Register

- none: 无偏离。
