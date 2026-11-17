---
status: 已结
opened: 2026-11-17
type: Task
review: agent
reviewed: 2026-11-17
reviewer: subagent:8223166e-079c-435d-a36a-9d9becdc208f
review_note: review of 275f978: request-changes (1 blocking doc-contract regex + 2 minors); blocking fixed in 6b8201f with falsifier re-proven red->green; wiring test added (minor 2), census false-positive removed (minor 3), minors 4-6 accepted as design-documented tradeoffs; AC coordinates in the card ## 落地关联
---

# Issue: Release-fact literals in prose carriers are unguarded; README status row misstates the CLI

## 问题与期望结果

L1 接手评估（2026-11-17，HEAD 9b2225a）判了两个黄：

1. **版本字面量单点过期**：`0.5.6` 散布在 7 处 prose 载体（README.md:34,38,121、`_dist/安装手册.md`×5、docs/guides/65-release.md:28-48、CHANGELOG.md:7）。下一版切割时没有任何闸门会红——两处 package.json 有 verify 漂移闸护着，README/CHANGELOG/65 全靠 release checklist 的人力第 6 条。而手册的生成源（export-dist.mjs:398）已自称"版本、安装包名、验证基线、CLI 路径由 pnpm verify 校验"——README 不在该承诺内。
2. **README 排障行与 CLI 事实不齐**：README.md:106 对 `no workspace resolved` 建议裸 `--workspace <dir>`；`bsim status` 是 run-local、零旗标（实测 `unknown flag(s): --workspace; allowed: none`）。手册（生成物）已经写对（`bsim start --workspace` / `BSIM_WORKSPACE` / `bsim setup --workspace`），README 是唯一错的载体。

期望结果：下一版升级时由闸门点名每一处要改的字面量；README 行与 CLI 行为一致且有契约测试防回归；全量 keyless 证据（verify / test / upgrade-smoke）在落地树上重跑为绿，把评估的 U①/U② 变 O。

## 当前情况

- 评估 O：clone 真装/真启动/卸载/doctor 全绿；tarball sha256 跨 clone 逐字节一致（`0b1fd426…`）；`test:spec` 在缺 vendor 构建时按文档逐字指路停（exit 2）。
- 手册版本/安装包/SHA/基线行已由 `artifactManifestProblems`（checks/release/artifact-manifest.mjs:55-76）+ release gate 把守；README/CHANGELOG/65 没有对应检测器。
- README 行数预算 130（doc-contract），现 126 行：只能净增 ≤4 行。
- 相关前例：`_backlog/_archive/research/2026-11-01-plugin-as-product/gap-audit.md` P0-6（同类别：文档写了 CLI 不收的旗标；当时按 spec 改了 CLI）。本卡方向相反：`status` 的零旗标是 67 §4.1 的刻意设计，该改的是文档。

## 未决问题

无。评审级别已定：本卡触 `checks/gates/`（release gate 加检测器）→ 需要 `reviewer: subagent:<id>` 独立评审，不用裸 agent。

## 下一步

`openspec:new release-fact-gates` → 实现（gate 检测器 + 负例 + README 行 + doc-contract 断言）→ 每提交 `verify:fast` → 全量 verify + vendor 构建 + `pnpm test` + `release:upgrade-smoke --ref 0.5.5` → 独立评审 → archive 并刷新 evaluation.md 的 dated evidence。

## 方案与取舍

- **检测器，不生成 README**：手册走"生成+闸门"是因为它整体是交付物；README 是叙事文档，接入生成管道会多一个写入方并吃行数预算。CHARTER 的要求是"规则不能只活在 prose 里——要有 owner+detector"，给 release gate 加一行检测器正好补齐该承诺。
- **65 的检查保持弱（包含当前版本字符串即可）**：强锚定"working cut is X"句式会在打 tag 后的 prose 重写时误红；弱检查抓住主要失败模式（升版后整段忘更）且不挡历史叙述。
- **不加第 15 个 mutant**：负例单测承担先红证明；mutants 名单是文档语法语料的标准缺陷，字面量检测的失效模式由负例覆盖已足够。
- **CLI 不改**：`status` 零旗标是 run-local 设计（67 §4.1），README 行对齐手册与 CLI 错误消息（workspace.mjs:108 已点名三条合法路径）。

## 验收标准

- AC1: release gate 在 README 或 `_dist/安装手册.md` 出现 `dsh-bizsim-pack-<v>.tgz` 且 v ≠ 规范版本时 FAIL，错误点名文件与两个版本；负例测试（stale fixture）先红，现树绿。
- AC2: release gate 在 CHANGELOG 缺 `## <version>` 小节、或 docs/guides/65-release.md 不含当前版本字符串时 FAIL，错误点名文件；负例测试覆盖两者。
- AC3: README `no workspace resolved` 行只点名真正收 `--workspace` 的入口（`bsim start` / `BSIM_WORKSPACE` / `bsim setup`），并注明 `status` run-local 零旗标；doc-contract 新断言对旧行先红、对新行绿，且 README 行数 ≤ 预算。
- AC4: 落地树上 keyless 全量证据绿：`DSH_BIN="$(type -P dsh)" pnpm verify`（含 pack-install）、vendor 构建后 `pnpm test` 零 skip、`release:upgrade-smoke --ref 0.5.5` 绿；evaluation.md 以当天日期记录本轮重跑（只写实际跑过的检查）。

## Change map

- change_count: 1
- changes: release-fact-gates
- why_this_many: 一条契约家族——"手改载体必须陈述当前发布事实、并与 CLI 行为一致"；一个 release gate 检测器加一条 doc-contract 断言即可全覆盖
- not_split_because: README 行修复与字面量闸门共享同一消费者（下一次版本切割）与同一条证据车道（release/doc 契约）
- landing_order: 单 change，无先后

## 落地关联

- change: `release-fact-gates` (archived 2026-11-17)
- AC1: `tests/checks/release/install-literals.test.mjs` :: a stale README install path fails the release-fact row；sighting：版本翻 0.5.7 后 verify:fast 点名 README/CHANGELOG/65 三条，还原后 PASS release
- AC2: `tests/checks/release/install-literals.test.mjs` :: a cut without its CHANGELOG section fails + a release guide that never names the current version fails
- AC3: `tests/contracts/doc-contract.spec.mjs` :: the README no-workspace row names only entrances that accept the flag（falsifier：完整旧行还原 → not ok 14 → 修复 → 20/20）
- AC4: `DSH_BIN="$(type -P dsh)" pnpm verify`（21 门含 pack-install）+ `pnpm test`（173 文件零 skip，42.4s）+ `pnpm run release:upgrade-smoke -- --ref 0.5.5` PASS；记录于 docs/evaluation.md（2026-11-17 re-run 段）与 runtime/reports/verify/latest.json
