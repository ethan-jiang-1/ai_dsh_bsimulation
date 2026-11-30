# Design

## Context

- `ui-chat` 是宿主 Web bundle 的一行（`packages/bundle/web-app/cordis.patch.yml:332-333`，无 config）。其 Node 半 `Config` 是四个 volatile 字段
  （`vendor/dsh/packages/client/ui-chat/src/index.ts`）：`transcriptView`（无默认）、`collapseTiming`→`completion`、`performanceUsage`→`detailed`、`linkOpening`→`sidebar`。
- 浏览器半 `TranscriptViewPolicy.adopt()`（`vendor/dsh/packages/client/ui-chat/src/client/transcript-view.ts`）读 `ctx.configForms.get('ui-chat')` 的当前值：`saved ?? defaultMode`；
  设置行的 `setTranscriptView` 经 `settings` 服务写 **profile patch**（`packages/boot/config-editor`：仅 home patch / `--patch` 已覆盖时拒写，`src/index.ts:140`）。
- 层序（`docs/distribution/contract.md` Patch layer 轴 + `packages/boot/app-boot` README）：bundle patches → profile patch → home patch → `--patch`。
- 包层 `packages/bizsim-pack/cordis.patch.yml` 已用 `- id:` 整行覆盖宿主行（locale 基线、五个 chrome 行）；`- id` 是覆盖目标不是插入，
  "a patch replaces the whole `config`"。
- 确定性软件平面（组合配置，不涉模型可见面）。

## Goals / Non-Goals

- Goals：新装 pack 的 Web profile 以 compact 呈现工作明细；用户在设置行的选择必胜并持久；上游 `ui-chat` Config 变化时守门断言红。
- Non-Goals：不改 `vendor/dsh`；不接管行渲染；不动其余三个偏好；不写用户/profile 文件；Desktop 面。

## Decisions

- 落点 = 包层一行 `- id: ui-chat` / `name: '@deepseek-ai/dsh-client-ui-chat'` / `config: { transcriptView: compact }`。
  机制与 D117 完全同构：bundle 层给基线，profile patch 记录用户的 departure。
- 整行替换安全的依据：base 行无 config；其余三个字段带 schema 默认且等于当前有效值（实跑 `Config.dict[*].meta.default` 证实）。
  契约测试把这一事实锁成断言——上游新增无默认字段时红，提醒补 config 或改方案。
- 选 `compact` 而非 `standard`：症状 b 的两个面（group title 的命令/路径/查询明细、Think 行首行预览）只在 compact 同时关闭；
  compact 与 standard 一样折叠已完成 Turn、分组可展开，不删行；`轨迹` 账本保留工程原样面。
- 条款落 `platform/host-boundary`，与 "The bundle defaults the GUI to Chinese" 并列：同一机制、同一 owner（包层 patch）、同一边界（宿主公开 Config，不碰 vendor）。
- 不新增 D 行以外的事实副本：decisions.md 一行 D151 指向本 design；README/手册只陈述"默认紧凑、如何改"。

## Alternatives

- 等上游提供"pack 可声明默认档"的专门旋钮：拒绝——旋钮已存在（profile 行 volatile Config + profile patch 层序），再要一个是重复事实；
  vendor 只读，等上游等于不修。
- pack 客户端在 `apply` 时调 `setTranscriptView('compact')`：拒绝——那是写用户设置（落 profile patch），把默认变成强制，
  会覆盖用户已选的 detailed/verbose，且违反 "the pack writes no user file"。
- pack 经 slot/Factory 接管 reasoning 行与 group title 渲染：拒绝——复制宿主展示事实（BUG-328 design 已记为拒绝项），
  维护面大且与四档语义并行成第二套。
- 只改 `standard`（Desktop 兜底值）：拒绝——仍显示 liveProcessDetail 与 reasoning 预览，症状不解。
- `skip_specs`/`--conforms-to`：拒绝——行为是新的可观察契约（默认档），host-boundary 无既有条款可 conform。

## Risks / Trade-offs

- 业务读者默认看不到过程明细：这是产品意图；设置行一跳可切，`轨迹` 账本照旧。
- 上游 `ui-chat` Config 增字段：若有默认则无事；若无默认则整行替换置空——AC3 守门断言在 vendor bump 时红，由 bump 的 protected change 处理。
- 存量运行中的 profile 不就地改写：契约 owner 是组合结果，下一次 pack 安装/组合生效（与 locale 基线一致）。
- `snapshots/surface/assembled.json` 只记 preset 上下文成本，bundle 行不在其中（tab-chrome 变更实跑证实）；预计无 diff，实跑确认。

## Migration Plan

- none: 无运行/档案迁移；用户已有的档位选择在 profile patch，层序高于本基线，无需迁移。

## Open Questions

- none
