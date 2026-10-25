# Issue: Pack 与 DSH 发布/数据约定对齐 — 显示元数据、preset patch 命名、bundled skills

> 立卡: 2026-10-26 | 状态: 已结 | 类型: Task

## 问题与期望结果

对照 DSH FAQ 24（bundle 发布、preset 行、数据平面），当前 pack 的核心契约已经对齐，
但还有几处低风险的质量线不对齐：没有 `icon` 与根 `locale/*.json` 显示元数据；
preset patch 文件仍叫 `agent.cordis.yml`，容易被误读成已退役的预设目录；
技能通过 `customSkillDirs`（deployer rank）而不是 `bundledSkillDir` 注册；
README 没有 Data / Compatibility 节；没有“包目录不被写入”的测试。

期望：不改变产品形态和运行行为，只把这些质量线与文档补齐，并用测试固定。

## 当前情况

- `package.json` 没有 `icon`，没有 `locale/`、`./locale/*.json` 导出；plugin manager 只能降级显示。
- `dsh.bundle.patch` 列出五个 `presets/<role>/agent.cordis.yml`；文件内容确实是 patch，
  但文件名撞上 FAQ 06 §9.1 的旧写法。
- 五个 preset 的 `skill-filesystem` 使用 `customSkillDirs`；技能能用，但来源是
  custom/deployer，不是 bundled/trusted。
- pack README 有 Install/Standalone/Upgrade/Uninstall/Limits，没有明确的 Data、
  Compatibility 节。
- `pack-install` 验证安装/卸载，但没有对 pack 目录做前后文件树 diff。

## 方案与取舍

- **做**：加 `icon.svg`、`locale/{en,zh}.json`（`meta.title`/`meta.description`），
  更新 `files`/`exports`/pack gate/artifact gate。
- **做**：把 `presets/<role>/agent.cordis.yml` 改名为 `preset.patch.yml`，内容不变；
  更新 `dsh.bundle.patch`、测试、文档。
- **做**：把五个 preset 的 `customSkillDirs` 改为 `bundledSkillDir`；这是同一批技能，
  但归属从 custom 变为 bundled。需要一次真实 skill catalog 观察。
- **做**：README 增加 `## Data` 与 `## Compatibility`，明确 case、`setup.json`、
  `bin/bsim`、copied manual、session log 的归属，以及 source-mode/tarball 边界。
- **做**：`pack-install` 在 setup/init 前后做 pack 文件树 hash diff，断言无写入。
- **不做**：不拆 `bsim` CLI、不删除 case 内 `bin/bsim`、不停止复制 run manual、
  不把 `setup.json` 迁到 storage domain、不引入 `lib/` 构建。这些是已测试的
  产品形态选择，留给后续独立决策。

## 验收标准

- `pnpm pack` 的 tarball 含 `icon.svg`、`locale/en.json`、`locale/zh.json`；
  manifest 的 `icon`/`exports`/`files` 与 pack gate 一致。
- 五个 preset 文件名为 `preset.patch.yml`，`dsh.bundle.patch` 指向它们；
  旧文件名不再出现在活动包中。
- 五个 preset 使用 `bundledSkillDir`，指向已安装包的 skills 根；真实会话能看到
  `intake`/`basis` 等技能。
- README 的 Data/Compatibility 与实现一致，并明确 `bsim`/manual/`setup.json` 的边界。
- `pack-install` 的 pack 目录 diff 为空；`pnpm verify`、`pnpm test`、
  `pnpm openspec:check` 绿。

## Change map

- change_count: 1
- changes: pack-conformance
- why_this_many: one conformance cleanup; metadata, layout, skill ownership, docs,
  and the no-write test land together and share one verification pass.
- not_split_because: a metadata-only change would still leave the legacy-looking
  preset filename and custom skill ownership; a separate spec change would be
  larger than the observable behavior being changed.
- landing_order: icon/locale -> preset rename -> bundled skills -> README -> no-write test.

## 落地关联

- change: `pack-conformance` (archived 2026-10-26)
