---
status: 已修
opened: 2026-12-06
severity: P2
fix: cockpit-ui-022-intake-and-expert-hardening
family: cockpit-ui-input-subagent-guards
review: agent
reviewed: 2026-12-07
reviewer: agent:antigravity
review_note: backlog:prove-red BUG-606-quickstart-single-file-pdf-ppt-affordance RED then GREEN; 14/14 whole-client + dom-replay 390px/1280px PASS
---

# BUG-606: First-screen upload card opens folder-only picker (PDF/PPT unselectable) while single-file + hint is unrendered

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（`Blank Lead Quickstart dock and case document actions stay scoped and draft-only`）要求空白 Lead 接待台清晰区分并引导单份计划书格式（`Word/PDF/PPT/MD/TXT`）与多文件目录导入；`dictionaries-zh-intake.mjs` / `dictionaries-en-intake.mjs` 中已定义 `intake.singleHint`（「一份计划书（Word / PDF / PPT / MD / TXT）：直接拖入输入框，或点左下角 + 选文件」）。
- **实际表现**：
  1. 首次进入 BizSim 空白首屏时，最醒目的主卡片「提交计划书 / 资料包」（副标题「拖入 Word / PDF / PPT，或点此导入多文件目录」）点击后调用 `uiWorkspace.pickDirectory()`，在 macOS 上弹出的是**仅限选择文件夹**的系统对话框——外部单个 `.pdf` / `.pptx` / `.docx` 文件全部置灰无法选中。
  2. `intake.singleHint` 虽定义在中英文字典中，但在 `QuickstartDock`（`4241d059` UX v7 改版后）从未渲染；输入框左下角仅有一个无文字标签的 `+` 图标，且输入框占位提示仍为 DSH 默认开发态文案「描述你想要构建的内容, / 调用指令, @ 文件或对话」，导致首次带外部 PDF/PPT 进来的业务用户找不到「点哪里打开单个文件」。
  3. **归因说明**：经 `git log` 核实，这是 `4241d059`（`0.5.6` 既有 UX v7 形态）遗留问题，**不是** DSH `0.2.2` 迁移引入的新回归；DSH `0.2.2` 原生 `+ -> 文件` 与拖拽上传 `.pdf`/`.pptx` 及 `bsim ingest` 链路均实测可用。

## 根因

- **Trigger**：用户手持外部单份 PDF / PPT / Word 商业计划书进入空白 Lead 首屏，按直觉点击主高亮卡片「提交计划书 / 资料包」寻找打开文件入口。
- **Mechanism**：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs` 的 v7 首屏主卡片仅绑定 `onImportFolder`（`uiWorkspace.pickDirectory()` 目录选择器），既未提供单文件选择入口（或调用 DSH 原生文件选择），也未在界面渲染已定义的 `intake.singleHint` 指引用户使用拖入或左下角 `+ -> 文件`。
- **Boundary**：多文件资料包目录导入（`pickDirectory()` -> `POST /bizsim/intake/import`）和拖拽上传单份 PDF/PPT/DOCX 必须保持完好；不改动 `vendor/dsh`。
- **Falsifier**：空白 Lead 首屏渲染时，用户可见明确的单文件（PDF/PPT/Word）选择指引或直达动作，不再在点开主卡片后面对置灰的 PDF/PPT 文件无从下手。

## 复现

1. 启动 `pnpm dev:gui` 打开空白 Lead 会话；
2. 观察首屏「商业推演幕僚接待台」三张卡片，确认界面无 `intake.singleHint` 提示；
3. 点击第一张蓝色主卡片「提交计划书 / 资料包」，系统弹出目录选择器，定位到包含 `.pdf` / `.pptx` 的外部目录，单个 PDF/PPT 文件均不可选中（必须退回点输入框左下角 `+` -> `文件` 或手动拖拽）。

## 本该红的检查

- **空间/类型缺口**：`cockpit-intake-concierge.spec.mjs` 与 `dom-replay.mjs` 只验证了三张卡片渲染及 `onImportFolder` 被调用，未检查首屏是否存在可见的单文件选择指引或死词条检测（`intake.singleHint` 长期未被消费）。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-602-expert-tool-card-short-name-fallback
- 同组: BUG-602-expert-tool-card-short-name-fallback

## 修好判据

- 永久回归: `tests/contracts/dsh-whole-client.vitest.ts` :: `QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon`
- Boundary：多文件资料包目录导入（`pickDirectory()` -> `POST /bizsim/intake/import`）和 `dom-replay` 390px/1280px 零溢出保持全绿。

## 红绿证据

- 先红: `pnpm test:client:whole` (`QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon`) -> FAIL (`QuickstartDock` omitted `intake.singleHint`)
- 后绿: 同一命令 -> PASS (`14/14 passed`)
- 变异: `pnpm backlog:prove-red BUG-606-quickstart-single-file-pdf-ppt-affordance`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -351,9 +341,6 @@ export function QuickstartDock(props) {
       },
       React.createElement('span', { className: 'bsim-v7-card-title' }, tr(t, 'intake.v7.demoTitle')),
       React.createElement('span', { className: 'bsim-v7-card-desc' }, tr(t, 'intake.v7.demoDesc'))))
-    : null,
-  showEmptyGuide
-    ? React.createElement('div', { className: 'bsim-intake-formats' }, tr(t, 'intake.singleHint'))
     : null);
 }
 
diff --git a/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs b/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
--- a/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-en-intake.mjs
@@ -23,8 +23,8 @@ export var EN_INTAKE = {
   'intake.action.noDoc': 'No doc yet?',
   'intake.action.sample': 'Try a sample plan',
   'intake.action.sampleBrief': 'View sample brief',
-  'intake.v7.uploadTitle': 'Import plan folder',
-  'intake.v7.uploadDesc': 'Pick a multi-file folder; for one PDF / PPT / Word file, drop below or use +',
+  'intake.v7.uploadTitle': 'Submit plan or folder',
+  'intake.v7.uploadDesc': 'Drop Word / PDF / PPT, or pick a materials folder',
   'intake.v7.ideaTitle': 'Just a business idea',
   'intake.v7.ideaDesc': '3 quick questions to structure your idea',
   'intake.v7.demoTitle': '1-min live demo',
diff --git a/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs b/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
--- a/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
+++ b/packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs
@@ -23,8 +23,8 @@ export var ZH_INTAKE = {
   'intake.action.noDoc': '还没写文档？',
   'intake.action.sample': '用示例项目体验',
   'intake.action.sampleBrief': '看一份成品简报',
-  'intake.v7.uploadTitle': '提交计划书资料包（选文件夹）',
-  'intake.v7.uploadDesc': '选择含多份材料的文件夹一键导入；单份 PDF / PPT 请直接拖入或点左下角 +',
+  'intake.v7.uploadTitle': '提交计划书 / 资料包',
+  'intake.v7.uploadDesc': '拖入 Word / PDF / PPT，或点此导入多文件目录',
   'intake.v7.ideaTitle': '只有一个商业想法',
   'intake.v7.ideaDesc': '3 个问题帮您整理成完整商业方案',
   'intake.v7.demoTitle': '1 分钟看完整示例',
```

## 修复关联

- change: `cockpit-ui-022-intake-and-expert-hardening`
- 落地路径：`packages/bizsim-pack/src/client/surfaces/quickstart.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`、`packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`、`packages/bizsim-pack/client/client.js`、`tests/contracts/dsh-whole-client.vitest.ts`
- 同类扫描：`ImportFolderEntry` 仅在引导折叠后显示，已使用 `intake.importFolderShort`（「资料文件夹」/「Folder」），无歧义。
