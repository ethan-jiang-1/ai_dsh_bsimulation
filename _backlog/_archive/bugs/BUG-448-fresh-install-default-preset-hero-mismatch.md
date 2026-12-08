---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-cockpit-composer-and-intake-ui
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:5607d517-2ad8-4de5-9321-dc74f2bfca34
review_note: backlog:prove-red BUG-448 RED then GREEN; 183/183 cockpit tests + whole-client + dom-replay + verify:fast pass
---

# BUG-448: 按安装手册首次启动落入标准模式，BizSimHeroMark 仍显示 Lead 资料投喂副标题而 QuickstartDock/导入文件夹入口及默认工作区告警全部隐藏

## 症状

按 `README.md` / 安装手册执行全新配置启动（`dsh --profile bizsim --from-default-profile web` + `dsh plugin --profile bizsim add ...`）并在浏览器打开 DSH Web GUI 时：
1. 宿主默认选中的预设为 `标准模式`（`default`）而非 `lead`，`QuickstartDock` 与 `ImportFolderEntry` 均返回 `null`，导致新手引导、推演模式选择、案件/项目入口以及对 `default-workspace` 的 `dsh-default-workspace` 切换提醒（“使用 default-bsim-workspace”）全部不可见；
2. 与此同时，`conversation.hero.brand.mark` 槽位内的 `BizSimHeroMark` 未判定会话预设，仍在 `标准模式` 空白页渲染面向 Lead 接诊台的 `hero.subtitle`（“把商业计划或资料文件夹交给我，选好推演方式就可以开始。”），承诺有文件夹入口和推演方式选择但页面上没有任何对应控件，违反 `openspec/specs/cockpit/ui/spec.md`（Blank Lead sessions SHALL show a bilingual manager subtitle on `conversation.hero.brand.mark`, render Quickstart dock and folder-import entry）。

## 根因

`packages/bizsim-pack/cordis.patch.yml` 刻意未设置 profile 默认 preset（首次启动停留在 DSH 的 `default` / 标准模式），而 `packages/bizsim-pack/src/client/helpers.mjs` 的 `BizSimHeroMark` 无条件渲染 `hero.subtitle`，未按当前会话 preset（或 `QuickstartDock` 是否实际接诊）做守卫；同时 `QuickstartDock`（`surfaces/quickstart.mjs`）把 `dsh-default-workspace` 告警也锁死在 `hostDef === 'lead'` 条件之内。Adjacent boundary：Lead 预设空白会话上的 Hero 品牌标题/副标题、QuickstartDock、ImportFolderEntry 与非 BizSim 常规对话预设需保持隔离清晰；可通过在全新独立 `DSH_HOME` 按安装步骤建 profile 后于真 Chrome 检查首次首屏 preset 与 Hero/Dock/Import DOM 状态证伪。

## 复现

1. 按安装手册在隔离 `DSH_HOME` 运行 `dsh --profile bizsim --from-default-profile web` 并 `dsh plugin --profile bizsim add link:packages/bizsim-pack`。
2. 启动 `dsh --profile bizsim --no-open` 并用 Chrome 打开首屏空白会话，关闭 Developer Preview 弹窗。
3. 观察底栏预设按钮显示 `标准模式`，输入框上方既无 `QuickstartDock`（也无默认工作区切换提醒），左侧工具栏也无 `ImportFolderEntry`，但中央 Hero 区域仍显示“把商业计划或资料文件夹交给我，选好推演方式就可以开始。”。

## 本该红的检查

现有 UI 单测直接传入 `agentPreset: 'lead'` 渲染各组件，E2E 脚本也主动切到或构造 Lead/项目工作区会话，未覆盖按 `README.md` 从零 `dsh --profile bizsim --from-default-profile web` 安装后首次打开浏览器落入的真实默认首页。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: DSH 输入区与空白页引导（Hero 副标题、QuickstartDock、文件夹导入、工作区校验、SettingsEntry 与 `/pace` 命令）必须与当前会话预设、工作区可用性及草稿状态严格对齐，并在窄视口下保持无溢出无重叠。
- 同组: BUG-448, BUG-433, BUG-434, BUG-460, BUG-470, BUG-471, BUG-472
- 不并组: BUG-439/BUG-455/BUG-469（Decision Studio 滑块与龙卷风图计算），BUG-456/BUG-457/BUG-459（Cases 与文档链接），BUG-435（ExpertRoom 图标）。

## 修好判据

