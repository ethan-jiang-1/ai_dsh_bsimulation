# Proposal: pack-compact-transcript-detail-default

## Why

业务读者在 zh 会话的 `对话` 页直接看到英文 reasoning/过程明细（BUG-328 症状 b 半，2026-11-30 实证）。其可见性由宿主 `ui-chat`
的工作明细档决定（compact 隐藏 `liveProcessDetail`/`settledReasoningPreview`，standard/detailed 显示），Web 默认 `detailed`。
源卡起初把它记为宿主缺口；推敲发现该档是 `ui-chat` profile 行的 volatile Config（`transcriptView`），用户在设置行的选择落到
profile patch，层序高于 bundle patch——所以包层可以像 D117 的 `locale.preference: zh` 一样声明一个业务默认档，用户选择必胜。
源卡：`_backlog/issues/2026-11-30-pack-declarable-transcript-detail-default.md`。

## 可观察断言

- 入口: 新装 pack 的 Web profile（`bizsim` 或任何装了本包的 Web profile）→ 任意会话的 `对话` 页；设置 → 通用 → 工作明细行。
- 看到: 新 profile 的已完成 Turn 以 compact 呈现——分组标题不显示命令/路径明细、Think 行不预览首行；设置行显示"紧凑"；用户改为
  standard/detailed 后落 profile patch 并持久，重启仍为所选档；`轨迹` 账本与工具行本身照旧存在（只是折叠）。
- 反例: 从 `packages/bizsim-pack/cordis.patch.yml` 删掉 `- id: ui-chat` 块 →
  `tests/contracts/transcript-detail-default.spec.mjs` 与 `tests/contracts/dsh-bundle-composition.spec.mjs :: the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it` 红。

## What Changes

- `packages/bizsim-pack/cordis.patch.yml`：新增 `- id: ui-chat` 行，`config.transcriptView: compact`，注释写明与 locale 基线同层同理、用户必胜。
- `platform/host-boundary`（经 delta）：ADDED 条款 "The bundle defaults work details to compact"——默认经宿主公开的 `ui-chat` Config 声明；
  任何 profile patch / 用户设置 / CLI patch 必胜；pack 不得调用 `setTranscriptView` 或写用户/profile 文件；其余三档仍可选。
- `tests/contracts/transcript-detail-default.spec.mjs`（新）：patch 形态、客户端不写设置、上游 Config 键集与默认值守门。
- `tests/contracts/dsh-bundle-composition.spec.mjs`：新增真实 Loader 组合用例（默认 compact + 用户 patch 覆盖）。
- 文档：pack README、CHANGELOG、`_dist/安装手册.md` 陈述默认档与改法；`docs/reference/decisions.md` 新增一行 D。
- 明确不做：不改 `vendor/dsh`；不接管 reasoning/工具行渲染；不动 `collapseTiming`/`performanceUsage`/`linkOpening`；
  不隐藏 `轨迹` 标签（已由 `2026-11-30-pack-hides-tab-chrome` 处理）；不写任何用户/profile 文件；Desktop 面不在范围。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: 新增条款——包层 bundle patch 经宿主公开的 `ui-chat` Config 把工作明细默认档声明为 compact；
  profile patch / 用户设置 / CLI patch 必胜；pack 不写设置；其余三档可选。

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `tests/contracts/transcript-detail-default.spec.mjs`,
  `tests/contracts/dsh-bundle-composition.spec.mjs`, `openspec/specs/platform/host-boundary/spec.md`
- Compatibility: 已在运行的旧 profile 到下一次 pack 安装/组合时生效（与 locale 行为一致）；用户已选的档位落在 profile patch，不受影响；
  卸载 pack 后 `ui-chat` 行回到宿主原样（无 config → Web 默认 detailed）。
- Acceptance: 新用例先红后绿；`pnpm verify` + `pnpm test` 绿；`pnpm surface:record` 的 profile/shared/standalone smoke 行 identity 稳定。

## Decomposition

- source_issue: `2026-11-30-pack-declarable-transcript-detail-default`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — the bundle layer owns a business-reader default for one host presentation preference, declared exactly like the D117 locale base; one owner file, one delta capability, one landing
- not_split_because: patch 一行 + 一条 host-boundary 条款 + 一个契约用例是同一契约事务的最小 diff；测试与文档不是独立落地边界
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: config
- bounded question: 谁拥有"业务 profile 的工作明细默认档"——宿主新旋钮（不存在，vendor 只读）、pack 客户端写设置（把默认变强制）、还是包层 patch 的 `ui-chat` 行 Config（与 D117 同机制）？答案：包层 patch。
- adjacent contracts: D117 locale 基线条款（同层同理，不碰）；`bsim setup` 的 "SHALL NOT edit profile patches"（不碰）；
  chrome 行隐藏条款（不碰）；`cockpit-copy` 双语字典（本变更不新增用户可见字符串——设置行文案由宿主本地化）。
- evidence seam: `tests/contracts/dsh-bundle-composition.spec.mjs`（真实 `cordis-plugin-include` 组合，in-process）
- not in scope: 对话流内 read 行的附件路径形态（`2026-11-30-attachment-read-rows-show-host-hash-paths`）；Ask 卡绑定（另一卡）；Desktop 客户端的 `standard` 兜底。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/cordis.patch.yml`
- discovery entry: 源卡推敲（`ui-chat` Config 与 `config-editor` 层序实读）→ issue change；dev GUI 会话页 `对话`/设置行
- earliest capture layer: `pnpm test:spec` 的 dsh-bundle-composition + transcript-detail-default（spec 车道，真实 Loader 组合）
