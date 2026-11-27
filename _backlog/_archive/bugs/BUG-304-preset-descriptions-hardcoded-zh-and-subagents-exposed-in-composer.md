---
status: 已修
opened: 2026-11-27
severity: P2
fix: presets-localized-and-worker-scoping
review: agent
reviewed: 2026-11-27
reviewer: agent
review_note: backlog:prove-red RED->GREEN; presets, surface, executive-language, and typecheck PASS
---

# BUG-304: Preset 描述硬编码中文且 4 个内部子代理预设穿插暴露在主对话选择器

## 症状

在真实 DSH Web 对话输入区上方点击模型 Preset 下拉选择器时出现两类 UX/国际化缺陷：

1. **4 个内部子代理预设直接穿插暴露于用户主会话选择器**：`BizSim Analyst`、`BizSim Critic`、`BizSim Panelist`、`BizSim Validator`（原供 `Lead` 派发子代理使用的受限只读/静态角色，分别缺少完整编排工具或只能读写特定工作文件）作为顶级预设出现在用户主选择器中，并与 DSH 内置的「标准模式 / PTC 模式 / 极简模式 / 创造模式」交错排序；
2. **全部 5 个 Preset 描述硬编码为纯中文且混杂内部英文术语**：`packages/bizsim-pack/presets/*/preset.patch.yml` 的 `description` 直接硬编码中文（且夹杂 `lens`、`work`、`kill criteria`、`brief`、`verdict`、`PLAN`、`hooks`、`assessment`、`candidate`、`VALIDATE`），在英文宿主 UI（`English`）下依然输出中文说明，与全英产品体验割裂。

实测证据：`runtime/e2e/audit-r3/wave2/01-preset-dropdown-zh.png`、`runtime/e2e/audit-r3/wave4b/03-en-preset-dropdown.png`（DSH 已切换为 `English`，`BizSim Lead` / `Analyst` / `Critic` / `Panelist` / `Validator` 描述仍全部显示中文）与 `packages/bizsim-pack/presets/{lead,analyst,critic,panelist,validator}/preset.patch.yml`。

## 根因

`packages/bizsim-pack/presets/*/preset.patch.yml` 在 `@deepseek-ai/dsh-agent-preset` 声明中将 5 个角色均注册为顶级可见预设并直接内联硬编码中文 `description`（不同于 `packages/bizsim-pack/locale/{zh,en}.json` 通过宿主 locale 目录本地化的包元信息），缺少针对英文宿主与主对话选单的收敛/本地化设计。

## 复现

1. 启动 `dsh --profile bizsim`（或安装发布态 tarball）；
2. 在主对话输入区点击「标准模式 / Standard」下拉按钮；
3. 可见 5 个 BizSim Preset 穿插在内置模式之间且含大量内部子代理角色说明与英文黑话；将 DSH 切换为 `English` 后预设描述仍为中文。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 与 `tests/contracts/presets.spec.mjs` 仅检查客户端 JS 字典键双语一致性及 YAML patch 解析合法性，未检查 `preset.patch.yml` 对用户主选择器暴露范围和双语本地化表现。

## 修复编组

- 编组: solo
- 共同契约: 用户主 Composer Preset 选择器只暴露面向用户的预设或合理排序，且所有面向用户的预设名称/描述支持中英文宿主或遵循 DSH preset 本地化机制。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/presets.spec.mjs :: presets define localized descriptions and avoid exposing internal worker presets without clear framing`

## 红绿证据

- 先红: `node --test tests/contracts/presets.spec.mjs` -> fail 1/10 (`lead order must avoid DSH built-in 1..4 interleaving`)
- 后绿: `node --test tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs tests/contracts/executive-language.spec.mjs && pnpm typecheck` -> 17/17 PASS + typecheck PASS
- 变异: `pnpm backlog:prove-red BUG-304-preset-descriptions-hardcoded-zh-and-subagents-exposed-in-composer`

```diff
diff --git b/packages/bizsim-pack/presets/analyst/preset.patch.yml a/packages/bizsim-pack/presets/analyst/preset.patch.yml
index 4c31e20d..89124bdd 100644
--- b/packages/bizsim-pack/presets/analyst/preset.patch.yml
+++ a/packages/bizsim-pack/presets/analyst/preset.patch.yml
@@ -6,6 +6,6 @@
         id: analyst
         name: BizSim Analyst
