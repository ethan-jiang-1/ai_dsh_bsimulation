---
status: 已结
opened: 2026-11-30
type: 未定
review: agent
reviewed: 2026-12-01
reviewer: subagent:6dbe92b3-5095-4066-bf6d-24df6827f576
review_note: RED (pre-impl): not ok x2 — bundle ui-chat row missing; composed ui-chat expected 'compact'. GREEN (post-impl): transcript-detail-default 3/3, dsh-bundle-composition 4/4, verify 21 gates PASS, profile/shared/standalone smoke PASS. APPROVE by subagent:6dbe92b3; 3 nits fixed pre-archive (影响面 adds source card + lockfile; unrelated capability-guide card committed separately; D151 home link re-pointed to the archive path in the closeout commit).
---

# Issue: No pack-declarable default transcript detail level for business readers (reasoning/process-detail visibility is a host user preference)

## 问题与期望结果

2026-11-30 实证（BUG-328 症状 b 半）：zh 业务会话的 `对话` 页直接显示英文 reasoning/过程明细；其可见性是宿主用户偏好（`ui-chat/src/client/presentation-policy.ts:23-52`：compact 隐藏 `liveProcessDetail`/`settledReasoningPreview`，standard/detailed 显示），pack 无法为业务 profile 声明默认档。

期望：宿主提供可由插件/profile 声明的 transcript detail 默认档（如业务组合默认 compact），用户偏好仍可覆盖。

## 当前情况

- BizSim 的立场：`轨迹`/技术明细保留工程原样面（宿主逐字渲染已保证）；本卡只求"默认档"可声明。
- 我方已落：五 persona 的交付语言边界点名思考/步骤叙述（`2026-11-30-model-copy-follows-delivery-language`，BUG-328）——模型文案半已修；本卡是宿主可见性半。
- 2026-11-30 推敲定稿——**卡题前提只对一半，本卡不是宿主缺口**：
  - "可见性是宿主用户偏好"对；"pack 无法声明默认档"错。`ui-chat` 是 profile 行，`Config.transcriptView` 是 `Volatile` 字段（`vendor/dsh/packages/client/ui-chat/src/index.ts`：`transcriptView`/`collapseTiming`/`performanceUsage`/`linkOpening` 四个 volatile 字段）。浏览器侧 `TranscriptViewPolicy.adopt()` 取 `saved ?? defaultMode`（`vendor/dsh/packages/client/ui-chat/src/client/transcript-view.ts`），`saved` 来自 `ctx.configForms.get('ui-chat')`——即组合出的该行 Config，不是一个独立的用户文件。
  - 用户写入的落点：设置行 `setTranscriptView` → `settings` 服务 → **profile patch**（`packages/boot/config-editor/src/index.ts:140`：仅 home patch / `--patch` 已覆盖时拒写）。层序 bundle patches → profile patch → home patch → `--patch`（[distribution/contract](../../docs/distribution/contract.md) Patch layer 轴：defaults live in the bundle patch; the user's profile/home/CLI layers win）。bundle 层写默认、profile patch 写用户选择，用户必胜。
  - 既有同类先例：D117 `locale.preference: zh` 走的就是这条路（`packages/bizsim-pack/cordis.patch.yml` 的 `- id: locale`），契约条款在 `platform/host-boundary` "The bundle defaults the GUI to Chinese"。
  - 宿主 Web 默认 `detailed`（`DEFAULT_TRANSCRIPT_VIEW_MODE`）。`compact` 恰好关闭症状 b 的两个面（`liveProcessDetail: false`、`settledReasoningPreview: false`），且与 standard 一样折叠已完成 Turn、分组可展开——不删任何行，`轨迹`/工程原样面不受影响。
  - 整行替换安全：base bundle 的 `ui-chat` 行无 config（`packages/bundle/web-app/cordis.patch.yml:332-333`）；其余三个 volatile 字段都带 schema 默认（`completion`/`detailed`/`sidebar`，2026-11-30 实跑 `Config.dict[*].meta.default` 证实），`- id: ui-chat` 整体替换 config 不丢任何现有值。
- 不改 `vendor/dsh`；本卡改判为"包层一行 + 契约条款"。

## 未决问题

- none：默认档取 `compact`（见方案）；用户覆盖路径是宿主既有行为，不需要新机制。

## 下一步

- `pnpm openspec:new pack-compact-transcript-detail-default --issue <本卡>`；红测试 → patch 行 → 条款/文档 → `pnpm verify` + `pnpm test` → `openspec:archive --close`。

