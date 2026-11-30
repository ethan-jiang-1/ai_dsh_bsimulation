# Design

## Context

- 包层 `packages/bizsim-pack/cordis.patch.yml` 是 host-shared 行的 owner（`dsh plugin add` 时并入），`- id:` 行整体替换 host 同名行；0.4.0（`c3896ef0`）起 `bsim setup` 不再写 profile patch，隐藏行的唯一合法 owner 就是包层。
- 组合由真实 `cordis-plugin-include`（`applyEntryPatches` + `entryListSchema`）完成，`tests/contracts/dsh-bundle-composition.spec.mjs` 已在 spec 车道验证零未匹配行。
- 确定性软件平面（组合配置，不涉模型可见面）。

## Goals / Non-Goals

- Goals：`ui-trajectory` 与其余四个 chrome 行在组合结果中同为 `disabled: true`；恢复 rebaseline 丢失的条款并把 owner 写明为包层；用户 patch 复启路径照旧。
- Non-Goals：不动 setup/uninstall 契约；不隐藏业务面；不新增用户可见字符串（无 cockpit-copy 影响）。

## Decisions

- 修复落点 = 包层一行 `- id: ui-trajectory / disabled: true`，并把注释里的类枚举补全（Trajectory 是同一类：host-only tab chrome）。
- 条款恢复为 `platform/deployment` 的 ADDED requirement，主语改为包层 patch（0.3.x 版本的主语 `bsim setup` 已被 0.4.0 契约废止）；0.3.x 遗留行的幂等清理仍由既有的 "Clean and uninstall remove only deployment metadata" requirement 与 `--legacy-rows` 测试拥有，不并入新条款。
- 永久回归为**类级**用例：断言五个 chrome 行全隐藏 + 业务面保持 + 用户 patch 复启 `ui-trajectory`；既有的抄清单断言保留（仍然真），新用例不依赖它。
- `snapshots/surface/assembled.json` 随 patch 字节由 `pnpm surface:record` 从干净 tarball 重录，diff 人工过目。

## Alternatives

- 恢复 0.3.x 的 "setup 写行" requirement：拒绝——与现行 "Setup validates the profile and records an installed deployment … SHALL NOT edit profile patches" 直接冲突，会重新引入两个 owner（这正是 0.4.0 迁移要删掉的事实副本）。
- 走 `skip_specs`/`--conforms-to`：拒绝——要 conforms 的 requirement 已在 rebaseline 中丢失，无条款可 conform；契约面需要恢复，delta 就是本变更的一部分。
- 在运行时 profile（dev home）补行：拒绝——runtime/ 本地且不随包发布，每个 profile 手工补行正是被废止的 per-entry 义务。

## Risks / Trade-offs

- patch 字节增长（+1 行）不影响 `snapshots/surface/assembled.json`——该快照只记模型可见的 preset 上下文成本（per-preset patchBytes、skillCatalogBytes），bundle 层 chrome 行不在其中（实跑 `pnpm surface:record` 证实无 diff）；真实安装面的行状态由 profile/shared/standalone smoke 的 6 行 identity 断言覆盖。
- 已安装的旧 profile 要到下一次 pack 更新/组合时才看到隐藏——契约的 owner 是组合结果，不是存量文件的就地改写（与 locale 行为一致）。
- 未来 host 新增 chrome 行不会自动隐藏——条款断言的是当前命名的类，新行出现时组合测试的类清单要跟着扩（这是显式决定，不是自动魔法）。

## Migration Plan

- none: 无既有运行/档案迁移；0.3.x 遗留 profile 行由既有 `--legacy-rows` 路径清理，不在本变更内。

## Open Questions

- none