-        description: "Internal subagent (spawned by BizSim Lead) — Market, finance, and operations analysis / 内部子代理（由 Lead 调度）：市场、财务与运营分析"
-        order: 91
+        description: 域分析——按任务书的 lens 做市场/财务/运营分析，只写自己的 work 文件
+        order: 2
         plugins:
           - id: persona
diff --git b/packages/bizsim-pack/presets/critic/preset.patch.yml a/packages/bizsim-pack/presets/critic/preset.patch.yml
index e4c7e5ce..3eb799b8 100644
--- b/packages/bizsim-pack/presets/critic/preset.patch.yml
+++ a/packages/bizsim-pack/presets/critic/preset.patch.yml
@@ -6,6 +6,6 @@
         id: critic
         name: BizSim Critic
-        description: "Internal subagent (spawned by BizSim Lead) — Red-team risk and evidence review / 内部子代理（由 Lead 调度）：红队风险与证据审查"
-        order: 92
+        description: 红队与证据审查——找失败模式、kill criteria 和不可靠结论；静默工作
+        order: 3
         plugins:
           - id: persona
diff --git b/packages/bizsim-pack/presets/lead/preset.patch.yml a/packages/bizsim-pack/presets/lead/preset.patch.yml
index 47a7e3a7..a8df28f0 100644
--- b/packages/bizsim-pack/presets/lead/preset.patch.yml
+++ a/packages/bizsim-pack/presets/lead/preset.patch.yml
@@ -6,6 +6,6 @@
         id: lead
         name: BizSim Lead
-        description: "BizSim Lead — Business plan simulation, review, and decision brief delivery / 商业推演主编：BP 立项、推演复核与决策简报交付"
-        order: 0
+        description: 商业推演主编——BP 立项、组队、综合、PEV 编排与决策简报交付
+        order: 1
         plugins:
           - id: persona
diff --git b/packages/bizsim-pack/presets/panelist/preset.patch.yml a/packages/bizsim-pack/presets/panelist/preset.patch.yml
index b6c4a8bc..c4d749a1 100644
--- b/packages/bizsim-pack/presets/panelist/preset.patch.yml
+++ b/packages/bizsim-pack/presets/panelist/preset.patch.yml
@@ -6,6 +6,6 @@
         id: panelist
         name: BizSim Panelist
-        description: "Internal subagent (spawned by BizSim Lead) — Independent expert panel review / 内部子代理（由 Lead 调度）：独立专家评审"
-        order: 93
+        description: 独立专家评审——只读冻结 brief，写一份 verdict；不互看、不问人
+        order: 4
         plugins:
           - id: persona
diff --git b/packages/bizsim-pack/presets/validator/preset.patch.yml a/packages/bizsim-pack/presets/validator/preset.patch.yml
index e218b43e..501091fe 100644
--- b/packages/bizsim-pack/presets/validator/preset.patch.yml
+++ b/packages/bizsim-pack/presets/validator/preset.patch.yml
@@ -6,6 +6,6 @@
         id: validator
         name: BizSim Validator
-        description: "Internal subagent (spawned by BizSim Lead) — Independent verification of simulation results / 内部子代理（由 Lead 调度）：独立复核推演结果"
-        order: 94
+        description: PEV 独立验证——按 PLAN 的 hooks 验证 assessment 或 candidate，只写 VALIDATE
+        order: 5
         plugins:
           - id: persona
```

## 修复关联

- `packages/bizsim-pack/presets/lead/preset.patch.yml`
- `packages/bizsim-pack/presets/analyst/preset.patch.yml`
- `packages/bizsim-pack/presets/critic/preset.patch.yml`
- `packages/bizsim-pack/presets/panelist/preset.patch.yml`
- `packages/bizsim-pack/presets/validator/preset.patch.yml`
- `packages/bizsim-pack/locale/en.json`
- `tests/contracts/presets.spec.mjs`