## 方案与取舍

- 选：`packages/bizsim-pack/cordis.patch.yml` 新增 `- id: ui-chat` / `name: '@deepseek-ai/dsh-client-ui-chat'` / `config: transcriptView: compact`，与 D117 同层同理；契约条款落 `platform/host-boundary`（与 "The bundle defaults the GUI to Chinese" 并列）；一个新 D 行登记"bundle 层默认 compact，用户必胜"。
- 否 A：记为宿主缺口，等上游加"pack 可声明默认档"的专门旋钮——拒绝：旋钮已存在（profile 行 volatile Config），再要一个是重复事实；vendor 只读，等上游等于不修。
- 否 B：pack 客户端启动时调 `setTranscriptView('compact')`——拒绝：那是**写**用户设置（落 profile patch），把默认变成强制，会覆盖用户已选的 detailed/verbose，违反 "user preference wins"。
- 否 C：pack 经 slot 接管 reasoning 行渲染——拒绝：复制宿主展示事实（与 BUG-328 design 的拒绝项同理），且管不到 group title 的 `liveProcessDetail`。
- 取舍：`compact` 同时隐藏 group title 的命令/路径明细；业务读者要看过程可切 standard/detailed（设置 → 通用 → 工作明细行），`轨迹` 账本照旧。
- 风险：上游 `ui-chat` Config 未来增字段且无 schema 默认时，整行替换会把它置空——契约测试锁 `Config.dict` 键集与三字段默认，上游变动即红。

## 验收标准

- AC1: 真实 `cordis-plugin-include` 组合（base + web-app + pack patch）出的 BizSim profile 里，`ui-chat` 行 `config.transcriptView === 'compact'`。
- AC2: 用户 profile patch 写 `- id: ui-chat` + `transcriptView: detailed` 后组合结果为 `detailed`；pack patch 与客户端源码不含 `setTranscriptView` 调用（默认不是强制）。
- AC3: 上游 `@deepseek-ai/dsh-client-ui-chat` 的 `Config.dict` 键恰为 `transcriptView`/`collapseTiming`/`performanceUsage`/`linkOpening`，且后三者带 schema 默认——整行替换安全的守门断言。
- AC4: `platform/host-boundary` 新增条款 "The bundle defaults work details to compact" + `docs/reference/spec-trace.md` 行；pack README、CHANGELOG、`_dist/安装手册.md` 陈述默认档与改法。

## Change map

- change_count: 1
- changes: pack-compact-transcript-detail-default
- why_this_many: one contract — the bundle layer owns a business-reader default for one host presentation preference, declared exactly like the D117 locale base; one owner file, one delta capability, one landing
- not_split_because: patch 一行 + 一条 host-boundary 条款 + 一个契约用例是同一契约事务的最小 diff；测试与文档不是独立落地边界
- landing_order: 1/1

## 落地关联

- change: `pack-compact-transcript-detail-default` (archived 2026-12-01)
- AC1: `tests/contracts/dsh-bundle-composition.spec.mjs :: the composed BizSim profile defaults the ui-chat work-details mode to compact and a user patch overrides it`（真实 cordis-plugin-include 组合，`ui-chat.config.transcriptView === 'compact'`，行保持启用）
- AC2: 同用例的 standard/detailed/verbose 用户 patch 必胜断言 + `checks/release/profile-smoke.mjs` shared smoke（profile patch 预置 `transcriptView: detailed`，装包后行逐字不变）；`tests/contracts/transcript-detail-default.spec.mjs :: the pack client never writes the work-details preference` 断言客户端不写设置
- AC3: `tests/contracts/transcript-detail-default.spec.mjs :: upstream ui-chat Config keeps the wholesale row override safe`（键集恰四字段、后三者默认 completion/detailed/sidebar、四字段全 volatile、transcriptView 无 schema 默认）
- AC4: `packages/bizsim-pack/README.md` bundle rows 段、`packages/bizsim-pack/CHANGELOG.md` Unreleased、`_dist/安装手册.md` §七（`tools/release/export-dist.mjs` 生成）、`docs/reference/decisions.md` D151
- triggers: 未触发——T-027 不涉工具结果编排（纯组合配置行）；T-028 未到审计点（host-boundary 9 条 requirement、无发布切版）；T-020 不涉 run 行为（展示默认档，不改 case 行为）；其余 active 触发器条件均未出现
