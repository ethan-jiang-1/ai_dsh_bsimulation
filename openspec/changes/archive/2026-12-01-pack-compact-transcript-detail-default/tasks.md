# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 新建 `tests/contracts/transcript-detail-default.spec.mjs`（镜像 `locale-default.spec.mjs`）：包层 patch 的 `- id: ui-chat` 行形态；`client/client.js` 不含 `setTranscriptView`；上游 `@deepseek-ai/dsh-client-ui-chat` `Config.dict` 键集恰为四字段且后三者 `meta.default` 为 `completion`/`detailed`/`sidebar`——实现前 patch 行断言红。
- [x] 1.2 `tests/contracts/dsh-bundle-composition.spec.mjs`：新增 "the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it"（真实组合 `ui-chat.config.transcriptView === 'compact'`；用户 patch 三档必胜；`ui-chat` 不被禁用）——实现前红。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/cordis.patch.yml`：locale 基线块后新增 `- id: ui-chat` / `name: '@deepseek-ai/dsh-client-ui-chat'` / `config: transcriptView: compact`，注释写明与 D117 同层同理、用户必胜、只设模式。
- [x] 2.2 delta：`specs/platform/host-boundary/spec.md` ADDED "The bundle defaults work details to compact" + 两场景（随变更创建写入）。
- [x] 2.3 文档：`packages/bizsim-pack/README.md` bundle rows 段、`CHANGELOG.md` Unreleased、`tools/release/export-dist.mjs` 手册 §七 文案（默认紧凑 + 改法）、`docs/reference/decisions.md` 新增 D151 行并指向本 design。
- [x] 2.4 `checks/release/profile-smoke.mjs`：standalone smoke 断言装包后 `--dump-config` 含 `transcriptView: compact`；shared smoke 在 profile patch 预置用户 `detailed` 选择，断言装包后该行逐字不变（用户必胜，真实 Loader + tarball 安装面）。

## 3. 门与记录

- [x] 3.1 `pnpm test:census` 记录新用例；`pnpm surface:record`（profile/shared/standalone smoke PASS，`assembled.json` 无 diff——bundle 行不在该快照记账范围）；`node tools/release/export-dist.mjs --allow-dirty` 重切 `_dist/安装手册.md` + artifact-manifest。
- [x] 3.2 `docs/reference/spec-trace.md` 为新条款加一行（指向 transcript-detail-default 用例）；`pnpm openspec:check` 绿。
- [x] 3.3 本 `tasks.md` Delivery Record 三字段 + 影响面与 git diff 对账；`pnpm verify` + `pnpm test` 绿。

## 4. Sighting

- [x] 4.1 Real entry: `checks/release/profile-smoke.mjs` 用真实 `dsh` 从 tarball 装包后 `--profile bizsim --dump-config` 含 `ui-chat` 行 `transcriptView: compact`（standalone smoke）；shared profile 预置用户 `detailed` 行装包后逐字不变（shared smoke）。源卡记录 2026-11-30 dev GUI `对话` 页实拍的症状为修前基线。
- [x] 4.2 Falsifier: 反向补丁删掉包层 `- id: ui-chat` 块 → 1.1 与 1.2 红（实现前实跑 RED）；恢复 → 绿（GREEN）。

## Delivery Record

- 外部行为: 新装 pack 的 Web profile 以 compact 呈现工作明细（已完成 Turn 折叠、步骤标题无命令/路径明细、思考行无首行预览）；用户在设置 → 通用 → 工作明细的选择落 profile patch 并必胜（standard/detailed/verbose 均可选）；`ui-chat` 行保持启用；`轨迹` 账本与工具行本身不删；卸载 pack 后该行回到宿主原样
- 影响面: `_backlog/issues/2026-11-30-pack-declarable-transcript-detail-default.md`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `packages/bizsim-pack/README.md`, `packages/bizsim-pack/CHANGELOG.md`, `tests/contracts/transcript-detail-default.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/README.md`, `checks/release/profile-smoke.mjs`, `checks/test/suite-census.json`, `tools/release/export-dist.mjs`, `_dist/安装手册.md`, `checks/release/artifact-manifest.json`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 组合配置漂移（包层缺 `ui-chat` 行或值错）＋ 整行替换误伤（上游 Config 增无默认字段时其余偏好被置空）＋ 默认变强制（pack 客户端写设置）
- 选层理由: 包层行与组合结果是 in-process 可确定性验证的纯配置面（真实 `cordis-plugin-include` 组合 base + web-app + pack patch），spec 车道即可红绿；真实 tarball→profile 安装面（真实 `dsh` `--dump-config`、用户 profile patch 必胜）由 `surface:record` 的 profile/shared/standalone smoke 覆盖；浏览器层对本契约无额外可见性——客户端采纳逻辑（`saved ?? default`）与 config-editor 层序是宿主源码事实，实读记录在 design.md Context
- 台阶: 2（行为 spec：真实 Loader 的组合契约）
- 实际跑了什么: 实现前红——`node --import ./checks/test/preload.mjs --test tests/contracts/transcript-detail-default.spec.mjs tests/contracts/dsh-bundle-composition.spec.mjs` → `not ok` ×2（patch 行缺失；组合 `ui-chat.config.transcriptView` 期望 `'compact'`）；实现后同两套件 7/7 绿；`pnpm test:census`；`pnpm surface:record` 两次（加 smoke 断言前后）均 profile/shared/standalone smoke PASS，`assembled.json` 无 diff；`node tools/release/export-dist.mjs --allow-dirty` 重切手册与 artifact record；`pnpm openspec:check`、`pnpm verify`、`pnpm test` 绿
- 证据坐标: `tests/contracts/transcript-detail-default.spec.mjs :: the bundle sets a compact work-details base that a profile or user preference overrides`；`tests/contracts/dsh-bundle-composition.spec.mjs :: the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it`；`checks/release/profile-smoke.mjs` standalone（D151 compact 基线）与 shared（用户 detailed 必胜）断言
- 先红检查: 实现前 `not ok 4 - the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it`（expected `'compact'`）与 `not ok 5 - the bundle sets a compact work-details base that a profile or user preference overrides`
- 未执行的检查: 真实浏览器入口未跑（未在 dev GUI 的设置行/会话页目视 compact 呈现）——组合面与安装面由上述套件与 smoke 承载，客户端对 `ui-chat` Config 的采纳是宿主既有行为（`TranscriptViewPolicy.adopt()`），本变更不新增客户端代码

## Deviation Register

- none: 范围与卡一致。流程项：变更目录的"创建即提交"并入落地提交——pre-commit 快门对占位 Delivery Record 必红，创建态无法单独过门