- 永久回归: tests/contracts/cockpit-intake-concierge.spec.mjs :: BizSimHeroMark hides Lead subtitle on non-Lead blank hero while QuickstartDock keeps default-workspace recovery banner visible
- 边界保持绿色: Lead 预设空白页仍渲染双语 `hero.subtitle`、完整 `QuickstartDock` 与 `ImportFolderEntry`，普通非 Lead 会话仍不展示 Lead 引导。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BizSimHeroMark hides Lead subtitle on non-Lead blank hero while QuickstartDock keeps default-workspace recovery banner visible" tests/contracts/cockpit-intake-concierge.spec.mjs` -> AssertionError (`non-Lead blank session in default-workspace must still show switch banner` + Lead subtitle leaked)
- 后绿: 同一命令 -> pass (all 14 tests in `cockpit-intake-concierge.spec.mjs` + `dsh-whole-client.vitest.ts` pass)
- 变异: `pnpm backlog:prove-red BUG-448-fresh-install-default-preset-hero-mismatch`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/helpers.mjs
+++ b/packages/bizsim-pack/src/client/helpers.mjs
@@ -143,15 +142,6 @@ import { text, tr } from './style.mjs';
     export function BizSimHeroMark(props) {
       var t = props && props.t;
       var size = props && props.size ? props.size : 34;
-      var trackedLead = useHeroLeadActive();
-      var showSubtitle = true;
-      if (props && props.showSubtitle !== undefined) {
-        showSubtitle = Boolean(props.showSubtitle);
-      } else if (props && typeof props.preset === 'string' && props.preset) {
-        showSubtitle = props.preset === 'lead';
-      } else if (props && props.trackPreset) {
-        showSubtitle = trackedLead === true;
-      }
       return React.createElement(
         'span',
         { 'data-bizsim-hero-mark': '', style: { display: 'contents' } },
@@ -173,9 +163,7 @@ import { text, tr } from './style.mjs';
               React.createElement('span', { className: 'bsim-hero-brand-badge' }, tr(t, 'hero.badge')),
             ),
           ),
-          showSubtitle
-            ? React.createElement('span', { className: 'bsim-hero-brand-subtitle' }, tr(t, 'hero.subtitle'))
-            : null,
+          React.createElement('span', { className: 'bsim-hero-brand-subtitle' }, tr(t, 'hero.subtitle')),
         ),
       );
     }
--- a/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/quickstart.mjs
@@ -182,38 +180,26 @@ export function QuickstartDock(props) {
   }, []);
 
   var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
-  var hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error);
+  if (!isBlank) return null;
+  var dismissed = Boolean(sid && dismissedBySession[sid]);
+  if (dismissed && !intake && !isDefaultWs) return null;
+  if (view && view.data && view.data.run && !view.data.error) return null;
+
   var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
     || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
     || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
-  var isLead = false;
   if (typeof preset === 'string' && preset) {
-    isLead = preset === 'lead';
+    if (preset !== 'lead') return null;
   } else {
     var remote = props.remote || (typeof props.resolveRemote === 'function' ? props.resolveRemote() : null);
     var hostDef = props.hostDefaultPreset !== undefined
       ? props.hostDefaultPreset
       : readHostDefaultPreset(remote);
-    isLead = hostDef === 'lead';
+    if (hostDef !== 'lead') return null;
   }
 
-  React.useEffect(function () {
-    if (!isBlank || hasBoundRun) return undefined;
-    var heroKey = sid || '__hero__';
-    setHeroLeadActive(heroKey, isLead);
-    return function () { clearHeroLeadActive(heroKey); };
-  }, [isBlank, hasBoundRun, sid, isLead]);
-
-  if (!isBlank || hasBoundRun) return null;
-  var dismissed = Boolean(sid && dismissedBySession[sid]);
-  if (dismissed && !intake && !isDefaultWs) return null;
-
-  var showNonLeadDefaultWsCue = Boolean(!isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function');
-  var showNonLeadErrCue = Boolean(!isLead && intake && intake.status === 'error');
-  if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;
-
   var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
-  if (isLead && !canDraft) return null;
+  if (!canDraft) return null;
 
   var draft = props.input && typeof props.input.draft === 'string'
     ? props.input.draft
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`
- 回归测试: `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-cockpit-composer-and-intake-ui/` (commit `127005ba`)
- 同类位置检查: `ImportFolderEntry` 在非 Lead 默认预设下保持隐藏；`BizSimHeroMark` 对接 `registration.mjs` 时通过 `trackPreset: true` 订阅 `heroLeadState`。
